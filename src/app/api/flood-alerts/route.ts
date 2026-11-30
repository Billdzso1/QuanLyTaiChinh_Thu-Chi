import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getKvJson, setKvJson } from "@/lib/dbStore";
import { logAudit } from "@/lib/audit";
import {
  computeSaigonTideStatus,
  DistrictWeatherItem,
  FLOOD_REPORT_SEVERITY_META,
  FloodLiveReport,
  FloodReportSeverity,
  HCM_DISTRICT_COORDS,
  weatherCodeToVi,
} from "@/lib/floodSafety";

const FLOOD_REPORTS_KV_KEY = "flood_live_reports";
const WEATHER_CACHE_KV_KEY = "open_meteo_hcm_cache";
const CHAT_KV_KEY = "company_chat_store";
const WEATHER_TTL_MS = 10 * 60 * 1000; // 10 minutes cache

interface WeatherCachePayload {
  fetchedAt: number;
  items: DistrictWeatherItem[];
  source: "OPEN_METEO_LIVE" | "FALLBACK";
}

interface ChatStoreShape {
  messages: Array<{
    id: string;
    channelId: string;
    senderId: string;
    senderName: string;
    senderCode: string;
    senderRole: string;
    senderDept: string;
    senderEmpType: string;
    senderAvatar?: string | null;
    text: string;
    imageUrl?: string | null;
    reactions: Record<string, string[]>;
    createdAt: string;
  }>;
  moderation: {
    mutedUntil: Record<string, number>;
    kicked: Record<string, string[]>;
  };
}

function buildFallbackWeather(): DistrictWeatherItem[] {
  return HCM_DISTRICT_COORDS.map((c) => ({
    district: c.district,
    temperatureC: 30,
    rainMm: 0,
    precipProbPct: 25,
    windKmh: 11,
    weatherCode: 2,
    weatherLabel: "Có mây, tạnh ráo",
    rainLevel: "NONE",
    tideSensitive: c.tideSensitive,
    hotspots: c.hotspots,
  }));
}

