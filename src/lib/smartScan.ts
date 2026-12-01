import * as XLSX from "xlsx";

export interface ScannedFinanceItem {
  type: "INCOME" | "EXPENSE";
  title: string;
  amount: number;
  categoryId: string;
  departmentId: string;
  paymentStatus: "PAID" | "UNPAID";
  isDebt: boolean;
  reason: string;
  transactionDate?: string;
}

export interface ScannedPayrollItem {
  employeeCode?: string;
  fullName?: string;
  bonus?: number;
  overtimePay?: number;
  deduction?: number;
  note?: string;
}

function normalizeText(str: string): string {
  return str
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function parseVietnameseAmount(raw: string): number {
  const cleaned = raw.trim().toLowerCase();
  const kMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*k$/);
  if (kMatch) {
    return Math.round(Number(kMatch[1].replace(",", ".")) * 1000);
  }
  const trMatch = cleaned.match(/^(\d+(?:[.,]\d+)?)\s*tr(?:ieu)?$/);
  if (trMatch) {
    return Math.round(Number(trMatch[1].replace(",", ".")) * 1_000_000);
  }
  const digits = cleaned.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

function extractAmountsFromLine(line: string): number[] {
  const matches = line.match(/\b\d{1,3}(?:[.,]\d{3}){1,3}\b|\b\d{5,10}\b|\b\d+(?:[.,]\d+)?\s*(?:k|tr)\b/gi) || [];
  return matches.map(parseVietnameseAmount).filter((n) => n >= 1000 && n <= 10_000_000_000);
}

export async function extractTextFromFile(
  file: File,
  onProgress?: (pct: number, status: string) => void
): Promise<{ text: string; excelRows: Record<string, unknown>[] }> {
  const ext = file.name.split(".").pop()?.toLowerCase() || "";

  if (["xlsx", "xls", "csv"].includes(ext)) {
    onProgress?.(50, "Đang đọc dữ liệu bảng tính...");
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: "array" });
    const firstSheet = wb.Sheets[wb.SheetNames[0]];
    const excelRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: "" });
    const text = excelRows.map((r) => Object.values(r).join(" ")).join("\n");
    onProgress?.(100, "Đọc tệp hoàn tất");
    return { text, excelRows };
  }

  if (file.type.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif", "bmp"].includes(ext)) {
    onProgress?.(10, "Đang khởi tạo bộ quét OCR...");
    const Tesseract = await import("tesseract.js");
    try {
      const result = await Tesseract.recognize(file, "vie+eng", {
        logger: (m: { status?: string; progress?: number }) => {
          if (typeof m.progress === "number") {
            onProgress?.(Math.round(15 + m.progress * 80), "Đang nhận diện chữ trên ảnh...");
          }
        },
      });
      onProgress?.(100, "Quét ảnh hoàn tất");
      return { text: result.data.text || "", excelRows: [] };
    } catch {
      const result = await Tesseract.recognize(file, "eng");
      onProgress?.(100, "Quét ảnh hoàn tất");
      return { text: result.data.text || "", excelRows: [] };
    }
  }

  if (["txt", "json"].includes(ext)) {
    const text = await file.text();
    return { text, excelRows: [] };
  }

  return { text: "", excelRows: [] };
}

