"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { formatVND } from "@/lib/finance";
import {
  DEFAULT_TIERED_PRICING,
  calculateTieredCost,
  type UtilityTier,
} from "@/lib/utilityTiers";
import {
  Zap,
  Droplets,
  Calculator,
  Save,
  RotateCcw,
  Plus,
  Trash2,
  ArrowLeft,
  CheckCircle2,
  Receipt,
  ArrowLeftRight,
  TrendingUp,
  TrendingDown,
} from "lucide-react";

export default function LandlordTieredPricingPage() {
  const [electricTiers, setElectricTiers] = useState<UtilityTier[]>(
    DEFAULT_TIERED_PRICING.electricTiers
  );
  const [waterTiers, setWaterTiers] = useState<UtilityTier[]>(
    DEFAULT_TIERED_PRICING.waterTiers
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  // Máy tính tiền Điện - Nước theo bậc thang
  const [calcMode, setCalcMode] = useState<"USAGE" | "METER">("USAGE");
  const [elecUsageInput, setElecUsageInput] = useState("120");
  const [elecOld, setElecOld] = useState("1000");
  const [elecNew, setElecNew] = useState("1120");
  const [waterUsageInput, setWaterUsageInput] = useState("18");
  const [waterOld, setWaterOld] = useState("200");
  const [waterNew, setWaterNew] = useState("218");
  const [roomRentInput, setRoomRentInput] = useState("0");
  const [serviceFeeInput, setServiceFeeInput] = useState("0");

  // So sánh chênh lệch giữa Tháng này & Tháng sau
  const [elecThisMonth, setElecThisMonth] = useState("42");
  const [elecNextMonth, setElecNextMonth] = useState("50");
  const [waterThisMonth, setWaterThisMonth] = useState("10");
  const [waterNextMonth, setWaterNextMonth] = useState("14");

  useEffect(() => {
    fetch("/api/landlord/extras")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.tieredPricing) {
          if (Array.isArray(d.tieredPricing.electricTiers)) {
            setElectricTiers(d.tieredPricing.electricTiers);
          }
          if (Array.isArray(d.tieredPricing.waterTiers)) {
            setWaterTiers(d.tieredPricing.waterTiers);
          }
        }
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSave() {
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/landlord/extras", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "TIERED_PRICING",
          electricTiers,
          waterTiers,
        }),
      });
      if (res.ok) {
        setMsg("Đã lưu bảng đơn giá Điện – Nước bậc thang vào hệ thống!");
      } else {
        setMsg("Không thể lưu bảng giá lúc này.");
      }
    } finally {
      setSaving(false);
    }
  }

  function handleResetDefault() {
    setElectricTiers(DEFAULT_TIERED_PRICING.electricTiers);
    setWaterTiers(DEFAULT_TIERED_PRICING.waterTiers);
    setMsg("Đã khôi phục bảng đơn giá mẫu mặc định (bấm Lưu bảng giá để ghi nhận).");
  }

  function updateTier(
    kind: "ELECTRIC" | "WATER",
    index: number,
    field: "from" | "to" | "price",
    rawValue: string
  ) {
    const setter = kind === "ELECTRIC" ? setElectricTiers : setWaterTiers;
    setter((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (field === "to") {
          return { ...item, to: rawValue.trim() === "" ? null : Math.max(0, Number(rawValue) || 0) };
        }
        return { ...item, [field]: Math.max(0, Number(rawValue) || 0) };
      })
    );
  }

  function addTier(kind: "ELECTRIC" | "WATER") {
    const setter = kind === "ELECTRIC" ? setElectricTiers : setWaterTiers;
    setter((prev) => {
      const last = prev[prev.length - 1];
      const nextFrom = last ? (last.to !== null ? last.to + 1 : last.from + 50) : 0;
      const updatedPrev = prev.map((t, idx) =>
        idx === prev.length - 1 && t.to === null ? { ...t, to: nextFrom - 1 } : t
      );
      return [
        ...updatedPrev,
        {
          tier: updatedPrev.length + 1,
          from: nextFrom,
          to: null,
          price: last ? last.price + 500 : 2000,
        },
      ];
    });
  }

  function removeTier(kind: "ELECTRIC" | "WATER", index: number) {
    const setter = kind === "ELECTRIC" ? setElectricTiers : setWaterTiers;
    setter((prev) => {
      if (prev.length <= 1) return prev;
      const next = prev.filter((_, idx) => idx !== index).map((t, idx) => ({ ...t, tier: idx + 1 }));
      next[next.length - 1] = { ...next[next.length - 1], to: null };
      return next;
    });
  }

  const effectiveElecUsage =
    calcMode === "USAGE"
      ? Math.max(0, Number(elecUsageInput) || 0)
      : Math.max(0, (Number(elecNew) || 0) - (Number(elecOld) || 0));

  const effectiveWaterUsage =
    calcMode === "USAGE"
      ? Math.max(0, Number(waterUsageInput) || 0)
      : Math.max(0, (Number(waterNew) || 0) - (Number(waterOld) || 0));

  const elecCalc = useMemo(
    () => calculateTieredCost(effectiveElecUsage, electricTiers, "kWh"),
    [effectiveElecUsage, electricTiers]
  );

  const waterCalc = useMemo(
    () => calculateTieredCost(effectiveWaterUsage, waterTiers, "m³"),
    [effectiveWaterUsage, waterTiers]
  );

  const roomRent = Math.max(0, Number(roomRentInput) || 0);
  const serviceFee = Math.max(0, Number(serviceFeeInput) || 0);
  const grandTotal = roomRent + serviceFee + elecCalc.total + waterCalc.total;

  // Tính chênh lệch Điện & Nước giữa Tháng này và Tháng sau
  const eThisVal = Math.max(0, Number(elecThisMonth) || 0);
  const eNextVal = Math.max(0, Number(elecNextMonth) || 0);
  const eDiffUnits = eNextVal - eThisVal;
  const eThisCost = useMemo(
    () => calculateTieredCost(eThisVal, electricTiers, "kWh").total,
    [eThisVal, electricTiers]
  );
  const eNextCost = useMemo(
    () => calculateTieredCost(eNextVal, electricTiers, "kWh").total,
    [eNextVal, electricTiers]
  );
  const eDiffCost = eNextCost - eThisCost;
  const eDiffPct = eThisVal > 0 ? ((eDiffUnits / eThisVal) * 100).toFixed(1) : "0.0";

  const wThisVal = Math.max(0, Number(waterThisMonth) || 0);
  const wNextVal = Math.max(0, Number(waterNextMonth) || 0);
  const wDiffUnits = wNextVal - wThisVal;
  const wThisCost = useMemo(
    () => calculateTieredCost(wThisVal, waterTiers, "m³").total,
    [wThisVal, waterTiers]
  );
  const wNextCost = useMemo(
    () => calculateTieredCost(wNextVal, waterTiers, "m³").total,
    [wNextVal, waterTiers]
  );
  const wDiffCost = wNextCost - wThisCost;
  const wDiffPct = wThisVal > 0 ? ((wDiffUnits / wThisVal) * 100).toFixed(1) : "0.0";

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 text-white shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-400/20 text-amber-300 text-[11px] font-bold mb-2">
              <Calculator className="w-3.5 h-3.5" /> BẢNG ĐƠN GIÁ ĐIỆN – NƯỚC LŨY TIẾN
            </div>
            <h1 className="text-2xl font-extrabold">
              Nhập Đơn Giá Theo Từng Mức &amp; Tính Tiền Điện Nước
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              Tùy chỉnh đơn giá theo từng bậc tiêu thụ kWh / m³ và nhập số sử dụng để tính tiền chi tiết từng bậc.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/landlord/utilities"
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" /> Quay lại Quét đồng hồ
            </Link>
            <button
              type="button"
              onClick={handleResetDefault}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Mẫu mặc định
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" /> {saving ? "Đang lưu..." : "Lưu bảng giá"}
            </button>
          </div>
        </div>

        {msg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-sm flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{msg}</span>
          </div>
        )}

        {/* 2 Bảng nhập đơn giá theo bậc (giống mẫu hình 2) */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {/* BẢNG GIÁ ĐIỆN */}
          <div className="bg-white rounded-2xl border border-amber-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-amber-50 to-orange-50 border-b border-amber-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-neutral-900 flex items-center gap-2">
                  <Zap className="w-5 h-5 text-amber-500" /> BẢNG GIÁ ĐIỆN
                </h2>
                <p className="text-xs text-neutral-500">Đơn vị: VNĐ/kWh • Nhập số điện và đơn giá từng bậc</p>
              </div>
              <button
                type="button"
                onClick={() => addTier("ELECTRIC")}
                className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm bậc
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-500 uppercase">
                  <tr>
                    <th className="px-4 py-3 text-left w-16">Bậc</th>
                    <th className="px-4 py-3 text-left">Số điện tiêu thụ (kWh)</th>
                    <th className="px-4 py-3 text-right">Đơn giá (VNĐ)</th>
                    <th className="px-3 py-3 text-right w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {electricTiers.map((t, idx) => (
                    <tr key={idx} className="hover:bg-amber-50/30">
                      <td className="px-4 py-2.5 font-bold text-amber-700">{t.tier}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5 text-xs">
                          <input
                            type="number"
                            min={0}
                            value={t.from}
                            onChange={(e) => updateTier("ELECTRIC", idx, "from", e.target.value)}
                            className="w-20 px-2 py-1 rounded-lg border border-neutral-300 text-center font-medium"
                          />
                          <span>–</span>
                          {t.to === null ? (
                            <span className="px-2 py-1 rounded-lg bg-amber-50 text-amber-800 font-semibold border border-amber-200">
                              Trở lên (Trên {Math.max(0, t.from - 1)} kWh)
                            </span>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              value={t.to}
                              onChange={(e) => updateTier("ELECTRIC", idx, "to", e.target.value)}
                              className="w-20 px-2 py-1 rounded-lg border border-neutral-300 text-center font-medium"
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step={100}
                          value={t.price}
                          onChange={(e) => updateTier("ELECTRIC", idx, "price", e.target.value)}
                          className="w-28 px-2.5 py-1 rounded-lg border border-neutral-300 text-right font-bold text-neutral-900"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {electricTiers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeTier("ELECTRIC", idx)}
                            className="p-1 text-neutral-400 hover:text-rose-600 cursor-pointer"
                            title="Xóa bậc"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* BẢNG GIÁ NƯỚC */}
          <div className="bg-white rounded-2xl border border-sky-200 shadow-sm overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-sky-50 to-cyan-50 border-b border-sky-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-extrabold text-neutral-900 flex items-center gap-2">
                  <Droplets className="w-5 h-5 text-sky-500" /> BẢNG GIÁ NƯỚC
                </h2>
                <p className="text-xs text-neutral-500">Đơn vị: VNĐ/m³ • Nhập số nước và đơn giá từng bậc</p>
              </div>
              <button
                type="button"
                onClick={() => addTier("WATER")}
                className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm bậc
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-xs text-neutral-500 uppercase">
                  <tr>
                    <th className="px-4 py-3 text-left w-16">Bậc</th>
                    <th className="px-4 py-3 text-left">Số nước tiêu thụ (m³)</th>
                    <th className="px-4 py-3 text-right">Đơn giá (VNĐ)</th>
                    <th className="px-3 py-3 text-right w-12"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {waterTiers.map((t, idx) => (
                    <tr key={idx} className="hover:bg-sky-50/30">
                      <td className="px-4 py-2.5 font-bold text-sky-700">{t.tier}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5 text-xs">
                          <input
                            type="number"
                            min={0}
                            value={t.from}
                            onChange={(e) => updateTier("WATER", idx, "from", e.target.value)}
                            className="w-20 px-2 py-1 rounded-lg border border-neutral-300 text-center font-medium"
                          />
                          <span>–</span>
                          {t.to === null ? (
                            <span className="px-2 py-1 rounded-lg bg-sky-50 text-sky-800 font-semibold border border-sky-200">
                              Trở lên (Trên {Math.max(0, t.from - 1)} m³)
                            </span>
                          ) : (
                            <input
                              type="number"
                              min={0}
                              value={t.to}
                              onChange={(e) => updateTier("WATER", idx, "to", e.target.value)}
                              className="w-20 px-2 py-1 rounded-lg border border-neutral-300 text-center font-medium"
                            />
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={t.price}
                          onChange={(e) => updateTier("WATER", idx, "price", e.target.value)}
                          className="w-28 px-2.5 py-1 rounded-lg border border-neutral-300 text-right font-bold text-neutral-900"
                        />
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {waterTiers.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeTier("WATER", idx)}
                            className="p-1 text-neutral-400 hover:text-rose-600 cursor-pointer"
                            title="Xóa bậc"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Máy tính tiền Điện - Nước theo bậc thang */}
        <div className="bg-white rounded-3xl border border-indigo-200 shadow-sm p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-100 pb-4">
            <div>
              <h2 className="text-lg font-extrabold text-neutral-900 flex items-center gap-2">
                <Receipt className="w-5 h-5 text-indigo-600" /> Tính Tiền Điện – Nước Theo Bảng Giá Bậc Thang
              </h2>
              <p className="text-xs text-neutral-500">
                Nhập số tiêu thụ trực tiếp hoặc nhập chỉ số đồng hồ cũ/mới để tính tự động theo từng bậc.
              </p>
            </div>
            <div className="inline-flex bg-neutral-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setCalcMode("USAGE")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  calcMode === "USAGE" ? "bg-indigo-600 text-white" : "text-neutral-600"
                }`}
              >
                Nhập số tiêu thụ
              </button>
              <button
                type="button"
                onClick={() => setCalcMode("METER")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  calcMode === "METER" ? "bg-indigo-600 text-white" : "text-neutral-600"
                }`}
              >
                Nhập chỉ số Cũ / Mới
              </button>
            </div>
          </div>

          {/* Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {calcMode === "USAGE" ? (
              <>
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5">
                  <label className="block text-xs font-bold text-amber-800 mb-1">
                    Số điện tiêu thụ (kWh)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={elecUsageInput}
                    onChange={(e) => setElecUsageInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm font-bold"
                  />
                </div>
                <div className="bg-sky-50/70 border border-sky-200 rounded-2xl p-3.5">
                  <label className="block text-xs font-bold text-sky-800 mb-1">
                    Số nước tiêu thụ (m³)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={waterUsageInput}
                    onChange={(e) => setWaterUsageInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-sky-300 bg-white text-sm font-bold"
                  />
                </div>
              </>
            ) : (
              <>
                <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-3.5 space-y-1.5">
                  <div className="text-xs font-bold text-amber-800">
                    Điện (Cũ → Mới): {effectiveElecUsage} kWh
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      value={elecOld}
                      onChange={(e) => setElecOld(e.target.value)}
                      placeholder="Cũ"
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-bold"
                    />
                    <input
                      type="number"
                      min={0}
                      value={elecNew}
                      onChange={(e) => setElecNew(e.target.value)}
                      placeholder="Mới"
                      className="px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-bold"
                    />
                  </div>
                </div>
                <div className="bg-sky-50/70 border border-sky-200 rounded-2xl p-3.5 space-y-1.5">
                  <div className="text-xs font-bold text-sky-800">
                    Nước (Cũ → Mới): {effectiveWaterUsage} m³
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0}
                      value={waterOld}
                      onChange={(e) => setWaterOld(e.target.value)}
                      placeholder="Cũ"
                      className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white text-xs font-bold"
                    />
                    <input
                      type="number"
                      min={0}
                      value={waterNew}
                      onChange={(e) => setWaterNew(e.target.value)}
                      placeholder="Mới"
                      className="px-2.5 py-1.5 rounded-lg border border-sky-300 bg-white text-xs font-bold"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tiền phòng (nếu cộng chung)
              </label>
              <input
                type="number"
                min={0}
                step={100000}
                value={roomRentInput}
                onChange={(e) => setRoomRentInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold"
              />
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Phí dịch vụ / Rác / Wifi
              </label>
              <input
                type="number"
                min={0}
                step={10000}
                value={serviceFeeInput}
                onChange={(e) => setServiceFeeInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold"
              />
            </div>
          </div>

          {/* Chi tiết từng bậc */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Chi tiết Điện */}
            <div className="border border-amber-200 rounded-2xl p-4 bg-amber-50/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-amber-800">
                  ⚡ Chi tiết tiền Điện ({effectiveElecUsage} kWh)
                </span>
                <span className="text-base font-extrabold text-amber-700">
                  {formatVND(elecCalc.total)}
                </span>
              </div>
              <div className="space-y-1.5">
                {elecCalc.breakdown.map((b) => (
                  <div
                    key={b.tier}
                    className={`flex items-center justify-between text-xs px-3 py-1.5 rounded-xl border ${
                      b.units > 0
                        ? "bg-white border-amber-200 text-neutral-800"
                        : "bg-white/40 border-neutral-100 text-neutral-400"
                    }`}
                  >
                    <span>
                      Bậc {b.tier} ({b.rangeLabel}): <strong>{b.units}</strong> kWh ×{" "}
                      {formatVND(b.unitPrice)}
                    </span>
                    <span className="font-bold">{formatVND(b.amount)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Chi tiết Nước */}
            <div className="border border-sky-200 rounded-2xl p-4 bg-sky-50/30 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-sky-800">
                  💧 Chi tiết tiền Nước ({effectiveWaterUsage} m³)
                </span>
                <span className="text-base font-extrabold text-sky-700">
                  {formatVND(waterCalc.total)}
                </span>
              </div>
              <div className="space-y-1.5">
                {waterCalc.breakdown.map((b) => (
                  <div
                    key={b.tier}
                    className={`flex items-center justify-between text-xs px-3 py-1.5 rounded-xl border ${
                      b.units > 0
                        ? "bg-white border-sky-200 text-neutral-800"
                        : "bg-white/40 border-neutral-100 text-neutral-400"
                    }`}
                  >
                    <span>
                      Bậc {b.tier} ({b.rangeLabel}): <strong>{b.units}</strong> m³ ×{" "}
                      {formatVND(b.unitPrice)}
                    </span>
                    <span className="font-bold">{formatVND(b.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Tổng cộng */}
          <div className="bg-gradient-to-r from-slate-900 to-indigo-950 rounded-2xl p-4 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="text-xs text-slate-300">
              {loading
                ? "Đang tải cấu hình giá..."
                : `Tổng hợp: Điện ${formatVND(elecCalc.total)} + Nước ${formatVND(waterCalc.total)}${
                    roomRent > 0 ? ` + Phòng ${formatVND(roomRent)}` : ""
                  }${serviceFee > 0 ? ` + DV ${formatVND(serviceFee)}` : ""}`}
            </div>
            <div className="text-xl font-extrabold text-amber-400">
              Tổng cộng: {formatVND(grandTotal)}
            </div>
          </div>
        </div>

        {/* So sánh mức độ chênh lệch giữa Tháng này & Tháng sau */}
        <div className="bg-white rounded-3xl border border-violet-200 shadow-sm p-5 space-y-4">
          <div className="border-b border-neutral-100 pb-3">
            <h2 className="text-lg font-extrabold text-neutral-900 flex items-center gap-2">
              <ArrowLeftRight className="w-5 h-5 text-violet-600" /> So Sánh Mức Độ Chênh Lệch Tháng Này &amp; Tháng Sau
            </h2>
            <p className="text-xs text-neutral-500">
              Nhập số điện (kWh) và số nước (m³) giữa 2 tháng để xem mức chênh lệch tiêu thụ và tiền chênh lệch theo bảng giá bậc thang.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Chênh lệch Điện */}
            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-amber-800 flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-500" /> Chênh lệch Điện (kWh)
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                    eDiffUnits > 0
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : eDiffUnits < 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                  }`}
                >
                  {eDiffUnits > 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : eDiffUnits < 0 ? (
                    <TrendingDown className="w-3.5 h-3.5" />
                  ) : null}
                  {eDiffUnits > 0 ? `+${eDiffUnits}` : eDiffUnits} kWh ({eDiffUnits > 0 ? `+${eDiffPct}` : eDiffPct}%)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Tháng này (kWh)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={elecThisMonth}
                    onChange={(e) => setElecThisMonth(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm font-bold"
                  />
                  <div className="text-[11px] text-amber-800 mt-1 font-medium">
                    Tiền điện: <strong>{formatVND(eThisCost)}</strong>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Tháng sau (kWh)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={elecNextMonth}
                    onChange={(e) => setElecNextMonth(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm font-bold"
                  />
                  <div className="text-[11px] text-amber-800 mt-1 font-medium">
                    Tiền điện: <strong>{formatVND(eNextCost)}</strong>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-amber-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-700">Chênh lệch tiền Điện:</span>
                <span
                  className={`font-extrabold text-sm ${
                    eDiffCost > 0
                      ? "text-rose-600"
                      : eDiffCost < 0
                      ? "text-emerald-600"
                      : "text-neutral-700"
                  }`}
                >
                  {eDiffCost > 0 ? `+${formatVND(eDiffCost)}` : formatVND(eDiffCost)}
                </span>
              </div>
            </div>

            {/* Chênh lệch Nước */}
            <div className="rounded-2xl border border-sky-200 bg-sky-50/40 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-sky-800 flex items-center gap-1.5">
                  <Droplets className="w-4 h-4 text-sky-500" /> Chênh lệch Nước (m³)
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${
                    wDiffUnits > 0
                      ? "bg-rose-50 text-rose-700 border-rose-200"
                      : wDiffUnits < 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                  }`}
                >
                  {wDiffUnits > 0 ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : wDiffUnits < 0 ? (
                    <TrendingDown className="w-3.5 h-3.5" />
                  ) : null}
                  {wDiffUnits > 0 ? `+${wDiffUnits}` : wDiffUnits} m³ ({wDiffUnits > 0 ? `+${wDiffPct}` : wDiffPct}%)
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Tháng này (m³)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={waterThisMonth}
                    onChange={(e) => setWaterThisMonth(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-sky-300 bg-white text-sm font-bold"
                  />
                  <div className="text-[11px] text-sky-800 mt-1 font-medium">
                    Tiền nước: <strong>{formatVND(wThisCost)}</strong>
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-neutral-600 mb-1">
                    Tháng sau (m³)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={waterNextMonth}
                    onChange={(e) => setWaterNextMonth(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-sky-300 bg-white text-sm font-bold"
                  />
                  <div className="text-[11px] text-sky-800 mt-1 font-medium">
                    Tiền nước: <strong>{formatVND(wNextCost)}</strong>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-xl border border-sky-200 px-3.5 py-2.5 flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-700">Chênh lệch tiền Nước:</span>
                <span
                  className={`font-extrabold text-sm ${
                    wDiffCost > 0
                      ? "text-rose-600"
                      : wDiffCost < 0
                      ? "text-emerald-600"
                      : "text-neutral-700"
                  }`}
                >
                  {wDiffCost > 0 ? `+${formatVND(wDiffCost)}` : formatVND(wDiffCost)}
                </span>
              </div>
            </div>
          </div>

          <div className="bg-violet-50 border border-violet-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <span className="font-bold text-violet-900">
              Tổng chênh lệch Điện + Nước giữa Tháng này &amp; Tháng sau:
            </span>
            <span
              className={`text-base font-extrabold ${
                eDiffCost + wDiffCost > 0
                  ? "text-rose-600"
                  : eDiffCost + wDiffCost < 0
                  ? "text-emerald-600"
                  : "text-neutral-700"
              }`}
            >
              {eDiffCost + wDiffCost > 0
                ? `+${formatVND(eDiffCost + wDiffCost)}`
                : formatVND(eDiffCost + wDiffCost)}{" "}
              ({eDiffUnits > 0 ? `+${eDiffUnits}` : eDiffUnits} kWh •{" "}
              {wDiffUnits > 0 ? `+${wDiffUnits}` : wDiffUnits} m³)
            </span>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
