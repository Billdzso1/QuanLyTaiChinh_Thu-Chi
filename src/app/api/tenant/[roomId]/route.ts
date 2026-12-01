import { NextResponse } from "next/server";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getKvJsonWithFallback, setKvJson } from "@/lib/dbStore";
import { normalizePhoneDigits, verifyTenantQrToken } from "@/lib/tenantQr";
import type { MaintenanceIssueRecord, ResidentRecord, UtilityBillRecord } from "@/app/api/landlord/extras/route";

const UTILITIES_FILE = path.join(process.cwd(), "data", "landlord-utilities.json");
const ISSUES_FILE = path.join(process.cwd(), "data", "landlord-issues.json");
const RESIDENTS_FILE = path.join(process.cwd(), "data", "landlord-residents.json");

export async function GET(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const { roomId } = await context.params;
  const { searchParams } = new URL(request.url);
  const token = String(searchParams.get("token") || "").trim();
  const phone = String(searchParams.get("phone") || "").trim();

  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      property: true,
      contracts: {
        where: { status: "ACTIVE" },
        orderBy: { signedDate: "desc" },
        take: 1,
        include: {
          customer: true,
          deposits: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
    },
  });

  if (!room) {
    return NextResponse.json({ error: "Không tìm thấy phòng trọ" }, { status: 404 });
  }

  const activeContract = room.contracts[0];
  if (room.status !== "RENTED" || !activeContract) {
    return NextResponse.json(
      {
        error: "Phòng này chưa hoàn tất nhận phòng, mã QR khách thuê chưa được kích hoạt.",
      },
      { status: 403 }
    );
  }

  if (!verifyTenantQrToken(token, room.id, activeContract.id)) {
    return NextResponse.json(
      {
        error:
          "Mã QR không hợp lệ hoặc không thuộc về phòng này. Vui lòng quét đúng mã QR do Chủ trọ cung cấp.",
      },
      { status: 403 }
    );
  }

  const expectedPhone = normalizePhoneDigits(activeContract.customer.phone);
  const inputPhone = normalizePhoneDigits(phone);

  if (!expectedPhone || !inputPhone || inputPhone !== expectedPhone) {
    return NextResponse.json({
      requiresAuth: true,
      roomLabel: `${room.property.name} — Phòng ${room.roomNumber}`,
      propertyName: room.property.name,
      roomNumber: room.roomNumber,
      district: room.property.district,
      authError: phone
        ? "Số điện thoại chưa khớp với SĐT đã đăng ký thuê phòng này."
        : undefined,
    });
  }

  const [utilities, issues, residents] = await Promise.all([
    getKvJsonWithFallback<UtilityBillRecord[]>("landlord_landlord-utilities", UTILITIES_FILE, []),
    getKvJsonWithFallback<MaintenanceIssueRecord[]>("landlord_landlord-issues", ISSUES_FILE, []),
    getKvJsonWithFallback<ResidentRecord[]>("landlord_landlord-residents", RESIDENTS_FILE, []),
  ]);

  const roomBills = utilities
    .filter((u) => u.roomId === room.id)
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
  const roomIssues = issues.filter((i) => i.roomId === room.id);
  const roomResidents = residents.filter((r) => r.roomId === room.id);
  const vehicleCount = roomResidents.filter((r) => Boolean(r.vehiclePlate?.trim())).length;

  return NextResponse.json({
    requiresAuth: false,
    room: {
      id: room.id,
      roomLabel: `${room.property.name} — Phòng ${room.roomNumber}`,
      propertyName: room.property.name,
      roomNumber: room.roomNumber,
      district: room.property.district,
      address: room.property.address,
      floor: room.floor,
      area: room.area,
      price: room.price,
      landlordName: room.property.landlordName,
      landlordPhone: room.property.landlordPhone,
    },
    contract: {
      contractCode: activeContract.contractCode,
      status: activeContract.status,
      signedDate: activeContract.signedDate,
      startDate: activeContract.startDate,
      endDate: activeContract.endDate,
      durationMonths: activeContract.durationMonths,
      monthlyPrice: activeContract.monthlyRent,
      depositAmount: activeContract.depositAmount,
      invoiceUrl: activeContract.invoiceUrl || null,
      note: activeContract.note || null,
      collectedAmount: activeContract.deposits?.[0]?.collectedAmount ?? activeContract.depositAmount,
      customer: {
        fullName: activeContract.customer.fullName,
        phone: activeContract.customer.phone,
        idCard: activeContract.customer.idCard,
        email: activeContract.customer.email,
      },
    },
    bills: roomBills,
    issues: roomIssues,
    residents: roomResidents,
    vehicleCount,
  });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ roomId: string }> }
) {
  const { roomId } = await context.params;
  const body = await request.json();
  const token = String(body.token || "").trim();
  const phone = String(body.phone || "").trim();
  const title = String(body.title || "").trim();

  if (!title) {
    return NextResponse.json({ error: "Vui lòng nhập nội dung sự cố" }, { status: 400 });
  }

  const room = await prisma.room.findUnique({
    where: { id: roomId },
    include: {
      property: true,
      contracts: {
        where: { status: "ACTIVE" },
        orderBy: { signedDate: "desc" },
        take: 1,
        include: {
          customer: true,
          deposits: {
            orderBy: { createdAt: "desc" },
            take: 1,
          },
        },
      },
    },
  });
  const activeContract = room?.contracts[0];
  if (!room || room.status !== "RENTED" || !activeContract) {
    return NextResponse.json({ error: "Phòng chưa kích hoạt cổng khách thuê" }, { status: 403 });
  }

  if (!verifyTenantQrToken(token, room.id, activeContract.id)) {
    return NextResponse.json({ error: "Mã QR không hợp lệ" }, { status: 403 });
  }

  if (normalizePhoneDigits(phone) !== normalizePhoneDigits(activeContract.customer.phone)) {
    return NextResponse.json({ error: "Số điện thoại xác thực không khớp" }, { status: 403 });
  }

  const issues = await getKvJsonWithFallback<MaintenanceIssueRecord[]>(
    "landlord_landlord-issues",
    ISSUES_FILE,
    []
  );
  const newIssue: MaintenanceIssueRecord = {
    id: `ISS-${Date.now()}`,
    roomId: room.id,
    roomLabel: `${room.property.name} — ${room.roomNumber}`,
    title: `[Khách báo] ${title}`,
    cost: 0,
    status: "OPEN",
    createdAt: new Date().toISOString(),
  };
  await setKvJson("landlord_landlord-issues", [newIssue, ...issues]);
  return NextResponse.json({ issue: newIssue }, { status: 201 });
}