export function parseFinanceItems(
  text: string,
  excelRows: Record<string, unknown>[],
  categories: { id: string; name: string; type: string }[],
  departments: { id: string; name: string }[],
  fallbackTitle: string
): ScannedFinanceItem[] {
  const findCategory = (type: "INCOME" | "EXPENSE", hint: string) => {
    const normHint = normalizeText(hint);
    const sameType = categories.filter((c) => c.type === type);
    const matched = sameType.find((c) => normHint.includes(normalizeText(c.name)));
    return matched?.id || sameType[0]?.id || categories[0]?.id || "";
  };

  const findDepartment = (hint: string) => {
    const normHint = normalizeText(hint);
    const matched = departments.find((d) => {
      const dn = normalizeText(d.name).replace("phong ", "");
      return normHint.includes(dn);
    });
    return matched?.id || departments[0]?.id || "";
  };

  if (excelRows.length > 0) {
    const items: ScannedFinanceItem[] = [];
    for (const row of excelRows) {
      const entries = Object.entries(row);
      const getCol = (keys: string[]) => {
        const found = entries.find(([k]) => keys.some((key) => normalizeText(k).includes(key)));
        return found ? String(found[1] ?? "").trim() : "";
      };

      const title = getCol(["noidung", "ten", "title", "diengiai", "mota"]) || fallbackTitle;
      const rawAmount = getCol(["sotien", "amount", "tien", "tong", "giatri"]);
      const amount = parseVietnameseAmount(rawAmount);
      if (!amount) continue;

      const rawType = normalizeText(getCol(["loai", "type", "thuchi"]));
      const type: "INCOME" | "EXPENSE" = rawType.includes("thu") || rawType.includes("income") ? "INCOME" : "EXPENSE";
      const rawStatus = normalizeText(getCol(["trangthai", "thanhtoan", "congno", "status"]));
      const isUnpaid = rawStatus.includes("chua") || rawStatus.includes("no") || rawStatus.includes("unpaid");

      items.push({
        type,
        title,
        amount,
        categoryId: findCategory(type, `${title} ${getCol(["danhmuc", "category"])}`),
        departmentId: findDepartment(`${title} ${getCol(["phongban", "department"])}`),
        paymentStatus: isUnpaid ? "UNPAID" : "PAID",
        isDebt: isUnpaid,
        reason: `Quét tự động từ tệp: ${fallbackTitle}`,
      });
    }
    if (items.length > 0) return items;
  }

  // OCR / Text parsing for single receipt/invoice
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 1);
  const normFull = normalizeText(text);

  const isIncome =
    normFull.includes("phieu thu") ||
    normFull.includes("doanh thu") ||
    normFull.includes("thu tien") ||
    normFull.includes("hoa hong");
  const type: "INCOME" | "EXPENSE" = isIncome ? "INCOME" : "EXPENSE";

  let bestAmount = 0;
  for (const line of lines) {
    const nl = normalizeText(line);
    const nums = extractAmountsFromLine(line);
    if (nums.length === 0) continue;
    if (
      nl.includes("tong") ||
      nl.includes("thanh tien") ||
      nl.includes("thanh toan") ||
      nl.includes("so tien") ||
      nl.includes("total") ||
      nl.includes("cong")
    ) {
      bestAmount = Math.max(bestAmount, ...nums);
    }
  }
  if (bestAmount === 0) {
    const allNums = lines.flatMap(extractAmountsFromLine);
    if (allNums.length > 0) bestAmount = Math.max(...allNums);
  }

  const titleCandidate =
    lines.find((l) => l.length >= 5 && !/^\d[\d.,\s/:-]+$/.test(l) && !normalizeText(l).startsWith("mst")) ||
    `Chứng từ quét (${fallbackTitle})`;

  const isUnpaid = normFull.includes("chua thanh toan") || normFull.includes("cong no");
  const dateMatch = text.match(/(\d{1,2})[/-](\d{1,2})[/-](20\d{2})/);
  const transactionDate = dateMatch
    ? `${dateMatch[3]}-${dateMatch[2].padStart(2, "0")}-${dateMatch[1].padStart(2, "0")}`
    : undefined;

  return [
    {
      type,
      title: titleCandidate.slice(0, 120),
      amount: bestAmount,
      categoryId: findCategory(type, text),
      departmentId: findDepartment(text),
      paymentStatus: isUnpaid ? "UNPAID" : "PAID",
      isDebt: isUnpaid,
      reason: `Quét tự động từ ${fallbackTitle}`,
      transactionDate,
    },
  ];
}

