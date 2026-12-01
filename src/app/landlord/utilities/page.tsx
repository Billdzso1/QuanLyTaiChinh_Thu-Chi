"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { AttachmentPreviewModal } from "@/components/AttachmentPreviewModal";
import { MeterCropScanModal } from "@/components/MeterCropScanModal";
import { buildUtilityBillHtml, printUtilityBillPdf, UtilityBillPrintData } from "@/lib/utilityBillPrint";
import { compressMeterImage, scanMeterReadingFromImage } from "@/lib/smartScan";
import {
  calculateTieredCost,
  DEFAULT_TIERED_PRICING,
  type TierBreakdownLine,
  type TieredPricingConfig,
} from "@/lib/utilityTiers";
import { formatVND } from "@/lib/finance";
import { exportToExcel } from "@/lib/export";
import {
  Zap,
  Droplets,
  Download,
  CheckCircle2,
  Clock,
  Sparkles,
  Home,
  Receipt,
  Calculator,
  Printer,
  X,
  Settings2,
  AlertTriangle,
  ScanLine,
  Camera,
  Upload,
  Crop,
  User,
  Phone,
  MapPin,
  History,
  Building2,
  Eye,
  Pencil,
  Send,
  Copy,
  Layers,
  Trash2,
} from "lucide-react";

interface RoomContractMini {
  status: string;
  customer?: {
    fullName: string;
    phone: string;
  };
}

interface RoomOption {
  id: string;
  propertyId: string;
  propertyName: string;
  district: string;
  address?: string;
  landlordName?: string;
  landlordPhone?: string;
  roomNumber: string;
  floor?: number;
  area?: number;
  price: number;
  status: string;
  contracts?: RoomContractMini[];
}

interface UtilityBill {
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
  monthKey: string;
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
  updatedAt?: string;
}

type MeterSlotKey = "oldElectric" | "newElectric" | "oldWater" | "newWater";

interface SlotScanState {
  scanning: boolean;
  progress: number;
  statusText: string;
  candidates: number[];
  isError?: boolean;
  serialNumber?: string | null;
  usedVisionAi?: boolean;
}

const INITIAL_SCAN_STATE: Record<MeterSlotKey, SlotScanState> = {
  oldElectric: { scanning: false, progress: 0, statusText: "", candidates: [] },
  newElectric: { scanning: false, progress: 0, statusText: "", candidates: [] },
  oldWater: { scanning: false, progress: 0, statusText: "", candidates: [] },
  newWater: { scanning: false, progress: 0, statusText: "", candidates: [] },
};

