import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getKvJson, setKvJson } from "@/lib/dbStore";
import { hasPermission } from "@/lib/permissionsServer";
import { logAudit } from "@/lib/audit";
import {
  FLOOD_INFRA_LEVELS,
  FloodInfraLevel,
  FloodSafetyProfile,
  FloodSafetyStore,
} from "@/lib/floodSafety";

const FLOOD_SAFETY_KV_KEY = "flood_safety_profiles";

async function readFloodSafetyStore(): Promise<FloodSafetyStore> {
  const data = await getKvJson<Partial<FloodSafetyStore>>(FLOOD_SAFETY_KV_KEY);
  return {
    byProperty: data?.byProperty || {},
    byRoom: data?.byRoom || {},
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const store = await readFloodSafetyStore();
  return NextResponse.json({ profiles: store });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const canEdit =
    user.role === "ADMIN" ||
    user.role === "LANDLORD" ||
    (await hasPermission(user.id, user.role, "landlord", "edit", user.employmentType)) ||
    (await hasPermission(user.id, user.role, "rooms", "edit", user.employmentType));

  if (!canEdit) {
    return NextResponse.json(
      { error: "Chỉ Chủ trọ, Quản lý phòng hoặc Giám đốc mới được cập nhật hồ sơ chống ngập." },
      { status: 403 }
    );
  }

  const body = await request.json();
  const targetType: "PROPERTY" | "ROOM" = body.targetType === "ROOM" ? "ROOM" : "PROPERTY";
  const targetId = String(body.targetId || "").trim();
  if (!targetId) {
    return NextResponse.json({ error: "Thiếu mã Khu nhà hoặc Phòng" }, { status: 400 });
  }

  const store = await readFloodSafetyStore();

  // Cho phép xóa ghi đè cấp Phòng để kế thừa từ Khu nhà
  if (body.inheritFromProperty && targetType === "ROOM") {
    delete store.byRoom[targetId];
    await setKvJson(FLOOD_SAFETY_KV_KEY, store);
    return NextResponse.json({ profiles: store });
  }

  const rawLevel = String(body.level || "HIGH_DRY") as FloodInfraLevel;
  const level: FloodInfraLevel = rawLevel in FLOOD_INFRA_LEVELS ? rawLevel : "HIGH_DRY";
  const defaultCm = FLOOD_INFRA_LEVELS[level].maxWaterCm;
  const maxWaterCm =
    body.maxWaterCm !== undefined && body.maxWaterCm !== ""
      ? Math.max(0, Math.min(60, Number(body.maxWaterCm)))
      : defaultCm;

  const profile: FloodSafetyProfile = {
    targetType,
    targetId,
    level,
    maxWaterCm,
    hasFloodBarrier: Boolean(body.hasFloodBarrier),
    hasAutoPump: Boolean(body.hasAutoPump),
    hasElevatedParking: Boolean(body.hasElevatedParking),
    evChargingSafe: Boolean(body.evChargingSafe),
    safeRouteNote: body.safeRouteNote ? String(body.safeRouteNote).trim() : "",
    updatedBy: user.fullName,
    updatedAt: new Date().toISOString(),
  };

  if (targetType === "ROOM") {
    store.byRoom[targetId] = profile;
  } else {
    store.byProperty[targetId] = profile;
  }

  await setKvJson(FLOOD_SAFETY_KV_KEY, store);

  await logAudit({
    userId: user.id,
    action: "UPDATE_FLOOD_PROFILE",
    entity: targetType === "ROOM" ? "Room" : "Property",
    entityId: targetId,
    details: `Cập nhật hồ sơ chống ngập (${FLOOD_INFRA_LEVELS[level].label}, ${maxWaterCm}cm) bởi ${user.fullName}`,
  });

  return NextResponse.json({ profile, profiles: store });
}