export function parsePayrollItems(
  text: string,
  excelRows: Record<string, unknown>[],
  existingEmployees: { employeeCode: string; fullName: string }[]
): ScannedPayrollItem[] {
  if (excelRows.length > 0) {
    const items: ScannedPayrollItem[] = [];
    for (const row of excelRows) {
      const entries = Object.entries(row);
      const getCol = (keys: string[]) => {
        const found = entries.find(([k]) => keys.some((key) => normalizeText(k).includes(key)));
        return found ? String(found[1] ?? "").trim() : "";
      };

      const employeeCode = getCol(["manv", "ma nv", "code"]);
      const fullName = getCol(["hoten", "ho ten", "nhanvien", "name"]);
      if (!employeeCode && !fullName) continue;

      const bonus = parseVietnameseAmount(getCol(["thuong", "bonus"]));
      const overtimePay = parseVietnameseAmount(getCol(["tangca", "tang ca", "overtime", "ot"]));
      const deduction = parseVietnameseAmount(getCol(["khautru", "khau tru", "phat", "deduction"]));
      const note = getCol(["ghichu", "ghi chu", "note"]);

      items.push({
        employeeCode: employeeCode || undefined,
        fullName: fullName || undefined,
        bonus: bonus || undefined,
        overtimePay: overtimePay || undefined,
        deduction: deduction || undefined,
        note: note || undefined,
      });
    }
    return items;
  }

  // OCR text line matching by NDA-XXX or employee name
  const items: ScannedPayrollItem[] = [];
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const emp of existingEmployees) {
    const normCode = normalizeText(emp.employeeCode);
    const normName = normalizeText(emp.fullName);
    const matchedLine = lines.find((l) => {
      const nl = normalizeText(l);
      return nl.includes(normCode) || nl.includes(normName);
    });
    if (!matchedLine) continue;

    const nums = extractAmountsFromLine(matchedLine);
    if (nums.length > 0) {
      const nl = normalizeText(matchedLine);
      if (nl.includes("phat") || nl.includes("khau tru") || nl.includes("tru")) {
        items.push({ employeeCode: emp.employeeCode, fullName: emp.fullName, deduction: nums[0] });
      } else if (nl.includes("tang ca") || nl.includes("ot")) {
        items.push({ employeeCode: emp.employeeCode, fullName: emp.fullName, overtimePay: nums[0] });
      } else if (nl.includes("thuong") || nums.length === 1) {
        items.push({ employeeCode: emp.employeeCode, fullName: emp.fullName, bonus: nums[0] });
      }
    }
  }
  return items;
}

export interface MeterCropRect {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
  width: number; // 0..1 normalized
  height: number; // 0..1 normalized
}

export interface MeterScanResult {
  reading: number | null;
  rawText: string;
  candidates: number[];
  usedVisionAi?: boolean;
  status?: "ok" | "error";
  errorReason?: string;
  confidence?: string;
  serialNumber?: string | null;
  detectedMeterType?: string;
  displayType?: string;
}

/**
 * Nén ảnh bằng Canvas (chiều rộng tối đa ~1024px, chất lượng 0.8) để gửi API cực nhanh.
 */
export async function compressMeterImage(
  file: File,
  maxWidth = 1024,
  quality = 0.8
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        if (img.width <= maxWidth && file.size <= 1_200_000) {
          URL.revokeObjectURL(objectUrl);
          resolve({ blob: file, dataUrl: "" });
          return;
        }
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ blob: file, dataUrl: "" });
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(objectUrl);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        canvas.toBlob(
          (blob) => resolve({ blob: blob || file, dataUrl }),
          "image/jpeg",
          quality
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ blob: file, dataUrl: "" });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ blob: file, dataUrl: "" });
    };
    img.src = objectUrl;
  });
}

const SEVEN_SEG_MAP: { digit: string; segs: number[] }[] = [
  { digit: "0", segs: [1, 1, 1, 1, 1, 1, 0] },
  { digit: "1", segs: [0, 1, 1, 0, 0, 0, 0] },
  { digit: "2", segs: [1, 1, 0, 1, 1, 0, 1] },
  { digit: "3", segs: [1, 1, 1, 1, 0, 0, 1] },
  { digit: "4", segs: [0, 1, 1, 0, 0, 1, 1] },
  { digit: "5", segs: [1, 0, 1, 1, 0, 1, 1] },
  { digit: "6", segs: [1, 0, 1, 1, 1, 1, 1] },
  { digit: "7", segs: [1, 1, 1, 0, 0, 0, 0] },
  { digit: "8", segs: [1, 1, 1, 1, 1, 1, 1] },
  { digit: "9", segs: [1, 1, 1, 1, 0, 1, 1] },
];

