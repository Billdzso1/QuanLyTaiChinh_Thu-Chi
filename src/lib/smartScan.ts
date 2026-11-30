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

export interface MeterScanResult {
  reading: number | null;
  rawText: string;
  candidates: number[];
}

async function preprocessMeterImage(file: File): Promise<Blob | File> {
  if (typeof window === "undefined" || typeof document === "undefined") return file;
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const targetWidth = Math.min(1600, Math.max(900, img.width * 1.6));
        const scale = targetWidth / Math.max(1, img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const d = imgData.data;
        // Tăng tương phản chữ số trên mặt kính đồng hồ điện / đồng hồ nước
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.45 + 128));
          d[i] = contrasted;
          d[i + 1] = contrasted;
          d[i + 2] = contrasted;
        }
        ctx.putImageData(imgData, 0, 0);
        URL.revokeObjectURL(objectUrl);
        canvas.toBlob(
          (blob) => {
            resolve(blob || file);
          },
          "image/png",
          0.95
        );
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

export async function scanMeterReadingFromImage(
  file: File,
  meterType: "ELECTRIC" | "WATER",
  onProgress?: (pct: number, status: string) => void
): Promise<MeterScanResult> {
  onProgress?.(10, "Đang xử lý độ nét mặt đồng hồ...");
  const processed = await preprocessMeterImage(file);
  const Tesseract = await import("tesseract.js");

  onProgress?.(25, "Đang quét dãy số trên đồng hồ...");
  let combinedText = "";

  try {
    const resDigits = await Tesseract.recognize(processed, "eng", {
      logger: (m: { progress?: number }) => {
        if (typeof m.progress === "number") {
          onProgress?.(Math.round(25 + m.progress * 65), "Đang đọc chỉ số đồng hồ...");
        }
      },
    });
    combinedText = resDigits.data.text || "";
  } catch {
    // Fallback
  }

  let candidates = extractMeterCandidates(combinedText, meterType);

  // Nếu ảnh qua xử lý tương phản chưa bắt được số, quét thêm bản ảnh màu gốc
  if (candidates.length === 0) {
    try {
      onProgress?.(85, "Đang quét tăng cường lần 2...");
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
