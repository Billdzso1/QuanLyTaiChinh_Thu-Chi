"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { formatVND } from "@/lib/finance";
import { exportToExcel } from "@/lib/export";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  CheckCircle2,
  Clock,
  Receipt,
  Download,
  Building2,
  Zap,
  Droplets,
  PlusCircle,
  ArrowRight,
  PieChart,
} from "lucide-react";

interface RoomItem {
  id: string;
  propertyId: string;
  propertyName: string;
  district: string;
  roomNumber: string;
  price: number;
  status: string;
  contracts?: {
    status: string;
    monthlyRent: number;
    customer?: { fullName: string; phone?: string };
  }[];
}

interface PropertyItem {
  id: string;
  name: string;
  district: string;
}

interface UtilityBillItem {
  id: string;
  roomId: string;
  roomLabel: string;
  propertyId?: string;
  propertyName?: string;
  monthKey: string;
  roomRent: number;
  oldElectric: number;
  newElectric: number;
  electricRate: number;
  oldWater: number;
  newWater: number;
  waterRate: number;
  waterBillingType?: "PER_PERSON" | "BY_METER";
  waterPeople?: number;
  serviceFee: number;
  vehicleCount?: number;
  parkingFee?: number;
  extraFee?: number;
  elecCost?: number;
  waterCost?: number;
  totalAmount: number;
  isPaid: boolean;
  tenantName?: string;
}

interface OperatingExpenseItem {
  id: string;
  propertyId: string;
  propertyName: string;
  monthKey: string;
  title: string;
  amount: number;
  createdAt: string;
}

