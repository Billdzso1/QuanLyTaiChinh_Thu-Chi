"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { buildUtilityBillEmailHtml, buildUtilityBillHtml, printUtilityBillPdf, UtilityBillPrintData } from "@/lib/utilityBillPrint";
import { formatVND } from "@/lib/finance";
import { exportToExcel } from "@/lib/export";
import {
  Search,
  Filter,
  Download,
  CheckCircle2,
  Clock,
  Printer,
  Send,
  Pencil,
  Trash2,
  X,
  Copy,
  Camera,
  Lock,
  ArrowLeft,
  Receipt,
  MapPin,
  User,
  Calendar,
  RotateCcw,
} from "lucide-react";

interface RoomOption {
  id: string;
  roomNumber: string;
  propertyId: string;
  propertyName: string;
  district: string;
  address: string;
  floor: number;
  area: number;
  price: number;
  landlordName?: string;
  landlordPhone?: string;
  contracts?: {
    id: string;
    contractCode: string;
    customer: { fullName: string; phone: string; email?: string | null };
  }[];
}

interface UtilityBill {
  id: string;
  roomId: string;
  roomLabel: string;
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
  tenantEmail?: string;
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
  waterCost?: number;
  oldWaterImg?: string | null;
  newWaterImg?: string | null;
  serviceFee: number;
  totalAmount: number;
  note?: string | null;
  isPaid: boolean;
}

