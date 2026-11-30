// Shared types, HCMC coordinates, Lunar Tidal Cycle algorithm, Vehicle safety filters & SOS 24/7 catalog

export type FloodInfraLevel =
  | "HIGH_DRY"
  | "BARRIER_PUMP"
  | "LIGHT_TIDE_UNDER_15"
  | "MODERATE_15_20"
  | "DEEP_22_27";

export type VehicleSafetyFilter =
  | "ALL"
  | "SCOOTER_18"
  | "EV_22"
  | "MANUAL_28"
  | "ANTI_FLOOD_PRO";

export interface FloodSafetyProfile {
  targetType: "PROPERTY" | "ROOM";
  targetId: string;
  level: FloodInfraLevel;
  maxWaterCm: number;
  hasFloodBarrier: boolean;
  hasAutoPump: boolean;
  hasElevatedParking: boolean;
  evChargingSafe: boolean;
  safeRouteNote?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface FloodSafetyStore {
  byProperty: Record<string, FloodSafetyProfile>;
  byRoom: Record<string, FloodSafetyProfile>;
}

export const FLOOD_INFRA_LEVELS: Record<
  FloodInfraLevel,
  {
    label: string;
    shortLabel: string;
    maxWaterCm: number;
    desc: string;
    badgeCls: string;
    dotCls: string;
  }
> = {
  HIGH_DRY: {
    label: "Cao ráo không ngập",
    shortLabel: "Cao ráo 0cm",
    maxWaterCm: 0,
    desc: "Nền nhà & đường trước khu trọ cao ráo, không ngập kể cả mưa lớn kết hợp đỉnh triều.",
    badgeCls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotCls: "bg-emerald-500",
  },
  BARRIER_PUMP: {
    label: "Có vách chắn nước & máy bơm hầm",
    shortLabel: "Vách chắn + Bơm hầm",
    maxWaterCm: 8,
    desc: "Trang bị cửa phai/vách chắn nước & máy bơm chìm tự động công suất lớn bảo vệ hầm xe 24/7.",
    badgeCls: "bg-indigo-50 text-indigo-700 border-indigo-200",
    dotCls: "bg-indigo-600",
  },
  LIGHT_TIDE_UNDER_15: {
    label: "Ngập nhẹ <15cm khi triều cường",
    shortLabel: "Ngập nhẹ <15cm",
    maxWaterCm: 14,
    desc: "Hẻm có thể đọng nước nhẹ <15cm lúc đỉnh triều Rằm/Mùng 1, rút nhanh 15–20 phút, an toàn mọi dòng xe.",
    badgeCls: "bg-sky-50 text-sky-700 border-sky-200",
    dotCls: "bg-cyan-500",
  },
  MODERATE_15_20: {
    label: "Ngập 15–20cm khi mưa lớn + triều",
    shortLabel: "Ngập 15–20cm",
    maxWaterCm: 20,
    desc: "Cần lưu ý với xe tay ga gầm thấp (<18cm) lúc mưa to trùng đỉnh triều; an toàn với xe điện (<22cm) & xe số (<28cm).",
    badgeCls: "bg-amber-50 text-amber-800 border-amber-200",
    dotCls: "bg-amber-500",
  },
  DEEP_22_27: {
    label: "Trũng 22–27cm khi mưa cực đoan",
    shortLabel: "Trũng 22–27cm",
    maxWaterCm: 26,
    desc: "Khu vực trũng khi mưa vũ lượng lớn; khuyến nghị khách đi xe số gầm cao (<28cm) hoặc gửi bãi cao đầu đường.",
    badgeCls: "bg-rose-50 text-rose-700 border-rose-200",
    dotCls: "bg-rose-500",
  },
};

export const VEHICLE_FILTER_OPTIONS: {
  id: VehicleSafetyFilter;
  label: string;
  shortLabel: string;
  maxSafeCm: number;
  examples: string;
}[] = [
  {
    id: "ALL",
    label: "Tất cả dòng xe",
    shortLabel: "Tất cả xe",
    maxSafeCm: 999,
    examples: "Hiển thị toàn bộ phòng",
  },
  {
    id: "SCOOTER_18",
    label: "Xe tay ga (<18cm)",
    shortLabel: "Xe tay ga <18cm",
    maxSafeCm: 18,
    examples: "Vision, Lead, AirBlade, SH, Grande, Vespa",
  },
  {
    id: "EV_22",
    label: "Xe điện (<22cm)",
    shortLabel: "Xe điện <22cm",
    maxSafeCm: 22,
    examples: "VinFast Evo200, Feliz S, Klara, Dat Bike",
  },
  {
    id: "MANUAL_28",
    label: "Xe số (<28cm)",
    shortLabel: "Xe số <28cm",
    maxSafeCm: 28,
    examples: "Wave Alpha, Future, Sirius, Winner X, Exciter",
  },
  {
    id: "ANTI_FLOOD_PRO",
    label: "Cao ráo / Bơm hầm",
    shortLabel: "Cao ráo / Bơm hầm",
    maxSafeCm: 10,
    examples: "Chỉ khu không ngập hoặc có vách chắn + bơm tự động",
  },
];

export function resolveRoomFloodProfile(
  store: FloodSafetyStore | null | undefined,
  room: { id: string; propertyId?: string; amenities?: string | null; district?: string },
  fallbackPropertyId?: string
): FloodSafetyProfile {
  const propId = room.propertyId || fallbackPropertyId || "";
  if (store?.byRoom?.[room.id]) {
    return store.byRoom[room.id];
  }
  if (propId && store?.byProperty?.[propId]) {
    return store.byProperty[propId];
  }

  const am = (room.amenities || "").toLowerCase();
  const hasBasement = am.includes("hầm") || am.includes("bãi xe");
  if (hasBasement) {
    return {
      targetType: "PROPERTY",
      targetId: propId || room.id,
      level: "BARRIER_PUMP",
      maxWaterCm: FLOOD_INFRA_LEVELS.BARRIER_PUMP.maxWaterCm,
      hasFloodBarrier: true,
      hasAutoPump: true,
      hasElevatedParking: false,
      evChargingSafe: true,
      safeRouteNote: "Hầm xe trang bị vách chắn nước & bơm tự động",
    };
  }

  return {
    targetType: "PROPERTY",
    targetId: propId || room.id,
    level: "HIGH_DRY",
    maxWaterCm: 0,
    hasFloodBarrier: false,
    hasAutoPump: false,
    hasElevatedParking: true,
    evChargingSafe: true,
    safeRouteNote: "Nền trệt cao ráo, thoát nước tốt",
  };
}

export function isRoomSafeForVehicle(
  profile: FloodSafetyProfile,
  vehicleFilter: VehicleSafetyFilter,
  activeReportCm?: number
): boolean {
  if (vehicleFilter === "ALL") return true;
  const effectiveCm = Math.max(profile.maxWaterCm, activeReportCm || 0);
  if (vehicleFilter === "ANTI_FLOOD_PRO") {
    return (
      (profile.level === "HIGH_DRY" || profile.level === "BARRIER_PUMP") &&
      (activeReportCm || 0) < 15
    );
  }
  const opt = VEHICLE_FILTER_OPTIONS.find((o) => o.id === vehicleFilter);
  if (!opt) return true;
  return effectiveCm < opt.maxSafeCm;
}

// =========================================================
// 2. HCMC COORDINATES, OPEN-METEO & SAIGON LUNAR TIDAL ENGINE
// =========================================================

export interface DistrictCoord {
  district: string;
  lat: number;
  lon: number;
  tideSensitive: boolean;
  hotspots: string;
}

export const HCM_DISTRICT_COORDS: DistrictCoord[] = [
  { district: "Bình Thạnh", lat: 10.8106, lon: 106.7091, tideSensitive: true, hotspots: "Nguyễn Hữu Cảnh, Ung Văn Khiêm, Quốc lộ 13, D2" },
  { district: "Quận 7", lat: 10.7340, lon: 106.7218, tideSensitive: true, hotspots: "Trần Xuân Soạn, Huỳnh Tấn Phát, Lê Văn Lương" },
  { district: "TP. Thủ Đức", lat: 10.8494, lon: 106.7537, tideSensitive: true, hotspots: "Quốc Hương (Thảo Điền), Võ Văn Ngân, Đỗ Xuân Hợp" },
  { district: "Quận 1", lat: 10.7756, lon: 106.7019, tideSensitive: false, hotspots: "Nguyễn Thái Bình, Cô Giang, Calmette" },
  { district: "Quận 3", lat: 10.7843, lon: 106.6844, tideSensitive: false, hotspots: "Kênh Nhiêu Lộc, Kỳ Đồng" },
  { district: "Quận 4", lat: 10.7578, lon: 106.7012, tideSensitive: true, hotspots: "Tôn Thất Thuyết, Đoàn Văn Bơ, Bến Vân Đồn" },
  { district: "Quận 5", lat: 10.7540, lon: 106.6633, tideSensitive: false, hotspots: "Trần Hưng Đạo, Hồng Bàng" },
  { district: "Quận 8", lat: 10.7240, lon: 106.6286, tideSensitive: true, hotspots: "Bến Phú Định, Phạm Thế Hiển, Quốc lộ 50" },
  { district: "Quận 10", lat: 10.7745, lon: 106.6679, tideSensitive: false, hotspots: "Tô Hiến Thành, Sư Vạn Hạnh" },
  { district: "Quận 12", lat: 10.8672, lon: 106.6413, tideSensitive: true, hotspots: "Nguyễn Văn Quá, Hà Huy Giáp (Thạnh Xuân)" },
  { district: "Phú Nhuận", lat: 10.7992, lon: 106.6803, tideSensitive: false, hotspots: "Phan Xích Long, Huỳnh Văn Bánh" },
  { district: "Gò Vấp", lat: 10.8387, lon: 106.6653, tideSensitive: false, hotspots: "Nguyễn Văn Khối (Cây Trâm), Phạm Văn Chiêu, Lê Đức Thọ" },
  { district: "Tân Bình", lat: 10.8015, lon: 106.6526, tideSensitive: false, hotspots: "Nguyễn Hồng Đào, Bàu Cát, Cộng Hòa" },
  { district: "Tân Phú", lat: 10.7901, lon: 106.6281, tideSensitive: false, hotspots: "Tân Hóa, Lũy Bán Bích, Tô Hiệu" },
  { district: "Bình Tân", lat: 10.7652, lon: 106.6038, tideSensitive: true, hotspots: "Hồ Học Lãm, Kinh Dương Vương, Tân Tạo" },
  { district: "Nhà Bè", lat: 10.6953, lon: 106.7048, tideSensitive: true, hotspots: "Lê Văn Lương, Nguyễn Bình, Đào Sư Tích" },
];

export interface DistrictWeatherItem {
  district: string;
  temperatureC: number;
  rainMm: number;
  precipProbPct: number;
  windKmh: number;
  weatherCode: number;
  weatherLabel: string;
  rainLevel: "NONE" | "LIGHT" | "MODERATE" | "HEAVY";
  tideSensitive: boolean;
  hotspots: string;
}

export interface SaigonTideStatus {
  lunarDay: number;
  lunarMonth: number;
  lunarDateLabel: string;
  cycleName: string;
  estimatedPeakMeter: number;
  alarmStage: "SAFE" | "ALARM_1" | "ALARM_2" | "ALARM_3";
  alarmLabel: string;
  morningPeakWindow: string;
  eveningPeakWindow: string;
  isCurrentlyPeakHour: boolean;
  advisory: string;
}

export type FloodReportSeverity = "UNDER_15" | "FROM_15_30" | "OVER_35";

export interface FloodLiveReport {
  id: string;
  propertyId: string;
  propertyName: string;
  district: string;
  address?: string;
  severity: FloodReportSeverity;
  estimatedCm: number;
  imageUrl?: string | null;
  note?: string;
  pumpActivated: boolean;
  pumpActivatedBy?: string;
  status: "ACTIVE" | "RESOLVED";
  reportedById: string;
  reportedByName: string;
  reportedByRole: string;
  createdAt: string;
  resolvedAt?: string;
}

export const FLOOD_REPORT_SEVERITY_META: Record<
  FloodReportSeverity,
  {
    label: string;
    shortLabel: string;
    cm: number;
    vehicleImpact: string;
    landlordAction: string;
    badgeCls: string;
    cardCls: string;
  }
> = {
  UNDER_15: {
    label: "<15cm — Ngập mắt cá chân",
    shortLabel: "Ngập nhẹ <15cm",
    cm: 12,
    vehicleImpact: "Xe tay ga, xe điện & xe số di chuyển chậm an toàn.",
    landlordAction: "Kiểm tra rãnh thoát nước trước nhà & chế độ chờ máy bơm.",
    badgeCls: "bg-sky-100 text-sky-800 border-sky-300",
    cardCls: "border-sky-300 bg-gradient-to-br from-sky-50 to-cyan-50/60",
  },
  FROM_15_30: {
    label: "15–30cm — Ngập nửa bánh xe",
    shortLabel: "Ngập 15–30cm (Nửa bánh)",
    cm: 24,
    vehicleImpact: "Xe tay ga (<18cm) dễ tắt máy! Sales nên đi xe số hoặc lùi lịch hẹn 45–60 phút.",
    landlordAction: "Lắp ngay vách chắn nước cửa hầm & kích hoạt máy bơm chìm tự động!",
    badgeCls: "bg-amber-100 text-amber-900 border-amber-300",
    cardCls: "border-amber-300 bg-gradient-to-br from-amber-50 to-orange-50/60",
  },
  OVER_35: {
    label: ">35cm — Ngập pô / Nguy cơ chết máy",
    shortLabel: "Ngập sâu >35cm (Ngập pô)",
    cm: 40,
    vehicleImpact: "CẢNH BÁO ĐỎ: Mọi xe máy nguy cơ thủy kích/chết máy. Tạm hoãn dẫn khách trực tiếp!",
    landlordAction: "KHẨN CẤP: Đóng kín vách chắn hầm, chạy bơm công suất tối đa & hỗ trợ cư dân kê cao tài sản!",
    badgeCls: "bg-rose-100 text-rose-800 border-rose-300",
    cardCls: "border-rose-300 bg-gradient-to-br from-rose-50 to-orange-50/70",
  },
};

/**
 * Astronomical Lunar Date & Saigon River (Phú An / Nhà Bè) Semidiurnal Tide Estimator (UTC+7)
 */
export function computeSaigonTideStatus(dateInput: Date = new Date()): SaigonTideStatus {
  // Shift to Vietnam Time (UTC+7)
  const vnMs = dateInput.getTime() + 7 * 3600 * 1000;
  const vnDate = new Date(vnMs);
  const vnHour = vnDate.getUTCHours() + vnDate.getUTCMinutes() / 60;

  // Reference New Moon: 2000-01-06 18:14 UTC (JD 2451550.26) -> epoch ms 947182440000
  const SYNODIC_MONTH_MS = 29.530588853 * 86400 * 1000;
  const diffMs = dateInput.getTime() - 947182440000;
  const cycles = diffMs / SYNODIC_MONTH_MS;
  const moonAge = ((cycles % 1) + 1) % 1 * 29.530588853; // 0..29.53
  const lunarDay = Math.min(30, Math.max(1, Math.floor(moonAge) + 1));

  // Approximate Lunar Month (Vietnam calendar typically 1-2 months behind Solar month)
  const solarMonth = vnDate.getUTCMonth() + 1;
  const solarDay = vnDate.getUTCDate();
  let lunarMonth = solarMonth - 1;
  if (solarDay < lunarDay - 2) lunarMonth -= 1;
  if (lunarMonth <= 0) lunarMonth += 12;

  // High-tide seasonal boost in Southern Vietnam (Lunar months 8, 9, 10, 11, 12 are peak flood-tide season)
  const isPeakSeason = [8, 9, 10, 11, 12, 1].includes(lunarMonth);
  const seasonalBoost = isPeakSeason ? 0.16 : 0.0;

  // Distance in days to nearest Spring Tide (New Moon: day 1/30, Full Moon: day 15/16)
  const distNew = Math.min(lunarDay - 1, 30 - lunarDay + 1);
  const distFull = Math.abs(lunarDay - 15.5);
  const minSpringDist = Math.min(distNew, distFull);

  let baseMeter = 1.22;
  let cycleName = "Triều kém (Nước ròng ổn định)";
  if (minSpringDist <= 2.5) {
    baseMeter = 1.54 - minSpringDist * 0.03;
    cycleName = distFull < distNew ? "Đỉnh triều cường Rằm (Tháng ÂL)" : "Đỉnh triều cường Đầu tháng (Mùng 1)";
  } else if (minSpringDist <= 4.5) {
    baseMeter = 1.40 - (minSpringDist - 2.5) * 0.05;
    cycleName = "Triều cường trung bình – cao";
  }

  const estimatedPeakMeter = Number((baseMeter + seasonalBoost).toFixed(2));

  let alarmStage: SaigonTideStatus["alarmStage"] = "SAFE";
  let alarmLabel = "Dưới Báo động I (<1.40m)";
  if (estimatedPeakMeter >= 1.60) {
    alarmStage = "ALARM_3";
    alarmLabel = "Vượt Báo động III (≥1.60m • Triều cường rất cao)";
  } else if (estimatedPeakMeter >= 1.50) {
    alarmStage = "ALARM_2";
    alarmLabel = "Báo động II (1.50m – 1.59m • Triều dâng cao)";
  } else if (estimatedPeakMeter >= 1.40) {
    alarmStage = "ALARM_1";
    alarmLabel = "Báo động I (1.40m – 1.49m • Chú ý vùng trũng)";
  }

  // Saigon River semidiurnal peak windows shift ~42 mins per lunar day after spring peak
  const shiftHours = ((lunarDay % 15) * 0.65) % 4.5;
  const mornStart = 4.5 + shiftHours * 0.45;
  const eveStart = 16.25 + shiftHours * 0.5;

  const fmtHm = (h: number) => {
    const wrapped = ((h % 24) + 24) % 24;
    const hh = Math.floor(wrapped);
    const mm = Math.round((wrapped - hh) * 60) % 60;
    return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  };

  const morningPeakWindow = `${fmtHm(mornStart)} – ${fmtHm(mornStart + 2)}`;
  const eveningPeakWindow = `${fmtHm(eveStart)} – ${fmtHm(eveStart + 2.25)}`;

  const inMorningPeak = vnHour >= mornStart && vnHour <= mornStart + 2;
  const inEveningPeak = vnHour >= eveStart && vnHour <= eveStart + 2.25;
  const isCurrentlyPeakHour = (inMorningPeak || inEveningPeak) && estimatedPeakMeter >= 1.45;

  const advisory =
    alarmStage === "ALARM_3" || alarmStage === "ALARM_2"
      ? `Hôm nay ${lunarDay}/${lunarMonth} ÂL (${cycleName}, đỉnh ${estimatedPeakMeter}m). Khuyến nghị hạn chế hẹn xem phòng khu trũng Quận 7, Bình Thạnh, Thủ Đức, Quận 4, Quận 8 trong khung ${eveningPeakWindow}.`
      : alarmStage === "ALARM_1"
        ? `Triều cường mức Báo động I (${estimatedPeakMeter}m). Lưu ý các tuyến ven kênh lúc ${eveningPeakWindow} nếu kết hợp mưa chiều.`
        : `Mực triều sông Sài Gòn ổn định (${estimatedPeakMeter}m), thuận lợi dẫn khách xem phòng các quận.`;

  return {
    lunarDay,
    lunarMonth,
    lunarDateLabel: `Ngày ${lunarDay}/${lunarMonth} Âm lịch`,
    cycleName,
    estimatedPeakMeter,
    alarmStage,
    alarmLabel,
    morningPeakWindow,
    eveningPeakWindow,
    isCurrentlyPeakHour,
    advisory,
  };
}

export function normalizeDistrictKey(d?: string | null): string {
  const raw = String(d || "").trim().toLowerCase();
  if (!raw) return "";
  if (raw.includes("thủ đức") || raw.includes("thu duc") || raw === "quận 2" || raw === "quận 9") {
    return "tp. thủ đức";
  }
  return raw;
}

export function findDistrictWeather(
  weatherList: DistrictWeatherItem[],
  district?: string | null
): DistrictWeatherItem | undefined {
  const key = normalizeDistrictKey(district);
  if (!key) return undefined;
  return weatherList.find((w) => {
    const wk = normalizeDistrictKey(w.district);
    return wk === key || wk.includes(key) || key.includes(wk);
  });
}

export function weatherCodeToVi(code: number, rainMm: number): {
  label: string;
  rainLevel: DistrictWeatherItem["rainLevel"];
} {
  if (rainMm >= 12 || [65, 82, 95, 96, 99].includes(code)) {
    return { label: "Mưa to / Giông lớn", rainLevel: "HEAVY" };
  }
  if (rainMm >= 3 || [63, 81].includes(code)) {
    return { label: "Mưa vừa", rainLevel: "MODERATE" };
  }
  if (rainMm > 0.2 || [51, 53, 55, 61, 80].includes(code)) {
    return { label: "Mưa nhỏ rải rác", rainLevel: "LIGHT" };
  }
  if ([1, 2, 3, 45, 48].includes(code)) {
    return { label: "Có mây, tạnh ráo", rainLevel: "NONE" };
  }
  return { label: "Nắng ráo thuận lợi", rainLevel: "NONE" };
}

export interface ViewingFloodAlertEvaluation {
  hasWarning: boolean;
  level: "CRITICAL" | "WARNING" | "WATCH" | "SAFE";
  headline: string;
  detail: string;
  activeReport?: FloodLiveReport;
}

export function evaluateViewingFloodRisk(params: {
  viewingAt: string;
  roomId?: string;
  propertyName?: string;
  district: string;
  weatherList: DistrictWeatherItem[];
  activeReports: FloodLiveReport[];
  tideInfo: SaigonTideStatus | null;
}): ViewingFloodAlertEvaluation {
  const { viewingAt, propertyName, district, weatherList, activeReports, tideInfo } = params;

  // 1. Check active live flood report on same property or same district
  const exactPropReport = activeReports.find(
    (r) =>
      r.status === "ACTIVE" &&
      propertyName &&
      r.propertyName.trim().toLowerCase() === propertyName.trim().toLowerCase()
  );
  if (exactPropReport) {
    const meta = FLOOD_REPORT_SEVERITY_META[exactPropReport.severity];
    return {
      hasWarning: true,
      level: exactPropReport.severity === "OVER_35" ? "CRITICAL" : "WARNING",
      headline: `Cảnh báo ngập tại ${exactPropReport.propertyName}: ${meta.shortLabel}`,
      detail: `${meta.vehicleImpact}${exactPropReport.note ? ` • Ghi chú: ${exactPropReport.note}` : ""}`,
      activeReport: exactPropReport,
    };
  }

  const districtReport = activeReports.find(
    (r) => r.status === "ACTIVE" && normalizeDistrictKey(r.district) === normalizeDistrictKey(district)
  );
  if (districtReport) {
    const meta = FLOOD_REPORT_SEVERITY_META[districtReport.severity];
    return {
      hasWarning: true,
      level: districtReport.severity === "OVER_35" ? "CRITICAL" : "WARNING",
      headline: `Khu vực ${district} đang có điểm báo ngập (${meta.shortLabel})`,
      detail: `Điểm báo gần nhất: ${districtReport.propertyName}. ${meta.vehicleImpact}`,
      activeReport: districtReport,
    };
  }

  // 2. Check Open-Meteo real-time rain in district
  const w = findDistrictWeather(weatherList, district);
  if (w && (w.rainLevel === "HEAVY" || w.rainLevel === "MODERATE")) {
    return {
      hasWarning: true,
      level: w.rainLevel === "HEAVY" ? "WARNING" : "WATCH",
      headline: `${district} đang ${w.weatherLabel.toLowerCase()} (${w.rainMm}mm • XS mưa ${w.precipProbPct}%)`,
      detail: `Lưu ý các tuyến trũng (${w.hotspots}). Nhắc khách mang áo mưa hoặc ưu tiên xe gầm cao khi đi xem phòng.`,
    };
  }

  // 3. Check if viewingAt coincides with evening/morning high tide in tide-sensitive district
  if (tideInfo && (tideInfo.alarmStage === "ALARM_2" || tideInfo.alarmStage === "ALARM_3")) {
    const coord = HCM_DISTRICT_COORDS.find(
      (c) => normalizeDistrictKey(c.district) === normalizeDistrictKey(district)
    );
    if (coord?.tideSensitive && viewingAt) {
      const dt = new Date(viewingAt);
      const hr = dt.getHours() + dt.getMinutes() / 60;
      if ((hr >= 16 && hr <= 19.5) || (hr >= 5 && hr <= 7.5)) {
        return {
          hasWarning: true,
          level: "WATCH",
          headline: `Giờ hẹn trùng khung đỉnh triều cường (${tideInfo.eveningPeakWindow}) tại ${district}`,
          detail: `${tideInfo.lunarDateLabel} đạt ${tideInfo.estimatedPeakMeter}m. Tránh đi qua ${coord.hotspots} bằng xe tay ga thấp.`,
        };
      }
    }
  }

  return {
    hasWarning: false,
    level: "SAFE",
    headline: "Thời tiết & lộ trình thuận lợi",
    detail: "",
  };
}

// =========================================================
// 3. DANH BẠ THỢ BẢO TRÌ & CỨU HỘ SOS 24/7 NIÊM YẾT GIÁ
// =========================================================

export type SosCategory =
  | "FLOOD_PUMP"
  | "PLUMBING_ELEC"
  | "DRAIN_UNCLOG"
  | "SMART_LOCK"
  | "BIKE_RESCUE";

export interface SosPriceItem {
  serviceName: string;
  minPrice: number;
  ceilingPrice: number;
  unit: string;
}

export interface SosVendorItem {
  id: string;
  name: string;
  category: SosCategory;
  districts: string[];
  hotline: string;
  zaloPhone: string;
  responseMins: number;
  is247: boolean;
  rating: number;
  slaNote: string;
  priceList: SosPriceItem[];
}

export interface SosTicketItem {
  id: string;
  code: string;
  vendorId: string;
  vendorName: string;
  vendorPhone: string;
  category: SosCategory;
  propertyId?: string;
  propertyName: string;
  roomLabel?: string;
  district: string;
  serviceName: string;
  ceilingPrice: number;
  quotedAmount: number;
  isOverCeiling: boolean;
  overAmount: number;
  overReason?: string;
  attachmentUrl?: string | null;
  dispatchTarget: "OPERATING_EXPENSE" | "APPROVAL" | "BOTH";
  linkedApprovalCode?: string;
  status: "OPEN" | "COMPLETED" | "CANCELLED";
  createdBy: string;
  createdAt: string;
}

export const SOS_CATEGORY_META: Record<
  SosCategory,
  { label: string; shortLabel: string; badgeCls: string; desc: string }
> = {
  FLOOD_PUMP: {
    label: "Máy bơm chống ngập & Hút hầm 24/7",
    shortLabel: "Máy bơm & Chắn ngập",
    badgeCls: "bg-indigo-100 text-indigo-800 border-indigo-300",
    desc: "Sửa phao bơm chìm, cho thuê máy bơm hút hầm khẩn cấp, lắp cửa phai chắn nước",
  },
  PLUMBING_ELEC: {
    label: "Điện – Nước khẩn cấp & Chống rò điện",
    shortLabel: "Điện – Nước 24/7",
    badgeCls: "bg-sky-100 text-sky-800 border-sky-300",
    desc: "Xử lý chập điện mùa mưa, nhảy CB tổng, vỡ đường ống nước, sửa bơm tăng áp",
  },
  DRAIN_UNCLOG: {
    label: "Thông nghẹt cống & Van 1 chiều triều cường",
    shortLabel: "Thông cống & Hố ga",
    badgeCls: "bg-cyan-100 text-cyan-800 border-cyan-300",
    desc: "Thông tắc thoát sàn tầng trệt, hút hố ga trào ngược khi triều cường dâng",
  },
  SMART_LOCK: {
    label: "Khóa vân tay, Thẻ từ & Cửa cuốn cổng",
    shortLabel: "Khóa từ & Cửa cuốn",
    badgeCls: "bg-violet-100 text-violet-800 border-violet-300",
    desc: "Cứu hộ khóa điện tử ẩm mạch, kẹt cửa cuốn tầng hầm mất điện, thay bình lưu điện UPS",
  },
  BIKE_RESCUE: {
    label: "Cứu hộ xe ngập nước 24/7 (Sales & Cư dân)",
    shortLabel: "Cứu hộ xe ngập nước",
    badgeCls: "bg-amber-100 text-amber-900 border-amber-300",
    desc: "Xúc rửa bugi/lọc gió, thay nhớt thủy kích lưu động tận nơi khi Sales đi dẫn khách gặp ngập",
  },
};

export const DEFAULT_SOS_VENDORS: SosVendorItem[] = [
  {
    id: "sos-pump-01",
    name: "Đội Kỹ Thuật Bơm Chìm & Chống Ngập Sài Gòn 24h",
    category: "FLOOD_PUMP",
    districts: ["Bình Thạnh", "TP. Thủ Đức", "Quận 1", "Quận 3", "Phú Nhuận", "Gò Vấp"],
    hotline: "0909381247",
    zaloPhone: "0909381247",
    responseMins: 20,
    is247: true,
    rating: 4.9,
    slaNote: "Có mặt sau 20 phút • Có sẵn máy bơm dự phòng 3HP hút hầm ngay trong đêm mưa",
    priceList: [
      { serviceName: "Kiểm tra & thay phao điện tự động máy bơm hầm", minPrice: 250000, ceilingPrice: 450000, unit: "lần" },
      { serviceName: "Thuê bơm công suất lớn hút cạn hầm xe ngập khẩn cấp", minPrice: 600000, ceilingPrice: 1200000, unit: "ca xử lý" },
      { serviceName: "Quấn lại / Thay tụ khởi động máy bơm chìm 1HP–2HP", minPrice: 450000, ceilingPrice: 850000, unit: "máy" },
    ],
  },
  {
    id: "sos-pump-02",
    name: "Cơ Điện Nam Sài Gòn – Trực Cứu Hộ Bơm Hầm & Vách Chắn",
    category: "FLOOD_PUMP",
    districts: ["Quận 7", "Quận 4", "Quận 8", "Nhà Bè", "Quận 5", "Bình Tân"],
    hotline: "0938712911",
    zaloPhone: "0938712911",
    responseMins: 18,
    is247: true,
    rating: 4.8,
    slaNote: "Chuyên khu vực triều cường Nam Sài Gòn • Cam kết không phụ thu giờ cao điểm mưa ngập",
    priceList: [
      { serviceName: "Sửa máy bơm chìm kẹt cánh / nghẹt rác hố thu hầm", minPrice: 250000, ceilingPrice: 400000, unit: "lần" },
      { serviceName: "Thay ron cao su chống thấm vách chắn nước cửa hầm", minPrice: 300000, ceilingPrice: 550000, unit: "bộ cửa" },
      { serviceName: "Lắp mới máy bơm chìm tự động Inox chống ngập (trọn gói)", minPrice: 1800000, ceilingPrice: 2600000, unit: "bộ" },
    ],
  },
  {
    id: "sos-elec-01",
    name: "Thợ Điện Nước Phản Ứng Nhanh NDA-Partner (Đông & Trung Tâm)",
    category: "PLUMBING_ELEC",
    districts: ["Bình Thạnh", "TP. Thủ Đức", "Quận 1", "Quận 3", "Phú Nhuận", "Quận 10", "Tân Bình"],
    hotline: "0918456247",
    zaloPhone: "0918456247",
    responseMins: 15,
    is247: true,
    rating: 4.9,
    slaNote: "Đo kiểm rò điện miễn phí cho khu trọ sau mưa ngập • Bảo hành 6 tháng",
    priceList: [
      { serviceName: "Xử lý nhảy CB tổng / chập điện ẩm tường tầng trệt", minPrice: 200000, ceilingPrice: 450000, unit: "sự cố" },
      { serviceName: "Thay aptomat chống giật RCBO bảo vệ khu để xe & ổ sạc xe điện", minPrice: 380000, ceilingPrice: 650000, unit: "bộ" },
      { serviceName: "Hàn / thay ống nước vỡ, phao bồn nước tràn mái", minPrice: 200000, ceilingPrice: 400000, unit: "điểm" },
    ],
  },
  {
    id: "sos-elec-02",
    name: "Điện Nước 24/7 Tây Bắc & Nam TP.HCM",
    category: "PLUMBING_ELEC",
    districts: ["Gò Vấp", "Quận 12", "Tân Phú", "Bình Tân", "Quận 7", "Quận 8"],
    hotline: "0977234889",
    zaloPhone: "0977234889",
    responseMins: 20,
    is247: true,
    rating: 4.7,
    slaNote: "Báo giá đúng khung trần niêm yết trước khi làm • Có hóa đơn chứng từ rõ ràng",
    priceList: [
      { serviceName: "Sửa máy bơm đẩy / bơm tăng áp toàn tòa nhà mất nước", minPrice: 250000, ceilingPrice: 500000, unit: "lần" },
      { serviceName: "Xử lý rò điện tủ điện tầng hầm / hành lang", minPrice: 250000, ceilingPrice: 450000, unit: "lần" },
    ],
  },
  {
    id: "sos-drain-01",
    name: "Môi Trường Đô Thị Xanh – Thông Cống & Chống Trào Ngược 24/7",
    category: "DRAIN_UNCLOG",
    districts: ["Bình Thạnh", "Quận 7", "TP. Thủ Đức", "Quận 4", "Quận 8", "Gò Vấp", "Tân Bình", "Bình Tân"],
    hotline: "0902668911",
    zaloPhone: "0902668911",
    responseMins: 25,
    is247: true,
    rating: 4.8,
    slaNote: "Máy lò xo công nghiệp không đục phá • Bảo hành thông thoát 90 ngày",
    priceList: [
      { serviceName: "Thông nghẹt đường thoát sàn / cống sân khu trọ bằng máy lò xo", minPrice: 300000, ceilingPrice: 600000, unit: "tuyến" },
      { serviceName: "Lắp van 1 chiều ngăn nước triều cường trào ngược vào nhà trọ", minPrice: 450000, ceilingPrice: 850000, unit: "cổ ống" },
      { serviceName: "Nạo vét hố ga thu nước mưa trước cổng khu nhà", minPrice: 350000, ceilingPrice: 700000, unit: "hố ga" },
    ],
  },
  {
    id: "sos-lock-01",
    name: "Cứu Hộ Khóa Vân Tay, Thẻ Từ Cổng & Cửa Cuốn SmartGate 24/7",
    category: "SMART_LOCK",
    districts: ["Bình Thạnh", "Quận 7", "TP. Thủ Đức", "Quận 1", "Quận 3", "Quận 10", "Phú Nhuận", "Gò Vấp", "Tân Bình"],
    hotline: "0945112365",
    zaloPhone: "0945112365",
    responseMins: 15,
    is247: true,
    rating: 4.9,
    slaNote: "Xử lý khẩn cấp cổng vân tay khu trọ bị đơ do mưa tạt ẩm mạch trong 15 phút",
    priceList: [
      { serviceName: "Sấy mạch, xử lý đầu đọc vân tay cổng chính vào nước + bọc hộp che mưa", minPrice: 250000, ceilingPrice: 450000, unit: "bộ" },
      { serviceName: "Mở khẩn cấp & sửa khóa nam châm điện cổng khu trọ mất nguồn", minPrice: 250000, ceilingPrice: 400000, unit: "lần" },
      { serviceName: "Thay ắc-quy bộ lưu điện UPS cửa cuốn / cổng từ 24/7", minPrice: 550000, ceilingPrice: 900000, unit: "bộ bình" },
    ],
  },
  {
    id: "sos-bike-01",
    name: "Đội Cứu Hộ Xe Máy Thủy Kích Lưu Động Sài Gòn SOS 24/7",
    category: "BIKE_RESCUE",
    districts: ["Bình Thạnh", "TP. Thủ Đức", "Quận 7", "Quận 1", "Quận 4", "Quận 8", "Gò Vấp", "Bình Tân", "Quận 12"],
    hotline: "0908911247",
    zaloPhone: "0908911247",
    responseMins: 15,
    is247: true,
    rating: 5.0,
    slaNote: "Ưu tiên nhân sự Sales NDAHOME đi dẫn khách & cư dân tòa nhà • Không vẽ bệnh, niêm yết trần!",
    priceList: [
      { serviceName: "Cứu hộ xe ngập nước tại chỗ (tháo nước pô, sấy bugi, vệ sinh họng gió nổ máy)", minPrice: 120000, ceilingPrice: 200000, unit: "xe" },
      { serviceName: "Combo thay nhớt máy + nhớt hộp số (láp) xe tay ga bị vô nước trắng sữa", minPrice: 220000, ceilingPrice: 350000, unit: "xe" },
      { serviceName: "Xe bán tải chở xe chết máy về trạm / về khu trọ an toàn (<10km)", minPrice: 250000, ceilingPrice: 400000, unit: "chuyến" },
    ],
  },
];
