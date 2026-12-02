import { NextResponse } from "next/server";
import path from "path";
import { readFile } from "fs/promises";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/permissionsServer";
import { getDbFile, getKvJson, getKvJsonWithFallback, setKvJson } from "@/lib/dbStore";
import {
  calculateTieredCost,
  DEFAULT_TIERED_PRICING,
  type TierBreakdownLine,
  type TieredPricingConfig,
} from "@/lib/utilityTiers";
import nodemailer from "nodemailer";

export interface UtilityBillRecord {
  id: string;
  roomId: string;
  roomLabel: string;
  propertyId?: string;
  propertyName?: string;
  roomNumber?: string;
  district?: string;
  address?: string;
  floor?: number;
  area?: number;
  landlordName?: string;
  landlordPhone?: string;
  tenantName?: string;
  tenantPhone?: string;
  monthKey: string; // YYYY-MM
  roomRent: number;
  oldElectric: number;
  newElectric: number;
  electricRate: number;
  oldElectricImg?: string | null;
  newElectricImg?: string | null;
  oldWater: number;
  newWater: number;
  waterRate: number;
  waterBillingType?: "PER_PERSON" | "BY_METER";
  waterPeople?: number;
  oldWaterImg?: string | null;
  newWaterImg?: string | null;
  serviceFee: number;
  vehicleCount?: number;
  parkingRate?: number;
  parkingFee?: number;
  extraFee?: number;
  totalAmount: number;
  isPaid: boolean;
  note?: string;
  pricingMode?: "FIXED" | "TIERED";
  elecCost?: number;
  waterCost?: number;
  elecBreakdown?: TierBreakdownLine[];
  waterBreakdown?: TierBreakdownLine[];
  updatedAt: string;
}

export interface MaintenanceIssueRecord {
  id: string;
  roomId: string;
  roomLabel: string;
  title: string;
  cost: number;
  status: "OPEN" | "DONE";
  createdAt: string;
}

export interface VacatingNoticeRecord {
  roomId: string;
  roomLabel: string;
  expectedVacateDate: string;
  note?: string;
  reportedAt: string;
}

export interface ResidentRecord {
  id: string;
  roomId: string;
  roomLabel: string;
  fullName: string;
  phone: string;
  idCard?: string;
  vehiclePlate?: string;
  keyCardCode?: string;
  residenceType?: "TAM_TRU" | "TAM_VANG";
  residenceNote?: string;
  tempResidenceDone: boolean;
  createdAt: string;
}

export interface PropertyRateRecord {
  propertyId: string;
  propertyName: string;
  electricRate: number;
  waterRate: number;
  serviceFee: number;
  parkingFee: number;
}

export interface OperatingExpenseRecord {
  id: string;
  propertyId: string;
  propertyName: string;
  monthKey: string;
  title: string;
  amount: number;
  createdAt: string;
}

const UTILITIES_FILE = path.join(process.cwd(), "data", "landlord-utilities.json");
const ISSUES_FILE = path.join(process.cwd(), "data", "landlord-issues.json");
const VACATING_FILE = path.join(process.cwd(), "data", "landlord-vacating.json");
const RESIDENTS_FILE = path.join(process.cwd(), "data", "landlord-residents.json");
const RATES_FILE = path.join(process.cwd(), "data", "landlord-rates.json");
const EXPENSES_FILE = path.join(process.cwd(), "data", "landlord-expenses.json");

function getLandlordKvKey(filePath: string): string {
  return `landlord_${path.basename(filePath, ".json")}`;
}

async function readJsonArray<T>(filePath: string): Promise<T[]> {
  return getKvJsonWithFallback<T[]>(getLandlordKvKey(filePath), filePath, []);
}

async function writeJsonArray<T>(filePath: string, data: T[]) {
  await setKvJson(getLandlordKvKey(filePath), data);
}

