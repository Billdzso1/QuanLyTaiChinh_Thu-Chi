import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getKvJson, setKvJson } from "@/lib/dbStore";
import { generateCode, formatVND } from "@/lib/finance";
import { logAudit } from "@/lib/audit";
import {
  DEFAULT_SOS_VENDORS,
  SOS_CATEGORY_META,
  SosCategory,
  SosTicketItem,
  SosVendorItem,
} from "@/lib/floodSafety";

const SOS_VENDORS_KV_KEY = "sos_vendors_store";
const SOS_TICKETS_KV_KEY = "sos_tickets_store";
const LANDLORD_EXPENSES_KV_KEY = "landlord_landlord-expenses";
const LANDLORD_ISSUES_KV_KEY = "landlord_landlord-issues";

interface OperatingExpenseItem {
  id: string;
  propertyId: string;
  propertyName: string;
  monthKey: string;
  title: string;
  amount: number;
  createdAt: string;
}

interface MaintenanceIssueItem {
  id: string;
  roomId: string;
  roomLabel: string;
  title: string;
  cost: number;
  status: "OPEN" | "DONE";
  createdAt: string;
}

async function readVendors(): Promise<SosVendorItem[]> {
  const existing = await getKvJson<SosVendorItem[]>(SOS_VENDORS_KV_KEY);
  if (existing && existing.length > 0) return existing;
  await setKvJson(SOS_VENDORS_KV_KEY, DEFAULT_SOS_VENDORS).catch(() => undefined);
  return DEFAULT_SOS_VENDORS;
}