export default function LandlordFinanceDashboardPage() {
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [properties, setProperties] = useState<PropertyItem[]>([]);
  const [utilities, setUtilities] = useState<UtilityBillItem[]>([]);
  const [expenses, setExpenses] = useState<OperatingExpenseItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedMonth, setSelectedMonth] = useState("ALL");
  const [selectedPropertyId, setSelectedPropertyId] = useState("ALL");

  const [expForm, setExpForm] = useState({
    propertyId: "",
    monthKey: "",
    title: "",
    amount: "",
  });
  const [savingExp, setSavingExp] = useState(false);

  async function loadData() {
    setLoading(true);
    try {
      const [landlordRes, extrasRes] = await Promise.all([
        fetch("/api/landlord", { cache: "no-store" }),
        fetch("/api/landlord/extras", { cache: "no-store" }),
      ]);
      const ld = landlordRes.ok ? await landlordRes.json() : {};
      const ex = extrasRes.ok ? await extrasRes.json() : {};

      const props: PropertyItem[] = Array.isArray(ld.properties) ? ld.properties : [];
      const rms: RoomItem[] = Array.isArray(ld.rooms) ? ld.rooms : [];
      const utils: UtilityBillItem[] = Array.isArray(ex.utilities) ? ex.utilities : [];
      const exps: OperatingExpenseItem[] = Array.isArray(ex.operatingExpenses) ? ex.operatingExpenses : [];

      setProperties(props);
      setRooms(rms);
      setUtilities(utils);
      setExpenses(exps);

      const now = new Date();
      const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      setExpForm((prev) => ({
        ...prev,
        propertyId: prev.propertyId || props[0]?.id || "",
        monthKey: prev.monthKey || defaultMonth,
      }));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const availableMonths = Array.from(
    new Set([
      ...utilities.map((u) => u.monthKey),
      ...expenses.map((e) => e.monthKey),
    ])
  )
    .filter(Boolean)
    .sort()
    .reverse();

  const filteredRooms = rooms.filter(
    (r) => selectedPropertyId === "ALL" || r.propertyId === selectedPropertyId
  );
  const filteredUtilities = utilities.filter((u) => {
    const matchMonth = selectedMonth === "ALL" || u.monthKey === selectedMonth;
    const matchedRoom = rooms.find((r) => r.id === u.roomId);
    const propId = u.propertyId || matchedRoom?.propertyId || "";
    const matchProp = selectedPropertyId === "ALL" || propId === selectedPropertyId;
    return matchMonth && matchProp;
  });
  const filteredExpenses = expenses.filter((e) => {
    const matchMonth = selectedMonth === "ALL" || e.monthKey === selectedMonth;
    const matchProp = selectedPropertyId === "ALL" || e.propertyId === selectedPropertyId;
    return matchMonth && matchProp;
  });

  // 1. Doanh thu dự kiến (tổng giá thuê các phòng hiện có & các phòng đang thuê/cọc)
  const expectedPotentialRent = filteredRooms.reduce((s, r) => s + (r.price || 0), 0);
  const expectedActiveRent = filteredRooms
    .filter((r) => r.status === "RENTED" || r.status === "RESERVED")
    .reduce((s, r) => s + (r.price || 0), 0);

  // 2. Hóa đơn đã lập, Thực thu, Chờ thu
  const totalBilled = filteredUtilities.reduce((s, u) => s + u.totalAmount, 0);
  const actualCollected = filteredUtilities
    .filter((u) => u.isPaid)
    .reduce((s, u) => s + u.totalAmount, 0);
  const pendingCollect = Math.max(0, totalBilled - actualCollected);
  const collectionRate = totalBilled > 0 ? Math.round((actualCollected / totalBilled) * 100) : 0;

  // Cơ cấu từng hạng mục thu trong hóa đơn
  const sumRoomRent = filteredUtilities.reduce((s, u) => s + (u.roomRent || 0), 0);
  const sumElec = filteredUtilities.reduce((s, u) => {
    const val =
      typeof u.elecCost === "number"
        ? u.elecCost
        : Math.max(0, (u.newElectric || 0) - (u.oldElectric || 0)) * (u.electricRate || 0);
    return s + val;
  }, 0);
  const sumWater = filteredUtilities.reduce((s, u) => {
    const val =
      typeof u.waterCost === "number"
        ? u.waterCost
        : u.waterBillingType === "PER_PERSON"
          ? (u.waterPeople ?? 1) * (u.waterRate || 0)
          : Math.max(0, (u.newWater || 0) - (u.oldWater || 0)) * (u.waterRate || 0);
    return s + val;
  }, 0);
  const sumService = filteredUtilities.reduce((s, u) => s + (u.serviceFee || 0), 0);
  const sumParking = filteredUtilities.reduce((s, u) => s + (u.parkingFee || 0), 0);
  const sumExtra = filteredUtilities.reduce((s, u) => s + (u.extraFee || 0), 0);

  // 3. Chi phí vận hành & Lợi nhuận
  const totalOperatingExpense = filteredExpenses.reduce((s, e) => s + (e.amount || 0), 0);
  const actualNetProfit = actualCollected - totalOperatingExpense;
  const expectedNetProfit = Math.max(totalBilled, expectedActiveRent) - totalOperatingExpense;

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    if (!expForm.title.trim() || !expForm.amount) return;
    setSavingExp(true);
    try {
      const prop = properties.find((p) => p.id === expForm.propertyId);
      const res = await fetch("/api/landlord/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "OPERATING_EXPENSE",
          propertyId: expForm.propertyId || "ALL",
          propertyName: prop?.name || "Toàn bộ khu nhà",
          monthKey: expForm.monthKey,
          title: expForm.title.trim(),
          amount: Number(expForm.amount || 0),
        }),
      });
      if (res.ok) {
        setExpForm((prev) => ({ ...prev, title: "", amount: "" }));
        await loadData();
      }
    } finally {
      setSavingExp(false);
    }
  }

  function handleExportExcel() {
    const rows = filteredRooms.map((r) => {
      const bill = filteredUtilities.find((u) => u.roomId === r.id);
      const activeCust = r.contracts?.find((c) => c.status === "ACTIVE" || c.status === "RESERVED")?.customer;
      const elecVal = bill
        ? typeof bill.elecCost === "number"
          ? bill.elecCost
          : Math.max(0, bill.newElectric - bill.oldElectric) * bill.electricRate
        : 0;
      const waterVal = bill
        ? typeof bill.waterCost === "number"
          ? bill.waterCost
          : bill.waterBillingType === "PER_PERSON"
            ? (bill.waterPeople ?? 1) * bill.waterRate
            : Math.max(0, bill.newWater - bill.oldWater) * bill.waterRate
        : 0;

      return {
        KhuNha: r.propertyName,
        Phong: r.roomNumber,
        KhachThue: bill?.tenantName || activeCust?.fullName || "Chưa có khách",
        TrangThaiPhong: r.status,
        TienPhongDuKien: r.price,
        TienDien: elecVal,
        TienNuoc: waterVal,
        PhiDV_Xe_Khac: bill ? (bill.serviceFee || 0) + (bill.parkingFee || 0) + (bill.extraFee || 0) : 0,
        TongHoaDon: bill?.totalAmount || 0,
        ThucThu: bill?.isPaid ? bill.totalAmount : 0,
        TrangThaiThu: bill ? (bill.isPaid ? "Đã thu" : "Chờ thu") : "Chưa lập HĐ",
      };
    });
    exportToExcel(
      rows,
      `Dashboard_DoanhThu_ChiPhi_PhongTro_${selectedMonth}`,
      "DoanhThuChiPhi"
    );
  }

  const revenueMix = [
    { label: "Tiền thuê phòng", amount: sumRoomRent, color: "bg-indigo-600" },
    { label: "Tiền điện (kWh)", amount: sumElec, color: "bg-amber-500" },
    { label: "Tiền nước", amount: sumWater, color: "bg-cyan-500" },
    { label: "Phí DV / Rác / Wifi", amount: sumService, color: "bg-violet-500" },
    { label: "Tiền giữ xe", amount: sumParking, color: "bg-emerald-500" },
    { label: "Chi phí phát sinh", amount: sumExtra, color: "bg-rose-500" },
  ];

  return (
    <AppShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Header Banner */}
        <div className="rounded-3xl bg-gradient-to-r from-slate-950 via-indigo-950 to-emerald-950 p-6 text-white shadow-xl border border-indigo-500/20">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-emerald-300 text-[11px] font-bold">
                <PieChart className="w-3.5 h-3.5" /> DASHBOARD TÀI CHÍNH CHỦ TRỌ
              </div>
              <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                Doanh thu – Chi phí Dự kiến &amp; Thực tế Các Phòng
              </h1>
              <p className="text-xs text-slate-300 max-w-2xl">
                Theo dõi tổng tiền phòng dự kiến, thực thu từ hóa đơn Điện – Nước, công nợ chờ thu, chi phí vận hành đầu vào và lợi nhuận ròng từng khu nhà.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-xs font-bold focus:outline-none"
              >
                <option value="ALL" className="text-slate-900">Tất cả các tháng</option>
                {availableMonths.map((m) => (
                  <option key={m} value={m} className="text-slate-900">
                    Tháng {m}
                  </option>
                ))}
              </select>
              <select
                value={selectedPropertyId}
                onChange={(e) => setSelectedPropertyId(e.target.value)}
                className="px-3 py-2 rounded-xl bg-white/10 border border-white/20 text-white text-xs font-bold focus:outline-none"
              >
                <option value="ALL" className="text-slate-900">Tất cả khu nhà ({properties.length})</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id} className="text-slate-900">
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Xuất Excel
              </button>
            </div>
          </div>
        </div>

        {/* 6 KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-indigo-200 p-4 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-indigo-700">
              <span>DOANH THU PHÒNG DỰ KIẾN / THÁNG</span>
              <Building2 className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-slate-900 tabular-nums">
              {formatVND(expectedActiveRent)}
            </div>
            <div className="text-[11px] text-slate-500">
              Nếu lấp đầy 100% ({filteredRooms.length} phòng):{" "}
              <strong className="text-indigo-700">{formatVND(expectedPotentialRent)}</strong>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-sky-200 p-4 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-sky-700">
              <span>TỔNG HÓA ĐƠN ĐÃ LẬP (PHÒNG + ĐN)</span>
              <Receipt className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-sky-900 tabular-nums">
              {formatVND(totalBilled)}
            </div>
            <div className="text-[11px] text-slate-500">
              Số lượng: <strong>{filteredUtilities.length}</strong> hóa đơn • Tỷ lệ thu:{" "}
              <strong className="text-emerald-700">{collectionRate}%</strong>
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-white border border-emerald-300 p-4 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-emerald-700">
              <span>THỰC THU TỪ KHÁCH (ĐÃ THU)</span>
              <CheckCircle2 className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-emerald-700 tabular-nums">
              {formatVND(actualCollected)}
            </div>
            <div className="text-[11px] text-emerald-800">
              {filteredUtilities.filter((u) => u.isPaid).length} / {filteredUtilities.length} hóa đơn đã xác nhận thu tiền
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-white border border-amber-300 p-4 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-amber-800">
              <span>CÒN PHẢI THU (CHỜ THU)</span>
              <Clock className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-amber-700 tabular-nums">
              {formatVND(pendingCollect)}
            </div>
            <div className="text-[11px] text-amber-900">
              {filteredUtilities.filter((u) => !u.isPaid).length} hóa đơn đang chờ khách chuyển khoản
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-rose-50 to-white border border-rose-200 p-4 shadow-sm space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-rose-700">
              <span>CHI PHÍ VẬN HÀNH / ĐẦU VÀO</span>
              <TrendingDown className="w-4 h-4" />
            </div>
            <div className="text-2xl font-black text-rose-700 tabular-nums">
              {formatVND(totalOperatingExpense)}
            </div>
            <div className="text-[11px] text-rose-900">
              {filteredExpenses.length} khoản chi (EVN, nước cấp, sửa chữa, thuê gốc...)
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-indigo-950 via-slate-900 to-emerald-950 text-white border border-indigo-400/30 p-4 shadow-md space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold text-cyan-300">
              <span>LỢI NHUẬN RÒNG THỰC TẾ</span>
              <Wallet className="w-4 h-4" />
            </div>
            <div className={`text-2xl font-black tabular-nums ${actualNetProfit >= 0 ? "text-emerald-300" : "text-rose-300"}`}>
              {formatVND(actualNetProfit)}
            </div>
            <div className="text-[11px] text-slate-300">
              Dự kiến (nếu thu đủ): <strong className="text-cyan-300">{formatVND(expectedNetProfit)}</strong>
            </div>
          </div>
        </div>

        {/* Cơ cấu Doanh thu + Nhập Chi phí đầu vào */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                Cơ cấu Doanh thu Hóa đơn ({formatVND(totalBilled)})
              </h2>
              <Link
                href="/landlord/utilities/bills"
                className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
              >
                Quản lý hóa đơn <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="space-y-3">
              {revenueMix.map((row) => {
                const pct = totalBilled > 0 ? Math.round((row.amount / totalBilled) * 100) : 0;
                return (
                  <div key={row.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-slate-700">{row.label}</span>
                      <span className="font-bold text-slate-900 tabular-nums">
                        {formatVND(row.amount)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-rose-600" />
              Ghi nhận Chi phí Vận hành / Đóng Điện Nước Đầu vào
            </h2>
            <form onSubmit={handleAddExpense} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <select
                value={expForm.propertyId}
                onChange={(e) => setExpForm({ ...expForm, propertyId: e.target.value })}
                className="border border-slate-300 rounded-xl px-3 py-2 bg-white"
              >
                <option value="">Toàn bộ khu nhà</option>
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="month"
                required
                value={expForm.monthKey}
                onChange={(e) => setExpForm({ ...expForm, monthKey: e.target.value })}
                className="border border-slate-300 rounded-xl px-3 py-2"
              />
              <input
                required
                value={expForm.title}
                onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
                placeholder="VD: Đóng tiền điện EVN tháng 12, Sửa ống nước..."
                className="border border-slate-300 rounded-xl px-3 py-2"
              />
              <div className="flex gap-2">
                <input
                  type="number"
                  min={0}
                  required
                  value={expForm.amount}
                  onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })}
                  placeholder="Số tiền (VNĐ)"
                  className="flex-1 border border-slate-300 rounded-xl px-3 py-2 font-bold"
                />
                <button
                  type="submit"
                  disabled={savingExp}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingExp ? "..." : "Thêm chi"}
                </button>
              </div>
            </form>

            <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
              {filteredExpenses.length === 0 ? (
                <div className="text-xs text-slate-400 text-center py-4">
                  Chưa có khoản chi vận hành nào trong kỳ đang chọn.
                </div>
              ) : (
                filteredExpenses.map((ex) => (
                  <div
                    key={ex.id}
                    className="flex items-center justify-between rounded-xl border border-rose-100 bg-rose-50/40 px-3 py-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-800">{ex.title}</div>
                      <div className="text-[11px] text-slate-500">
                        {ex.propertyName || "Toàn bộ"} • Tháng {ex.monthKey}
                      </div>
                    </div>
                    <div className="font-extrabold text-rose-700 tabular-nums">
                      -{formatVND(ex.amount)}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Bảng Chi tiết từng Phòng */}
        <div className="rounded-3xl bg-white border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">
                Bảng Doanh thu Dự kiến &amp; Thực thu từng Phòng ({filteredRooms.length} phòng)
              </h2>
              <p className="text-xs text-slate-500">
                Đối chiếu giữa giá thuê dự kiến, tiền điện nước đã lập và thực tế đã thu.
              </p>
            </div>
            <Link
              href="/landlord/utilities"
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <Zap className="w-3.5 h-3.5" /> Chốt Điện – Nước tháng mới
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900 text-slate-100">
                <tr>
                  <th className="px-4 py-3 font-bold">Khu nhà &amp; Phòng</th>
                  <th className="px-4 py-3 font-bold">Khách thuê</th>
                  <th className="px-4 py-3 font-bold text-right">Tiền phòng dự kiến</th>
                  <th className="px-4 py-3 font-bold text-right">Điện / Nước</th>
                  <th className="px-4 py-3 font-bold text-right">DV / Xe / Khác</th>
                  <th className="px-4 py-3 font-bold text-right">Tổng hóa đơn</th>
                  <th className="px-4 py-3 font-bold text-right">Thực thu</th>
                  <th className="px-4 py-3 font-bold text-center">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      Đang tải dữ liệu doanh thu &amp; chi phí...
                    </td>
                  </tr>
                ) : filteredRooms.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-400">
                      Không có phòng nào phù hợp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredRooms.map((r) => {
                    const roomBills = filteredUtilities.filter((u) => u.roomId === r.id);
                    const totalRoomBilled = roomBills.reduce((s, b) => s + b.totalAmount, 0);
                    const totalRoomPaid = roomBills.filter((b) => b.isPaid).reduce((s, b) => s + b.totalAmount, 0);
                    const roomElec = roomBills.reduce((s, b) => {
                      const val =
                        typeof b.elecCost === "number"
                          ? b.elecCost
                          : Math.max(0, b.newElectric - b.oldElectric) * b.electricRate;
                      return s + val;
                    }, 0);
                    const roomWater = roomBills.reduce((s, b) => {
                      const val =
                        typeof b.waterCost === "number"
                          ? b.waterCost
                          : b.waterBillingType === "PER_PERSON"
                            ? (b.waterPeople ?? 1) * b.waterRate
                            : Math.max(0, b.newWater - b.oldWater) * b.waterRate;
                      return s + val;
                    }, 0);
                    const roomOther = roomBills.reduce(
                      (s, b) => s + (b.serviceFee || 0) + (b.parkingFee || 0) + (b.extraFee || 0),
                      0
                    );
                    const activeCust = r.contracts?.find((c) => c.status === "ACTIVE" || c.status === "RESERVED")?.customer;
                    const tenantLabel = roomBills[0]?.tenantName || activeCust?.fullName || "Chưa có khách";
                    const allPaid = roomBills.length > 0 && roomBills.every((b) => b.isPaid);

                    return (
                      <tr key={r.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">
                            {r.propertyName} — {r.roomNumber}
                          </div>
                          <div className="text-[11px] text-slate-500">{r.district}</div>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-700">{tenantLabel}</td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-800 tabular-nums">
                          {formatVND(r.price)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          <div className="text-amber-700 font-semibold inline-flex items-center gap-1">
                            <Zap className="w-3 h-3" /> {formatVND(roomElec)}
                          </div>
                          <div className="text-cyan-700 font-semibold flex items-center justify-end gap-1">
                            <Droplets className="w-3 h-3" /> {formatVND(roomWater)}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right text-slate-700 tabular-nums">
                          {formatVND(roomOther)}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-indigo-700 tabular-nums">
                          {formatVND(totalRoomBilled)}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-emerald-700 tabular-nums">
                          {formatVND(totalRoomPaid)}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {roomBills.length === 0 ? (
                            <Link
                              href={`/landlord/utilities?roomId=${r.id}`}
                              className="px-2.5 py-1 rounded-full bg-slate-100 hover:bg-indigo-100 text-slate-700 hover:text-indigo-700 text-[10px] font-bold"
                            >
                              Chưa lập HĐ →
                            </Link>
                          ) : allPaid ? (
                            <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                              ✓ Đã thu đủ
                            </span>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Chờ thu
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