export default function AllUtilityBillsPage() {
  const [roleChecked, setRoleChecked] = useState(false);
  const [isLandlord, setIsLandlord] = useState(false);

  const [rooms, setRooms] = useState<RoomOption[]>([]);
  const [utilities, setUtilities] = useState<UtilityBill[]>([]);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState("");
  const [districtFilter, setDistrictFilter] = useState("ALL");
  const [monthFilter, setMonthFilter] = useState("ALL");
  const [paymentFilter, setPaymentFilter] = useState<"ALL" | "UNPAID" | "OVERDUE" | "PAID">("ALL");
  const [dueDay, setDueDay] = useState(5);
  const [todayDay, setTodayDay] = useState(0);
  const [currentMonthKey, setCurrentMonthKey] = useState("");

  const [previewBill, setPreviewBill] = useState<UtilityBillPrintData | null>(null);
  const [pdfIncludeElec, setPdfIncludeElec] = useState(true);
  const [pdfIncludeWater, setPdfIncludeWater] = useState(true);
  const [sendBillTarget, setSendBillTarget] = useState<(UtilityBillPrintData & { tenantEmail?: string }) | null>(null);
  const [sendEmailInput, setSendEmailInput] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [toastMsg, setToastMsg] = useState("");

  async function loadBills() {
    setLoading(true);
    const [landlordRes, extRes] = await Promise.all([
      fetch("/api/landlord", { cache: "no-store" }),
      fetch("/api/landlord/extras", { cache: "no-store" }),
    ]);
    if (landlordRes.ok) {
      const ld = await landlordRes.json();
      setRooms(ld.rooms || []);
    }
    if (extRes.ok) {
      const ext = await extRes.json();
      setUtilities(ext.utilities || []);
    }
    setLoading(false);
  }

  useEffect(() => {
    let active = true;
    const now = new Date();
    setTodayDay(now.getDate());
    setCurrentMonthKey(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
    try {
      const savedDue = localStorage.getItem("ndahome_landlord_due_day");
      if (savedDue) setDueDay(Number(savedDue) || 5);
    } catch {
      // ignore
    }

    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        const ok = d?.user?.role === "LANDLORD";
        setIsLandlord(ok);
        setRoleChecked(true);
        if (ok) {
          loadBills();
        } else {
          setLoading(false);
        }
      })
      .catch(() => {
        if (!active) return;
        setIsLandlord(false);
        setRoleChecked(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  function enrichBillWithRoomInfo(u: UtilityBill): UtilityBillPrintData & { tenantEmail?: string } {
    const matchedRoom = rooms.find((r) => r.id === u.roomId);
    const activeCust = matchedRoom?.contracts?.[0]?.customer;
    return {
      ...u,
      note: u.note || undefined,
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
      tenantEmail: u.tenantEmail || activeCust?.email || undefined,
    };
  }

  function isBillOverdue(u: UtilityBill): boolean {
    if (u.isPaid || !currentMonthKey) return false;
    if (u.monthKey < currentMonthKey) return true;
    if (u.monthKey === currentMonthKey && todayDay > dueDay) return true;
    return false;
  }

  const enrichedBills = utilities.map((u) => ({ raw: u, enriched: enrichBillWithRoomInfo(u) }));

  const availableDistricts = Array.from(
    new Set(
      enrichedBills
        .map((b) => b.enriched.district || "")
        .concat(rooms.map((r) => r.district || ""))
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b, "vi"));

  const availableMonths = Array.from(new Set(utilities.map((u) => u.monthKey))).sort((a, b) =>
    b.localeCompare(a)
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredBills = enrichedBills.filter(({ raw: u, enriched: e }) => {
    if (monthFilter !== "ALL" && u.monthKey !== monthFilter) return false;
    if (districtFilter !== "ALL" && (e.district || "") !== districtFilter) return false;
    if (paymentFilter === "PAID" && !u.isPaid) return false;
    if (paymentFilter === "UNPAID" && u.isPaid) return false;
    if (paymentFilter === "OVERDUE" && !isBillOverdue(u)) return false;
    if (normalizedQuery) {
      const hay = [
        u.roomLabel,
        e.propertyName,
        e.roomNumber,
        e.district,
        e.tenantName,
        e.tenantPhone,
        e.landlordName,
        u.monthKey,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!hay.includes(normalizedQuery)) return false;
    }
    return true;
  });

  const totalRevenue = filteredBills.reduce((s, b) => s + b.raw.totalAmount, 0);
  const collectedTotal = filteredBills.filter((b) => b.raw.isPaid).reduce((s, b) => s + b.raw.totalAmount, 0);
  const unpaidTotal = totalRevenue - collectedTotal;

  async function handleDeleteUtility(u: UtilityBill) {
    if (!window.confirm(`Xóa hóa đơn Điện – Nước kỳ ${u.monthKey} của ${u.roomLabel}?`)) return;
    const res = await fetch("/api/landlord/extras", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "DELETE_UTILITY", id: u.id }),
    });
    if (res.ok) {
      setToastMsg(`Đã xóa hóa đơn kỳ ${u.monthKey} (${u.roomLabel}).`);
      loadBills();
    }
  }

  function handleExportExcel() {
    exportToExcel(
      filteredBills.map(({ raw: u, enriched: e }) => ({
        Thang: u.monthKey,
        Phong: u.roomLabel,
        Quan: e.district || "",
        KhachThue: e.tenantName || "",
        SDTKhach: e.tenantPhone || "",
        ChuTro: e.landlordName || "",
        TienPhong: u.roomRent,
        DienTieuThu_kWh: Math.max(0, u.newElectric - u.oldElectric),
        TienDien: Math.max(0, u.newElectric - u.oldElectric) * u.electricRate,
        NuocTieuThu_m3: Math.max(0, u.newWater - u.oldWater),
        TienNuoc: Math.max(0, u.newWater - u.oldWater) * u.waterRate,
        PhiDV: u.serviceFee,
        TongCong: u.totalAmount,
        TrangThai: u.isPaid ? "Đã thu" : "Chưa thu",
      })),
      `ToanBo_HoaDon_DienNuoc_${monthFilter}`
    );
  }

  if (roleChecked && !isLandlord) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto mt-12 bg-white rounded-3xl border border-rose-200 p-8 text-center shadow-sm space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-extrabold text-rose-700">Chỉ Quản lý phòng trọ (Chủ trọ) được xem</h1>
          <p className="text-xs text-slate-600">
            Trang tra cứu toàn bộ hóa đơn Điện – Nước chỉ dành riêng cho tài khoản Quản lý phòng trọ.
          </p>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Link
                href="/landlord/utilities"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Quay lại Ghi Điện – Nước
              </Link>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">
                Dành riêng cho Quản lý phòng trọ
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 mt-2 flex items-center gap-2">
              <Receipt className="w-6 h-6 text-indigo-600" />
              Toàn bộ Hóa đơn Điện – Nước &amp; Tiền phòng
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Tra cứu, lọc nhanh theo tên phòng, tên khách thuê, tháng, quận và trạng thái thu tiền
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Download className="w-4 h-4" /> Xuất Excel ({filteredBills.length})
          </button>
        </div>

        {toastMsg && (
          <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between">
            <span>✅ {toastMsg}</span>
            <button type="button" onClick={() => setToastMsg("")} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-2xs">
            <div className="text-[11px] font-semibold text-slate-500">Số hóa đơn đang hiển thị</div>
            <div className="text-2xl font-black text-indigo-700 mt-1">{filteredBills.length}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-[11px] font-semibold text-slate-500">Tổng giá trị kỳ lọc</div>
            <div className="text-xl font-black text-slate-900 mt-1">{formatVND(totalRevenue)}</div>
          </div>
          <div className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl border border-emerald-200 p-4 shadow-2xs">
            <div className="text-[11px] font-semibold text-emerald-700">Đã thu tiền</div>
            <div className="text-xl font-black text-emerald-700 mt-1">{formatVND(collectedTotal)}</div>
          </div>
          <div className="bg-gradient-to-br from-amber-50 to-rose-50 rounded-2xl border border-amber-200 p-4 shadow-2xs">
            <div className="text-[11px] font-semibold text-rose-700">Chưa thu / Quá hạn</div>
            <div className="text-xl font-black text-rose-700 mt-1">{formatVND(unpaidTotal)}</div>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-3xl border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-indigo-600" /> Bộ lọc tra cứu hóa đơn
            </div>
            {(searchQuery || districtFilter !== "ALL" || monthFilter !== "ALL" || paymentFilter !== "ALL") && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setDistrictFilter("ALL");
                  setMonthFilter("ALL");
                  setPaymentFilter("ALL");
                }}
                className="text-[11px] font-bold text-indigo-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Đặt lại bộ lọc
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {/* Search by room / tenant */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên phòng, tên khách, SĐT..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:outline-none bg-slate-50/50 focus:bg-white"
              />
            </div>

            {/* District Filter */}
            <div className="relative">
              <MapPin className="w-4 h-4 text-indigo-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:outline-none bg-white font-semibold text-slate-800"
              >
                <option value="ALL">Tất cả các Quận</option>
                {availableDistricts.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            {/* Month Filter */}
            <div className="relative">
              <Calendar className="w-4 h-4 text-cyan-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 focus:border-indigo-500 focus:outline-none bg-white font-semibold text-slate-800"
              >
                <option value="ALL">Tất cả các tháng</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}
                  </option>
                ))}
              </select>
            </div>

            {/* Payment Status Pills */}
            <div className="flex items-center justify-between gap-1 bg-slate-100 p-1 rounded-xl">
              {(
                [
                  { k: "ALL", lbl: "Tất cả" },
                  { k: "UNPAID", lbl: "Chưa thu" },
                  { k: "OVERDUE", lbl: "Quá hạn" },
                  { k: "PAID", lbl: "Đã thu" },
                ] as const
              ).map((pf) => (
                <button
                  key={pf.k}
                  type="button"
                  onClick={() => setPaymentFilter(pf.k)}
                  className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                    paymentFilter === pf.k ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {pf.lbl}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-3xl border border-slate-200 overflow-x-auto shadow-sm">
          <table className="w-full text-xs">
            <thead className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-cyan-200">
              <tr>
                <th className="px-4 py-3.5 text-left font-bold">Tháng</th>
                <th className="px-4 py-3.5 text-left font-bold">Phòng &amp; Quận</th>
                <th className="px-4 py-3.5 text-left font-bold">Khách thuê</th>
                <th className="px-4 py-3.5 text-right font-bold">Tiền phòng</th>
                <th className="px-4 py-3.5 text-right font-bold">Điện (Cũ → Mới)</th>
                <th className="px-4 py-3.5 text-right font-bold">Nước (Cũ → Mới)</th>
                <th className="px-4 py-3.5 text-center font-bold">Ảnh đồng hồ</th>
                <th className="px-4 py-3.5 text-right font-bold">Tổng cộng</th>
                <th className="px-4 py-3.5 text-center font-bold">Trạng thái</th>
                <th className="px-4 py-3.5 text-right font-bold">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-5 py-12 text-center text-slate-500">
                    Đang tải danh sách hóa đơn...
                  </td>
                </tr>
              ) : filteredBills.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-5 py-12 text-center text-slate-500">
                    Không tìm thấy hóa đơn nào khớp với bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                filteredBills.map(({ raw: u, enriched: e }) => {
                  const overdue = isBillOverdue(u);
                  const photoCount = [u.oldElectricImg, u.newElectricImg, u.oldWaterImg, u.newWaterImg].filter(
                    Boolean
                  ).length;

                  return (
                    <tr
                      key={u.id}
                      className={`transition-colors ${
                        overdue ? "bg-rose-50/40 hover:bg-rose-50/70" : "hover:bg-indigo-50/40"
                      }`}
                    >
                      <td className="px-4 py-3.5 font-mono font-extrabold text-indigo-700">{u.monthKey}</td>
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-900">{u.roomLabel}</div>
                        <div className="text-[11px] text-slate-500">
                          {e.district ? `${e.district} • ` : ""}
                          Chủ trọ: {e.landlordName || "NDAHOME"}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        {e.tenantName ? (
                          <div>
                            <div className="font-semibold text-slate-900 inline-flex items-center gap-1">
                              <User className="w-3 h-3 text-indigo-500" /> {e.tenantName}
                            </div>
                            {e.tenantPhone && (
                              <div className="text-[11px] font-mono text-slate-500">{e.tenantPhone}</div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">Chưa có khách</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">{formatVND(u.roomRent)}</td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-slate-900">
                          {u.oldElectric} → {u.newElectric} ({Math.max(0, u.newElectric - u.oldElectric)} kWh)
                        </div>
                        <div className="text-[11px] text-indigo-700 font-bold">
                          {formatVND(Math.max(0, u.newElectric - u.oldElectric) * u.electricRate)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums">
                        <div className="font-semibold text-slate-900">
                          {u.waterBillingType === "PER_PERSON"
                            ? `${u.waterPeople ?? 1} người × ${formatVND(u.waterRate)}`
                            : `${u.oldWater} → ${u.newWater} (${Math.max(0, u.newWater - u.oldWater)} m³)`}
                        </div>
                        <div className="text-[11px] text-cyan-700 font-bold">
                          {formatVND(
                            u.waterCost ??
                              (u.waterBillingType === "PER_PERSON"
                                ? (u.waterPeople ?? 1) * u.waterRate
                                : Math.max(0, u.newWater - u.oldWater) * u.waterRate)
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        {photoCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => setPreviewBill(e)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold cursor-pointer"
                          >
                            <Camera className="w-3 h-3" /> {photoCount} ảnh
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">Chưa có</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right tabular-nums font-extrabold text-emerald-700">
                        {formatVND(u.totalAmount)}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={async () => {
                            await fetch("/api/landlord/extras", {
                              method: "PATCH",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ type: "TOGGLE_UTILITY_PAID", id: u.id }),
                            });
                            loadBills();
                          }}
                          className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer transition ${
                            u.isPaid
                              ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                              : overdue
                                ? "bg-rose-100 text-rose-700 hover:bg-rose-200"
                                : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                          }`}
                        >
                          {u.isPaid ? <CheckCircle2 className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {u.isPaid ? "Đã thu" : overdue ? "Quá hạn" : "Chờ thu"}
                        </button>
                      </td>
                      <td className="px-4 py-3.5 text-right space-x-1 whitespace-nowrap">
                        {!u.isPaid && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch("/api/landlord/extras", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({ type: "TOGGLE_UTILITY_PAID", id: u.id }),
                                });
                                await loadBills();
                                setSendBillTarget({ ...e, isPaid: true });
                                setSendEmailInput(e.tenantEmail || "");
                                setToastMsg("✓ Đã đánh dấu ĐÃ THU! Kiểm tra & gửi biên lai cho khách.");
                              }}
                              title="Bấm 1 lần để vừa đánh dấu Đã thu vừa mở gửi biên lai"
                              className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer shadow-xs"
                            >
                              <CheckCircle2 className="w-3 h-3" /> Đã thu &amp; Gửi
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const elecCostVal =
                                  typeof e.elecCost === "number"
                                    ? e.elecCost
                                    : Math.max(0, u.newElectric - u.oldElectric) * u.electricRate;
                                const waterCostVal =
                                  typeof u.waterCost === "number"
                                    ? u.waterCost
                                    : u.waterBillingType === "PER_PERSON"
                                      ? (u.waterPeople ?? 1) * u.waterRate
                                      : Math.max(0, u.newWater - u.oldWater) * u.waterRate;
                                const waterText =
                                  u.waterBillingType === "PER_PERSON"
                                    ? `${u.waterPeople ?? 1} người: ${formatVND(waterCostVal)}`
                                    : `${u.oldWater} -> ${u.newWater}: ${formatVND(waterCostVal)}`;
                                const otherSum = (u.serviceFee || 0) + (e.parkingFee || 0) + (e.extraFee || 0);
                                const remindMsg = [
                                  `Chào anh/chị ${e.tenantName || "Quý khách"},`,
                                  `Nhắc nhẹ tiền phòng & điện nước tháng ${u.monthKey} (${e.roomLabel}):`,
                                  `• Tiền phòng: ${formatVND(u.roomRent)}`,
                                  `• Tiền điện (${u.oldElectric} -> ${u.newElectric}): ${formatVND(elecCostVal)}`,
                                  `• Tiền nước (${waterText})`,
                                  otherSum > 0 ? `• Phí dịch vụ / Giữ xe / Khác: ${formatVND(otherSum)}` : "",
                                  `=> TỔNG CỘNG: ${formatVND(u.totalAmount)}`,
                                  `Chuyển khoản: MB Bank - STK: 0368690394 (NGUYEN DUY LE).`,
                                  `Anh/chị kiểm tra và chuyển khoản giúp chủ trọ nhé ạ. Cảm ơn anh/chị!`,
                                ]
                                  .filter(Boolean)
                                  .join("\n");
                                navigator.clipboard?.writeText(remindMsg);
                                setToastMsg(`✓ Đã copy tin nhắn nhắc đóng tiền (${e.roomLabel}) — dán vào Zalo gửi khách ngay!`);
                              }}
                              title="Copy tin nhắn nhắc đóng tiền lịch sự để dán vào Zalo"
                              className="px-2.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" /> Nhắc tiền
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSendBillTarget(e);
                            setSendEmailInput(e.tenantEmail || "");
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Send className="w-3 h-3" /> Gửi
                        </button>
                        <Link
                          href={`/landlord/utilities?roomId=${encodeURIComponent(u.roomId)}&monthKey=${encodeURIComponent(u.monthKey)}`}
                          className="px-2.5 py-1.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <Pencil className="w-3 h-3" /> Sửa
                        </Link>
                        <button
                          type="button"
                          onClick={() => handleDeleteUtility(u)}
                          className="px-2.5 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" /> Xóa
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewBill(e)}
                          className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:opacity-95 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Printer className="w-3 h-3" /> PDF
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Modal PDF */}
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
                      className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Printer className="w-3.5 h-3.5" /> In / Xuất PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewBill(null)}
                      className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto bg-slate-100 p-4">
                  <iframe
                    title="Xem trước hóa đơn điện nước"
                    srcDoc={buildUtilityBillHtml(billWithPhotoOptions)}
                    className="w-full h-[68vh] bg-white rounded-2xl border border-slate-200 shadow-sm"
                  />
                </div>
              </div>
            </div>
          );
        })()}

        {/* Modal Gửi phiếu thu */}
        {sendBillTarget && (() => {
          const origin = typeof window !== "undefined" ? window.location.origin : "";
          const emailHtml = buildUtilityBillEmailHtml(sendBillTarget, origin);
          const elecCostVal =
            typeof sendBillTarget.elecCost === "number"
              ? sendBillTarget.elecCost
              : Math.max(0, sendBillTarget.newElectric - sendBillTarget.oldElectric) * sendBillTarget.electricRate;
          const waterCostVal =
            typeof sendBillTarget.waterCost === "number"
              ? sendBillTarget.waterCost
              : sendBillTarget.waterBillingType === "PER_PERSON"
                ? (sendBillTarget.waterPeople ?? 1) * sendBillTarget.waterRate
                : Math.max(0, sendBillTarget.newWater - sendBillTarget.oldWater) * sendBillTarget.waterRate;
          const waterLine =
            sendBillTarget.waterBillingType === "PER_PERSON"
              ? `Nước (khoán ${sendBillTarget.waterPeople ?? 1} người): ${formatVND(waterCostVal)}`
              : `Nước (${sendBillTarget.oldWater} -> ${sendBillTarget.newWater}): ${formatVND(waterCostVal)}`;

          const msgText = [
            `[NDAHOME] ${sendBillTarget.isPaid ? "XÁC NHẬN ĐÃ THANH TOÁN TIỀN PHÒNG & ĐIỆN NƯỚC" : "THÔNG BÁO TIỀN PHÒNG & ĐIỆN NƯỚC"} KỲ ${sendBillTarget.monthKey}`,
            `Trạng thái: ${sendBillTarget.isPaid ? "✓ ĐÃ THANH TOÁN TIỀN" : "CHỜ THANH TOÁN"}`,
            `Phòng: ${sendBillTarget.roomLabel}`,
            sendBillTarget.tenantName ? `Khách thuê: ${sendBillTarget.tenantName}${sendBillTarget.tenantPhone ? ` (${sendBillTarget.tenantPhone})` : ""}` : "",
            `Chủ trọ: ${sendBillTarget.landlordName || "Nguyễn Duy An"} (${sendBillTarget.landlordPhone || "0984843052"})`,
            `• Tiền phòng: ${formatVND(sendBillTarget.roomRent)}`,
            `• Điện (${sendBillTarget.oldElectric} -> ${sendBillTarget.newElectric}): ${formatVND(elecCostVal)}`,
            `• ${waterLine}`,
            `• Phí dịch vụ: ${formatVND(sendBillTarget.serviceFee)}`,
            (sendBillTarget.parkingFee ?? 0) > 0 ? `• Tiền giữ xe (${sendBillTarget.vehicleCount ?? 0} xe): ${formatVND(sendBillTarget.parkingFee ?? 0)}` : "",
            (sendBillTarget.extraFee ?? 0) > 0 ? `• Chi phí phát sinh: ${formatVND(sendBillTarget.extraFee ?? 0)}` : "",
            `=> TỔNG CỘNG: ${formatVND(sendBillTarget.totalAmount)}`,
          ]
            .filter(Boolean)
            .join("\n");

          const emailSubject = sendBillTarget.isPaid
            ? `[NDAHOME] Xác nhận ĐÃ THANH TOÁN Hóa đơn Tháng ${sendBillTarget.monthKey} — ${sendBillTarget.roomLabel}`
            : `[NDAHOME] Thông báo Tiền phòng & Điện Nước Tháng ${sendBillTarget.monthKey} — ${sendBillTarget.roomLabel}`;

          return (
            <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="bg-white rounded-3xl max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden shadow-2xl border border-emerald-200">
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-gradient-to-r from-slate-900 via-indigo-950 to-emerald-950 text-white">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-extrabold">
                      Gửi phiếu thu / Hóa đơn — {sendBillTarget.roomLabel}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                        sendBillTarget.isPaid
                          ? "bg-emerald-500/20 text-emerald-200 border border-emerald-400/50"
                          : "bg-amber-500/20 text-amber-200 border border-amber-400/50"
                      }`}
                    >
                      {sendBillTarget.isPaid ? "✓ ĐÃ THANH TOÁN TIỀN" : "CHỜ THANH TOÁN"}
                    </span>
                  </div>
                  <button type="button" onClick={() => setSendBillTarget(null)} className="cursor-pointer p-1 hover:bg-white/10 rounded-lg">
                    <X className="w-4 h-4 text-slate-200" />
                  </button>
                </div>

                <div className="p-4 overflow-y-auto bg-slate-100 flex-1 space-y-3">
                  <div className="text-[11px] font-bold text-slate-600 px-1">
                    Xem trước mẫu hóa đơn sẽ gửi qua Email cho khách thuê:
                  </div>
                  <div
                    className="rounded-2xl overflow-hidden shadow-sm"
                    dangerouslySetInnerHTML={{ __html: emailHtml }}
                  />
                </div>

                <div className="p-4 border-t border-slate-200 bg-white space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex-1 min-w-[220px]">
                      <input
                        type="email"
                        value={sendEmailInput}
                        onChange={(e) => setSendEmailInput(e.target.value)}
                        placeholder="Nhập Email khách thuê để gửi hóa đơn..."
                        className="w-full border border-slate-300 rounded-xl px-3.5 py-2 text-xs"
                      />
                      {sendBillTarget.tenantEmail && sendEmailInput === sendBillTarget.tenantEmail && (
                        <div className="text-[10px] font-semibold text-emerald-700 mt-1">
                          ✓ Đã tự điền sẵn Email từ hồ sơ hợp đồng khách thuê
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={sendingEmail || !sendEmailInput.trim()}
                      onClick={async () => {
                        setSendingEmail(true);
                        try {
                          const r = await fetch("/api/landlord/extras", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              type: "SEND_BILL_EMAIL",
                              email: sendEmailInput.trim(),
                              subject: emailSubject,
                              roomLabel: sendBillTarget.roomLabel,
                              monthKey: sendBillTarget.monthKey,
                              totalAmount: sendBillTarget.totalAmount,
                              message: msgText,
                              html: emailHtml,
                            }),
                          });
                          const d = await r.json().catch(() => ({}));
                          setToastMsg(
                            d.emailSent
                              ? `Đã gửi Email hóa đơn (${sendBillTarget.isPaid ? "ĐÃ THANH TOÁN" : "CHỜ THANH TOÁN"}) tới ${sendEmailInput.trim()}!`
                              : "Đã xử lý (nếu chưa cấu hình SMTP hãy dùng Copy gửi Zalo)."
                          );
                        } finally {
                          setSendingEmail(false);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      {sendingEmail ? "Đang gửi..." : "Gửi Email Hóa đơn"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(msgText);
                        setToastMsg("Đã copy nội dung phiếu thu để gửi Zalo/SMS!");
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
            </div>
          );
        })()}
      </div>
    </AppShell>
  );
}