export default function LandlordUtilitiesPage() {
  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [utilities, setUtilities] = useState<UtilityBill[]>([]);
  const [residents, setResidents] = useState<
    { id: string; roomId: string; fullName: string; vehiclePlate?: string }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [savingBill, setSavingBill] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");

  const [filterMonth, setFilterMonth] = useState("ALL");
  const [selectedDistrict, setSelectedDistrict] = useState("ALL");
  const [selectedPropertyId, setSelectedPropertyId] = useState("ALL");
  const [historyRoomId, setHistoryRoomId] = useState<string>("");

  const [dueDay, setDueDay] = useState(5);
  const [propertyRates, setPropertyRates] = useState<
    { propertyId: string; electricRate: number; waterRate: number; serviceFee: number }[]
  >([]);
  const [showBankConfig, setShowBankConfig] = useState(false);
  const [bankInfo, setBankInfo] = useState<{ bankCode: string; accountNo: string; accountName: string }>({
    bankCode: "MB",
    accountNo: "0368690394",
    accountName: "NGUYEN DUY LE",
  });

  const [previewBill, setPreviewBill] = useState<UtilityBillPrintData | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [todayDay, setTodayDay] = useState(0);
  const [currentMonthKey, setCurrentMonthKey] = useState("");

  const [showElecScanBoxes, setShowElecScanBoxes] = useState(true);
  const [showWaterScanBoxes, setShowWaterScanBoxes] = useState(true);
  const [scanStates, setScanStates] = useState<Record<MeterSlotKey, SlotScanState>>(INITIAL_SCAN_STATE);
  const [slotFiles, setSlotFiles] = useState<Partial<Record<MeterSlotKey, File>>>({});
  const [highlightedSlot, setHighlightedSlot] = useState<MeterSlotKey | null>(null);
  const [cropModalTarget, setCropModalTarget] = useState<{
    slot: MeterSlotKey;
    meterType: "ELECTRIC" | "WATER";
    imgUrl: string;
    label: string;
  } | null>(null);

  // Chế độ nhập: Từng phòng vs Cả dãy trọ + Bậc thang + Lọc thu tiền + PDF tùy chọn ảnh + Gửi phiếu thu
  const [entryMode, setEntryMode] = useState<"SINGLE" | "BULK">("SINGLE");
  const [pricingMode, setPricingMode] = useState<"FIXED" | "TIERED">("FIXED");
  const [tieredPricing, setTieredPricing] = useState<TieredPricingConfig>(DEFAULT_TIERED_PRICING);
  const [bulkPropertyId, setBulkPropertyId] = useState("");
  const [bulkRows, setBulkRows] = useState<
    Record<
      string,
      {
        oldElectric: string;
        newElectric: string;
        oldWater: string;
        newWater: string;
        waterPeople?: string;
        serviceFee: string;
      }
    >
  >({});
  const [savingBulk, setSavingBulk] = useState(false);
  const [paymentFilter, setPaymentFilter] = useState<"ALL" | "UNPAID" | "OVERDUE" | "PAID">("ALL");
  const [pdfIncludeElec, setPdfIncludeElec] = useState(true);
  const [pdfIncludeWater, setPdfIncludeWater] = useState(true);
  const [sendBillTarget, setSendBillTarget] = useState<UtilityBillPrintData | null>(null);
  const [sendEmailInput, setSendEmailInput] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);

  const [form, setForm] = useState({
    roomId: "",
    monthKey: "2026-11",
    oldElectric: "0",
    newElectric: "0",
    electricRate: "4000",
    oldElectricImg: "",
    newElectricImg: "",
    oldWater: "0",
    newWater: "0",
    waterBillingType: "PER_PERSON" as "PER_PERSON" | "BY_METER",
    waterPeople: "1",
    waterRate: "100000",
    oldWaterImg: "",
    newWaterImg: "",
    serviceFee: "200000",
    vehicleCount: "0",
    parkingRate: "100000",
    extraFee: "0",
    note: "",
  });

  async function loadData() {
    setLoading(true);
    const [landlordRes, extRes] = await Promise.all([
      fetch("/api/landlord", { cache: "no-store" }),
      fetch("/api/landlord/extras", { cache: "no-store" }),
    ]);
    if (landlordRes.ok) {
      const ld = await landlordRes.json();
      setRooms(ld.rooms || []);
      if (!historyRoomId && ld.rooms?.[0]?.id) {
        setHistoryRoomId(ld.rooms[0].id);
      }
    }
    if (extRes.ok) {
      const ext = await extRes.json();
      setUtilities(ext.utilities || []);
      setResidents(ext.residents || []);
      setPropertyRates(ext.propertyRates || []);
      if (ext.tieredPricing) setTieredPricing(ext.tieredPricing);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    const initTimer = setTimeout(() => {
      if (!active) return;
      const now = new Date();
      const mk = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      setTodayDay(now.getDate());
      setCurrentMonthKey(mk);
      setForm((prev) => (prev.roomId ? prev : { ...prev, monthKey: mk }));
      try {
        localStorage.removeItem("ndahome_landlord_vietqr_bank");
        localStorage.removeItem("ndahome_landlord_vietqr_bank_v2");
        localStorage.removeItem("ndahome_landlord_vietqr_bank_v3");
        const savedBank = localStorage.getItem("ndahome_landlord_vietqr_bank_v4");
        if (savedBank) {
          const parsedBank = JSON.parse(savedBank);
          if (parsedBank?.bankCode && parsedBank?.accountNo) {
            setBankInfo(parsedBank);
          }
        }
        const savedDue = localStorage.getItem("ndahome_landlord_due_day");
        if (savedDue) setDueDay(Number(savedDue) || 5);
      } catch {
        // ignore
      }
    }, 0);

    Promise.all([
      fetch("/api/landlord", { cache: "no-store" }),
      fetch("/api/landlord/extras", { cache: "no-store" }),
    ]).then(async ([landlordRes, extRes]) => {
      if (!active) return;
      let loadedRooms: RoomOption[] = [];
      let loadedBills: UtilityBill[] = [];
      let loadedRates: typeof propertyRates = [];
      if (landlordRes.ok) {
        const ld = await landlordRes.json();
        loadedRooms = ld.rooms || [];
        setRooms(loadedRooms);
        if (loadedRooms?.[0]?.propertyId) {
          setBulkPropertyId((prev) => prev || loadedRooms[0].propertyId);
        }
      }
      let loadedResidents: { id: string; roomId: string; fullName: string; vehiclePlate?: string }[] = [];
      if (extRes.ok) {
        const ext = await extRes.json();
        loadedBills = ext.utilities || [];
        loadedRates = ext.propertyRates || [];
        loadedResidents = ext.residents || [];
        setUtilities(loadedBills);
        setResidents(loadedResidents);
        setPropertyRates(loadedRates);
        if (ext.tieredPricing) setTieredPricing(ext.tieredPricing);
      }
      // Nếu điều hướng từ trang Toàn bộ Hóa đơn (/landlord/utilities/bills?roomId=...&monthKey=...)
      if (typeof window !== "undefined") {
        const sp = new URLSearchParams(window.location.search);
        const qRoomId = sp.get("roomId") || "";
        const qMonth = sp.get("monthKey") || "";
        if (qRoomId && loadedRooms.some((rm) => rm.id === qRoomId)) {
          const matched = loadedBills.find((b) => b.roomId === qRoomId && (!qMonth || b.monthKey === qMonth));
          const rm = loadedRooms.find((item) => item.id === qRoomId);
          const rate = rm ? loadedRates.find((pr) => pr.propertyId === rm.propertyId) : undefined;
          setHistoryRoomId(qRoomId);
          const roomVehCount = loadedResidents.filter(
            (res) => res.roomId === qRoomId && Boolean(res.vehiclePlate?.trim())
          ).length;
          if (matched) {
            setForm({
              roomId: qRoomId,
              monthKey: matched.monthKey,
              oldElectric: String(matched.oldElectric),
              newElectric: String(matched.newElectric),
              electricRate: String(matched.electricRate),
              oldElectricImg: matched.oldElectricImg || "",
              newElectricImg: matched.newElectricImg || "",
              oldWater: String(matched.oldWater),
              newWater: String(matched.newWater),
              waterBillingType: matched.waterBillingType || (matched.newWater > matched.oldWater ? "BY_METER" : "PER_PERSON"),
              waterPeople: String(matched.waterPeople ?? 1),
              waterRate: String(matched.waterRate),
              oldWaterImg: matched.oldWaterImg || "",
              newWaterImg: matched.newWaterImg || "",
              serviceFee: String(matched.serviceFee),
              vehicleCount: String(matched.vehicleCount ?? roomVehCount),
              parkingRate: String(matched.parkingRate ?? 100000),
              extraFee: String(matched.extraFee ?? 0),
              note: matched.note || "",
            });
          } else {
            setForm((prev) => ({
              ...prev,
              roomId: qRoomId,
              monthKey: qMonth || prev.monthKey,
              electricRate: rate ? String(rate.electricRate) : "4000",
              waterBillingType: "PER_PERSON",
              waterPeople: "1",
              waterRate: "100000",
              serviceFee: rate ? String(rate.serviceFee) : "200000",
              vehicleCount: String(roomVehCount),
              parkingRate: "100000",
              extraFee: "0",
            }));
          }
        }
      }
      setLoading(false);
    });
    return () => {
      active = false;
      clearTimeout(initTimer);
    };
  }, []);

  function applyRoomSelection(rid: string, monthKeyOverride?: string) {
    const targetMonth = monthKeyOverride || form.monthKey;
    const r = rooms.find((item) => item.id === rid);
    if (rid) setHistoryRoomId(rid);

    const rate = r ? propertyRates.find((pr) => pr.propertyId === r.propertyId) : undefined;
    // Kiểm tra xem tháng đang chọn đã có bản ghi chưa; nếu chưa thì lấy chỉ số mới của kỳ gần nhất làm chỉ số cũ
    const exactMonthBill = utilities.find((u) => u.roomId === rid && u.monthKey === targetMonth);
    const previousBills = utilities
      .filter((u) => u.roomId === rid && u.monthKey < targetMonth)
      .sort((a, b) => b.monthKey.localeCompare(a.monthKey));
    const latestPrev = previousBills[0];

    const roomVehCount = residents.filter(
      (res) => res.roomId === rid && Boolean(res.vehiclePlate?.trim())
    ).length;

    if (exactMonthBill) {
      setForm({
        roomId: rid,
        monthKey: targetMonth,
        oldElectric: String(exactMonthBill.oldElectric),
        newElectric: String(exactMonthBill.newElectric),
        electricRate: String(exactMonthBill.electricRate),
        oldElectricImg: exactMonthBill.oldElectricImg || "",
        newElectricImg: exactMonthBill.newElectricImg || "",
        oldWater: String(exactMonthBill.oldWater),
        newWater: String(exactMonthBill.newWater),
        waterBillingType: exactMonthBill.waterBillingType || (exactMonthBill.newWater > exactMonthBill.oldWater ? "BY_METER" : "PER_PERSON"),
        waterPeople: String(exactMonthBill.waterPeople ?? 1),
        waterRate: String(exactMonthBill.waterRate),
        oldWaterImg: exactMonthBill.oldWaterImg || "",
        newWaterImg: exactMonthBill.newWaterImg || "",
        serviceFee: String(exactMonthBill.serviceFee),
        vehicleCount: String(exactMonthBill.vehicleCount ?? roomVehCount),
        parkingRate: String(exactMonthBill.parkingRate ?? 100000),
        extraFee: String(exactMonthBill.extraFee ?? 0),
        note: exactMonthBill.note || "",
      });
    } else {
      setForm((prev) => ({
        ...prev,
        roomId: rid,
        monthKey: targetMonth,
        oldElectric: latestPrev ? String(latestPrev.newElectric) : "0",
        newElectric: latestPrev ? String(latestPrev.newElectric) : "0",
        oldElectricImg: latestPrev?.newElectricImg || "",
        newElectricImg: "",
        oldWater: latestPrev ? String(latestPrev.newWater) : "0",
        newWater: latestPrev ? String(latestPrev.newWater) : "0",
        waterBillingType: "PER_PERSON",
        waterPeople: "1",
        waterRate: "100000",
        oldWaterImg: latestPrev?.newWaterImg || "",
        newWaterImg: "",
        electricRate: rate ? String(rate.electricRate) : "4000",
        serviceFee: rate ? String(rate.serviceFee) : "200000",
        vehicleCount: String(roomVehCount),
        parkingRate: "100000",
        extraFee: "0",
        note: "",
      }));
    }
    setScanStates(INITIAL_SCAN_STATE);
  }

  function triggerSlotHighlight(slot: MeterSlotKey) {
    setHighlightedSlot(slot);
    setTimeout(() => {
      setHighlightedSlot((curr) => (curr === slot ? null : curr));
    }, 1800);
  }

  async function handleMeterImageScan(
    slot: MeterSlotKey,
    meterType: "ELECTRIC" | "WATER",
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setSlotFiles((prev) => ({ ...prev, [slot]: file }));

    const imgField = `${slot}Img` as
      | "oldElectricImg"
      | "newElectricImg"
      | "oldWaterImg"
      | "newWaterImg";

    // Bước 2: Hiển thị thumbnail ngay lập tức + trạng thái "Đang quét chỉ số..."
    const localPreviewUrl = URL.createObjectURL(file);
    setForm((prev) => ({ ...prev, [imgField]: localPreviewUrl }));
    setScanStates((prev) => ({
      ...prev,
      [slot]: { scanning: true, progress: 12, statusText: "Đang quét chỉ số...", candidates: [] },
    }));

    try {
      // Bước 1: Nén ảnh phía client (~1024px, quality 0.8) để gửi đi nhanh nhất
      const compressed = await compressMeterImage(file, 1024, 0.8);
      const compressedFile =
        compressed.blob instanceof File
          ? compressed.blob
          : new File([compressed.blob], "meter.jpg", { type: "image/jpeg" });

      // Chạy song song: Lưu ảnh lên Neon PostgreSQL (/api/upload) + Quét OCR tức thì (/api/ocr-meter)
      const uploadPromise = (async () => {
        const fd = new FormData();
        fd.append("file", compressedFile);
        const upRes = await fetch("/api/upload", { method: "POST", body: fd });
        const upJson = await upRes.json().catch(() => ({}));
        return upRes.ok && upJson.url ? String(upJson.url) : compressed.dataUrl || "";
      })();

      const ocrPromise = scanMeterReadingFromImage(file, meterType, (pct, status) => {
        setScanStates((prev) => ({
          ...prev,
          [slot]: { ...prev[slot], scanning: true, progress: pct, statusText: status },
        }));
      });

      const [uploadedUrl, scanRes] = await Promise.all([uploadPromise, ocrPromise]);
      URL.revokeObjectURL(localPreviewUrl);

      const hasValidReading = scanRes.reading !== null && scanRes.status !== "error";
      setForm((prev) => ({
        ...prev,
        ...(uploadedUrl ? { [imgField]: uploadedUrl } : {}),
        ...(hasValidReading ? { [slot]: String(scanRes.reading) } : {}),
      }));

      if (hasValidReading) {
        triggerSlotHighlight(slot);
      }

      const isErr = scanRes.status === "error" || scanRes.reading === null;
      setScanStates((prev) => ({
        ...prev,
        [slot]: {
          scanning: false,
          progress: 100,
          isError: isErr,
          usedVisionAi: scanRes.usedVisionAi,
          serialNumber: scanRes.serialNumber || null,
          statusText: hasValidReading
            ? `${scanRes.usedVisionAi ? "AI Vision" : "OCR cơ bản"}: ${scanRes.reading}`
            : scanRes.errorReason || "Ảnh mờ hoặc không nhận diện được mặt số, vui lòng chụp lại",
          candidates: scanRes.candidates.slice(0, 4),
        },
      }));
    } catch {
      setScanStates((prev) => ({
        ...prev,
        [slot]: {
          scanning: false,
          progress: 0,
          isError: true,
          statusText: "Không quét được ảnh, vui lòng nhập số trực tiếp",
          candidates: [],
        },
      }));
    }
  }

  function enrichBillWithRoomInfo(u: UtilityBill): UtilityBillPrintData {
    const matchedRoom = rooms.find((r) => r.id === u.roomId);
    const activeCust = matchedRoom?.contracts?.[0]?.customer;
    return {
      ...u,
      propertyName: u.propertyName || matchedRoom?.propertyName,
      roomNumber: u.roomNumber || matchedRoom?.roomNumber,
      district: u.district || matchedRoom?.district,
      address: u.address || matchedRoom?.address,
      floor: u.floor ?? matchedRoom?.floor,
      area: u.area ?? matchedRoom?.area,
      landlordName: u.landlordName || matchedRoom?.landlordName,
      landlordPhone: u.landlordPhone || matchedRoom?.landlordPhone,
      tenantName: u.tenantName || activeCust?.fullName,
      tenantPhone: u.tenantPhone || activeCust?.phone,
      bankCode: bankInfo.bankCode,
      accountNo: bankInfo.accountNo,
      accountName: bankInfo.accountName,
    };
  }

  async function handleSaveUtility(e: React.FormEvent) {
    e.preventDefault();
    const room = rooms.find((r) => r.id === form.roomId);
    if (!room) return;
    setSavingBill(true);
    setSaveSuccessMsg("");
    try {
      const activeCust = room.contracts?.[0]?.customer;
      const res = await fetch("/api/landlord/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "UTILITY",
          ...form,
          pricingMode,
          roomLabel: `${room.propertyName} — ${room.roomNumber}`,
          propertyId: room.propertyId,
          propertyName: room.propertyName,
          roomNumber: room.roomNumber,
          district: room.district,
          address: room.address || "",
          floor: room.floor,
          area: room.area,
          landlordName: room.landlordName || "",
          landlordPhone: room.landlordPhone || "",
          tenantName: activeCust?.fullName || "",
          tenantPhone: activeCust?.phone || "",
          roomRent: room.price,
        }),
      });
      if (res.ok) {
        const saved = await res.json();
        setHistoryRoomId(room.id);
        setSaveSuccessMsg(
          `Đã lưu hóa đơn & lịch sử Điện – Nước tháng ${form.monthKey} cho phòng ${room.propertyName} — ${room.roomNumber}!`
        );
        await loadData();
        if (saved.utility) {
          setPreviewBill(enrichBillWithRoomInfo(saved.utility));
        }
        setTimeout(() => setSaveSuccessMsg(""), 6000);
      }
    } finally {
      setSavingBill(false);
    }
  }

  const visibleBills = utilities.filter((u) => filterMonth === "ALL" || u.monthKey === filterMonth);
  const totalAmount = visibleBills.reduce((s, u) => s + u.totalAmount, 0);
  const paidAmount = visibleBills.filter((u) => u.isPaid).reduce((s, u) => s + u.totalAmount, 0);
  const unpaidAmount = Math.max(0, totalAmount - paidAmount);
  const collectionRate = totalAmount > 0 ? Math.round((paidAmount / totalAmount) * 100) : 0;

  function handleExportExcel() {
    exportToExcel(
      visibleBills.map((u) => {
        const info = enrichBillWithRoomInfo(u);
        return {
          Thang: u.monthKey,
          KhuNha: info.propertyName || "",
          Phong: u.roomLabel,
          ChuTro: info.landlordName || "",
          SDTChuTro: info.landlordPhone || "",
          KhachThue: info.tenantName || "",
          TienPhong: u.roomRent,
          DienCu: u.oldElectric,
          DienMoi: u.newElectric,
          SoDien_kWh: Math.max(0, u.newElectric - u.oldElectric),
          TienDien: Math.max(0, u.newElectric - u.oldElectric) * u.electricRate,
          NuocCu: u.oldWater,
          NuocMoi: u.newWater,
          SoNuoc_m3: Math.max(0, u.newWater - u.oldWater),
          TienNuoc: Math.max(0, u.newWater - u.oldWater) * u.waterRate,
          PhiDichVu: u.serviceFee,
          TongCong: u.totalAmount,
          TrangThai: u.isPaid ? "Đã thu" : "Chưa thu",
        };
      }),
      "NDAHOME_LichSu_DienNuoc_TienPhong",
      "DienNuoc"
    );
  }

  const districts = Array.from(new Set(rooms.map((r) => r.district).filter(Boolean))).sort();
  const propertiesInDistrict = Array.from(
    new Map(
      rooms
        .filter((r) => selectedDistrict === "ALL" || r.district === selectedDistrict)
        .map((r) => [r.propertyId, { id: r.propertyId, name: r.propertyName, district: r.district }])
    ).values()
  );
  const selectableRooms = rooms.filter((r) => {
    if (selectedDistrict !== "ALL" && r.district !== selectedDistrict) return false;
    if (selectedPropertyId !== "ALL" && r.propertyId !== selectedPropertyId) return false;
    return true;
  });

  const selectedRoom = rooms.find((r) => r.id === form.roomId);
  const selectedRoomTenant = selectedRoom?.contracts?.[0]?.customer;

  const activeHistoryRoomId = form.roomId;
  const historyRoom = rooms.find((r) => r.id === activeHistoryRoomId);
  const roomHistoryList = utilities
    .filter((u) => u.roomId === activeHistoryRoomId)
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey));

  const roomTotalKwh = roomHistoryList.reduce(
    (s, u) => s + Math.max(0, u.newElectric - u.oldElectric),
    0
  );
  const roomTotalElectricMoney = roomHistoryList.reduce(
    (s, u) => s + Math.max(0, u.newElectric - u.oldElectric) * u.electricRate,
    0
  );
  const roomTotalWaterM3 = roomHistoryList.reduce(
    (s, u) => s + Math.max(0, u.newWater - u.oldWater),
    0
  );

  const elecDiff = Math.max(0, Number(form.newElectric || 0) - Number(form.oldElectric || 0));
  const waterDiff = Math.max(0, Number(form.newWater || 0) - Number(form.oldWater || 0));
  const isBillOverdue = (u: UtilityBill) => {
    if (u.isPaid || !currentMonthKey) return false;
    if (u.monthKey < currentMonthKey) return true;
    if (u.monthKey === currentMonthKey && todayDay > dueDay) return true;
    return false;
  };
  const overdueBills = visibleBills.filter(isBillOverdue);

  const elecTierCalc = calculateTieredCost(elecDiff, tieredPricing.electricTiers, "kWh");
  const waterTierCalc = calculateTieredCost(waterDiff, tieredPricing.waterTiers, "m³");
  const previewElec =
    pricingMode === "TIERED" ? elecTierCalc.total : elecDiff * Number(form.electricRate || 0);
  const waterPeopleNum = Math.max(1, Number(form.waterPeople || 1));
  const previewWater =
    form.waterBillingType === "PER_PERSON"
      ? waterPeopleNum * Number(form.waterRate || 100000)
      : pricingMode === "TIERED"
        ? waterTierCalc.total
        : waterDiff * Number(form.waterRate || 0);
  const previewService = Number(form.serviceFee || 0);
  const vehicleCountNum = Math.max(0, Number(form.vehicleCount || 0));
  const previewParking = vehicleCountNum * Number(form.parkingRate || 100000);
  const previewExtra = Math.max(0, Number(form.extraFee || 0));
  const previewTotal =
    (selectedRoom?.price || 0) + previewElec + previewWater + previewService + previewParking + previewExtra;

  // So sánh tháng trước & cảnh báo tiêu thụ bất thường (>40%)
  const prevMonthBill = utilities
    .filter((u) => u.roomId === form.roomId && u.monthKey < form.monthKey)
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey))[0];
  const prevElecDiff = prevMonthBill
    ? Math.max(0, prevMonthBill.newElectric - prevMonthBill.oldElectric)
    : 0;
  const prevWaterDiff = prevMonthBill
    ? Math.max(0, prevMonthBill.newWater - prevMonthBill.oldWater)
    : 0;
  const elecSpikePct =
    prevElecDiff > 0 ? Math.round(((elecDiff - prevElecDiff) / prevElecDiff) * 100) : 0;
  const waterSpikePct =
    prevWaterDiff > 0 ? Math.round(((waterDiff - prevWaterDiff) / prevWaterDiff) * 100) : 0;
  const hasUsageAnomaly = elecSpikePct > 40 || waterSpikePct > 40;

  const bulkRoomsInProp = rooms.filter(
    (r) => !bulkPropertyId || r.propertyId === bulkPropertyId
  );

  async function handleSaveBulk() {
    if (bulkRoomsInProp.length === 0 || savingBulk) return;
    setSavingBulk(true);
    setSaveSuccessMsg("");
    try {
      const rate = propertyRates.find((p) => p.propertyId === bulkPropertyId);
      const items = bulkRoomsInProp.map((r) => {
        const row = bulkRows[r.id];
        const prev = utilities
          .filter((u) => u.roomId === r.id && u.monthKey < form.monthKey)
          .sort((a, b) => b.monthKey.localeCompare(a.monthKey))[0];
        const oldE = row ? Number(row.oldElectric || 0) : prev ? prev.newElectric : 0;
        const newE = row ? Number(row.newElectric || 0) : oldE;
        const oldW = row ? Number(row.oldWater || 0) : prev ? prev.newWater : 0;
        const newW = row ? Number(row.newWater || 0) : oldW;
        const svc = row ? Number(row.serviceFee || 0) : rate?.serviceFee ?? 200000;
        const people = row ? Math.max(1, Number(row.waterPeople || 1)) : 1;
        return {
          roomId: r.id,
          monthKey: form.monthKey,
          oldElectric: oldE,
          newElectric: newE,
          electricRate: rate?.electricRate ?? 4000,
          oldWater: oldW,
          newWater: newW,
          waterBillingType: "PER_PERSON",
          waterPeople: people,
          waterRate: 100000,
          serviceFee: svc,
          roomRent: r.price,
        };
      });

      const res = await fetch("/api/landlord/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "BULK_UTILITY",
          monthKey: form.monthKey,
          pricingMode,
          items,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setSaveSuccessMsg(
          `Đã lưu & tạo hóa đơn hàng loạt cho ${d.count || items.length} phòng tháng ${form.monthKey}!`
        );
        await loadData();
      }
    } finally {
      setSavingBulk(false);
    }
  }

  async function handleDeleteUtility(u: UtilityBill) {
    if (!confirm(`Xóa lịch sử điện nước kỳ ${u.monthKey} của phòng "${u.roomLabel}"?`)) return;
    const res = await fetch("/api/landlord/extras", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "DELETE_UTILITY", id: u.id }),
    });
    if (res.ok) {
      setSaveSuccessMsg(`Đã xóa hóa đơn kỳ ${u.monthKey} — ${u.roomLabel}.`);
      await loadData();
    }
  }

  const filteredByPaymentBills = visibleBills.filter((u) => {
    if (paymentFilter === "PAID") return u.isPaid;
    if (paymentFilter === "UNPAID") return !u.isPaid;
    if (paymentFilter === "OVERDUE") return isBillOverdue(u);
    return true;
  });

  function renderMeterScanSlot(params: {
    slot: MeterSlotKey;
    meterType: "ELECTRIC" | "WATER";
    sideLabel: string;
    readingValue: string;
    imgUrl: string;
    unit: string;
    accent: "indigo" | "cyan";
    onClearImage: () => void;
  }) {
    const st = scanStates[params.slot];
    const borderCls =
      params.accent === "indigo"
        ? "border-indigo-200 bg-white hover:border-indigo-400"
        : "border-cyan-200 bg-white hover:border-cyan-400";

    return (
      <div className={`rounded-2xl border p-3 space-y-2 transition ${borderCls}`}>
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-extrabold text-slate-800">{params.sideLabel}</span>
          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[10px] font-bold">
            {params.readingValue || "0"} {params.unit}
          </span>
        </div>

        {params.imgUrl ? (
          <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex flex-col">
            <div className="h-44 w-full flex items-center justify-center p-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={params.imgUrl}
                alt={params.sideLabel}
                onClick={() => setZoomImageUrl(params.imgUrl)}
                className="max-w-full max-h-full w-auto h-auto object-contain cursor-pointer rounded-lg"
              />
            </div>
            <div className="bg-slate-900 border-t border-slate-800 px-2.5 py-1.5 flex items-center justify-between gap-1 text-[10px] text-white">
              <button
                type="button"
                onClick={() => setZoomImageUrl(params.imgUrl)}
                className="inline-flex items-center gap-1 font-bold text-cyan-300 cursor-pointer"
              >
                <Eye className="w-3 h-3" /> Xem
              </button>
              <button
                type="button"
                onClick={() =>
                  setCropModalTarget({
                    slot: params.slot,
                    meterType: params.meterType,
                    imgUrl: params.imgUrl,
                    label: params.sideLabel,
                  })
                }
                className="inline-flex items-center gap-1 font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <Crop className="w-3 h-3" /> Khoanh số
              </button>
              <label className="inline-flex items-center gap-1 font-bold text-emerald-300 hover:text-emerald-200 cursor-pointer">
                <Camera className="w-3 h-3" /> Chụp lại
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handleMeterImageScan(params.slot, params.meterType, e)}
                  className="hidden"
                />
              </label>
              <label className="inline-flex items-center gap-1 font-bold text-white hover:text-cyan-200 cursor-pointer">
                <Upload className="w-3 h-3" /> Tải ảnh
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleMeterImageScan(params.slot, params.meterType, e)}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={params.onClearImage}
                className="text-rose-300 hover:text-rose-200 font-bold cursor-pointer"
              >
                Xóa
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-indigo-200 bg-indigo-50/30 p-3 flex flex-col items-center justify-center gap-2 min-h-[112px]">
            <div className="text-[11px] font-bold text-indigo-950 text-center">
              AI Scan OCR — Tự điền vào{" "}
              <span className="text-indigo-700 underline">
                {params.slot.startsWith("old") ? "Chỉ số CŨ" : "Chỉ số MỚI"}
              </span>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 w-full">
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-[11px] font-bold shadow-sm cursor-pointer transition">
                <Camera className="w-3.5 h-3.5" /> Chụp ảnh
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={(e) => handleMeterImageScan(params.slot, params.meterType, e)}
                  className="hidden"
                />
              </label>
              <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-indigo-300 text-indigo-800 text-[11px] font-bold shadow-xs cursor-pointer transition">
                <Upload className="w-3.5 h-3.5" /> Tải ảnh
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleMeterImageScan(params.slot, params.meterType, e)}
                  className="hidden"
                />
              </label>
            </div>
            <span className="text-[10px] text-slate-500 text-center">
              Tự động nén ảnh, quét AI &amp; điền số ngay lập tức
            </span>
          </div>
        )}

        {st.scanning && (
          <div className="space-y-1">
            <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 transition-all duration-300"
                style={{ width: `${st.progress}%` }}
              />
            </div>
            <div className="text-[10px] font-semibold text-indigo-700">
              {st.statusText} ({st.progress}%)
            </div>
          </div>
        )}

        {!st.scanning && st.statusText && (
          <div
            className={`text-[10px] font-bold rounded-lg px-2 py-1 border ${
              st.isError
                ? "text-rose-700 bg-rose-50 border-rose-200"
                : "text-emerald-700 bg-emerald-50 border-emerald-200"
            }`}
          >
            {st.isError ? "⚠ " : "✓ "}
            {st.statusText}
            {st.serialNumber ? (
              <span className="ml-1.5 inline-block px-1.5 py-0.5 rounded bg-white/80 border border-slate-200 text-slate-700 font-mono">
                Serial: {st.serialNumber}
              </span>
            ) : null}
          </div>
        )}

        {!st.scanning && st.candidates.length > 1 && (
          <div className="flex flex-wrap items-center gap-1 text-[10px]">
            <span className="text-slate-500">Số khác trên ảnh:</span>
            {st.candidates.map((cand) => (
              <button
                key={cand}
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, [params.slot]: String(cand) }))}
                className="px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 font-mono font-bold cursor-pointer"
              >
                {cand}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6 pb-8">
        {/* Modern Indigo-Cyan Hero Header */}
        <div className="relative overflow-hidden rounded-[28px] border border-indigo-400/30 bg-gradient-to-br from-slate-900 via-indigo-950 to-sky-950 p-6 sm:p-8 text-white shadow-[0_24px_60px_-15px_rgba(30,41,59,0.45)]">
          <div
            className="pointer-events-none absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "radial-gradient(circle at 85% 20%, rgba(56,189,248,0.38), transparent 45%), radial-gradient(circle at 15% 85%, rgba(99,102,241,0.35), transparent 45%), linear-gradient(to right, rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.04) 1px, transparent 1px)",
              backgroundSize: "100% 100%, 100% 100%, 36px 36px, 36px 36px",
            }}
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full bg-cyan-400/15 border border-cyan-400/35 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-cyan-200">
                <Sparkles className="w-3.5 h-3.5" /> OCR Scan Đồng hồ Điện – Nước &amp; Lưu Lịch Sử Phòng
              </div>
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight bg-gradient-to-r from-white via-sky-100 to-cyan-300 bg-clip-text text-transparent">
                Điện – Nước, Quét Đồng Hồ &amp; Hóa Đơn Tháng
              </h1>
              <p className="text-xs sm:text-sm text-slate-300/95 max-w-2xl">
                Quét tự động 2 ảnh đồng hồ (Trái: Chỉ số cũ • Phải: Chỉ số mới) cho cả Điện &amp; Nước, lưu lịch sử riêng từng phòng kèm thông tin Chủ trọ và in Hóa đơn có hình đồng hồ đối chiếu.
              </p>
              <div className="pt-1 flex items-center gap-3 text-xs">
                <span className="rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-emerald-300 font-bold">
                  Tiến độ thu: {collectionRate}%
                </span>
                <div className="w-36 h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-cyan-400 to-emerald-400 transition-all duration-700"
                    style={{ width: `${collectionRate}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 self-start sm:self-center">
              <button
                type="button"
                onClick={() => setShowBankConfig((prev) => !prev)}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-md transition cursor-pointer"
              >
                <Settings2 className="w-4 h-4 text-cyan-300" /> Cài đặt STK VietQR
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-4 py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 backdrop-blur-md transition cursor-pointer"
              >
                <Download className="w-4 h-4" /> Xuất Excel Điện – Nước
              </button>
            </div>
          </div>
        </div>

        {showBankConfig && (
          <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-sm flex flex-wrap items-end gap-3 text-xs">
            <div>
              <label className="block font-bold mb-1">Ngân hàng (VD: MB, VCB, TCB, ACB)</label>
              <input
                value={bankInfo.bankCode}
                onChange={(e) => {
                  const next = { ...bankInfo, bankCode: e.target.value.toUpperCase() };
                  setBankInfo(next);
                  localStorage.setItem("ndahome_landlord_vietqr_bank_v4", JSON.stringify(next));
                }}
                className="border border-slate-300 rounded-lg px-3 py-1.5 w-32 font-bold"
              />
            </div>
            <div>
              <label className="block font-bold mb-1">Số tài khoản nhận tiền phòng</label>
              <input
                value={bankInfo.accountNo}
                onChange={(e) => {
                  const next = { ...bankInfo, accountNo: e.target.value };
                  setBankInfo(next);
                  localStorage.setItem("ndahome_landlord_vietqr_bank_v4", JSON.stringify(next));
                }}
                className="border border-slate-300 rounded-lg px-3 py-1.5 w-44 font-mono"
              />
            </div>
            <div className="flex-1 min-w-[180px]">
              <label className="block font-bold mb-1">Tên chủ tài khoản</label>
              <input
                value={bankInfo.accountName}
                onChange={(e) => {
                  const next = { ...bankInfo, accountName: e.target.value };
                  setBankInfo(next);
                  localStorage.setItem("ndahome_landlord_vietqr_bank_v4", JSON.stringify(next));
                }}
                className="w-full border border-slate-300 rounded-lg px-3 py-1.5"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowBankConfig(false)}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 text-white shadow-sm font-bold cursor-pointer"
            >
              Xong
            </button>
          </div>
        )}

        {saveSuccessMsg && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between gap-3 text-xs text-emerald-800 font-bold shadow-xs">
            <span>✅ {saveSuccessMsg}</span>
          </div>
        )}

        {overdueBills.length > 0 && (
          <div className="rounded-2xl bg-rose-50 border border-rose-300 p-4 flex items-center gap-3 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>
              Cảnh báo nhắc thu: Có <strong>{overdueBills.length} phiếu thu</strong> đã quá ngày hạn thu (mùng{" "}
              <strong>{dueDay}</strong> hàng tháng) chưa thanh toán!
            </span>
          </div>
        )}

        {/* 3 Elevated Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-gradient-to-br from-white to-indigo-50/60 border border-indigo-200/80 p-5 shadow-sm transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Tổng cần thu ({visibleBills.length} phiếu)
              </span>
              <span className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-700 flex items-center justify-center">
                <Receipt className="w-5 h-5" />
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 mt-2 tabular-nums">{formatVND(totalAmount)}</div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-white to-emerald-50/70 border border-emerald-200/80 p-5 shadow-sm transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Đã thu thành công</span>
              <span className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </span>
            </div>
            <div className="text-2xl font-black text-emerald-700 mt-2 tabular-nums">{formatVND(paidAmount)}</div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-white to-sky-50/70 border border-sky-200/80 p-5 shadow-sm transition-all duration-300 ease-out hover:-translate-y-1 hover:shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Còn lại chưa thu</span>
              <span className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-700 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </span>
            </div>
            <div className="text-2xl font-black text-sky-700 mt-2 tabular-nums">{formatVND(unpaidAmount)}</div>
          </div>
        </div>

        {/* Thanh chuyển chế độ Nhập Từng Phòng / Cả Dãy Trọ & Bảng giá Bậc thang */}
        <div className="bg-white rounded-2xl border border-indigo-200 p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setEntryMode("SINGLE")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
                entryMode === "SINGLE"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              1. Nhập từng phòng (Quét OCR)
            </button>
            <button
              type="button"
              onClick={() => setEntryMode("BULK")}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                entryMode === "BULK"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> 2. Nhập nhanh cả dãy trọ
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setPricingMode("FIXED")}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  pricingMode === "FIXED" ? "bg-white text-slate-900 shadow-2xs" : "text-slate-600"
                }`}
              >
                Đơn giá cố định
              </button>
              <button
                type="button"
                onClick={() => setPricingMode("TIERED")}
                className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                  pricingMode === "TIERED" ? "bg-amber-500 text-white shadow-2xs" : "text-slate-600"
                }`}
              >
                Bảng giá bậc thang
              </button>
            </div>
            <Link
              href="/landlord/pricing"
              className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold"
            >
              Cài đặt bảng giá bậc thang →
            </Link>
            <Link
              href="/landlord/utilities/bills"
              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:opacity-95 text-white text-xs font-bold shadow-xs"
            >
              Xem toàn bộ Hóa đơn &amp; Bộ lọc →
            </Link>
          </div>
        </div>

        {/* Split Interactive Console: Left Calculator & Dual Meter OCR + Right Live Invoice Preview */}
        {entryMode === "SINGLE" ? (
        <form onSubmit={handleSaveUtility} className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-500 text-white flex items-center justify-center shadow-xs">
                  <Calculator className="w-4 h-4" />
                </span>
                <span>Nhập &amp; Quét OCR Đồng Hồ Điện – Nước</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !(showElecScanBoxes && showWaterScanBoxes);
                  setShowElecScanBoxes(next);
                  setShowWaterScanBoxes(next);
                }}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer hover:brightness-110 transition"
              >
                <ScanLine className="w-3.5 h-3.5" />
                {showElecScanBoxes && showWaterScanBoxes ? "Đang bật chế độ Scan 2 đồng hồ" : "Bật Scan ảnh đồng hồ Điện & Nước"}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-800 mb-1.5">1. Chọn Quận</label>
                <select
                  value={selectedDistrict}
                  onChange={(e) => {
                    setSelectedDistrict(e.target.value);
                    setSelectedPropertyId("ALL");
                    setForm((prev) => ({ ...prev, roomId: "" }));
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">Tất cả Quận ({districts.length})</option>
                  {districts.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1.5">2. Chọn Khu nhà / Địa điểm</label>
                <select
                  value={selectedPropertyId}
                  onChange={(e) => {
                    setSelectedPropertyId(e.target.value);
                    setForm((prev) => ({ ...prev, roomId: "" }));
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="ALL">
                    {selectedDistrict === "ALL"
                      ? `Tất cả khu nhà (${propertiesInDistrict.length})`
                      : `Tất cả khu tại ${selectedDistrict} (${propertiesInDistrict.length})`}
                  </option>
                  {propertiesInDistrict.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.district})
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-800 mb-1.5">
                  3. Chọn Phòng cần tính tiền ({selectableRooms.length} phòng) *
                </label>
                <select
                  required
                  value={form.roomId}
                  onChange={(e) => applyRoomSelection(e.target.value)}
                  className="w-full border border-indigo-300 rounded-xl px-3.5 py-2.5 bg-indigo-50/30 font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">-- Chọn phòng để hiện thông tin Chủ trọ &amp; chốt chỉ số --</option>
                  {selectableRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.propertyName} — Phòng {r.roomNumber} ({r.district} • Giá phòng: {formatVND(r.price)})
                    </option>
                  ))}
                </select>
              </div>

              {/* Thẻ Thông tin Phòng & Chủ trọ tự động hiện ra khi chọn phòng */}
              {selectedRoom && (
                <div className="sm:col-span-2 rounded-2xl border border-indigo-200 bg-gradient-to-r from-slate-50 via-indigo-50/50 to-cyan-50/50 p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" /> Thông tin Phòng trọ
                    </div>
                    <div className="font-extrabold text-sm text-slate-900">
                      {selectedRoom.propertyName} — Phòng {selectedRoom.roomNumber}
                    </div>
                    <div className="text-[11px] text-slate-600 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-indigo-500 shrink-0" />
                      <span>
                        {[selectedRoom.address, selectedRoom.district].filter(Boolean).join(", ")}
                        {selectedRoom.floor ? ` • Tầng ${selectedRoom.floor}` : ""}
                        {selectedRoom.area ? ` • ${selectedRoom.area}m²` : ""}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-700">
                      Tiền phòng cố định: <strong className="text-indigo-700">{formatVND(selectedRoom.price)}/tháng</strong>
                    </div>
                  </div>

                  <div className="space-y-1 md:border-l md:border-indigo-200/70 md:pl-4">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-cyan-800 flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5" /> Thông tin Chủ trọ &amp; Khách thuê
                    </div>
                    <div className="text-xs text-slate-900">
                      Chủ trọ: <strong>{selectedRoom.landlordName || "Chủ nhà NDAHOME"}</strong>
                      {selectedRoom.landlordPhone && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 text-indigo-700 font-semibold">
                          <Phone className="w-3 h-3" /> {selectedRoom.landlordPhone}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-700">
                      Khách đang ở:{" "}
                      {selectedRoomTenant ? (
                        <strong>
                          {selectedRoomTenant.fullName} ({selectedRoomTenant.phone})
                        </strong>
                      ) : (
                        <span className="text-slate-500">Chưa có hợp đồng đang thuê</span>
                      )}
                    </div>
                    <div className="text-[11px] text-emerald-700 font-semibold">
                      Đã lưu {roomHistoryList.length} kỳ lịch sử điện nước của phòng này
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-800 mb-1.5">Tháng chốt *</label>
                <input
                  type="month"
                  required
                  value={form.monthKey}
                  onChange={(e) => {
                    const mk = e.target.value;
                    if (form.roomId) {
                      applyRoomSelection(form.roomId, mk);
                    } else {
                      setForm({ ...form, monthKey: mk });
                    }
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-800 mb-1.5">Phí DV / Rác / Wifi (VNĐ)</label>
                <input
                  type="number"
                  min={0}
                  value={form.serviceFee}
                  onChange={(e) => setForm({ ...form, serviceFee: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 font-semibold"
                />
              </div>

              {/* KHỐI ĐIỆN: Scan 2 ô Trái (Số cũ) - Phải (Số mới) + Tự điền */}
              <div className="sm:col-span-2 p-4 rounded-2xl bg-gradient-to-br from-indigo-50/70 via-white to-blue-50/50 border border-indigo-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-sm text-indigo-950 flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-indigo-600" /> Chỉ số Điện (kWh) — Tiêu thụ: {elecDiff} kWh ({formatVND(previewElec)})
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowElecScanBoxes((v) => !v)}
                    className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ScanLine className="w-3.5 h-3.5" />
                    {showElecScanBoxes ? "Ẩn khung ảnh đồng hồ Điện" : "Scan đồng hồ Điện (2 ô Cũ – Mới)"}
                  </button>
                </div>

                {showElecScanBoxes && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {renderMeterScanSlot({
                      slot: "oldElectric",
                      meterType: "ELECTRIC",
                      sideLabel: "Ô Trái: Đồng hồ Điện — CHỈ SỐ CŨ",
                      readingValue: form.oldElectric,
                      imgUrl: form.oldElectricImg,
                      unit: "kWh",
                      accent: "indigo",
                      onClearImage: () => setForm((f) => ({ ...f, oldElectricImg: "" })),
                    })}
                    {renderMeterScanSlot({
                      slot: "newElectric",
                      meterType: "ELECTRIC",
                      sideLabel: "Ô Phải: Đồng hồ Điện — CHỈ SỐ MỚI",
                      readingValue: form.newElectric,
                      imgUrl: form.newElectricImg,
                      unit: "kWh",
                      accent: "indigo",
                      onClearImage: () => setForm((f) => ({ ...f, newElectricImg: "" })),
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-600">Chỉ số Điện CŨ (kWh)</span>
                    <input
                      type="number"
                      min={0}
                      value={form.oldElectric}
                      onChange={(e) => setForm({ ...form, oldElectric: e.target.value })}
                      className={`w-full mt-1 border rounded-xl px-3 py-2 font-mono font-bold transition-all duration-300 ${
                        highlightedSlot === "oldElectric"
                          ? "border-emerald-500 bg-emerald-50 ring-4 ring-emerald-400/60"
                          : "border-indigo-200 bg-white"
                      }`}
                    />
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-600">Chỉ số Điện MỚI (kWh)</span>
                    <input
                      type="number"
                      min={0}
                      value={form.newElectric}
                      onChange={(e) => setForm({ ...form, newElectric: e.target.value })}
                      className={`w-full mt-1 border rounded-xl px-3 py-2 font-mono font-black text-indigo-700 transition-all duration-300 ${
                        highlightedSlot === "newElectric"
                          ? "border-emerald-500 bg-emerald-50 ring-4 ring-emerald-400/60"
                          : "border-indigo-400 bg-white"
                      }`}
                    />
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-600">Đơn giá Điện (đ/kWh)</span>
                    <input
                      type="number"
                      min={0}
                      value={form.electricRate}
                      onChange={(e) => setForm({ ...form, electricRate: e.target.value })}
                      className="w-full mt-1 border border-indigo-200 rounded-xl px-3 py-2 bg-white font-semibold"
                    />
                  </div>
                </div>
                {form.newElectric !== "" && Number(form.newElectric) < Number(form.oldElectric || 0) && (
                  <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                    Chỉ số mới đang nhỏ hơn chỉ số cũ, vui lòng kiểm tra lại ảnh
                  </div>
                )}
              </div>

              {/* KHỐI NƯỚC: Mặc định khoán 100.000đ/người hoặc chuyển sang đồng hồ (m³) */}
              <div className="sm:col-span-2 p-4 rounded-2xl bg-gradient-to-br from-cyan-50/70 via-white to-sky-50/60 border border-cyan-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-sm text-sky-950 flex items-center gap-1.5">
                    <Droplets className="w-4 h-4 text-cyan-600" />
                    {form.waterBillingType === "PER_PERSON"
                      ? `Tiền Nước khoán theo người — ${waterPeopleNum} người (${formatVND(previewWater)})`
                      : `Chỉ số Nước (m³) — Tiêu thụ: ${waterDiff} m³ (${formatVND(previewWater)})`}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          waterBillingType: "PER_PERSON",
                          waterRate: f.waterBillingType === "BY_METER" ? "100000" : f.waterRate,
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        form.waterBillingType === "PER_PERSON"
                          ? "bg-cyan-600 text-white"
                          : "bg-white border border-cyan-200 text-cyan-800"
                      }`}
                    >
                      Theo người (100k/người)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          waterBillingType: "BY_METER",
                          waterRate: f.waterBillingType === "PER_PERSON" ? "20000" : f.waterRate,
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        form.waterBillingType === "BY_METER"
                          ? "bg-cyan-600 text-white"
                          : "bg-white border border-cyan-200 text-cyan-800"
                      }`}
                    >
                      Theo đồng hồ (m³)
                    </button>
                    {form.waterBillingType === "BY_METER" && (
                      <button
                        type="button"
                        onClick={() => setShowWaterScanBoxes((v) => !v)}
                        className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ScanLine className="w-3.5 h-3.5" />
                        {showWaterScanBoxes ? "Ẩn ảnh Nước" : "Scan đồng hồ Nước"}
                      </button>
                    )}
                  </div>
                </div>

                {form.waterBillingType === "PER_PERSON" ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <span className="text-[11px] font-semibold text-slate-600">Số người ở trong phòng</span>
                      <input
                        type="number"
                        min={1}
                        value={form.waterPeople}
                        onChange={(e) => setForm({ ...form, waterPeople: e.target.value })}
                        className="w-full mt-1 border border-cyan-400 rounded-xl px-3 py-2 bg-white font-mono font-black text-cyan-700"
                      />
                    </div>
                    <div>
                      <span className="text-[11px] font-semibold text-slate-600">Đơn giá Nước mặc định (đ/người)</span>
                      <input
                        type="number"
                        min={0}
                        value={form.waterRate}
                        onChange={(e) => setForm({ ...form, waterRate: e.target.value })}
                        className="w-full mt-1 border border-cyan-200 rounded-xl px-3 py-2 bg-white font-semibold"
                      />
                    </div>
                  </div>
                ) : (
                  <>
                    {showWaterScanBoxes && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {renderMeterScanSlot({
                          slot: "oldWater",
                          meterType: "WATER",
                          sideLabel: "Ô Trái: Đồng hồ Nước — CHỈ SỐ CŨ",
                          readingValue: form.oldWater,
                          imgUrl: form.oldWaterImg,
                          unit: "m³",
                          accent: "cyan",
                          onClearImage: () => setForm((f) => ({ ...f, oldWaterImg: "" })),
                        })}
                        {renderMeterScanSlot({
                          slot: "newWater",
                          meterType: "WATER",
                          sideLabel: "Ô Phải: Đồng hồ Nước — CHỈ SỐ MỚI",
                          readingValue: form.newWater,
                          imgUrl: form.newWaterImg,
                          unit: "m³",
                          accent: "cyan",
                          onClearImage: () => setForm((f) => ({ ...f, newWaterImg: "" })),
                        })}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <span className="text-[11px] font-semibold text-slate-600">Chỉ số Nước CŨ (m³)</span>
                        <input
                          type="number"
                          min={0}
                          value={form.oldWater}
                          onChange={(e) => setForm({ ...form, oldWater: e.target.value })}
                          className={`w-full mt-1 border rounded-xl px-3 py-2 font-mono font-bold transition-all duration-300 ${
                            highlightedSlot === "oldWater"
                              ? "border-emerald-500 bg-emerald-50 ring-4 ring-emerald-400/60"
                              : "border-cyan-200 bg-white"
                          }`}
                        />
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold text-slate-600">Chỉ số Nước MỚI (m³)</span>
                        <input
                          type="number"
                          min={0}
                          value={form.newWater}
                          onChange={(e) => setForm({ ...form, newWater: e.target.value })}
                          className={`w-full mt-1 border rounded-xl px-3 py-2 font-mono font-black text-cyan-700 transition-all duration-300 ${
                            highlightedSlot === "newWater"
                              ? "border-emerald-500 bg-emerald-50 ring-4 ring-emerald-400/60"
                              : "border-cyan-400 bg-white"
                          }`}
                        />
                      </div>
                      <div>
                        <span className="text-[11px] font-semibold text-slate-600">Đơn giá Nước (đ/m³)</span>
                        <input
                          type="number"
                          min={0}
                          value={form.waterRate}
                          onChange={(e) => setForm({ ...form, waterRate: e.target.value })}
                          className="w-full mt-1 border border-cyan-200 rounded-xl px-3 py-2 bg-white font-semibold"
                        />
                      </div>
                    </div>
                    {form.newWater !== "" && Number(form.newWater) < Number(form.oldWater || 0) && (
                      <div className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                        Chỉ số mới đang nhỏ hơn chỉ số cũ, vui lòng kiểm tra lại ảnh
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* KHỐI TIỀN GIỮ XE (tự cập nhật theo số xe của phòng × 100k) */}
              <div className="sm:col-span-2 p-4 rounded-2xl bg-gradient-to-br from-emerald-50/70 via-white to-teal-50/60 border border-emerald-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-sm text-emerald-950">
                    🚗 Tiền giữ xe — {vehicleCountNum} xe × {formatVND(Number(form.parkingRate || 100000))} ={" "}
                    <span className="text-emerald-700">{formatVND(previewParking)}</span>
                  </div>
                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2.5 py-0.5 rounded-full">
                    Tự động cập nhật theo biển số xe của phòng
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-600">Số lượng xe của phòng (chiếc)</span>
                    <input
                      type="number"
                      min={0}
                      value={form.vehicleCount}
                      onChange={(e) => setForm({ ...form, vehicleCount: e.target.value })}
                      className="w-full mt-1 border border-emerald-300 rounded-xl px-3 py-2 bg-white font-mono font-black text-emerald-700"
                    />
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-600">Đơn giá giữ xe (đ/chiếc)</span>
                    <input
                      type="number"
                      min={0}
                      value={form.parkingRate}
                      onChange={(e) => setForm({ ...form, parkingRate: e.target.value })}
                      className="w-full mt-1 border border-emerald-200 rounded-xl px-3 py-2 bg-white font-semibold"
                    />
                  </div>
                </div>
              </div>

              {/* KHỐI CHI PHÍ PHÁT SINH & GHI CHÚ (Chỉ Admin/Chủ trọ nhập — Khách chỉ xem) */}
              <div className="sm:col-span-2 p-4 rounded-2xl bg-gradient-to-br from-rose-50/60 via-white to-amber-50/60 border border-rose-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-extrabold text-sm text-rose-950">
                    🧾 Chi phí phát sinh &amp; Ghi chú hóa đơn
                  </div>
                  <span className="text-[11px] font-bold text-rose-700 bg-rose-100 px-2.5 py-0.5 rounded-full">
                    Chỉ Admin/Chủ trọ nhập • Khách chỉ xem
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Chi phí phát sinh (VNĐ)</label>
                    <input
                      type="number"
                      min={0}
                      value={form.extraFee}
                      onChange={(e) => setForm({ ...form, extraFee: e.target.value })}
                      placeholder="0"
                      className="w-full border border-rose-300 rounded-xl px-3 py-2 bg-white font-mono font-bold text-rose-700"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Ghi chú chi phí / hóa đơn (Khách thuê chỉ được xem)
                    </label>
                    <input
                      value={form.note}
                      onChange={(e) => setForm({ ...form, note: e.target.value })}
                      placeholder="VD: Sửa vòi nước, thay bóng đèn, thanh toán trước mùng 5..."
                      className="w-full border border-slate-300 rounded-xl px-3.5 py-2 bg-white"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Live Indigo-Slate Invoice Card */}
          <div className="rounded-3xl border border-indigo-400/30 bg-gradient-to-br from-slate-900 via-indigo-950 to-sky-950 text-white p-6 shadow-xl flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-start justify-between border-b border-white/10 pb-3 gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-300">
                    Hóa đơn Điện – Nước tạm tính
                  </div>
                  <div className="text-base font-extrabold mt-0.5">
                    {selectedRoom ? `${selectedRoom.propertyName} — ${selectedRoom.roomNumber}` : "Chưa chọn phòng"}
                  </div>
                  {selectedRoom && (
                    <div className="text-[11px] text-slate-300 mt-0.5">
                      Chủ trọ: <strong className="text-cyan-200">{selectedRoom.landlordName || "NDAHOME"}</strong>
                      {selectedRoom.landlordPhone ? ` • ${selectedRoom.landlordPhone}` : ""}
                    </div>
                  )}
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-white/10 font-mono text-xs text-cyan-200 shrink-0">
                  {form.monthKey}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between items-center text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Home className="w-3.5 h-3.5 text-cyan-300" /> Tiền thuê phòng
                  </span>
                  <span className="font-bold text-white tabular-nums">{formatVND(selectedRoom?.price || 0)}</span>
                </div>
                <div className="flex justify-between items-center text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-amber-300" /> Điện ({form.oldElectric} → {form.newElectric}: {elecDiff} kWh)
                  </span>
                  <span className="font-bold text-amber-300 tabular-nums">{formatVND(previewElec)}</span>
                </div>
                <div className="flex justify-between items-center text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <Droplets className="w-3.5 h-3.5 text-sky-300" />{" "}
                    {form.waterBillingType === "PER_PERSON"
                      ? `Nước (${waterPeopleNum} người × ${formatVND(Number(form.waterRate || 100000))})`
                      : `Nước (${form.oldWater} → ${form.newWater}: ${waterDiff} m³)`}
                  </span>
                  <span className="font-bold text-sky-300 tabular-nums">{formatVND(previewWater)}</span>
                </div>
                <div className="flex justify-between items-center text-slate-300">
                  <span>Phí DV / Rác / Wifi</span>
                  <span className="font-bold text-white tabular-nums">{formatVND(previewService)}</span>
                </div>
                <div className="flex justify-between items-center text-slate-300">
                  <span>Tiền giữ xe ({vehicleCountNum} xe × {formatVND(Number(form.parkingRate || 100000))})</span>
                  <span className="font-bold text-emerald-300 tabular-nums">{formatVND(previewParking)}</span>
                </div>
                {previewExtra > 0 && (
                  <div className="flex justify-between items-center text-slate-300">
                    <span>Chi phí phát sinh</span>
                    <span className="font-bold text-rose-300 tabular-nums">{formatVND(previewExtra)}</span>
                  </div>
                )}
              </div>

              {prevMonthBill && (
                <div
                  className={`rounded-xl p-2.5 text-[11px] border ${
                    hasUsageAnomaly
                      ? "bg-rose-500/20 border-rose-400/50 text-rose-200"
                      : "bg-white/10 border-white/15 text-sky-100"
                  }`}
                >
                  <div className="font-bold">
                    {hasUsageAnomaly ? "⚠️ Cảnh báo tiêu thụ tăng đột biến!" : `So với tháng ${prevMonthBill.monthKey}:`}
                  </div>
                  <div>
                    • Điện: {elecDiff - prevElecDiff >= 0 ? `+${elecDiff - prevElecDiff}` : elecDiff - prevElecDiff} kWh (
                    {elecSpikePct >= 0 ? `+${elecSpikePct}` : elecSpikePct}%)
                  </div>
                  <div>
                    • Nước: {waterDiff - prevWaterDiff >= 0 ? `+${waterDiff - prevWaterDiff}` : waterDiff - prevWaterDiff} m³ (
                    {waterSpikePct >= 0 ? `+${waterSpikePct}` : waterSpikePct}%)
                  </div>
                </div>
              )}

              {/* Preview thu nhỏ ảnh đồng hồ sẽ in vào Hóa đơn */}
              {(form.oldElectricImg || form.newElectricImg || form.oldWaterImg || form.newWaterImg) && (
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-200">
                    Ảnh đồng hồ đính kèm Hóa đơn
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { lbl: `Điện cũ (${form.oldElectric})`, url: form.oldElectricImg },
                      { lbl: `Điện mới (${form.newElectric})`, url: form.newElectricImg },
                      { lbl: `Nước cũ (${form.oldWater})`, url: form.oldWaterImg },
                      { lbl: `Nước mới (${form.newWater})`, url: form.newWaterImg },
                    ]
                      .filter((x) => Boolean(x.url))
                      .map((item) => (
                        <div
                          key={item.lbl}
                          onClick={() => setZoomImageUrl(item.url)}
                          className="rounded-xl bg-white/10 border border-white/15 p-1.5 cursor-pointer hover:bg-white/15"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={item.url} alt={item.lbl} className="w-full h-24 object-contain bg-slate-900/80 rounded-lg" />
                          <div className="text-[10px] text-center text-cyan-100 font-semibold mt-1 truncate">
                            {item.lbl}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 border-t border-white/15 pt-4">
              <div className="flex items-end justify-between">
                <span className="text-xs text-slate-300">Tổng thanh toán</span>
                <span className="text-2xl font-black text-cyan-300 tabular-nums">{formatVND(previewTotal)}</span>
              </div>

              {selectedRoom && (
                <button
                  type="button"
                  onClick={() =>
                    setPreviewBill({
                      monthKey: form.monthKey,
                      roomLabel: `${selectedRoom.propertyName} — ${selectedRoom.roomNumber}`,
                      propertyName: selectedRoom.propertyName,
                      roomNumber: selectedRoom.roomNumber,
                      district: selectedRoom.district,
                      address: selectedRoom.address,
                      floor: selectedRoom.floor,
                      area: selectedRoom.area,
                      landlordName: selectedRoom.landlordName,
                      landlordPhone: selectedRoom.landlordPhone,
                      tenantName: selectedRoomTenant?.fullName,
                      tenantPhone: selectedRoomTenant?.phone,
                      roomRent: selectedRoom.price,
                      oldElectric: Number(form.oldElectric || 0),
                      newElectric: Number(form.newElectric || 0),
                      electricRate: Number(form.electricRate || 0),
                      oldElectricImg: form.oldElectricImg || null,
                      newElectricImg: form.newElectricImg || null,
                      oldWater: Number(form.oldWater || 0),
                      newWater: Number(form.newWater || 0),
                      waterRate: Number(form.waterRate || 0),
                      waterBillingType: form.waterBillingType,
                      waterPeople: waterPeopleNum,
                      oldWaterImg: form.oldWaterImg || null,
                      newWaterImg: form.newWaterImg || null,
                      serviceFee: previewService,
                      vehicleCount: vehicleCountNum,
                      parkingFee: previewParking,
                      extraFee: previewExtra,
                      pricingMode,
                      elecCost: previewElec,
                      waterCost: previewWater,
                      totalAmount: previewTotal,
                      isPaid: false,
                      note: form.note,
                      bankCode: bankInfo.bankCode,
                      accountNo: bankInfo.accountNo,
                      accountName: bankInfo.accountName,
                    })
                  }
                  className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-cyan-400/40 text-cyan-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" /> Xem trước Hóa đơn Điện Nước (kèm ảnh đồng hồ)
                </button>
              )}

              <button
                type="submit"
                disabled={savingBill || !form.roomId}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-500 to-indigo-600 text-white text-xs font-black shadow-[0_0_25px_rgba(56,189,248,0.35)] hover:brightness-110 transition cursor-pointer disabled:opacity-50"
              >
                {savingBill ? "Đang lưu hóa đơn & lịch sử..." : "Lưu Hóa Đơn & Lịch Sử Tháng"}
              </button>
            </div>
          </div>
        </form>
        ) : (
          <div className="bg-white rounded-3xl border border-indigo-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Nhập nhanh chỉ số Điện – Nước cho cả dãy trọ
                </h2>
                <p className="text-xs text-slate-500">
                  Chọn Khu nhà &amp; Tháng, nhập liên tiếp chỉ số mới của từng phòng rồi bấm Lưu hàng loạt.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={bulkPropertyId}
                  onChange={(e) => setBulkPropertyId(e.target.value)}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                >
                  {propertiesInDistrict.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.district})
                    </option>
                  ))}
                </select>
                <input
                  type="month"
                  value={form.monthKey}
                  onChange={(e) => setForm((f) => ({ ...f, monthKey: e.target.value }))}
                  className="border border-slate-300 rounded-xl px-3 py-2 text-xs bg-white font-semibold"
                />
                <button
                  type="button"
                  onClick={handleSaveBulk}
                  disabled={savingBulk || bulkRoomsInProp.length === 0}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingBulk ? "Đang lưu..." : `Lưu & Tạo hóa đơn (${bulkRoomsInProp.length} phòng)`}
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Phòng</th>
                    <th className="px-3 py-2.5 text-right">Tiền phòng</th>
                    <th className="px-3 py-2.5 text-center">Điện Cũ → Mới</th>
                    <th className="px-3 py-2.5 text-center">Nước (Số người × 100k)</th>
                    <th className="px-3 py-2.5 text-center">Phí DV</th>
                    <th className="px-3 py-2.5 text-right">Tạm tính</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bulkRoomsInProp.map((r) => {
                    const prev = utilities
                      .filter((u) => u.roomId === r.id && u.monthKey < form.monthKey)
                      .sort((a, b) => b.monthKey.localeCompare(a.monthKey))[0];
                    const rate = propertyRates.find((p) => p.propertyId === r.propertyId);
                    const row = bulkRows[r.id] || {
                      oldElectric: String(prev ? prev.newElectric : 0),
                      newElectric: String(prev ? prev.newElectric : 0),
                      oldWater: String(prev ? prev.newWater : 0),
                      newWater: String(prev ? prev.newWater : 0),
                      waterPeople: "1",
                      serviceFee: String(rate?.serviceFee ?? 200000),
                    };
                    const eDiff = Math.max(0, Number(row.newElectric || 0) - Number(row.oldElectric || 0));
                    const people = Math.max(1, Number(row.waterPeople || 1));
                    const eCost =
                      pricingMode === "TIERED"
                        ? calculateTieredCost(eDiff, tieredPricing.electricTiers, "kWh").total
                        : eDiff * (rate?.electricRate ?? 4000);
                    const wCost = people * 100000;
                    const rowTotal = r.price + eCost + wCost + Number(row.serviceFee || 0);

                    return (
                      <tr key={r.id} className="hover:bg-slate-50">
                        <td className="px-3 py-2.5 font-bold text-slate-900">
                          {r.roomNumber}
                          <div className="text-[10px] font-normal text-slate-500">
                            {r.contracts?.[0]?.customer?.fullName || "Chưa có khách"}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold">{formatVND(r.price)}</td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-center gap-1">
                            <input
                              type="number"
                              min={0}
                              value={row.oldElectric}
                              onChange={(e) =>
                                setBulkRows((prevMap) => ({
                                  ...prevMap,
                                  [r.id]: { ...row, oldElectric: e.target.value },
                                }))
                              }
                              className="w-16 px-2 py-1 border border-slate-300 rounded-lg text-center"
                            />
                            <span>→</span>
                            <input
                              type="number"
                              min={0}
                              value={row.newElectric}
                              onChange={(e) =>
                                setBulkRows((prevMap) => ({
                                  ...prevMap,
                                  [r.id]: { ...row, newElectric: e.target.value },
                                }))
                              }
                              className="w-16 px-2 py-1 border border-amber-400 rounded-lg text-center font-bold bg-amber-50/40"
                            />
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-center gap-1">
                            <input
                              type="number"
                              min={1}
                              value={row.waterPeople ?? "1"}
                              onChange={(e) =>
                                setBulkRows((prevMap) => ({
                                  ...prevMap,
                                  [r.id]: { ...row, waterPeople: e.target.value },
                                }))
                              }
                              className="w-14 px-2 py-1 border border-sky-400 rounded-lg text-center font-bold bg-sky-50/40"
                            />
                            <span className="text-[11px] text-slate-600">người ({formatVND(wCost)})</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <input
                            type="number"
                            min={0}
                            value={row.serviceFee}
                            onChange={(e) =>
                              setBulkRows((prevMap) => ({
                                ...prevMap,
                                [r.id]: { ...row, serviceFee: e.target.value },
                              }))
                            }
                            className="w-24 px-2 py-1 border border-slate-300 rounded-lg text-right"
                          />
                        </td>
                        <td className="px-3 py-2.5 text-right font-extrabold text-indigo-700">
                          {formatVND(rowTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* KHUNG LỊCH SỬ TIỀN ĐIỆN – NƯỚC CỦA TỪNG PHÒNG + THÔNG TIN PHÒNG & CHỦ TRỌ */}
        <div id="room-utility-history" className="bg-white rounded-3xl border border-indigo-200/90 shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 px-6 py-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-9 h-9 rounded-xl bg-cyan-400/20 border border-cyan-400/40 text-cyan-300 flex items-center justify-center">
                <History className="w-4 h-4" />
              </span>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold">
                  Lịch sử Tiền Điện – Nước của Phòng đang chọn ghi
                </h2>
                <p className="text-[11px] text-slate-300">
                  Chỉ hiển thị lịch sử chốt điện nước, ảnh đồng hồ Cũ/Mới và xuất hóa đơn của đúng phòng bạn đang chọn ở trên
                </p>
              </div>
            </div>

            {historyRoom ? (
              <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-cyan-400/40 text-xs font-bold text-cyan-200">
                Đang xem: {historyRoom.propertyName} — Phòng {historyRoom.roomNumber}
              </div>
            ) : (
              <div className="px-3.5 py-2 rounded-xl bg-white/10 border border-white/20 text-xs font-medium text-slate-300">
                Chưa chọn phòng ở biểu mẫu trên
              </div>
            )}
          </div>

          <div className="p-5 space-y-4">
            {historyRoom ? (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
                  <div className="lg:col-span-2 rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="font-extrabold text-sm text-slate-900">
                        {historyRoom.propertyName} — Phòng {historyRoom.roomNumber}
                      </div>
                      <div className="text-slate-600">
                        Địa chỉ: <strong>{[historyRoom.address, historyRoom.district].filter(Boolean).join(", ")}</strong>
                        {historyRoom.floor ? ` • Tầng ${historyRoom.floor}` : ""}
                        {historyRoom.area ? ` • ${historyRoom.area}m²` : ""}
                      </div>
                      <div className="text-slate-700">
                        Chủ trọ: <strong className="text-indigo-700">{historyRoom.landlordName || "NDAHOME"}</strong>
                        {historyRoom.landlordPhone ? ` (${historyRoom.landlordPhone})` : ""}
                        {historyRoom.contracts?.[0]?.customer && (
                          <span>
                            {" "}
                            • Khách thuê: <strong>{historyRoom.contracts[0].customer.fullName}</strong>
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[11px] text-slate-500">Giá thuê phòng</div>
                      <div className="text-base font-black text-indigo-700">{formatVND(historyRoom.price)}/tháng</div>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-gradient-to-br from-indigo-50 to-cyan-50/70 border border-indigo-200 p-4 grid grid-cols-2 gap-2">
                    <div>
                      <div className="text-[11px] text-slate-500">Tổng điện đã dùng</div>
                      <div className="text-sm font-black text-indigo-800">{roomTotalKwh} kWh</div>
                      <div className="text-[11px] font-bold text-indigo-600">{formatVND(roomTotalElectricMoney)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Tổng nước &amp; Số kỳ</div>
                      <div className="text-sm font-black text-cyan-800">{roomTotalWaterM3} m³</div>
                      <div className="text-[11px] font-bold text-slate-600">{roomHistoryList.length} kỳ hóa đơn</div>
                    </div>
                  </div>
                </div>

                {roomHistoryList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 rounded-2xl border border-dashed border-slate-200">
                    Phòng này chưa có lịch sử chốt Điện – Nước nào. Hãy chọn phòng ở biểu mẫu bên trên để lưu kỳ đầu tiên.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {roomHistoryList.map((item) => {
                      const kwh = Math.max(0, item.newElectric - item.oldElectric);
                      const elecMoney = kwh * item.electricRate;
                      const m3 = Math.max(0, item.newWater - item.oldWater);
                      const waterMoney = m3 * item.waterRate;
                      return (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 shadow-2xs hover:border-indigo-300 transition"
                        >
                          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                            <div>
                              <span className="px-2.5 py-0.5 rounded-lg bg-indigo-600 text-white font-mono text-xs font-extrabold">
                                Kỳ {item.monthKey}
                              </span>
                              <span
                                className={`ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  item.isPaid
                                    ? "bg-emerald-100 text-emerald-700"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {item.isPaid ? "Đã thanh toán" : "Chờ thanh toán"}
                              </span>
                            </div>
                            <div className="text-sm font-black text-emerald-700 tabular-nums">
                              {formatVND(item.totalAmount)}
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="p-2.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
                              <div className="font-bold text-indigo-900 flex items-center gap-1">
                                <Zap className="w-3.5 h-3.5 text-indigo-600" /> Tiền điện: {formatVND(elecMoney)}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5 font-mono">
                                Cũ {item.oldElectric} → Mới {item.newElectric} ({kwh} kWh)
                              </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-cyan-50/60 border border-cyan-100">
                              <div className="font-bold text-sky-900 flex items-center gap-1">
                                <Droplets className="w-3.5 h-3.5 text-cyan-600" /> Tiền nước: {formatVND(waterMoney)}
                              </div>
                              <div className="text-[11px] text-slate-600 mt-0.5 font-mono">
                                Cũ {item.oldWater} → Mới {item.newWater} ({m3} m³)
                              </div>
                            </div>
                          </div>

                          {/* Hình chụp 2 đồng hồ Cũ - Mới */}
                          {(item.oldElectricImg || item.newElectricImg || item.oldWaterImg || item.newWaterImg) && (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                              {[
                                { label: `Điện cũ (${item.oldElectric})`, url: item.oldElectricImg },
                                { label: `Điện mới (${item.newElectric})`, url: item.newElectricImg },
                                { label: `Nước cũ (${item.oldWater})`, url: item.oldWaterImg },
                                { label: `Nước mới (${item.newWater})`, url: item.newWaterImg },
                              ]
                                .filter((p) => Boolean(p.url))
                                .map((photo) => (
                                  <div
                                    key={photo.label}
                                    onClick={() => setZoomImageUrl(photo.url || null)}
                                    className="rounded-xl border border-slate-200 p-1 bg-slate-50 cursor-pointer hover:border-indigo-400"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={photo.url || ""}
                                      alt={photo.label}
                                      className="w-full h-24 object-contain bg-slate-900/5 rounded-lg"
                                    />
                                    <div className="text-[10px] text-center font-semibold text-slate-700 mt-1 truncate">
                                      {photo.label}
                                    </div>
                                  </div>
                                ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-end gap-2 pt-1 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => {
                                setEntryMode("SINGLE");
                                applyRoomSelection(item.roomId, item.monthKey);
                                window.scrollTo({ top: 260, behavior: "smooth" });
                              }}
                              className="px-2.5 py-1.5 rounded-xl border border-slate-300 hover:bg-slate-50 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" /> Chỉnh sửa
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteUtility(item)}
                              className="px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[11px] font-bold text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" /> Xóa
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewBill(enrichBillWithRoomInfo(item))}
                              className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs cursor-pointer"
                            >
                              <Printer className="w-3 h-3" /> Xem Hóa đơn &amp; Ảnh đồng hồ
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div className="p-8 text-center text-xs text-slate-500">
                Hãy chọn một phòng để xem thông tin Chủ trọ và lịch sử Điện – Nước chi tiết.
              </div>
            )}
          </div>
        </div>

        {/* Link Banner to Dedicated All-Bills Page */}
        <div className="bg-gradient-to-r from-indigo-50 via-sky-50 to-emerald-50 rounded-3xl border border-indigo-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-extrabold text-slate-900">
              Tra cứu toàn bộ Hóa đơn Điện – Nước toàn hệ thống ({utilities.length} hóa đơn)
            </div>
            <div className="text-xs text-slate-600">
              Tìm kiếm theo tên phòng, tên khách thuê, tháng, quận, trạng thái thanh toán và xuất Excel / PDF hàng loạt.
            </div>
          </div>
          <Link
            href="/landlord/utilities/bills"
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:opacity-95 text-white text-xs font-extrabold shadow-md shadow-indigo-500/20 inline-flex items-center gap-1.5"
          >
            <Receipt className="w-4 h-4" /> Mở trang Toàn bộ Hóa đơn Điện – Nước →
          </Link>
        </div>

        {/* Modal Xem trước & In Hóa đơn Điện Nước PDF (kèm tùy chọn Ảnh đồng hồ Điện / Nước & VietQR) */}
        {previewBill && (() => {
          const billWithPhotoOptions: UtilityBillPrintData = {
            ...previewBill,
            includeElectricPhotos: pdfIncludeElec,
            includeWaterPhotos: pdfIncludeWater,
          };
          return (
          <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-indigo-200">
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 text-white">
                <div className="font-bold text-sm">
                  Hóa đơn Điện – Nước tháng {previewBill.monthKey} — {previewBill.roomLabel}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pdfIncludeElec}
                      onChange={(e) => setPdfIncludeElec(e.target.checked)}
                    />
                    Ảnh đồng hồ Điện
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-[11px] font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={pdfIncludeWater}
                      onChange={(e) => setPdfIncludeWater(e.target.checked)}
                    />
                    Ảnh đồng hồ Nước
                  </label>
                  <button
                    type="button"
                    onClick={() => printUtilityBillPdf(billWithPhotoOptions)}
                    className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-500 to-indigo-600 text-white shadow-sm text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" /> In / Xuất PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewBill(null)}
                    className="p-1.5 hover:bg-white/15 rounded-xl cursor-pointer text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="p-4 overflow-y-auto bg-slate-100">
                <iframe
                  title="Hóa đơn tiền phòng và điện nước PDF"
                  srcDoc={buildUtilityBillHtml(billWithPhotoOptions)}
                  className="w-full h-[68vh] bg-white rounded-xl shadow border border-slate-300"
                />
              </div>
            </div>
          </div>
          );
        })()}

        {/* Modal Gửi Phiếu Thu 1 Chạm kèm VietQR động */}
        {sendBillTarget && (() => {
          const addInfo = `TIEN PHONG ${sendBillTarget.monthKey} ${sendBillTarget.roomLabel}`.slice(0, 50);
          const qrUrl = `https://img.vietqr.io/image/${bankInfo.bankCode || "MB"}-${
            bankInfo.accountNo || "0368690394"
          }-compact2.png?amount=${Math.max(
            0,
            Math.round(sendBillTarget.totalAmount)
          )}&addInfo=${encodeURIComponent(addInfo)}&accountName=${encodeURIComponent(
            bankInfo.accountName || "NGUYEN DUY LE"
          )}`;
          const eDiff = Math.max(0, sendBillTarget.newElectric - sendBillTarget.oldElectric);
          const wDiff = Math.max(0, sendBillTarget.newWater - sendBillTarget.oldWater);
          const msgText =
            `[THÔNG BÁO TIỀN PHÒNG THÁNG ${sendBillTarget.monthKey}]\n` +
            `Phòng: ${sendBillTarget.roomLabel}\n` +
            `Khách thuê: ${sendBillTarget.tenantName || "Quý khách"}\n` +
            `• Tiền phòng: ${formatVND(sendBillTarget.roomRent)}\n` +
            `• Điện (${sendBillTarget.oldElectric} → ${sendBillTarget.newElectric}: ${eDiff} kWh)\n` +
            `• Nước (${sendBillTarget.oldWater} → ${sendBillTarget.newWater}: ${wDiff} m³)\n` +
            `• Phí DV: ${formatVND(sendBillTarget.serviceFee)}\n` +
            `=> TỔNG THANH TOÁN: ${formatVND(sendBillTarget.totalAmount)}\n` +
            `Chuyển khoản: ${bankInfo.bankCode} - ${bankInfo.accountNo} (${bankInfo.accountName})\n` +
            `Nội dung CK: ${addInfo}`;

          return (
            <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-emerald-200">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="font-bold text-sm text-slate-900">
                    Gửi phiếu thu — {sendBillTarget.roomLabel}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSendBillTarget(null)}
                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-4 bg-sky-50 border border-sky-200 rounded-2xl p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrUrl} alt="VietQR" className="w-28 h-28 rounded-xl bg-white p-1 border border-sky-200 object-contain" />
                  <div className="text-xs space-y-1">
                    <div className="font-bold text-sky-900">VietQR động đúng từng đồng</div>
                    <div className="text-emerald-700 font-extrabold text-sm">
                      {formatVND(sendBillTarget.totalAmount)}
                    </div>
                    <div className="text-[11px] text-slate-600">CK: {addInfo}</div>
                  </div>
                </div>

                <pre className="whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-700 font-sans">
                  {msgText}
                </pre>

                <div className="flex gap-2">
                  <input
                    type="email"
                    value={sendEmailInput}
                    onChange={(e) => setSendEmailInput(e.target.value)}
                    placeholder="Nhập Email khách (nếu muốn gửi mail)..."
                    className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={!sendEmailInput.trim() || sendingEmail}
                    onClick={async () => {
                      setSendingEmail(true);
                      try {
                        const r = await fetch("/api/landlord/extras", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            type: "SEND_BILL_EMAIL",
                            email: sendEmailInput.trim(),
                            subject: `[NDAHOME] Phiếu thu tháng ${sendBillTarget.monthKey} — ${sendBillTarget.roomLabel}`,
                            message: msgText,
                            qrUrl,
                          }),
                        });
                        const d = await r.json();
                        setSaveSuccessMsg(
                          d.emailSent
                            ? `Đã gửi Email phiếu thu tới ${sendEmailInput.trim()}!`
                            : "Đã xử lý (chưa cấu hình SMTP hoặc email lỗi — hãy dùng Copy gửi Zalo)."
                        );
                      } finally {
                        setSendingEmail(false);
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {sendingEmail ? "Đang gửi..." : "Gửi Email"}
                  </button>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(msgText);
                      setSaveSuccessMsg("Đã copy nội dung phiếu thu để gửi Zalo/SMS!");
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy gửi Zalo
                  </button>
                  <button
                    type="button"
                    onClick={() => setSendBillTarget(null)}
                    className="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-medium cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        <AttachmentPreviewModal
          url={zoomImageUrl}
          title="Ảnh chụp mặt đồng hồ Điện – Nước thực tế"
          onClose={() => setZoomImageUrl(null)}
        />

        <MeterCropScanModal
          open={Boolean(cropModalTarget)}
          imgUrl={cropModalTarget?.imgUrl || ""}
          sourceFile={cropModalTarget ? slotFiles[cropModalTarget.slot] : null}
          meterType={cropModalTarget?.meterType || "ELECTRIC"}
          label={cropModalTarget?.label || ""}
          onClose={() => setCropModalTarget(null)}
          onScanned={(scanRes) => {
            if (!cropModalTarget) return;
            const slot = cropModalTarget.slot;
            if (scanRes.reading !== null && scanRes.status !== "error") {
              setForm((prev) => ({ ...prev, [slot]: String(scanRes.reading) }));
              triggerSlotHighlight(slot);
            }
            const isErr = scanRes.status === "error" || scanRes.reading === null;
            setScanStates((prev) => ({
              ...prev,
              [slot]: {
                scanning: false,
                progress: 100,
                isError: isErr,
                usedVisionAi: scanRes.usedVisionAi,
                serialNumber: scanRes.serialNumber || null,
                statusText:
                  scanRes.reading !== null && scanRes.status !== "error"
                    ? `${scanRes.usedVisionAi ? "AI Vision" : "OCR cơ bản (chưa có GEMINI_API_KEY)"}: ${scanRes.reading}`
                    : scanRes.errorReason || "Chưa đọc rõ — hãy khoanh sát lại vùng số hoặc nhập tay",
                candidates: scanRes.candidates.slice(0, 4),
              },
            }));
          }}
        />
      </div>
    </AppShell>
  );
}