async function fetchHcmWeatherWithCache(forceRefresh = false): Promise<{
  items: DistrictWeatherItem[];
  source: "OPEN_METEO_LIVE" | "FALLBACK";
  fetchedAt: string;
}> {
  if (!forceRefresh) {
    try {
      const cached = await getKvJson<WeatherCachePayload>(WEATHER_CACHE_KV_KEY);
      if (cached && Date.now() - cached.fetchedAt < WEATHER_TTL_MS && cached.items?.length) {
        return {
          items: cached.items,
          source: cached.source || "OPEN_METEO_LIVE",
          fetchedAt: new Date(cached.fetchedAt).toISOString(),
        };
      }
    } catch {
      // Continue to fetch live
    }
  }

  try {
    const lats = HCM_DISTRICT_COORDS.map((c) => c.lat).join(",");
    const lons = HCM_DISTRICT_COORDS.map((c) => c.lon).join(",");
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}&current=temperature_2m,precipitation,rain,weather_code,wind_speed_10m&hourly=precipitation_probability&timezone=Asia%2FHo_Chi_Minh&forecast_days=1`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timeout);

    if (res.ok) {
      const raw = await res.json();
      const arr = Array.isArray(raw) ? raw : [raw];
      const vnHour = new Date(Date.now() + 7 * 3600 * 1000).getUTCHours();

      const items: DistrictWeatherItem[] = HCM_DISTRICT_COORDS.map((coord, idx) => {
        const entry = arr[idx] || arr[0] || {};
        const cur = entry.current || {};
        const rainVal = Number(cur.rain ?? cur.precipitation ?? 0);
        const code = Number(cur.weather_code ?? 1);
        const probs: number[] = entry.hourly?.precipitation_probability || [];
        const probNow = Number(probs[vnHour] ?? probs[0] ?? (rainVal > 0 ? 75 : 20));
        const mapped = weatherCodeToVi(code, rainVal);

        return {
          district: coord.district,
          temperatureC: Math.round(Number(cur.temperature_2m ?? 30) * 10) / 10,
          rainMm: Math.round(rainVal * 10) / 10,
          precipProbPct: Math.min(100, Math.max(0, Math.round(probNow))),
          windKmh: Math.round(Number(cur.wind_speed_10m ?? 10)),
          weatherCode: code,
          weatherLabel: mapped.label,
          rainLevel: mapped.rainLevel,
          tideSensitive: coord.tideSensitive,
          hotspots: coord.hotspots,
        };
      });

      const payload: WeatherCachePayload = {
        fetchedAt: Date.now(),
        items,
        source: "OPEN_METEO_LIVE",
      };
      await setKvJson(WEATHER_CACHE_KV_KEY, payload).catch(() => undefined);

      return {
        items,
        source: "OPEN_METEO_LIVE",
        fetchedAt: new Date(payload.fetchedAt).toISOString(),
      };
    }
  } catch {
    // Graceful fallback if Open-Meteo is unreachable
  }

  const cachedAny = await getKvJson<WeatherCachePayload>(WEATHER_CACHE_KV_KEY).catch(() => null);
  if (cachedAny?.items?.length) {
    return {
      items: cachedAny.items,
      source: cachedAny.source,
      fetchedAt: new Date(cachedAny.fetchedAt).toISOString(),
    };
  }

  const fallback = buildFallbackWeather();
  return {
    items: fallback,
    source: "FALLBACK",
    fetchedAt: new Date().toISOString(),
  };
}

async function readFloodReports(): Promise<FloodLiveReport[]> {
  const list = (await getKvJson<FloodLiveReport[]>(FLOOD_REPORTS_KV_KEY)) || [];
  const cutoff = Date.now() - 18 * 3600 * 1000;
  let mutated = false;
  const cleaned = list.map((r) => {
    if (r.status === "ACTIVE" && new Date(r.createdAt).getTime() < cutoff) {
      mutated = true;
      return { ...r, status: "RESOLVED" as const, resolvedAt: new Date().toISOString() };
    }
    return r;
  });
  if (mutated) {
    await setKvJson(FLOOD_REPORTS_KV_KEY, cleaned).catch(() => undefined);
  }
  return cleaned;
}

async function appendCompanyChatAlert(params: {
  senderId: string;
  senderName: string;
  senderCode: string;
  senderRole: string;
  senderDept: string;
  senderEmpType: string;
  senderAvatar?: string | null;
  text: string;
  imageUrl?: string | null;
}) {
  const store = (await getKvJson<ChatStoreShape>(CHAT_KV_KEY)) || {
    messages: [],
    moderation: { mutedUntil: {}, kicked: {} },
  };
  store.messages = store.messages || [];
  store.messages.push({
    id: `flood-msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    channelId: "GENERAL",
    senderId: params.senderId,
    senderName: params.senderName,
    senderCode: params.senderCode,
    senderRole: params.senderRole,
    senderDept: params.senderDept,
    senderEmpType: params.senderEmpType,
    senderAvatar: params.senderAvatar || null,
    text: params.text,
    imageUrl: params.imageUrl || null,
    reactions: { "⚠️": [], "👍": [] },
    createdAt: new Date().toISOString(),
  });
  if (store.messages.length > 500) {
    store.messages = store.messages.slice(-500);
  }
  await setKvJson(CHAT_KV_KEY, store);
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const refresh = searchParams.get("refresh") === "1";

  const [weatherData, reports, properties] = await Promise.all([
    fetchHcmWeatherWithCache(refresh),
    readFloodReports(),
    prisma.property.findMany({
      select: { id: true, name: true, district: true, address: true },
      orderBy: [{ district: "asc" }, { name: "asc" }],
    }),
  ]);

  const tideInfo = computeSaigonTideStatus(new Date());
  const activeReports = reports.filter((r) => r.status === "ACTIVE");

  return NextResponse.json({
    weatherByDistrict: weatherData.items,
    weatherSource: weatherData.source,
    fetchedAt: weatherData.fetchedAt,
    tideInfo,
    reports: reports.slice(0, 30),
    activeReports,
    properties,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const severityRaw = String(body.severity || "UNDER_15") as FloodReportSeverity;
  const severity: FloodReportSeverity =
    severityRaw in FLOOD_REPORT_SEVERITY_META ? severityRaw : "UNDER_15";
  const sevMeta = FLOOD_REPORT_SEVERITY_META[severity];

  let propertyId = String(body.propertyId || "").trim();
  let propertyName = String(body.propertyName || "").trim();
  let district = String(body.district || "").trim();
  let address = String(body.address || "").trim();

  if (propertyId) {
    const prop = await prisma.property.findUnique({ where: { id: propertyId } });
    if (prop) {
      propertyName = prop.name;
      district = prop.district;
      address = prop.address;
    }
  }

  if (!propertyName || !district) {
    return NextResponse.json(
      { error: "Vui lòng chọn khu trọ hoặc nhập tên khu vực & Quận báo ngập." },
      { status: 400 }
    );
  }

  const note = body.note ? String(body.note).trim() : "";
  const imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;

  const newReport: FloodLiveReport = {
    id: `FLD-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    propertyId: propertyId || `custom-${Date.now()}`,
    propertyName,
    district,
    address,
    severity,
    estimatedCm: sevMeta.cm,
    imageUrl,
    note,
    pumpActivated: Boolean(body.pumpActivated),
    status: "ACTIVE",
    reportedById: user.id,
    reportedByName: user.fullName,
    reportedByRole: user.role,
    createdAt: new Date().toISOString(),
  };

  const reports = await readFloodReports();
  // Thay thế cảnh báo cũ đang active của cùng khu nhà (nếu có) để không bị trùng lặp
  const updatedList = [
    newReport,
    ...reports.map((r) =>
      r.status === "ACTIVE" && r.propertyName.toLowerCase() === propertyName.toLowerCase()
        ? { ...r, status: "RESOLVED" as const, resolvedAt: new Date().toISOString() }
        : r
    ),
  ].slice(0, 100);

  await setKvJson(FLOOD_REPORTS_KV_KEY, updatedList);

  // Tự động bắn tin nhắn cảnh báo vào kênh chung GENERAL của Nhóm Chat Công ty (/chat)
  const icon = severity === "OVER_35" ? "🚨🛑" : severity === "FROM_15_30" ? "⚠️🌊" : "🌧️💧";
  const chatAlertText = [
    `${icon} [BÁO NGẬP KHU TRỌ 1 CHẠM] — ${propertyName} (${district})`,
    `• Mức nước thực tế: ${sevMeta.label}`,
    `• Lưu ý dẫn khách (/sales): ${sevMeta.vehicleImpact}`,
    `• Khuyến nghị vận hành (/landlord): ${sevMeta.landlordAction}`,
    note ? `• Ghi chú hiện trường: ${note}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  await appendCompanyChatAlert({
    senderId: user.id,
    senderName: user.fullName,
    senderCode: user.employeeCode,
    senderRole: user.role,
    senderDept: user.department?.name || "Hệ thống Cảnh báo Ngập",
    senderEmpType: user.employmentType || "FULL_TIME",
    senderAvatar: user.avatar,
    text: chatAlertText,
    imageUrl,
  });

  // Gửi thông báo chuông đến Giám đốc, Sales và Chủ trọ
  const recipients = await prisma.user.findMany({
    where: { isActive: true, role: { in: ["ADMIN", "SALES", "LANDLORD"] } },
    select: { id: true, role: true },
  });
  if (recipients.length > 0) {
    await prisma.notification.createMany({
      data: recipients.map((u) => ({
        userId: u.id,
        title: `🚨 Cảnh báo ngập: ${propertyName} (${district})`,
        message: `${user.fullName} vừa báo mức nước ${sevMeta.shortLabel}. ${sevMeta.vehicleImpact}`,
        type: severity === "OVER_35" ? "ALERT" : "WARNING",
        link: u.role === "LANDLORD" ? "/landlord" : "/sales",
      })),
    });
  }

  await logAudit({
    userId: user.id,
    action: "REPORT_FLOOD_ALERT",
    entity: "Property",
    entityId: newReport.propertyId,
    details: `Báo ngập 1 chạm tại ${propertyName} (${district}): ${sevMeta.label}`,
  });

  return NextResponse.json({ report: newReport }, { status: 201 });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const id = String(body.id || "");
  const action = String(body.action || "");

  const reports = await readFloodReports();
  const idx = reports.findIndex((r) => r.id === id);
  if (idx === -1) {
    return NextResponse.json({ error: "Không tìm thấy báo cáo ngập" }, { status: 404 });
  }

  const target = reports[idx];

  if (action === "ACTIVATE_PUMP") {
    reports[idx] = {
      ...target,
      pumpActivated: true,
      pumpActivatedBy: user.fullName,
    };
    await setKvJson(FLOOD_REPORTS_KV_KEY, reports);

    await appendCompanyChatAlert({
      senderId: user.id,
      senderName: user.fullName,
      senderCode: user.employeeCode,
      senderRole: user.role,
      senderDept: user.department?.name || "Vận hành Tòa nhà",
      senderEmpType: user.employmentType || "FULL_TIME",
      senderAvatar: user.avatar,
      text: `🛡️ [ĐÃ KÍCH HOẠT CHỐNG NGẬP HẦM XE] — ${target.propertyName} (${target.district}): ${user.fullName} xác nhận đã lắp vách chắn nước & bật máy bơm tự động bảo vệ bãi xe.`,
    });

    return NextResponse.json({ report: reports[idx] });
  }

  if (action === "RESOLVE") {
    reports[idx] = {
      ...target,
      status: "RESOLVED",
      resolvedAt: new Date().toISOString(),
    };
    await setKvJson(FLOOD_REPORTS_KV_KEY, reports);

    await appendCompanyChatAlert({
      senderId: user.id,
      senderName: user.fullName,
      senderCode: user.employeeCode,
      senderRole: user.role,
      senderDept: user.department?.name || "Vận hành Tòa nhà",
      senderEmpType: user.employmentType || "FULL_TIME",
      senderAvatar: user.avatar,
      text: `✅ [NƯỚC ĐÃ RÚT AN TOÀN] — Khu vực ${target.propertyName} (${target.district}) đã khô ráo trở lại. Đội Sales có thể dẫn khách xem phòng bình thường!`,
    });

    return NextResponse.json({ report: reports[idx] });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