function decode7SegFromGray(gray: Uint8Array, w: number, h: number): number | null {
  if (w < 20 || h < 12) return null;

  // 1. Tìm dải hàng ngang chứa chữ số LCD (loại bỏ viền tối phía trên/dưới hoặc vỏ nhựa trắng thừa)
  const rowContrast = new Float32Array(h);
  const rowBg = new Float32Array(h);
  let maxC = 0;
  for (let y = 0; y < h; y++) {
    const r: number[] = [];
    for (let x = 0; x < w; x++) r.push(gray[y * w + x]);
    r.sort((a, b) => a - b);
    const p10 = r[Math.floor(r.length * 0.1)] ?? 0;
    const p80 = r[Math.floor(r.length * 0.8)] ?? 200;
    rowBg[y] = p80;
    rowContrast[y] = p80 - p10;
    if (p80 >= 150 && rowContrast[y] > maxC) maxC = rowContrast[y];
  }

  let bestY0 = 0;
  let bestY1 = h - 1;
  let bestLen = 0;
  let curY0 = -1;
  for (let y = 0; y < h; y++) {
    const ok = maxC > 25 ? rowBg[y] >= 150 && rowContrast[y] >= maxC * 0.5 : true;
    if (ok && curY0 === -1) curY0 = y;
    else if ((!ok || y === h - 1) && curY0 !== -1) {
      const endY = ok ? y : y - 1;
      if (endY - curY0 + 1 > bestLen) {
        bestLen = endY - curY0 + 1;
        bestY0 = curY0;
        bestY1 = endY;
      }
      curY0 = -1;
    }
  }
  const th = bestY1 - bestY0 + 1;
  if (th < 14) return null;

  // 2. Ngưỡng thích ứng theo từng cột (tránh bóng mờ 1 bên LCD làm dính hoặc mất nét chữ số)
  const colThr = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const xA = Math.max(0, x - 30);
    const xB = Math.min(w - 1, x + 30);
    const vals: number[] = [];
    for (let y = bestY0; y <= bestY1; y += 2) {
      for (let xx = xA; xx <= xB; xx += 2) vals.push(gray[y * w + xx]);
    }
    vals.sort((a, b) => a - b);
    const dP = vals[Math.floor(vals.length * 0.1)] ?? 40;
    const lP = vals[Math.floor(vals.length * 0.82)] ?? 200;
    colThr[x] = dP + (lP - dP) * 0.48;
  }

  const isDark = (x: number, y: number) =>
    x >= 0 && x < w && y >= 0 && y < th && gray[(bestY0 + y) * w + x] < colThr[x];

  const minColDark = Math.max(3, Math.round(th * 0.08));
  const colCounts = new Array<number>(w).fill(0);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < th; y++) {
      if (isDark(x, y)) colCounts[x]++;
    }
  }

  const boxes: { x0: number; x1: number; y0: number; y1: number; bw: number; bh: number }[] = [];
  let inBox = false;
  let startX = 0;
  for (let x = 0; x < w; x++) {
    if (colCounts[x] >= minColDark && !inBox) {
      inBox = true;
      startX = x;
    } else if ((colCounts[x] < minColDark || x === w - 1) && inBox) {
      const endX = colCounts[x] < minColDark ? x - 1 : x;
      inBox = false;
      if (endX - startX >= 4) {
        let minY = th;
        let maxY = -1;
        for (let y = 0; y < th; y++) {
          for (let xx = startX; xx <= endX; xx++) {
            if (isDark(xx, y)) {
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        const bw = endX - startX + 1;
        const bh = maxY - minY + 1;
        if (bh >= th * 0.48 && bw / bh >= 0.14 && bw < bh * 1.15) {
          boxes.push({ x0: startX, x1: endX, y0: minY, y1: maxY, bw, bh });
        }
      }
    }
  }

  // Loại bỏ sọc viền/bóng khung LCD ở 16% mép trái hoặc mép phải
  const filteredBoxes = boxes.filter((b, idx) => {
    const isThinBar = b.bw < b.bh * 0.32;
    const touchesFullHeight = b.y0 <= 2 && b.y1 >= th - 3;
    if (boxes.length >= 4 && isThinBar && idx === 0 && b.x0 < w * 0.16) return false;
    if (boxes.length >= 4 && isThinBar && idx === boxes.length - 1 && b.x1 > w * 0.84) return false;
    if (isThinBar && touchesFullHeight && (b.x0 < w * 0.14 || b.x1 > w * 0.86)) return false;
    return true;
  });

  if (filteredBoxes.length < 2 || filteredBoxes.length > 7) return null;

  const heights = filteredBoxes.map((b) => b.bh).sort((a, b) => a - b);
  const medH = heights[Math.floor(heights.length / 2)] || 0;
  if (medH < 14) return null;
  if (filteredBoxes.some((b) => Math.abs(b.bh - medH) > medH * 0.35)) return null;

  let out = "";
  let narrowOnes = 0;
  for (const b of filteredBoxes) {
    if (b.bw / b.bh < 0.38) {
      out += "1";
      narrowOnes++;
      continue;
    }
    const boxVals: number[] = [];
    for (let y = b.y0; y <= b.y1; y++) {
      for (let x = b.x0; x <= b.x1; x++) boxVals.push(gray[(bestY0 + y) * w + x]);
    }
    boxVals.sort((a, c) => a - c);
    const bDark = boxVals[Math.floor(boxVals.length * 0.15)] ?? 40;
    const bLight = boxVals[Math.floor(boxVals.length * 0.85)] ?? 200;
    const localThr = bDark + (bLight - bDark) * 0.52;

    const density = (rx0: number, rx1: number, ry0: number, ry1: number) => {
      const yStart = Math.max(b.y0, Math.floor(b.y0 + ry0 * b.bh));
      const yEnd = Math.min(b.y1, Math.ceil(b.y0 + ry1 * b.bh));
      let dark = 0;
      let total = 0;
      for (let y = yStart; y <= yEnd; y++) {
        const yNorm = (y - b.y0) / Math.max(1, b.bh);
        const slantShift = (0.5 - yNorm) * 0.18 * b.bw;
        const xStart = Math.max(b.x0, Math.floor(b.x0 + rx0 * b.bw + slantShift));
        const xEnd = Math.min(b.x1, Math.ceil(b.x0 + rx1 * b.bw + slantShift));
        for (let x = xStart; x <= xEnd; x++) {
          total++;
          if (gray[(bestY0 + y) * w + x] < localThr) dark++;
        }
      }
      return total > 0 ? dark / total : 0;
    };

    const segDensities = [
      density(0.24, 0.76, 0.0, 0.18),
      density(0.7, 1.0, 0.1, 0.46),
      density(0.7, 1.0, 0.54, 0.9),
      density(0.24, 0.76, 0.82, 1.0),
      density(0.0, 0.3, 0.54, 0.9),
      density(0.0, 0.3, 0.1, 0.46),
      density(0.24, 0.76, 0.41, 0.59),
    ];
    const maxS = Math.max(...segDensities);
    const minS = Math.min(...segDensities);
    const segBits =
      minS >= 0.3 && maxS >= 0.55
        ? [1, 1, 1, 1, 1, 1, 1]
        : segDensities.map((d) => (d >= Math.max(0.32, minS + (maxS - minS) * 0.28) ? 1 : 0));

    let bestDigit = "";
    let bestDist = 99;
    for (const pat of SEVEN_SEG_MAP) {
      let dist = 0;
      for (let i = 0; i < 7; i++) if (pat.segs[i] !== segBits[i]) dist++;
      if (dist < bestDist) {
        bestDist = dist;
        bestDigit = pat.digit;
      }
    }
    if (!bestDigit || bestDist > 2) return null;
    out += bestDigit;
  }

  // Tránh nhận nhầm 2-3 sọc viền màn hình / mã vạch thành "11", "111"...
  if (narrowOnes >= 2 && narrowOnes === filteredBoxes.length) return null;

  const parsed = Number(out);
  return Number.isFinite(parsed) ? parsed : null;
}

async function preprocessMeterImage(
  file: File,
  cropRect?: MeterCropRect
): Promise<{ blob: Blob | File; sevenSegCandidate: number | null }> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { blob: file, sevenSegCandidate: null };
  }
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const sx = cropRect ? Math.max(0, Math.round(cropRect.x * img.width)) : 0;
        const sy = cropRect ? Math.max(0, Math.round(cropRect.y * img.height)) : 0;
        const sw = cropRect
          ? Math.max(20, Math.min(img.width - sx, Math.round(cropRect.width * img.width)))
          : img.width;
        const sh = cropRect
          ? Math.max(16, Math.min(img.height - sy, Math.round(cropRect.height * img.height)))
          : img.height;

        const targetWidth = cropRect
          ? Math.min(1200, Math.max(600, sw * 2.5))
          : Math.min(1600, Math.max(900, sw * 1.5));
        const scale = targetWidth / Math.max(1, sw);
        const cw = Math.round(sw * scale);
        const ch = Math.round(sh * scale);

        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve({ blob: file, sevenSegCandidate: null });
          return;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
        const imgData = ctx.getImageData(0, 0, cw, ch);
        const d = imgData.data;

        const grayArr = new Uint8Array(cw * ch);
        let minG = 255;
        let maxG = 0;
        for (let i = 0, p = 0; i < d.length; i += 4, p++) {
          const g = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
          grayArr[p] = g;
          if (g < minG) minG = g;
          if (g > maxG) maxG = g;
        }

        const sevenSegCandidate = cropRect ? decode7SegFromGray(grayArr, cw, ch) : null;

        // Kéo giãn tương phản cục bộ trên vùng đã chọn / toàn ảnh
        const range = Math.max(30, maxG - minG);
        for (let i = 0, p = 0; i < d.length; i += 4, p++) {
          const norm = ((grayArr[p] - minG) / range) * 255;
          const contrasted = Math.max(0, Math.min(255, (norm - 128) * 1.6 + 128));
          d[i] = contrasted;
          d[i + 1] = contrasted;
          d[i + 2] = contrasted;
        }
        ctx.putImageData(imgData, 0, 0);
        URL.revokeObjectURL(objectUrl);
        canvas.toBlob(
          (blob) => {
            resolve({ blob: blob || file, sevenSegCandidate });
          },
          "image/png",
          0.95
        );
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve({ blob: file, sevenSegCandidate: null });
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ blob: file, sevenSegCandidate: null });
    };
    img.src = objectUrl;
  });
}

