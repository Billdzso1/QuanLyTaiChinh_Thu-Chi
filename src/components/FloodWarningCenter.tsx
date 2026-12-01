"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CloudRain,
  Waves,
  AlertTriangle,
  RefreshCw,
  CheckCircle2,
  ShieldAlert,
  Camera,
  MapPin,
  Clock,
  ChevronDown,
  ChevronUp,
  Wrench,
  MessageSquare,
  X,
  Thermometer,
  Droplets,
  Sparkles,
} from "lucide-react";
import {
  DistrictWeatherItem,
  FLOOD_REPORT_SEVERITY_META,
  FloodLiveReport,
  FloodReportSeverity,
  SaigonTideStatus,
} from "@/lib/floodSafety";
import { AttachmentPreviewModal } from "./AttachmentPreviewModal";

export interface FloodAlertsPayload {
  weatherByDistrict: DistrictWeatherItem[];
  weatherSource: "OPEN_METEO_LIVE" | "FALLBACK";
  fetchedAt: string;
  tideInfo: SaigonTideStatus;
  reports: FloodLiveReport[];
  activeReports: FloodLiveReport[];
  properties: { id: string; name: string; district: string; address: string }[];
}

export function FloodWarningCenter({
  portalContext,
  compactChatMode = false,
  externalData,
  onDataUpdated,
}: {
  portalContext: "LANDLORD" | "SALES" | "CHAT";
  compactChatMode?: boolean;
  externalData?: FloodAlertsPayload | null;
  onDataUpdated?: (data: FloodAlertsPayload) => void;
}) {
  const [internalData, setInternalData] = useState<FloodAlertsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [showAllDistricts, setShowAllDistricts] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const [reportForm, setReportForm] = useState<{
    propertyId: string;
    customPropertyName: string;
    district: string;
    severity: FloodReportSeverity;
    imageUrl: string;
    note: string;
    pumpActivated: boolean;
  }>({
    propertyId: "",
    customPropertyName: "",
    district: "Bình Thạnh",
    severity: "FROM_15_30",
    imageUrl: "",
    note: "",
    pumpActivated: false,
  });
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState("");

  const data = externalData || internalData;

  async function fetchAlerts(forceRefresh = false) {
    setLoading(true);
    try {
      const res = await fetch(`/api/flood-alerts${forceRefresh ? "?refresh=1" : ""}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const parsed: FloodAlertsPayload = await res.json();
        setInternalData(parsed);
        onDataUpdated?.(parsed);
        if (!reportForm.propertyId && parsed.properties?.[0]) {
          setReportForm((f) => ({
            ...f,
            propertyId: parsed.properties[0].id,
            district: parsed.properties[0].district,
          }));
        }
      }
    } catch {
      // Ignore transient errors
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!externalData) {
      fetchAlerts(false);
    } else if (!reportForm.propertyId && externalData.properties?.[0]) {
      setReportForm((f) => ({
        ...f,
        propertyId: externalData.properties[0].id,
        district: externalData.properties[0].district,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalData]);

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.url) {
        setReportForm((f) => ({ ...f, imageUrl: d.url }));
      }
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function handleSubmitReport(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedbackMsg("");
    try {
      const isCustom = reportForm.propertyId === "__CUSTOM__";
      const res = await fetch("/api/flood-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: isCustom ? "" : reportForm.propertyId,
          propertyName: isCustom ? reportForm.customPropertyName : undefined,
          district: reportForm.district,
          severity: reportForm.severity,
          imageUrl: reportForm.imageUrl || null,
          note: reportForm.note,
          pumpActivated: reportForm.pumpActivated,
        }),
      });
      if (res.ok) {
        setShowReportModal(false);
        setReportForm((f) => ({ ...f, imageUrl: "", note: "", customPropertyName: "" }));
        setFeedbackMsg(
          "Đã phát cảnh báo ngập 1 chạm lên Cổng Chủ trọ, Lịch dẫn Sales và Nhóm Chat Chung!"
        );
        await fetchAlerts(false);
        setTimeout(() => setFeedbackMsg(""), 6000);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleReportAction(id: string, action: "ACTIVATE_PUMP" | "RESOLVE") {
    const res = await fetch("/api/flood-alerts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action }),
    });
    if (res.ok) {
      await fetchAlerts(false);
    }
  }

  const activeReports = data?.activeReports || [];
  const tide = data?.tideInfo;
  const weatherList = data?.weatherByDistrict || [];
  const rainyDistricts = weatherList.filter((w) => w.rainLevel !== "NONE");
  const prioritizedWeather = [...weatherList].sort((a, b) => {
    const score = (x: DistrictWeatherItem) =>
      (x.rainLevel === "HEAVY" ? 100 : x.rainLevel === "MODERATE" ? 60 : x.rainLevel === "LIGHT" ? 30 : 0) +
      (x.tideSensitive ? 10 : 0) +
      x.precipProbPct * 0.1;
    return score(b) - score(a);
  });
  const displayedWeather = showAllDistricts ? prioritizedWeather : prioritizedWeather.slice(0, 6);

  // Chế độ gọn trên trang /chat
  if (compactChatMode) {
    return (
      <>
        <div className="rounded-2xl border border-indigo-200/90 bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 px-4 py-3 text-white shadow-md flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-400/20 border border-cyan-400/40 text-cyan-200 font-bold">
              <Waves className="w-3.5 h-3.5 animate-pulse" />
              Triều cường TP.HCM: {tide ? `${tide.estimatedPeakMeter}m (${tide.eveningPeakWindow})` : "Đang tải..."}
            </span>
            {activeReports.length > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/25 border border-rose-400/50 text-rose-200 font-bold">
                <AlertTriangle className="w-3.5 h-3.5" />
                Đang có {activeReports.length} điểm báo ngập ({activeReports.map((r) => r.propertyName).join(", ")})
              </span>
            ) : (
              <span className="text-slate-300">
                {rainyDistricts.length > 0
                  ? `${rainyDistricts.length} quận đang có mưa (${rainyDistricts.map((d) => d.district).slice(0, 3).join(", ")})`
                  : "Toàn hệ thống khu trọ hiện khô ráo, an toàn di chuyển"}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowReportModal(true)}
            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5" /> Báo ngập khu trọ 1 chạm
          </button>
        </div>

        {renderReportModal()}
        <AttachmentPreviewModal
          url={previewImg}
          title="Ảnh minh chứng hiện trường ngập"
          onClose={() => setPreviewImg(null)}
        />
      </>
    );
  }

  function renderReportModal() {
    if (!showReportModal) return null;
    const propsList = data?.properties || [];
    const isCustom = reportForm.propertyId === "__CUSTOM__";

    return (
      <div
        className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        onClick={() => setShowReportModal(false)}
      >
        <div
          className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-indigo-200 my-6"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 p-5 text-white flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-500/25 border border-rose-400/40 text-[10px] font-bold uppercase tracking-wider text-rose-200">
                <ShieldAlert className="w-3 h-3" /> Cảnh báo tức thời 3 kênh
              </div>
              <h3 className="text-base font-extrabold">Báo Ngập Khu Trọ 1 Chạm</h3>
              <p className="text-xs text-slate-300">
                Tự động hiện cảnh báo trên Cổng Chủ trọ (/landlord), Lịch dẫn khách (/sales) &amp; bắn tin vào Nhóm Chat Chung (/chat)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowReportModal(false)}
              className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmitReport} className="p-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-extrabold text-slate-900 mb-1">
                  1. Chọn Khu nhà / Tòa nhà đang ngập *
                </label>
                <select
                  value={reportForm.propertyId}
                  onChange={(e) => {
                    const val = e.target.value;
                    const found = propsList.find((p) => p.id === val);
                    setReportForm((f) => ({
                      ...f,
                      propertyId: val,
                      district: found ? found.district : f.district,
                    }));
                  }}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white font-semibold"
                >
                  {propsList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.district} ({p.address})
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Điểm ngập trên tuyến đường dẫn khách khác...</option>
                </select>
              </div>

              {isCustom && (
                <>
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">Tên tuyến đường / Điểm ngập *</label>
                    <input
                      required
                      value={reportForm.customPropertyName}
                      onChange={(e) => setReportForm((f) => ({ ...f, customPropertyName: e.target.value }))}
                      placeholder="VD: Ngã tư Nguyễn Hữu Cảnh - D1"
                      className="w-full border border-slate-300 rounded-xl px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">Thuộc Quận *</label>
                    <input
                      required
                      value={reportForm.district}
                      onChange={(e) => setReportForm((f) => ({ ...f, district: e.target.value }))}
                      placeholder="VD: Bình Thạnh, Quận 7..."
                      className="w-full border border-slate-300 rounded-xl px-3 py-2"
                    />
                  </div>
                </>
              )}
            </div>

            <div className="space-y-2">
              <label className="block font-extrabold text-slate-900">
                2. Chọn mức độ ngập thực tế (1 chạm) *
              </label>
              <div className="grid grid-cols-1 gap-2">
                {(["UNDER_15", "FROM_15_30", "OVER_35"] as FloodReportSeverity[]).map((sev) => {
                  const m = FLOOD_REPORT_SEVERITY_META[sev];
                  const selected = reportForm.severity === sev;
                  return (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setReportForm((f) => ({ ...f, severity: sev }))}
                      className={`text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                        selected
                          ? `${m.cardCls} ring-2 ring-indigo-600 shadow-sm`
                          : "border-slate-200 bg-white hover:border-indigo-300"
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="font-extrabold text-slate-900">{m.label}</div>
                        <div className="text-[11px] text-slate-600">{m.vehicleImpact}</div>
                      </div>
                      {selected && <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/40 hover:bg-indigo-50 text-indigo-800 font-bold cursor-pointer">
                <Camera className="w-4 h-4 text-indigo-600" />
                <span>
                  {uploadingPhoto
                    ? "Đang tải ảnh..."
                    : reportForm.imageUrl
                      ? "Đã đính kèm ảnh minh chứng ✓"
                      : "Đính kèm ảnh ngập thực tế"}
                </span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
                <input
                  type="checkbox"
                  checked={reportForm.pumpActivated}
                  onChange={(e) => setReportForm((f) => ({ ...f, pumpActivated: e.target.checked }))}
                />
                <span>Đã bật máy bơm / lắp vách chắn hầm</span>
              </label>
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">Ghi chú nhanh tại hiện trường</label>
              <input
                value={reportForm.note}
                onChange={(e) => setReportForm((f) => ({ ...f, note: e.target.value }))}
                placeholder="VD: Nước triều đang lên nhanh đầu hẻm, khách đi hướng đường phụ..."
                className="w-full border border-slate-300 rounded-xl px-3 py-2"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowReportModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-700 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingPhoto}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white font-extrabold shadow-md shadow-indigo-500/25 hover:brightness-110 transition cursor-pointer disabled:opacity-60"
              >
                {submitting ? "Đang phát cảnh báo..." : "Phát Cảnh Báo Ngập Ngay"}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div id="flood-center" className="rounded-3xl border border-indigo-200/80 bg-white shadow-sm overflow-hidden scroll-mt-20">
      {/* Header Banner: Indigo 950 -> Sky 950 */}
      <div className="relative overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 p-5 text-white">
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "radial-gradient(circle at 88% 20%, rgba(34,211,238,0.45), transparent 45%), radial-gradient(circle at 12% 85%, rgba(99,102,241,0.4), transparent 45%)",
          }}
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-400/35 text-[11px] font-bold uppercase tracking-wider text-cyan-200">
                <Sparkles className="w-3 h-3" /> FloodRoute Real-Time Center
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-semibold text-sky-200">
                <CloudRain className="w-3 h-3" /> Open-Meteo TP.HCM + Chu kỳ Triều cường Âm lịch
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
              Trung tâm Cảnh báo Mưa – Triều cường TP.HCM &amp; Báo ngập 1 chạm
            </h2>
            {tide && (
              <p className="text-xs text-slate-300 max-w-3xl">
                {tide.advisory}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fetchAlerts(true)}
              disabled={loading}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-cyan-200 text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
              title="Cập nhật dữ liệu mưa thực tế từ Open-Meteo"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Làm mới thời tiết
            </button>

            <button
              type="button"
              onClick={() => setShowReportModal(true)}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-500 to-indigo-600 hover:brightness-110 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-[0_0_24px_rgba(34,211,238,0.35)] transition cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" /> Báo ngập khu trọ 1 chạm
            </button>
          </div>
        </div>

        {/* Lunar Tide Status Strip */}
        {tide && (
          <div className="relative z-10 mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div className="rounded-2xl bg-white/[0.08] border border-white/15 px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-cyan-200/80 font-semibold">Lịch Âm &amp; Chu kỳ</div>
                <div className="font-extrabold text-white mt-0.5">{tide.lunarDateLabel}</div>
                <div className="text-[11px] text-slate-300 truncate">{tide.cycleName}</div>
              </div>
              <Waves className="w-5 h-5 text-cyan-300 shrink-0" />
            </div>

            <div className="rounded-2xl bg-white/[0.08] border border-white/15 px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-cyan-200/80 font-semibold">Đỉnh triều Phú An / Nhà Bè</div>
                <div className="font-black text-cyan-300 text-base tabular-nums mt-0.5">
                  {tide.estimatedPeakMeter}m
                </div>
                <div className="text-[11px] text-amber-200 font-semibold">{tide.alarmLabel}</div>
              </div>
              <Droplets className="w-5 h-5 text-sky-300 shrink-0" />
            </div>

            <div className="rounded-2xl bg-white/[0.08] border border-white/15 px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-cyan-200/80 font-semibold">Khung giờ đỉnh triều hôm nay</div>
                <div className="font-bold text-white mt-0.5">Sáng: {tide.morningPeakWindow}</div>
                <div className="font-bold text-amber-300">Chiều tối: {tide.eveningPeakWindow}</div>
              </div>
              <Clock className="w-5 h-5 text-amber-300 shrink-0" />
            </div>

            <div className="rounded-2xl bg-white/[0.08] border border-white/15 px-3.5 py-2.5 flex items-center justify-between">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-cyan-200/80 font-semibold">Điểm báo ngập thực tế</div>
                <div className="font-black text-white text-base mt-0.5">
                  {activeReports.length > 0 ? (
                    <span className="text-rose-300">{activeReports.length} khu đang ngập</span>
                  ) : (
                    <span className="text-emerald-300">0 điểm ngập</span>
                  )}
                </div>
                <div className="text-[11px] text-slate-300">
                  {rainyDistricts.length > 0 ? `${rainyDistricts.length} quận đang mưa` : "Các quận tạnh ráo"}
                </div>
              </div>
              <MapPin className="w-5 h-5 text-indigo-300 shrink-0" />
            </div>
          </div>
        )}
      </div>

      {feedbackMsg && (
        <div className="mx-5 mt-4 p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center justify-between">
          <span>✅ {feedbackMsg}</span>
          <Link href="/chat" className="text-indigo-700 underline inline-flex items-center gap-1">
            <MessageSquare className="w-3.5 h-3.5" /> Xem Nhóm Chat
          </Link>
        </div>
      )}

      {/* Active 1-Tap Flood Reports Banner */}
      {activeReports.length > 0 && (
        <div className="p-4 sm:p-5 bg-gradient-to-r from-rose-50/70 via-amber-50/50 to-indigo-50/50 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-extrabold text-rose-800 flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-ping" />
              <span>CẢNH BÁO NGẬP KHU TRỌ ĐANG HOẠT ĐỘNG ({activeReports.length})</span>
            </div>
            {portalContext === "LANDLORD" && (
              <Link
                href="/landlord/operations?tab=SOS"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-[11px] font-bold shadow-xs"
              >
                <Wrench className="w-3.5 h-3.5" /> Gọi Thợ Bơm Chống Ngập SOS 24/7
              </Link>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeReports.map((rep) => {
              const meta = FLOOD_REPORT_SEVERITY_META[rep.severity];
              return (
                <div
                  key={rep.id}
                  className={`rounded-2xl border p-4 shadow-xs space-y-2.5 ${meta.cardCls}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${meta.badgeCls}`}>
                          {meta.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white/90 border border-slate-200 text-slate-700 text-[10px] font-bold">
                          {rep.district}
                        </span>
                      </div>
                      <div className="font-extrabold text-sm text-slate-900 mt-1.5">{rep.propertyName}</div>
                      <div className="text-[11px] text-slate-600">
                        Báo bởi <strong>{rep.reportedByName}</strong> lúc{" "}
                        {new Date(rep.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                      </div>
                    </div>

                    {rep.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={rep.imageUrl}
                        alt={rep.propertyName}
                        onClick={() => setPreviewImg(rep.imageUrl || null)}
                        className="w-16 h-14 rounded-xl object-cover border border-indigo-300 cursor-pointer hover:opacity-90 shrink-0"
                        title="Bấm xem ảnh hiện trường"
                      />
                    )}
                  </div>

                  <div className="p-2.5 rounded-xl bg-white/85 border border-slate-200/80 text-[11px] text-slate-800 space-y-1">
                    {portalContext === "LANDLORD" ? (
                      <div>
                        <strong className="text-indigo-700">Khuyến nghị Chủ trọ:</strong> {meta.landlordAction}
                      </div>
                    ) : (
                      <div>
                        <strong className="text-indigo-700">Lưu ý dẫn khách (/sales):</strong> {meta.vehicleImpact}
                      </div>
                    )}
                    {rep.note && (
                      <div className="text-slate-600">
                        <strong>Hiện trường:</strong> {rep.note}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {rep.pumpActivated ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" />
                        Đã bật máy bơm &amp; chắn hầm {rep.pumpActivatedBy ? `(${rep.pumpActivatedBy})` : ""}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleReportAction(rep.id, "ACTIVATE_PUMP")}
                        className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-[11px] font-bold cursor-pointer shadow-xs hover:brightness-110"
                      >
                        🛡️ Xác nhận đã bật bơm / chắn hầm
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleReportAction(rep.id, "RESOLVE")}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold cursor-pointer"
                    >
                      ✓ Nước đã rút an toàn
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Open-Meteo Real-Time District Grid */}
      <div className="p-4 sm:p-5 bg-slate-50/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
            <CloudRain className="w-4 h-4 text-indigo-600" />
            <span>Quan trắc Mưa &amp; Nguy cơ Ngập theo Quận TP.HCM (Open-Meteo Live)</span>
          </div>
          <button
            type="button"
            onClick={() => setShowAllDistricts((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-800 cursor-pointer"
          >
            {showAllDistricts ? (
              <>
                Thu gọn <ChevronUp className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                Xem tất cả {weatherList.length} Quận <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {displayedWeather.map((w) => {
            const rainBadge =
              w.rainLevel === "HEAVY"
                ? "bg-rose-100 text-rose-700 border-rose-200"
                : w.rainLevel === "MODERATE"
                  ? "bg-amber-100 text-amber-800 border-amber-200"
                  : w.rainLevel === "LIGHT"
                    ? "bg-sky-100 text-sky-700 border-sky-200"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200";

            return (
              <div
                key={w.district}
                className="rounded-2xl bg-white border border-slate-200/90 p-3 flex flex-col justify-between gap-2 hover:border-indigo-300 transition shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-extrabold text-xs text-slate-900 flex items-center gap-1.5">
                      <span>{w.district}</span>
                      {w.tideSensitive && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[9px] font-bold">
                          Vùng triều
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5 line-clamp-1" title={w.hotspots}>
                      Điểm trũng: {w.hotspots}
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${rainBadge}`}>
                    {w.weatherLabel}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-600 pt-1.5 border-t border-slate-100">
                  <span className="inline-flex items-center gap-1 font-semibold">
                    <Thermometer className="w-3 h-3 text-indigo-500" /> {w.temperatureC}°C
                  </span>
                  <span>
                    Lượng mưa: <strong className="text-slate-900">{w.rainMm}mm</strong>
                  </span>
                  <span>
                    XS mưa: <strong className="text-sky-700">{w.precipProbPct}%</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {renderReportModal()}
      <AttachmentPreviewModal
        url={previewImg}
        title="Ảnh minh chứng hiện trường ngập"
        onClose={() => setPreviewImg(null)}
      />
    </div>
  );
}