export async function GET() {
  const user = await getCurrentUser();
  const denied = await requirePermission(user, "landlord", "view");
  if (denied) return denied;
  if (!user) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [utilities, issues, vacatingNotices, residents, propertyRates, operatingExpenses, storedTiers] =
    await Promise.all([
      readJsonArray<UtilityBillRecord>(UTILITIES_FILE),
      readJsonArray<MaintenanceIssueRecord>(ISSUES_FILE),
      readJsonArray<VacatingNoticeRecord>(VACATING_FILE),
      readJsonArray<ResidentRecord>(RESIDENTS_FILE),
      readJsonArray<PropertyRateRecord>(RATES_FILE),
      readJsonArray<OperatingExpenseRecord>(EXPENSES_FILE),
      getKvJson<TieredPricingConfig>("landlord_tiered_pricing"),
    ]);

  return NextResponse.json({
    utilities,
    issues,
    vacatingNotices,
    residents,
    propertyRates,
    operatingExpenses,
    tieredPricing: storedTiers || DEFAULT_TIERED_PRICING,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  const denied = await requirePermission(user, "landlord", "create");
  if (denied) return denied;
  if (!user) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();

  if (body.type === "TIERED_PRICING") {
    const config: TieredPricingConfig = {
      electricTiers: Array.isArray(body.electricTiers)
        ? body.electricTiers
        : DEFAULT_TIERED_PRICING.electricTiers,
      waterTiers: Array.isArray(body.waterTiers)
        ? body.waterTiers
        : DEFAULT_TIERED_PRICING.waterTiers,
      updatedAt: new Date().toISOString(),
    };
    await setKvJson("landlord_tiered_pricing", config);
    return NextResponse.json({ ok: true, tieredPricing: config });
  }

  if (body.type === "UTILITY") {
    const list = await readJsonArray<UtilityBillRecord>(UTILITIES_FILE);
    const roomDb = await prisma.room.findUnique({
      where: { id: String(body.roomId) },
      include: {
        property: true,
        contracts: {
          where: { status: { in: ["ACTIVE", "RESERVED"] } },
          orderBy: { signedDate: "desc" },
          take: 1,
          include: { customer: true },
        },
      },
    });

    const oldElectric = Number(body.oldElectric || 0);
    const newElectric = Number(body.newElectric || 0);
    const electricRate = Number(body.electricRate ?? 4000);
    const oldWater = Number(body.oldWater || 0);
    const newWater = Number(body.newWater || 0);
    const waterBillingType: "PER_PERSON" | "BY_METER" =
      body.waterBillingType === "BY_METER" ? "BY_METER" : "PER_PERSON";
    const waterPeople = Math.max(1, Number(body.waterPeople ?? 1));
    const waterRate = Number(
      body.waterRate ?? (waterBillingType === "PER_PERSON" ? 100000 : 20000)
    );
    const serviceFee = Number(body.serviceFee ?? 200000);
    const vehicleCount = Math.max(0, Number(body.vehicleCount ?? 0));
    const parkingRate = Math.max(0, Number(body.parkingRate ?? 100000));
    const parkingFee =
      body.parkingFee !== undefined ? Math.max(0, Number(body.parkingFee || 0)) : vehicleCount * parkingRate;
    const extraFee = Math.max(0, Number(body.extraFee ?? 0));
    const roomRent = Number(body.roomRent ?? roomDb?.price ?? 0);
    const pricingMode = body.pricingMode === "TIERED" ? "TIERED" : "FIXED";

    const elecDiff = Math.max(0, newElectric - oldElectric);
    const waterDiff = Math.max(0, newWater - oldWater);
    let elecCost = elecDiff * electricRate;
    let waterCost =
      waterBillingType === "PER_PERSON" ? waterPeople * waterRate : waterDiff * waterRate;
    let elecBreakdown: TierBreakdownLine[] | undefined;
    let waterBreakdown: TierBreakdownLine[] | undefined;

    if (pricingMode === "TIERED") {
      const tiersCfg =
        (await getKvJson<TieredPricingConfig>("landlord_tiered_pricing")) ||
        DEFAULT_TIERED_PRICING;
      const eRes = calculateTieredCost(elecDiff, tiersCfg.electricTiers, "kWh");
      elecCost = eRes.total;
      elecBreakdown = eRes.breakdown;
      if (waterBillingType === "BY_METER") {
        const wRes = calculateTieredCost(waterDiff, tiersCfg.waterTiers, "m³");
        waterCost = wRes.total;
        waterBreakdown = wRes.breakdown;
      }
    }

    const totalAmount = roomRent + elecCost + waterCost + serviceFee + parkingFee + extraFee;

    const recordId = `${body.roomId}_${body.monthKey}`;
    const existingItem = list.find((x) => x.id === recordId);
    const activeCust = roomDb?.contracts?.[0]?.customer;

    const record: UtilityBillRecord = {
      id: recordId,
      roomId: String(body.roomId),
      roomLabel:
        String(body.roomLabel || "").trim() ||
        (roomDb ? `${roomDb.property.name} — ${roomDb.roomNumber}` : ""),
      propertyId: roomDb?.propertyId || (body.propertyId ? String(body.propertyId) : undefined),
      propertyName: roomDb?.property.name || (body.propertyName ? String(body.propertyName) : undefined),
      roomNumber: roomDb?.roomNumber || (body.roomNumber ? String(body.roomNumber) : undefined),
      district: roomDb?.property.district || (body.district ? String(body.district) : undefined),
      address: roomDb?.property.address || (body.address ? String(body.address) : undefined),
      floor: roomDb?.floor,
      area: roomDb?.area,
      landlordName: roomDb?.property.landlordName || (body.landlordName ? String(body.landlordName) : undefined),
      landlordPhone: roomDb?.property.landlordPhone || (body.landlordPhone ? String(body.landlordPhone) : undefined),
      tenantName: activeCust?.fullName || (body.tenantName ? String(body.tenantName) : undefined),
      tenantPhone: activeCust?.phone || (body.tenantPhone ? String(body.tenantPhone) : undefined),
      monthKey: String(body.monthKey),
      roomRent,
      oldElectric,
      newElectric,
      electricRate,
      oldElectricImg:
        body.oldElectricImg !== undefined
          ? body.oldElectricImg
            ? String(body.oldElectricImg)
            : null
          : existingItem?.oldElectricImg || null,
      newElectricImg:
        body.newElectricImg !== undefined
          ? body.newElectricImg
            ? String(body.newElectricImg)
            : null
          : existingItem?.newElectricImg || null,
      oldWater,
      newWater,
      waterRate,
      waterBillingType,
      waterPeople,
      oldWaterImg:
        body.oldWaterImg !== undefined
          ? body.oldWaterImg
            ? String(body.oldWaterImg)
            : null
          : existingItem?.oldWaterImg || null,
      newWaterImg:
        body.newWaterImg !== undefined
          ? body.newWaterImg
            ? String(body.newWaterImg)
            : null
          : existingItem?.newWaterImg || null,
      serviceFee,
      vehicleCount,
      parkingRate,
      parkingFee,
      extraFee,
      totalAmount,
      isPaid: body.isPaid !== undefined ? Boolean(body.isPaid) : Boolean(existingItem?.isPaid),
      note: body.note ? String(body.note) : undefined,
      pricingMode,
      elecCost,
      waterCost,
      elecBreakdown,
      waterBreakdown,
      updatedAt: new Date().toISOString(),
    };

    const idx = list.findIndex((x) => x.id === recordId);
    if (idx >= 0) list[idx] = record;
    else list.unshift(record);

    await writeJsonArray(UTILITIES_FILE, list);
    return NextResponse.json({ utility: record }, { status: 201 });
  }

  if (body.type === "BULK_UTILITY") {
    const items = Array.isArray(body.items) ? body.items : [];
    if (items.length === 0) {
      return NextResponse.json({ error: "Không có dữ liệu phòng để lưu" }, { status: 400 });
    }
    const list = await readJsonArray<UtilityBillRecord>(UTILITIES_FILE);
    const pricingMode = body.pricingMode === "TIERED" ? "TIERED" : "FIXED";
    const tiersCfg =
      pricingMode === "TIERED"
        ? (await getKvJson<TieredPricingConfig>("landlord_tiered_pricing")) || DEFAULT_TIERED_PRICING
        : null;

    const roomIds = items.map((it: { roomId: string }) => String(it.roomId));
    const roomsDb = await prisma.room.findMany({
      where: { id: { in: roomIds } },
      include: {
        property: true,
        contracts: {
          where: { status: { in: ["ACTIVE", "RESERVED"] } },
          orderBy: { signedDate: "desc" },
          take: 1,
          include: { customer: true },
        },
      },
    });
    const roomMap = new Map(roomsDb.map((r) => [r.id, r]));

    const saved: UtilityBillRecord[] = [];
    for (const rawItem of items) {
      const roomId = String(rawItem.roomId || "");
      const monthKey = String(rawItem.monthKey || body.monthKey || "");
      if (!roomId || !monthKey) continue;
      const roomDb = roomMap.get(roomId);
      const oldElectric = Number(rawItem.oldElectric || 0);
      const newElectric = Number(rawItem.newElectric || 0);
      const electricRate = Number(rawItem.electricRate ?? 4000);
      const oldWater = Number(rawItem.oldWater || 0);
      const newWater = Number(rawItem.newWater || 0);
      const waterBillingType: "PER_PERSON" | "BY_METER" =
        rawItem.waterBillingType === "BY_METER" ? "BY_METER" : "PER_PERSON";
      const waterPeople = Math.max(1, Number(rawItem.waterPeople ?? 1));
      const waterRate = Number(
        rawItem.waterRate ?? (waterBillingType === "PER_PERSON" ? 100000 : 20000)
      );
      const serviceFee = Number(rawItem.serviceFee ?? 200000);
      const vehicleCount = Math.max(0, Number(rawItem.vehicleCount ?? 0));
      const parkingRate = Math.max(0, Number(rawItem.parkingRate ?? 100000));
      const parkingFee =
        rawItem.parkingFee !== undefined ? Math.max(0, Number(rawItem.parkingFee || 0)) : vehicleCount * parkingRate;
      const extraFee = Math.max(0, Number(rawItem.extraFee ?? 0));
      const roomRent = Number(rawItem.roomRent ?? roomDb?.price ?? 0);

      const elecDiff = Math.max(0, newElectric - oldElectric);
      const waterDiff = Math.max(0, newWater - oldWater);
      let elecCost = elecDiff * electricRate;
      let waterCost =
        waterBillingType === "PER_PERSON" ? waterPeople * waterRate : waterDiff * waterRate;
      let elecBreakdown: TierBreakdownLine[] | undefined;
      let waterBreakdown: TierBreakdownLine[] | undefined;
      if (pricingMode === "TIERED" && tiersCfg) {
        const eRes = calculateTieredCost(elecDiff, tiersCfg.electricTiers, "kWh");
        elecCost = eRes.total;
        elecBreakdown = eRes.breakdown;
        if (waterBillingType === "BY_METER") {
          const wRes = calculateTieredCost(waterDiff, tiersCfg.waterTiers, "m³");
          waterCost = wRes.total;
          waterBreakdown = wRes.breakdown;
        }
      }

      const totalAmount = roomRent + elecCost + waterCost + serviceFee + parkingFee + extraFee;
      const recordId = `${roomId}_${monthKey}`;
      const existingItem = list.find((x) => x.id === recordId);
      const activeCust = roomDb?.contracts?.[0]?.customer;

      const record: UtilityBillRecord = {
        id: recordId,
        roomId,
        roomLabel: roomDb ? `${roomDb.property.name} — ${roomDb.roomNumber}` : String(rawItem.roomLabel || ""),
        propertyId: roomDb?.propertyId,
        propertyName: roomDb?.property.name,
        roomNumber: roomDb?.roomNumber,
        district: roomDb?.property.district,
        address: roomDb?.property.address,
        floor: roomDb?.floor,
        area: roomDb?.area,
        landlordName: roomDb?.property.landlordName || undefined,
        landlordPhone: roomDb?.property.landlordPhone || undefined,
        tenantName: activeCust?.fullName,
        tenantPhone: activeCust?.phone,
        monthKey,
        roomRent,
        oldElectric,
        newElectric,
        electricRate,
        oldWater,
        newWater,
        waterRate,
        waterBillingType,
        waterPeople,
        serviceFee,
        vehicleCount,
        parkingRate,
        parkingFee,
        extraFee,
        totalAmount,
        isPaid: Boolean(existingItem?.isPaid),
        note: rawItem.note ? String(rawItem.note) : existingItem?.note,
        pricingMode,
        elecCost,
        waterCost,
        elecBreakdown,
        waterBreakdown,
        updatedAt: new Date().toISOString(),
      };
      const idx = list.findIndex((x) => x.id === recordId);
      if (idx >= 0) list[idx] = record;
      else list.unshift(record);
      saved.push(record);
    }

    await writeJsonArray(UTILITIES_FILE, list);
    return NextResponse.json({ ok: true, count: saved.length, items: saved }, { status: 201 });
  }

  if (body.type === "SEND_BILL_EMAIL") {
    const toEmail = String(body.email || "").trim();
    const subject = String(body.subject || "Thông báo Tiền phòng & Điện Nước NDAHOME");
    const textBody = String(body.message || "");
    const customHtml = body.html ? String(body.html) : "";
    const qrUrl = body.qrUrl ? String(body.qrUrl) : "";
    let emailSent = false;
    const smtpUser = process.env.SMTP_USER;
    const smtpPass = process.env.SMTP_PASS;
    if (smtpUser && smtpPass && toEmail) {
      try {
        let finalHtml =
          customHtml ||
          `
            <div style="font-family: Arial, sans-serif; max-width: 540px; margin: auto; border: 1px solid #6366f1; border-radius: 12px; padding: 20px;">
              <h2 style="margin-top:0; color:#1e1b4b;">${subject}</h2>
              <pre style="white-space: pre-wrap; font-family: Arial, sans-serif; font-size: 13px; line-height: 1.5; color: #334155;">${textBody}</pre>
              ${qrUrl ? `<div style="margin-top: 14px; text-align: center;"><img src="${qrUrl}" alt="VietQR" style="width: 180px; height: 180px; border: 1px solid #cbd5e1; border-radius: 8px;" /></div>` : ""}
            </div>
          `;

        const attachments: { filename: string; content: Buffer; contentType: string; cid: string }[] = [];
        const srcMatches = Array.from(finalHtml.matchAll(/src="([^"]+)"/g));
        let cidIdx = 0;
        for (const m of srcMatches) {
          const rawSrc = m[1];
          if (rawSrc.startsWith("cid:") || rawSrc.startsWith("https://img.vietqr.io")) continue;

          const uploadMatch = rawSrc.match(/\/api\/upload\?file=([^&"']+)/);
          const dataMatch = rawSrc.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);

          let fileBuf: Buffer | null = null;
          let mimeType = "image/jpeg";
          let filename = `meter_${cidIdx}.jpg`;

          if (uploadMatch) {
            const safeName = path.basename(decodeURIComponent(uploadMatch[1]));
            const dbFile = await getDbFile(safeName).catch(() => null);
            if (dbFile) {
              fileBuf = dbFile.data;
              mimeType = dbFile.mimeType || mimeType;
              filename = safeName;
            } else {
              const diskBuf = await readFile(path.join(process.cwd(), "data", "uploads", safeName)).catch(() => null);
              if (diskBuf) {
                fileBuf = diskBuf;
                filename = safeName;
              }
            }
          } else if (dataMatch) {
            mimeType = dataMatch[1];
            fileBuf = Buffer.from(dataMatch[2], "base64");
          }

          if (fileBuf) {
            const cid = `ndahome_meter_${cidIdx++}`;
            attachments.push({ filename, content: fileBuf, contentType: mimeType, cid });
            finalHtml = finalHtml.replaceAll(`src="${rawSrc}"`, `src="cid:${cid}"`);
          }
        }

        const transporter = nodemailer.createTransport({
          service: "gmail",
          auth: { user: smtpUser, pass: smtpPass },
        });
        await transporter.sendMail({
          from: `"NDAHOME Phòng Trọ" <${smtpUser}>`,
          to: toEmail,
          subject,
          html: finalHtml,
          attachments,
        });
        emailSent = true;
      } catch (err) {
        console.error("Send utility bill email error:", err);
      }
    }
    return NextResponse.json({ ok: true, emailSent });
  }

  if (body.type === "ISSUE") {
    const list = await readJsonArray<MaintenanceIssueRecord>(ISSUES_FILE);
    const record: MaintenanceIssueRecord = {
      id: `ISS-${Date.now()}`,
      roomId: String(body.roomId),
      roomLabel: String(body.roomLabel || ""),
      title: String(body.title || "").trim(),
      cost: Number(body.cost || 0),
      status: "OPEN",
      createdAt: new Date().toISOString(),
    };
    list.unshift(record);
    await writeJsonArray(ISSUES_FILE, list);
    return NextResponse.json({ issue: record }, { status: 201 });
  }

  if (body.type === "REPORT_VACATING") {
    const list = await readJsonArray<VacatingNoticeRecord>(VACATING_FILE);
    const record: VacatingNoticeRecord = {
      roomId: String(body.roomId),
      roomLabel: String(body.roomLabel || ""),
      expectedVacateDate: String(body.expectedVacateDate || ""),
      note: body.note ? String(body.note) : undefined,
      reportedAt: new Date().toISOString(),
    };
    const filtered = list.filter((x) => x.roomId !== record.roomId);
    filtered.unshift(record);
    await writeJsonArray(VACATING_FILE, filtered);

    // Gửi thông báo cho toàn bộ đội Sales & Admin biết phòng sắp trống
    const recipients = await prisma.user.findMany({
      where: { isActive: true, role: { in: ["SALES", "ADMIN"] } },
      select: { id: true },
    });
    if (recipients.length > 0) {
      await prisma.notification.createMany({
        data: recipients.map((u) => ({
          userId: u.id,
          title: "Chủ trọ báo phòng sắp trống",
          message: `Phòng ${record.roomLabel} dự kiến trống ngày ${record.expectedVacateDate}. Sales có thể đăng tìm khách trước!`,
          type: "INFO",
          link: "/sales",
        })),
      });
    }

    return NextResponse.json({ vacating: record }, { status: 201 });
  }

  if (body.type === "RESIDENT") {
    const list = await readJsonArray<ResidentRecord>(RESIDENTS_FILE);
    const record: ResidentRecord = {
      id: `RES-${Date.now()}`,
      roomId: String(body.roomId),
      roomLabel: String(body.roomLabel || ""),
      fullName: String(body.fullName || "").trim(),
      phone: String(body.phone || "").trim(),
      idCard: body.idCard ? String(body.idCard).trim() : undefined,
      vehiclePlate: body.vehiclePlate ? String(body.vehiclePlate).trim().toUpperCase() : undefined,
      keyCardCode: body.keyCardCode ? String(body.keyCardCode).trim() : undefined,
      residenceType: body.residenceType === "TAM_VANG" ? "TAM_VANG" : "TAM_TRU",
      residenceNote: body.residenceNote ? String(body.residenceNote).trim() : undefined,
      tempResidenceDone: Boolean(body.tempResidenceDone),
      createdAt: new Date().toISOString(),
    };
    list.unshift(record);
    await writeJsonArray(RESIDENTS_FILE, list);
    return NextResponse.json({ resident: record }, { status: 201 });
  }

  if (body.type === "PROPERTY_RATES") {
    const list = await readJsonArray<PropertyRateRecord>(RATES_FILE);
    const record: PropertyRateRecord = {
      propertyId: String(body.propertyId),
      propertyName: String(body.propertyName || ""),
      electricRate: Number(body.electricRate ?? 3800),
      waterRate: Number(body.waterRate ?? 20000),
      serviceFee: Number(body.serviceFee ?? 150000),
      parkingFee: Number(body.parkingFee ?? 100000),
    };
    const idx = list.findIndex((x) => x.propertyId === record.propertyId);
    if (idx >= 0) list[idx] = record;
    else list.unshift(record);
    await writeJsonArray(RATES_FILE, list);
    return NextResponse.json({ rate: record }, { status: 201 });
  }

  if (body.type === "OPERATING_EXPENSE") {
    const list = await readJsonArray<OperatingExpenseRecord>(EXPENSES_FILE);
    const record: OperatingExpenseRecord = {
      id: `EXP-${Date.now()}`,
      propertyId: String(body.propertyId),
      propertyName: String(body.propertyName || ""),
      monthKey: String(body.monthKey || "2026-11"),
      title: String(body.title || "").trim(),
      amount: Number(body.amount || 0),
      createdAt: new Date().toISOString(),
    };
    list.unshift(record);
    await writeJsonArray(EXPENSES_FILE, list);
    return NextResponse.json({ expense: record }, { status: 201 });
  }

  if (body.type === "SEND_SUPPORT_REQUEST") {
    const category = String(body.category || "OTHER");
    const targetRoles =
      category === "REMIND_PAYOUT"
        ? ["ADMIN", "ACCOUNTANT"]
        : category === "BOOST_EMPTY_ROOM"
          ? ["ADMIN", "SALES"]
          : ["ADMIN", "SALES", "ACCOUNTANT"];
    const recipients = await prisma.user.findMany({
      where: { isActive: true, role: { in: targetRoles } },
      select: { id: true },
    });
    if (recipients.length > 0) {
      await prisma.notification.createMany({
        data: recipients.map((u) => ({
          userId: u.id,
          title: `Yêu cầu từ Chủ trọ (${user.fullName})`,
          message: String(body.message || "").trim(),
          type: "WARNING",
          link: category === "REMIND_PAYOUT" ? "/sales" : "/sales",
        })),
      });
    }
    return NextResponse.json({ sentCount: recipients.length }, { status: 201 });
  }

  return NextResponse.json({ error: "Invalid type" }, { status: 400 });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  const denied = await requirePermission(user, "landlord", "edit");
  if (denied) return denied;
  if (!user || (user.role !== "LANDLORD" && user.role !== "ADMIN")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();

  if (body.type === "TOGGLE_UTILITY_PAID") {
    const list = await readJsonArray<UtilityBillRecord>(UTILITIES_FILE);
    const item = list.find((x) => x.id === body.id);
    if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
    item.isPaid = !item.isPaid;
    item.updatedAt = new Date().toISOString();
    await writeJsonArray(UTILITIES_FILE, list);
    return NextResponse.json({ utility: item });
  }

  if (body.type === "TOGGLE_ISSUE_STATUS") {
    const list = await readJsonArray<MaintenanceIssueRecord>(ISSUES_FILE);
    const item = list.find((x) => x.id === body.id);
    if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
    item.status = item.status === "OPEN" ? "DONE" : "OPEN";
    await writeJsonArray(ISSUES_FILE, list);
    return NextResponse.json({ issue: item });
  }

  if (body.type === "TOGGLE_RESIDENT_TEMP_RES") {
    const list = await readJsonArray<ResidentRecord>(RESIDENTS_FILE);
    const item = list.find((x) => x.id === body.id);
    if (!item) return NextResponse.json({ error: "Not found" }, { status: 404 });
    item.tempResidenceDone = !item.tempResidenceDone;
    await writeJsonArray(RESIDENTS_FILE, list);
    return NextResponse.json({ resident: item });
  }

  if (body.type === "DELETE_RESIDENT") {
    const list = await readJsonArray<ResidentRecord>(RESIDENTS_FILE);
    const next = list.filter((x) => x.id !== body.id);
    await writeJsonArray(RESIDENTS_FILE, next);
    return NextResponse.json({ ok: true });
  }

  if (body.type === "DELETE_UTILITY") {
    const list = await readJsonArray<UtilityBillRecord>(UTILITIES_FILE);
    const next = list.filter((x) => x.id !== body.id);
    await writeJsonArray(UTILITIES_FILE, next);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