function extractMeterCandidates(rawText: string, meterType: "ELECTRIC" | "WATER"): number[] {
  // Chỉ chuẩn hóa ký tự dễ nhầm (O->0, I->1, Z->2, S->5, B->8) bên trong các cụm có chứa chữ số, tránh biến chữ thường thành số giả
  const normalized = rawText.replace(/[0-9OoQqIl|!ZzSsBb.,\s]{3,}/g, (chunk) => {
    if (!/\d/.test(chunk)) return chunk;
    return chunk
      .replace(/[OoQq]/g, "0")
      .replace(/[Il|!]/g, "1")
      .replace(/[Zz]/g, "2")
      .replace(/[Ss]/g, "5")
      .replace(/[Bb]/g, "8");
  });

  const maxPlausible = meterType === "ELECTRIC" ? 999999 : 99999;
  const tokens =
    normalized.match(/\b\d{1,7}(?:[.,]\d{1,2})?\b|\b(?:\d\s+){2,6}\d\b/g) || [];

  const candidates: { val: number; score: number }[] = [];

  for (const tok of tokens) {
    const compact = tok.replace(/\s+/g, "").replace(",", ".");
    // Loại bỏ số seri nhà sản xuất quá dài (≥8 chữ số liền) hoặc năm sản xuất (2018-2030) nếu có số khác tốt hơn
    const integerPart = compact.split(".")[0] || "";
    if (integerPart.length >= 8) continue;

    const num = Number(compact);
    if (!Number.isFinite(num) || num < 0 || num > maxPlausible) continue;

    let score = 10;
    // Đồng hồ điện/nước thường có số 0 đứng đầu (VD: 00245, 01582) -> ưu tiên rất cao!
    if (/^0\d{2,6}/.test(integerPart)) score += 35;
    // Độ dài phổ biến của chỉ số điện (3-6 chữ số) & nước (2-5 chữ số)
    if (meterType === "ELECTRIC" && integerPart.length >= 3 && integerPart.length <= 6) score += 20;
    if (meterType === "WATER" && integerPart.length >= 2 && integerPart.length <= 5) score += 20;
    // Giảm điểm các con số thông số kỹ thuật chuẩn trên mặt đồng hồ (220, 230, 50, 2020..2027)
    if ([50, 60, 220, 230, 240, 2020, 2021, 2022, 2023, 2024, 2025, 2026].includes(Math.round(num)) && !/^0/.test(integerPart)) {
      score -= 15;
    }

    candidates.push({ val: Math.round(num), score });
  }

  candidates.sort((a, b) => b.score - a.score || b.val - a.val);
  return Array.from(new Set(candidates.map((c) => c.val)));
}

