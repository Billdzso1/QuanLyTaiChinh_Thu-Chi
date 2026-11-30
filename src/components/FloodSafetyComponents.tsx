"use client";

import React, { useState } from "react";
import {
  ShieldCheck,
  Waves,
  Zap,
  Bike,
  Gauge,
  CheckCircle2,
  SlidersHorizontal,
  X,
  AlertTriangle,
  Sparkles,
  Navigation,
} from "lucide-react";
import {
  FLOOD_INFRA_LEVELS,
  FloodInfraLevel,
  FloodLiveReport,
  FloodSafetyProfile,
  VEHICLE_FILTER_OPTIONS,
  VehicleSafetyFilter,
  FLOOD_REPORT_SEVERITY_META,
} from "@/lib/floodSafety";

export function VehicleSafetyFilterBar({
  value,
  onChange,
  matchedCount,
  totalCount,
}: {
  value: VehicleSafetyFilter;
  onChange: (next: VehicleSafetyFilter) => void;
  matchedCount?: number;
  totalCount?: number;
}) {
  const activeOpt = VEHICLE_FILTER_OPTIONS.find((o) => o.id === value) || VEHICLE_FILTER_OPTIONS[0];

  function getIcon(id: VehicleSafetyFilter) {
    if (id === "SCOOTER_18") return <Gauge className="w-3.5 h-3.5" />;
    if (id === "EV_22") return <Zap className="w-3.5 h-3.5" />;
    if (id === "MANUAL_28") return <Bike className="w-3.5 h-3.5" />;
    if (id === "ANTI_FLOOD_PRO") return <ShieldCheck className="w-3.5 h-3.5" />;
    return <Waves className="w-3.5 h-3.5" />;
  }

  return (
    <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-r from-slate-50 via-indigo-50/50 to-cyan-50/60 p-3.5 shadow-xs space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-900">
          <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-xs">
            <ShieldCheck className="w-3.5 h-3.5" />
          </span>
          <span>Bộ lọc Phòng An Toàn Hầm Xe &amp; Chống Ngập theo dòng xe khách thuê</span>
        </div>
        {matchedCount !== undefined && totalCount !== undefined && value !== "ALL" && (
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white text-[11px] font-bold shadow-xs">
            Đạt chuẩn an toàn: {matchedCount}/{totalCount} phòng
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {VEHICLE_FILTER_OPTIONS.map((opt) => {
          const isSelected = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChange(opt.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all duration-200 cursor-pointer ${
                isSelected
                  ? "bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white shadow-md shadow-indigo-500/25 -translate-y-0.5"
                  : "bg-white text-slate-700 border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50"
              }`}
            >
              {getIcon(opt.id)}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      {value !== "ALL" && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-950 bg-white/85 border border-indigo-100 rounded-xl px-3 py-1.5">
          <span>
            <strong>Dòng xe tham chiếu:</strong> {activeOpt.examples} • Tự động ẩn các khu vực vượt ngưỡng{" "}
            <strong className="text-indigo-700">&lt;{activeOpt.maxSafeCm}cm</strong> hoặc đang có cảnh báo ngập sâu.
          </span>
          <button
            type="button"
            onClick={() => onChange("ALL")}
            className="text-indigo-600 hover:text-indigo-800 font-bold underline cursor-pointer"
          >
            Bỏ lọc xe
          </button>
        </div>
      )}
    </div>
  );
}

export function FloodProfileBadge({
  profile,
  activeReport,
  onEditClick,
  compact = false,
}: {
  profile: FloodSafetyProfile;
  activeReport?: FloodLiveReport;
  onEditClick?: () => void;
  compact?: boolean;
}) {
  const meta = FLOOD_INFRA_LEVELS[profile.level] || FLOOD_INFRA_LEVELS.HIGH_DRY;
  const safeScooter = profile.maxWaterCm < 18 && (!activeReport || activeReport.estimatedCm < 18);
  const safeEv = profile.maxWaterCm < 22 && (!activeReport || activeReport.estimatedCm < 22);

  return (
    <div className="space-y-1.5">
      {activeReport && (
        <div
          className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold animate-pulse ${
            FLOOD_REPORT_SEVERITY_META[activeReport.severity].badgeCls
          }`}
        >
          <span className="inline-flex items-center gap-1 truncate">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            Đang báo ngập: {FLOOD_REPORT_SEVERITY_META[activeReport.severity].shortLabel}
          </span>
          {activeReport.pumpActivated && (
            <span className="px-1.5 py-0.5 rounded bg-indigo-700 text-white text-[10px] shrink-0">
              Đã bật bơm
            </span>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-bold ${meta.badgeCls}`}
          title={meta.desc}
        >
          <span className={`w-2 h-2 rounded-full ${meta.dotCls}`} />
          <span>{compact ? meta.shortLabel : meta.label}</span>
        </span>

        {onEditClick && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onEditClick();
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-300 text-[10px] font-bold transition cursor-pointer"
            title="Cấu hình hạ tầng chống ngập & an toàn hầm xe"
          >
            <SlidersHorizontal className="w-3 h-3" /> Hồ sơ chống ngập
          </button>
        )}
      </div>

      {!compact && (
        <div className="flex flex-wrap items-center gap-1 text-[10px]">
          {profile.hasFloodBarrier && (
            <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200/70 font-semibold">
              🛡️ Vách chắn hầm
            </span>
          )}
          {profile.hasAutoPump && (
            <span className="px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-800 border border-cyan-200/70 font-semibold">
              ⚙️ Máy bơm tự động
            </span>
          )}
          {profile.evChargingSafe && (
            <span className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/70 font-semibold">
              ⚡ Ổ sạc xe điện cao
            </span>
          )}
          {safeScooter ? (
            <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/70 font-semibold">
              ✓ An toàn Xe ga &lt;18cm
            </span>
          ) : safeEv ? (
            <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200/70 font-semibold">
              ✓ Phù hợp Xe điện &amp; Xe số
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200/70 font-semibold">
              Chỉ Xe số gầm cao &lt;28cm
            </span>
          )}
        </div>
      )}

      {!compact && profile.safeRouteNote && (
        <div className="text-[11px] text-slate-600 flex items-start gap-1">
          <Navigation className="w-3 h-3 text-indigo-500 shrink-0 mt-0.5" />
          <span className="line-clamp-1">{profile.safeRouteNote}</span>
        </div>
      )}
    </div>
  );
}

export function FloodProfileConfigModal({
  open,
  targetType,
  targetId,
  targetTitle,
  initialProfile,
  hasRoomOverride,
  onClose,
  onSaved,
}: {
  open: boolean;
  targetType: "PROPERTY" | "ROOM";
  targetId: string;
  targetTitle: string;
  initialProfile: FloodSafetyProfile;
  hasRoomOverride?: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [level, setLevel] = useState<FloodInfraLevel>(initialProfile.level);
  const [maxWaterCm, setMaxWaterCm] = useState<string>(String(initialProfile.maxWaterCm));
  const [hasFloodBarrier, setHasFloodBarrier] = useState<boolean>(initialProfile.hasFloodBarrier);
  const [hasAutoPump, setHasAutoPump] = useState<boolean>(initialProfile.hasAutoPump);
  const [hasElevatedParking, setHasElevatedParking] = useState<boolean>(initialProfile.hasElevatedParking);
  const [evChargingSafe, setEvChargingSafe] = useState<boolean>(initialProfile.evChargingSafe);
  const [safeRouteNote, setSafeRouteNote] = useState<string>(initialProfile.safeRouteNote || "");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErr("");
    try {
      const res = await fetch("/api/flood-safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          targetId,
          level,
          maxWaterCm: Number(maxWaterCm),
          hasFloodBarrier,
          hasAutoPump,
          hasElevatedParking,
          evChargingSafe,
          safeRouteNote,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(d.error || "Không thể lưu hồ sơ chống ngập");
        return;
      }
      onSaved();
      onClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleResetRoomInherit() {
    setSaving(true);
    try {
      const res = await fetch("/api/flood-safety", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType: "ROOM",
          targetId,
          inheritFromProperty: true,
        }),
      });
      if (res.ok) {
        onSaved();
        onClose();
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl border border-indigo-200 my-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 p-5 text-white flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-400/35 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
              <Sparkles className="w-3 h-3" /> Hồ sơ Chống ngập &amp; An toàn Hầm xe
            </div>
            <h3 className="text-base font-extrabold text-white">
              {targetType === "PROPERTY" ? "Khu nhà: " : "Phòng: "}
              <span className="text-cyan-300">{targetTitle}</span>
            </h3>
            <p className="text-xs text-slate-300">
              Đồng bộ trực tiếp sang Cổng Chủ trọ (/landlord) &amp; Bộ lọc tư vấn xe khách thuê (/sales)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {err && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
              {err}
            </div>
          )}

          <div className="space-y-2">
            <label className="block font-extrabold text-slate-900">
              1. Phân hạng Hạ tầng Chống ngập của {targetType === "PROPERTY" ? "Khu nhà" : "Phòng"} *
            </label>
            <div className="grid grid-cols-1 gap-2">
              {(Object.keys(FLOOD_INFRA_LEVELS) as FloodInfraLevel[]).map((key) => {
                const item = FLOOD_INFRA_LEVELS[key];
                const active = level === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setLevel(key);
                      setMaxWaterCm(String(item.maxWaterCm));
                      if (key === "BARRIER_PUMP") {
                        setHasFloodBarrier(true);
                        setHasAutoPump(true);
                      } else if (key === "HIGH_DRY") {
                        setHasElevatedParking(true);
                      }
                    }}
                    className={`text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-start justify-between gap-3 ${
                      active
                        ? "border-indigo-500 bg-gradient-to-r from-indigo-50/90 to-cyan-50/70 shadow-sm ring-1 ring-indigo-500"
                        : "border-slate-200 bg-white hover:border-indigo-300"
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900 flex items-center gap-2">
                        <span className={`w-2.5 h-2.5 rounded-full ${item.dotCls}`} />
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-500">{item.desc}</div>
                    </div>
                    {active && <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Mức đọng nước tối đa lịch sử (cm)
              </label>
              <input
                type="number"
                min={0}
                max={60}
                value={maxWaterCm}
                onChange={(e) => setMaxWaterCm(e.target.value)}
                className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white font-bold text-indigo-700"
              />
              <div className="text-[10px] text-slate-500 mt-1">
                Ngưỡng lọc: Xe ga &lt;18cm • Xe điện &lt;22cm • Xe số &lt;28cm
              </div>
            </div>
            <div className="space-y-1.5 pt-1">
              <div className="font-bold text-slate-800">Trang bị bảo vệ hầm / bãi xe:</div>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={hasFloodBarrier}
                  onChange={(e) => setHasFloodBarrier(e.target.checked)}
                />
                <span>Có vách chắn nước cửa hầm / cổng</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={hasAutoPump}
                  onChange={(e) => setHasAutoPump(e.target.checked)}
                />
                <span>Có máy bơm chìm tự động công suất lớn</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={hasElevatedParking}
                  onChange={(e) => setHasElevatedParking(e.target.checked)}
                />
                <span>Sân để xe tôn nền cao ráo</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={evChargingSafe}
                  onChange={(e) => setEvChargingSafe(e.target.checked)}
                />
                <span>Ổ sạc xe điện treo cao ≥1.2m an toàn</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-800 mb-1">
              Hướng dẫn lộ trình khô ráo cho Sales &amp; Khách thuê
            </label>
            <input
              value={safeRouteNote}
              onChange={(e) => setSafeRouteNote(e.target.value)}
              placeholder="VD: Khi triều cường đi hướng Điện Biên Phủ rẽ D2 cao ráo hoàn toàn, tránh hẻm phụ..."
              className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            {targetType === "ROOM" && hasRoomOverride ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleResetRoomInherit}
                className="px-3 py-2 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-50 font-semibold cursor-pointer"
              >
                Kế thừa theo Khu nhà
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white font-bold shadow-md shadow-indigo-500/25 hover:brightness-110 transition cursor-pointer disabled:opacity-60"
              >
                {saving ? "Đang lưu Neon DB..." : "Lưu Hồ sơ Chống ngập"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