async function readTickets(): Promise<SosTicketItem[]> {
  return (await getKvJson<SosTicketItem[]>(SOS_TICKETS_KV_KEY)) || [];
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [vendors, tickets, properties] = await Promise.all([
    readVendors(),
    readTickets(),
    prisma.property.findMany({
      select: {
        id: true,
        name: true,
        district: true,
        rooms: { select: { id: true, roomNumber: true } },
      },
      orderBy: [{ district: "asc" }, { name: "asc" }],
    }),
  ]);

  return NextResponse.json({ vendors, tickets, properties });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();

  if (body.action === "CREATE_VENDOR") {
    if (user.role !== "ADMIN" && user.role !== "LANDLORD") {
      return NextResponse.json(
        { error: "Chỉ Giám đốc hoặc Chủ trọ mới được thêm đối tác bảo trì niêm yết." },
        { status: 403 }
      );
    }

    const name = String(body.name || "").trim();
    const hotline = String(body.hotline || "").trim();
    const serviceName = String(body.serviceName || "").trim();
    const ceilingPrice = Math.max(0, Number(body.ceilingPrice || 0));

    if (!name || !hotline || !serviceName || ceilingPrice <= 0) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ tên đối tác, SĐT, hạng mục và giá trần niêm yết." },
        { status: 400 }
      );
    }

    const catRaw = String(body.category || "PLUMBING_ELEC") as SosCategory;
    const category: SosCategory = catRaw in SOS_CATEGORY_META ? catRaw : "PLUMBING_ELEC";
    const districts = String(body.districts || "Bình Thạnh, Quận 7, TP. Thủ Đức")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const newVendor: SosVendorItem = {
      id: `sos-custom-${Date.now()}`,
      name,
      category,
      districts: districts.length > 0 ? districts : ["Toàn TP.HCM"],
      hotline,
      zaloPhone: String(body.zaloPhone || hotline).trim(),
      responseMins: Math.max(5, Number(body.responseMins || 20)),
      is247: true,
      rating: 4.9,
      slaNote: String(body.slaNote || "Đối tác SOS 24/7 đã xác minh khung giá trần niêm yết").trim(),
      priceList: [
        {
          serviceName,
          minPrice: Math.max(50000, Math.round(ceilingPrice * 0.65)),
          ceilingPrice,
          unit: String(body.unit || "lần").trim(),
        },
      ],
    };

    const vendors = await readVendors();
    vendors.unshift(newVendor);
    await setKvJson(SOS_VENDORS_KV_KEY, vendors);

    return NextResponse.json({ vendor: newVendor }, { status: 201 });
  }

  if (body.action === "CREATE_TICKET") {
    const vendors = await readVendors();
    const vendor = vendors.find((v) => v.id === body.vendorId);
    if (!vendor) {
      return NextResponse.json({ error: "Không tìm thấy đối tác SOS đã chọn." }, { status: 404 });
    }

    const serviceName = String(body.serviceName || vendor.priceList[0]?.serviceName || "Xử lý sự cố SOS").trim();
    const matchedPriceItem =
      vendor.priceList.find((p) => p.serviceName === serviceName) || vendor.priceList[0];
    const ceilingPrice = Math.max(0, Number(body.ceilingPrice || matchedPriceItem?.ceilingPrice || 0));
    const quotedAmount = Math.max(0, Number(body.quotedAmount || 0));
    if (quotedAmount <= 0) {
      return NextResponse.json({ error: "Vui lòng nhập chi phí báo giá thực tế hợp lệ." }, { status: 400 });
    }

    const isOverCeiling = ceilingPrice > 0 && quotedAmount > ceilingPrice;
    const overAmount = isOverCeiling ? quotedAmount - ceilingPrice : 0;
    const overReason = body.overReason ? String(body.overReason).trim() : "";

    if (isOverCeiling && !overReason) {
      return NextResponse.json(
        {
          error: `Chi phí thực tế vượt khung giá trần niêm yết (${formatVND(ceilingPrice)}). Vui lòng nhập lý do phát sinh linh kiện/ca khó để đối soát minh bạch.`,
        },
        { status: 400 }
      );
    }

    const dispatchTarget: "OPERATING_EXPENSE" | "APPROVAL" | "BOTH" =
      body.dispatchTarget === "OPERATING_EXPENSE" || body.dispatchTarget === "BOTH"
        ? body.dispatchTarget
        : "APPROVAL";

    const propertyId = body.propertyId ? String(body.propertyId) : "";
    let propertyName = String(body.propertyName || "").trim();
    let district = String(body.district || vendor.districts[0] || "TP.HCM").trim();

    if (propertyId) {
      const prop = await prisma.property.findUnique({ where: { id: propertyId } });
      if (prop) {
        propertyName = prop.name;
        district = prop.district;
      }
    }
    if (!propertyName) {
      propertyName = `Hiện trường ${district}`;
    }

    const roomId = body.roomId ? String(body.roomId) : "";
    const roomLabel = body.roomLabel ? String(body.roomLabel).trim() : "";
    const attachmentUrl = body.attachmentUrl ? String(body.attachmentUrl) : null;
    const nowIso = new Date().toISOString();
    const monthKey = nowIso.slice(0, 7);
    const ticketCode = generateCode("SOS");

    let linkedApprovalCode: string | undefined;

    // 1. Đẩy sang Chi phí Vận hành Khu trọ (/landlord/operations)
    if (dispatchTarget === "OPERATING_EXPENSE" || dispatchTarget === "BOTH") {
      const opList = (await getKvJson<OperatingExpenseItem[]>(LANDLORD_EXPENSES_KV_KEY)) || [];
      const priceAuditTag = isOverCeiling
        ? `[Vượt trần +${formatVND(overAmount)}: ${overReason}]`
        : `[Đạt chuẩn giá trần ≤${formatVND(ceilingPrice)}]`;

      opList.unshift({
        id: `EXP-SOS-${Date.now()}`,
        propertyId: propertyId || "general",
        propertyName,
        monthKey,
        title: `[SOS 24/7 • ${vendor.name}] ${serviceName}${roomLabel ? ` (${roomLabel})` : ""} ${priceAuditTag}`,
        amount: quotedAmount,
        createdAt: nowIso,
      });
      await setKvJson(LANDLORD_EXPENSES_KV_KEY, opList);

      if (roomId) {
        const issueList = (await getKvJson<MaintenanceIssueItem[]>(LANDLORD_ISSUES_KV_KEY)) || [];
        issueList.unshift({
          id: `ISS-SOS-${Date.now()}`,
          roomId,
          roomLabel: roomLabel || propertyName,
          title: `[SOS 24/7] ${serviceName} — ${vendor.name}`,
          cost: quotedAmount,
          status: "OPEN",
          createdAt: nowIso,
        });
        await setKvJson(LANDLORD_ISSUES_KV_KEY, issueList);
      }
    }

    // 2. Tạo Đề xuất duyệt chi (/approvals) cho Kế toán & Giám đốc duyệt
    if (dispatchTarget === "APPROVAL" || dispatchTarget === "BOTH") {
      const approvalCode = generateCode("DX");
      linkedApprovalCode = approvalCode;
      const auditCompareBlock = isOverCeiling
        ? `[SOS 24/7 • VƯỢT GIÁ TRẦN +${formatVND(overAmount)}] Khung trần niêm yết: ${formatVND(ceilingPrice)} | Báo giá thực tế: ${formatVND(quotedAmount)} | Lý do phát sinh: ${overReason}`
        : `[SOS 24/7 • ĐẠT CHUẨN GIÁ TRẦN NIÊM YẾT] Khung trần niêm yết: ${formatVND(ceilingPrice)} | Báo giá thực tế: ${formatVND(quotedAmount)} (Tiết kiệm ${formatVND(Math.max(0, ceilingPrice - quotedAmount))})`;

      const description = [
        auditCompareBlock,
        `Đối tác xử lý: ${vendor.name} (Hotline: ${vendor.hotline}) — Chuyên mục: ${SOS_CATEGORY_META[vendor.category].shortLabel}.`,
        `Địa điểm: ${propertyName}${roomLabel ? ` • Phòng ${roomLabel}` : ""} (${district}).`,
        body.note ? `Ghi chú hiện trường: ${String(body.note).trim()}` : "",
      ]
        .filter(Boolean)
        .join(" • ");

      const history = [
        {
          action: "CREATED_FROM_SOS_247",
          by: user.fullName,
          ticketCode,
          ceilingPrice,
          quotedAmount,
          isOverCeiling,
          at: nowIso,
        },
      ];

      await prisma.approval.create({
        data: {
          code: approvalCode,
          type: "EXPENSE",
          title: `[SOS 24/7] ${serviceName} — ${propertyName}`,
          description,
          amount: quotedAmount,
          departmentCode: user.department?.code || "DIRECTOR",
          referenceId: ticketCode,
          attachmentUrl,
          createdById: user.id,
          status: "PENDING",
          history: JSON.stringify(history),
        },
      });

      const financeUsers = await prisma.user.findMany({
        where: { isActive: true, role: { in: ["ADMIN", "ACCOUNTANT"] } },
        select: { id: true },
      });
      if (financeUsers.length > 0) {
        await prisma.notification.createMany({
          data: financeUsers.map((fu) => ({
            userId: fu.id,
            title: `⚡ Đề xuất chi SOS 24/7 (${approvalCode})`,
            message: `${user.fullName} tạo phiếu gọi thợ "${serviceName}" tại ${propertyName}: ${formatVND(quotedAmount)} (${isOverCeiling ? "Vượt giá trần có giải trình" : "Đúng khung giá niêm yết"}).`,
            type: isOverCeiling ? "WARNING" : "INFO",
            link: "/approvals",
          })),
        });
      }
    }

    const newTicket: SosTicketItem = {
      id: `sostk-${Date.now()}`,
      code: ticketCode,
      vendorId: vendor.id,
      vendorName: vendor.name,
      vendorPhone: vendor.hotline,
      category: vendor.category,
      propertyId: propertyId || undefined,
      propertyName,
      roomLabel: roomLabel || undefined,
      district,
      serviceName,
      ceilingPrice,
      quotedAmount,
      isOverCeiling,
      overAmount,
      overReason: overReason || undefined,
      attachmentUrl,
      dispatchTarget,
      linkedApprovalCode,
      status: "OPEN",
      createdBy: user.fullName,
      createdAt: nowIso,
    };

    const tickets = await readTickets();
    tickets.unshift(newTicket);
    await setKvJson(SOS_TICKETS_KV_KEY, tickets.slice(0, 200));

    await logAudit({
      userId: user.id,
      action: "CREATE_SOS_TICKET",
      entity: "SosTicket",
      entityId: newTicket.code,
      details: `${user.fullName} tạo phiếu SOS ${newTicket.code} (${vendor.name} - ${formatVND(quotedAmount)}, trần ${formatVND(ceilingPrice)})`,
    });

    return NextResponse.json({ ticket: newTicket, linkedApprovalCode }, { status: 201 });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const tickets = await readTickets();
  const idx = tickets.findIndex((t) => t.id === body.id);
  if (idx === -1) {
    return NextResponse.json({ error: "Không tìm thấy phiếu SOS" }, { status: 404 });
  }

  const nextStatus =
    body.status === "COMPLETED" || body.status === "CANCELLED" ? body.status : "OPEN";
  tickets[idx] = { ...tickets[idx], status: nextStatus };
  await setKvJson(SOS_TICKETS_KV_KEY, tickets);

  return NextResponse.json({ ticket: tickets[idx] });
}