async function cropColorMeterImage(file: File, cropRect: MeterCropRect): Promise<Blob> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const sx = Math.max(0, Math.round(cropRect.x * img.width));
        const sy = Math.max(0, Math.round(cropRect.y * img.height));
        const sw = Math.max(20, Math.round(cropRect.width * img.width));
        const sh = Math.max(20, Math.round(cropRect.height * img.height));
        const scale = Math.min(3, Math.max(1.2, 1000 / Math.max(1, sw)));
        const cw = Math.round(sw * scale);
        const ch = Math.round(sh * scale);

        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);
        URL.revokeObjectURL(objectUrl);
        canvas.toBlob((blob) => resolve(blob || file), "image/png", 0.95);
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

export async function scanMeterReadingFromImage(
  file: File,
  meterType: "ELECTRIC" | "WATER",
  onProgress?: (pct: number, status: string) => void,
  cropRect?: MeterCropRect
): Promise<MeterScanResult> {
  onProgress?.(15, cropRect ? "Đang cắt & chuẩn bị vùng số..." : "Đang nén ảnh & quét chỉ số...");

  // Gọi /api/ocr-meter bằng ảnh màu đã nén (~1024px, quality 0.8) hoặc vùng cắt màu
  if (typeof window !== "undefined") {
    try {
      onProgress?.(35, "Đang quét chỉ số...");
      const colorForAi = cropRect
        ? await cropColorMeterImage(file, cropRect)
        : (await compressMeterImage(file, 1400, 0.9)).blob;
      const fd = new FormData();
      fd.append(
        "file",
        colorForAi instanceof File
          ? colorForAi
          : new File([colorForAi], "meter.jpg", { type: "image/jpeg" })
      );
      fd.append("type", meterType === "WATER" ? "water" : "electricity");
      const aiRes = await fetch("/api/ocr-meter", { method: "POST", body: fd });
      if (aiRes.ok) {
        const aiJson = await aiRes.json().catch(() => ({}));
        if (aiJson.configured !== false) {
          if (aiJson.success && typeof aiJson.value === "number" && Number.isFinite(aiJson.value)) {
            onProgress?.(100, "Đã đọc chỉ số bằng AI Vision");
            return {
              reading: aiJson.value,
              status: "ok",
              confidence: aiJson.confidence || "high",
              rawText: String(aiJson.rawText || aiJson.value),
              candidates: [aiJson.value],
              usedVisionAi: true,
            };
          }
          const reason =
            aiJson.error ||
            "Ảnh mờ hoặc không nhận diện được mặt số, vui lòng chụp lại";
          onProgress?.(100, reason);
          return {
            reading: null,
            status: "error",
            errorReason: reason,
            rawText: String(aiJson.rawText || ""),
            candidates: [],
            usedVisionAi: true,
          };
        }
      }
    } catch {
      // Fallback sang OCR cục bộ nếu mất mạng / chưa cấu hình AI
    }
  }

  const { blob: processed, sevenSegCandidate } = await preprocessMeterImage(file, cropRect);

  const Tesseract = await import("tesseract.js");
  onProgress?.(35, "Đang quét dãy số trên đồng hồ...");
  let combinedText = "";

  let worker: Awaited<ReturnType<typeof Tesseract.createWorker>> | null = null;
  try {
    worker = await Tesseract.createWorker("eng", undefined, {
      logger: (m: { progress?: number }) => {
        if (typeof m.progress === "number") {
          onProgress?.(Math.round(35 + m.progress * 50), "Đang đọc chỉ số đồng hồ...");
        }
      },
    });
    await worker.setParameters({
      tessedit_char_whitelist: "0123456789.",
      tessedit_pageseg_mode: cropRect ? Tesseract.PSM.SINGLE_LINE : Tesseract.PSM.SPARSE_TEXT,
    });
    const resDigits = await worker.recognize(processed);
    combinedText = resDigits.data.text || "";
  } catch {
    // Fallback
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }

  let candidates = extractMeterCandidates(combinedText, meterType);

  if (sevenSegCandidate !== null && meterType === "ELECTRIC") {
    candidates = Array.from(new Set([sevenSegCandidate, ...candidates]));
  }

  // Nếu ảnh qua xử lý tương phản chưa bắt được số, quét thêm bản ảnh gốc
  if (candidates.length === 0 && !cropRect) {
    try {
      onProgress?.(88, "Đang quét tăng cường lần 2...");
      const resRaw = await Tesseract.recognize(file, "eng");
      combinedText = `${combinedText}\n${resRaw.data.text || ""}`;
      candidates = extractMeterCandidates(combinedText, meterType);
    } catch {
      // Ignore
    }
  }

  onProgress?.(100, "Quét hoàn tất");
  return {
    reading: candidates.length > 0 ? candidates[0] : null,
    rawText: combinedText.trim(),
    candidates,
  };
}
