import { readFile } from "fs/promises";
import path from "path";
import zlib from "zlib";
import { getDbFile } from "./dbStore";

export type CvVerdict = "HIGH_POTENTIAL" | "POTENTIAL" | "NOT_POTENTIAL";

export interface CvCategoryScore {
  key: "PERSONAL_JD" | "RESULTS_IMPACT" | "MINDSET_POTENTIAL" | "RED_FLAGS_TRUST";
  label: string;
  score: number;
  maxScore: number;
  highlights: string[];
  concerns: string[];
}

export interface CvImprovementItem {
  area: string;
  missing: string;
  howToUpgrade: string;
  pointsImpact?: string;
}

export interface CvScanResult {
  applicationId: string;
  scanVersion?: number;
  score: number; // 0 - 100
  verdict: CvVerdict;
  verdictLabel: string;
  recommendAction: string;
  categories: CvCategoryScore[];
  improvementItems: CvImprovementItem[];
  positiveFactors: string[];
  deductions: string[];
  redFlags: string[];
  missingPersonalInfo: string[];
  sloppyWarnings: string[];
  strengths: string[];
  extractedTextSnippet: string;
  cvFileChecked: boolean;
  cvFileSizeKb: number;
  scannedAt: string;
}

export interface ScannableApplication {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  email?: string | null;
  position: string;
  departmentCode: string;
  applicantType: string;
  university?: string | null;
  expectedSalary: number;
  cvUrl?: string | null;
  interviewDate?: string | null;
  status: string;
  note?: string | null;
}

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");

function extractDocxXmlText(buffer: Buffer): string {
  const target = Buffer.from("word/document.xml");
  let offset = 0;
  while (offset + 30 < buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) {
      offset += 1;
      continue;
    }
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const nameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const entryName = buffer.subarray(nameStart, nameStart + nameLen);

    if (entryName.equals(target) && compressedSize > 0 && dataStart + compressedSize <= buffer.length) {
      const compressed = buffer.subarray(dataStart, dataStart + compressedSize);
      const xmlBuf =
        compression === 8
          ? zlib.inflateRawSync(compressed)
          : compression === 0
          ? compressed
          : null;
      if (!xmlBuf) return "";
      return xmlBuf
        .toString("utf-8")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
    }
    offset = dataStart + Math.max(compressedSize, 1);
  }
  return "";
}

function extractPdfText(buffer: Buffer): string {
  const chunks: string[] = [];
  const raw = buffer.toString("latin1");
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  let count = 0;
  while ((match = streamRegex.exec(raw)) !== null && count < 40) {
    count += 1;
    try {
      const inflated = zlib.inflateSync(Buffer.from(match[1], "latin1")).toString("utf-8");
      const textParts = inflated.match(/\(([^()]{2,200})\)/g);
      if (textParts) {
        chunks.push(textParts.map((t) => t.slice(1, -1)).join(" "));
      }
    } catch {
      // ignore non-flate streams
    }
  }
  return chunks.join(" ").replace(/\s+/g, " ").trim();
}

async function loadCvFile(cvUrl?: string | null): Promise<{
  exists: boolean;
  size: number;
  ext: string;
  text: string;
}> {
  if (!cvUrl) return { exists: false, size: 0, ext: "", text: "" };
  const queryIdx = cvUrl.indexOf("file=");
  const rawName = queryIdx >= 0 ? cvUrl.slice(queryIdx + 5).split("&")[0] : path.basename(cvUrl);
  const safeName = path.basename(decodeURIComponent(rawName || ""));
  if (!safeName) return { exists: false, size: 0, ext: "", text: "" };

  let buffer: Buffer | null = null;
  try {
    const dbFile = await getDbFile(safeName);
    if (dbFile) buffer = dbFile.data;
  } catch {
    // fallback below
  }
  if (!buffer) {
    try {
      buffer = await readFile(path.join(UPLOAD_DIR, safeName));
    } catch {
      return { exists: false, size: 0, ext: path.extname(safeName).toLowerCase(), text: "" };
    }
  }

  const ext = path.extname(safeName).toLowerCase();
  let text = "";
  try {
    if ([".txt", ".md", ".csv"].includes(ext)) {
      text = buffer.toString("utf-8").trim();
    } else if (ext === ".docx") {
      text = extractDocxXmlText(buffer);
    } else if (ext === ".pdf") {
      text = extractPdfText(buffer);
    }
  } catch {
    text = "";
  }

  return {
    exists: true,
    size: buffer.length,
    ext,
    text: text.slice(0, 3000),
  };
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isGarbageOrTestString(val: string): boolean {
  const n = norm(val);
  if (!n) return true;
  if (/^(test|abc|asdf|qwer|zxcv|123|1234|admin|demo|khong|none|na|n\/a)+$/.test(n)) return true;
  if (/(.)\1{4,}/.test(n)) return true;
  return false;
}

const JD_KEYWORDS: Record<string, string[]> = {
  IT: ["it", "lap trinh", "code", "react", "next", "node", "sql", "web", "phan mem", "he thong", "developer", "ky thuat"],
  SALES: ["sales", "kinh doanh", "tu van", "khach hang", "chot don", "bds", "bat dong san", "phong tro", "kpi", "doanh thu"],
  ACCOUNTING: ["ke toan", "tai chinh", "thu chi", "hoa don", "thue", "bao cao", "excel", "cong no", "luong"],
};

export async function evaluateCandidateCv(app: ScannableApplication): Promise<CvScanResult> {
  const positiveFactors: string[] = [];
  const deductions: string[] = [];
  const improvementItems: CvImprovementItem[] = [];
  const missingPersonalInfo: string[] = [];
  const sloppyWarnings: string[] = [];
  const redFlags: string[] = [];

  const cv = await loadCvFile(app.cvUrl);
  const combinedText = `${app.position || ""} ${app.university || ""} ${app.note || ""} ${cv.text}`.trim();
  const nCombined = norm(combinedText);
  const hasReadableBody = cv.text.length >= 60 || (app.note || "").trim().length >= 40;

  // =========================================================
  // NHÓM 1: Thông tin cá nhân, Nền tảng & Độ khớp JD (30 điểm)
  // =========================================================
  let g1Score = 0;
  const g1Highlights: string[] = [];
  const g1Concerns: string[] = [];

  const nameTrimmed = (app.fullName || "").trim();
  const nameWords = nameTrimmed.split(/\s+/).filter(Boolean);
  if (!nameTrimmed || nameWords.length < 2 || /\d{2,}/.test(nameTrimmed) || isGarbageOrTestString(nameTrimmed)) {
    missingPersonalInfo.push("Thiếu họ tên đầy đủ hoặc tên không hợp lệ");
    g1Concerns.push("Thiếu họ tên đầy đủ");
    deductions.push("-6đ (Nhóm 1) • Thiếu họ tên hợp lệ");
    improvementItems.push({
      area: "Nhóm 1 • Thông tin cá nhân",
      missing: "Thiếu họ và tên đầy đủ hoặc tên có ký tự không hợp lệ",
      howToUpgrade: "Điền đầy đủ Họ và tên có dấu (ít nhất 2 từ), không dùng số hoặc ký tự test.",
      pointsImpact: "-6đ",
    });
  } else {
    g1Score += 6;
    g1Highlights.push("Họ tên đầy đủ, rõ ràng");
  }

  const cleanPhone = (app.phone || "").replace(/[\s.-]/g, "");
  if (!cleanPhone || !/^\+?\d{9,11}$/.test(cleanPhone)) {
    missingPersonalInfo.push("Thiếu hoặc sai số điện thoại liên hệ");
    g1Concerns.push("Thiếu/sai SĐT liên hệ");
    deductions.push("-6đ (Nhóm 1) • Thiếu hoặc sai SĐT liên hệ");
    improvementItems.push({
      area: "Nhóm 1 • Liên hệ",
      missing: "Thiếu hoặc sai định dạng Số điện thoại",
      howToUpgrade: "Cập nhật SĐT Việt Nam 10 số chính chủ để HR tiện gọi hẹn phỏng vấn.",
      pointsImpact: "-6đ",
    });
  } else {
    g1Score += 6;
    g1Highlights.push("Có SĐT liên hệ hợp lệ");
  }

  const emailTrimmed = (app.email || "").trim();
  if (!emailTrimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailTrimmed)) {
    missingPersonalInfo.push("Thiếu hoặc sai Email chuyên nghiệp");
    g1Concerns.push("Thiếu/sai Email liên hệ");
    deductions.push("-6đ (Nhóm 1) • Thiếu hoặc sai Email");
    improvementItems.push({
      area: "Nhóm 1 • Liên hệ",
      missing: "Thiếu hoặc sai địa chỉ Email cá nhân",
      howToUpgrade: "Bổ sung Email chuyên nghiệp (vd: hoten.nguyenvan@gmail.com) để nhận lịch phỏng vấn.",
      pointsImpact: "-6đ",
    });
  } else {
    g1Score += 6;
    g1Highlights.push("Email liên hệ rõ ràng");
  }

  // Khớp JD & Nền tảng (trường học / kỹ năng chuyên môn / CV)
  const jdKeys = JD_KEYWORDS[app.departmentCode] || [];
  const jdHits = jdKeys.filter((k) => nCombined.includes(k)).length;
  const hasEduOrPortfolio =
    Boolean(app.university && app.university.trim().length >= 3) ||
    /linkedin|github|behance|portfolio|http/.test(nCombined);

  if (app.applicantType === "INTERN" && (!app.university || app.university.trim().length < 3)) {
    missingPersonalInfo.push("Thực tập sinh thiếu thông tin Trường đang học");
    g1Concerns.push("Thiếu tên trường học (TTS)");
    deductions.push("-6đ (Nhóm 1) • TTS chưa ghi tên trường");
    improvementItems.push({
      area: "Nhóm 1 • Nền tảng",
      missing: "Thực tập sinh chưa ghi tên Trường đang theo học",
      howToUpgrade: "Bổ sung tên Trường Đại học/Cao đẳng và chuyên ngành hiện tại.",
      pointsImpact: "-6đ",
    });
  } else if (jdHits > 0 || hasEduOrPortfolio) {
    g1Score += 7;
    g1Highlights.push(
      app.university
        ? `Nền tảng phù hợp JD (${app.position} • ${app.university})`
        : `Từ khóa/nền tảng khớp JD phòng ${app.departmentCode}`
    );
  } else {
    g1Score += 4;
    g1Highlights.push(`Đúng vị trí ứng tuyển (${app.position})`);
    improvementItems.push({
      area: "Nhóm 1 • Độ khớp JD",
      missing: "Chưa thấy rõ từ khóa chuyên môn khớp JD hoặc link LinkedIn/Portfolio",
      howToUpgrade: `Thêm các kỹ năng liên quan đến ${app.position} hoặc đính kèm link LinkedIn/Portfolio vào ghi chú/CV.`,
      pointsImpact: "-3đ",
    });
  }

  // Timeline / LinkedIn / CV trình bày
  if (cv.exists && cv.size >= 1024) {
    g1Score += 5;
    g1Highlights.push(`Có tệp CV trình bày (${cv.ext || "file"}, ${Math.round(cv.size / 1024)} KB)`);
  } else {
    missingPersonalInfo.push("Chưa nộp tệp CV đính kèm");
    g1Concerns.push("Chưa có tệp CV đính kèm");
    deductions.push("-5đ (Nhóm 1) • Chưa nộp tệp CV");
    improvementItems.push({
      area: "Nhóm 1 • Hồ sơ CV",
      missing: "Chưa có tệp CV đính kèm (hoặc tệp bị lỗi)",
      howToUpgrade: "Tải lên tệp CV bản PDF hoặc DOCX hoàn chỉnh để HR và AI xem xét.",
      pointsImpact: "-5đ",
    });
  }

  // =========================================================
  // NHÓM 2: Kết quả thực tế & Đóng góp cá nhân (35 điểm)
  // =========================================================
  let g2Score = 0;
  const g2Highlights: string[] = [];
  const g2Concerns: string[] = [];

  if (!cv.exists || cv.size < 1024) {
    g2Score = 5;
    g2Concerns.push("Không có tệp CV hợp lệ để đánh giá kết quả thực tế");
    deductions.push("-30đ (Nhóm 2) • Thiếu CV nên không kiểm chứng được kết quả/đóng góp");
    improvementItems.push({
      area: "Nhóm 2 • Kết quả thực tế",
      missing: "Không có tệp CV hợp lệ để kiểm chứng thành tích và dự án",
      howToUpgrade: "Nộp tệp CV nêu rõ các dự án/công việc đã làm và thành tích đạt được.",
      pointsImpact: "-30đ",
    });
  } else if (hasReadableBody) {
    const hasMetrics = /\d+%|\d+\s*(trieu|tr|thang|nam|du an|khach|don|phong|kpi)/i.test(nCombined);
    const hasRoleWords = /(truc tiep|phu trach|xay dung|thiet ke|trien khai|toi uu|tang|dat|hoan thanh|lead|developed|built|managed)/.test(
      nCombined
    );
    g2Score = 18;
    if (hasMetrics) {
      g2Score += 9;
      g2Highlights.push("Có số liệu / kết quả đầu ra cụ thể");
    } else {
      g2Concerns.push("Nên bổ sung số liệu kết quả cụ thể hơn");
      deductions.push("-9đ (Nhóm 2) • Chưa thấy số liệu định lượng cụ thể");
      improvementItems.push({
        area: "Nhóm 2 • Kết quả đầu ra",
        missing: "Thiếu số liệu định lượng, KPI hoặc kết quả đo lường được",
        howToUpgrade: "Thay mô tả chung chung bằng con số cụ thể (vd: tăng 20% doanh thu, làm 3 dự án web, xử lý 50 khách/tháng).",
        pointsImpact: "-9đ",
      });
    }
    if (hasRoleWords) {
      g2Score += 8;
      g2Highlights.push("Thể hiện được vai trò và phần việc trực tiếp");
    } else {
      g2Score += 3;
      improvementItems.push({
        area: "Nhóm 2 • Đóng góp cá nhân",
        missing: "Chưa làm rõ vai trò trực tiếp của bản thân trong dự án/nhóm",
        howToUpgrade: "Ghi rõ bạn trực tiếp phụ trách phần việc nào (vd: trực tiếp thiết kế API, chốt khách hàng...).",
        pointsImpact: "-5đ",
      });
    }
  } else {
    // CV dạng PDF thiết kế / Canva / Ảnh không đọc được text thuần
    g2Score = 25;
    g2Highlights.push("CV dạng thiết kế/ảnh — HR xem trực tiếp file CV để đối chiếu thành tích");
    improvementItems.push({
      area: "Nhóm 2 • Kết quả thực tế",
      missing: "Chưa tóm tắt số liệu thành tích ở phần Ghi chú (CV hiện là dạng ảnh/thiết kế)",
      howToUpgrade: "Điền thêm 2–3 dòng tóm tắt thành tích, dự án nổi bật vào mục Ghi chú hoặc dùng CV PDF dạng văn bản để đạt tối đa 35/35đ.",
      pointsImpact: "-10đ",
    });
  }

  // =========================================================
  // NHÓM 3: Tư duy làm việc & Tín hiệu triển vọng (25 điểm)
  // =========================================================
  let g3Score = 0;
  const g3Highlights: string[] = [];
  const g3Concerns: string[] = [];

  if (!cv.exists || cv.size < 1024) {
    g3Score = 5;
    g3Concerns.push("Thiếu minh chứng CV/dự án đính kèm");
    deductions.push("-20đ (Nhóm 3) • Thiếu minh chứng CV/dự án");
    improvementItems.push({
      area: "Nhóm 3 • Tín hiệu triển vọng",
      missing: "Thiếu minh chứng dự án, sản phẩm hoặc chứng chỉ",
      howToUpgrade: "Đính kèm CV kèm link sản phẩm/GitHub/Portfolio hoặc chứng chỉ đã học.",
      pointsImpact: "-20đ",
    });
  } else if (hasReadableBody) {
    g3Score = 13;
    const hasProofLinks = /(github|linkedin|portfolio|behance|drive\.google|vercel|http)/.test(nCombined);
    const hasLearningOrSoft = /(tu hoc|chung chi|giai thuong|clb|hoc bong|quy trinh|giai quyet|teamwork|giao tiep)/.test(
      nCombined
    );
    if (hasProofLinks) {
      g3Score += 6;
      g3Highlights.push("Có link minh chứng sản phẩm / portfolio / dự án");
    } else {
      g3Score += 2;
      deductions.push("-4đ (Nhóm 3) • Chưa có link sản phẩm / Portfolio / GitHub");
      improvementItems.push({
        area: "Nhóm 3 • Minh chứng xác thực",
        missing: "Chưa có link sản phẩm thực tế (GitHub, Portfolio, LinkedIn, Drive...)",
        howToUpgrade: "Thêm 1–2 link sản phẩm, bài viết hoặc dự án thực tế để tăng độ tin cậy khi HR lọc CV.",
        pointsImpact: "-4đ",
      });
    }
    if (hasLearningOrSoft) {
      g3Score += 6;
      g3Highlights.push("Có tín hiệu chủ động học hỏi & kỹ năng mềm");
    } else {
      g3Score += 3;
      deductions.push("-3đ (Nhóm 3) • Chưa nêu rõ chứng chỉ tự học / kỹ năng mềm");
      improvementItems.push({
        area: "Nhóm 3 • Tinh thần tự học",
        missing: "Chưa thấy thông tin về chứng chỉ, giải thưởng hoặc kỹ năng mềm",
        howToUpgrade: "Bổ sung khóa học tự học, chứng chỉ chuyên môn hoặc kinh nghiệm làm việc nhóm/CLB.",
        pointsImpact: "-3đ",
      });
    }
  } else {
    g3Score = 19;
    g3Highlights.push("Đã nộp hồ sơ đầy đủ, sẵn sàng đánh giá tư duy qua phỏng vấn thử");
    improvementItems.push({
      area: "Nhóm 3 • Minh chứng xác thực",
      missing: "Chưa có link Portfolio/GitHub/LinkedIn ở phần mô tả hồ sơ",
      howToUpgrade: "Bổ sung link Portfolio/GitHub hoặc sản phẩm mẫu vào ô Ghi chú để đạt tối đa 25/25đ.",
      pointsImpact: "-6đ",
    });
  }

  // =========================================================
  // NHÓM 4: Bộ lọc Cờ đỏ & Tính xác thực (10 điểm)
  // =========================================================
  let g4Score = 10;
  const g4Highlights: string[] = [];
  const g4Concerns: string[] = [];

  if (missingPersonalInfo.length > 0) {
    g4Score -= 6;
    redFlags.push(`Thiếu thông tin liên lạc/cá nhân thiết yếu (${missingPersonalInfo.length} mục)`);
    g4Concerns.push("Thiếu thông tin liên hệ quan trọng");
    deductions.push("-6đ (Nhóm 4 • Cờ đỏ) • Thiếu thông tin liên hệ quan trọng");
  }

  const noteTrimmed = (app.note || "").trim();
  if ((noteTrimmed && isGarbageOrTestString(noteTrimmed)) || (cv.exists && cv.size < 1024)) {
    g4Score -= 5;
    sloppyWarnings.push("Hồ sơ có dấu hiệu viết ẩu tả / file rỗng");
    redFlags.push("Dấu hiệu làm hồ sơ qua loa hoặc file CV rỗng");
    g4Concerns.push("Phát hiện dấu hiệu cẩu thả / file rỗng");
    deductions.push("-5đ (Nhóm 4 • Cờ đỏ) • Hồ sơ viết cẩu thả / file rỗng");
  }

  if (g4Score >= 8) {
    g4Highlights.push("Thông tin nhất quán, không phát hiện cờ đỏ");
  }
  g4Score = Math.max(0, g4Score);

  const categories: CvCategoryScore[] = [
    {
      key: "PERSONAL_JD",
      label: "1. Thông tin cá nhân & Độ khớp JD",
      score: Math.min(30, g1Score),
      maxScore: 30,
      highlights: g1Highlights,
      concerns: g1Concerns,
    },
    {
      key: "RESULTS_IMPACT",
      label: "2. Kết quả thực tế & Đóng góp cá nhân",
      score: Math.min(35, g2Score),
      maxScore: 35,
      highlights: g2Highlights,
      concerns: g2Concerns,
    },
    {
      key: "MINDSET_POTENTIAL",
      label: "3. Tư duy làm việc & Tín hiệu triển vọng",
      score: Math.min(25, g3Score),
      maxScore: 25,
      highlights: g3Highlights,
      concerns: g3Concerns,
    },
    {
      key: "RED_FLAGS_TRUST",
      label: "4. Bộ lọc Cờ đỏ & Tính xác thực",
      score: Math.min(10, g4Score),
      maxScore: 10,
      highlights: g4Highlights,
      concerns: g4Concerns,
    },
  ];

  for (const c of categories) {
    for (const h of c.highlights) {
      positiveFactors.push(`${c.label.split(".")[0]} (${c.score}/${c.maxScore}đ): ${h}`);
    }
  }

  let totalScore = categories.reduce((s, c) => s + c.score, 0);
  const hasCriticalIssue = missingPersonalInfo.length > 0 || sloppyWarnings.length > 0;
  if (hasCriticalIssue && totalScore > 48) {
    totalScore = 48;
  }

  let verdict: CvVerdict;
  let verdictLabel: string;
  let recommendAction: string;

  if (hasCriticalIssue || totalScore < 50) {
    verdict = "NOT_POTENTIAL";
    verdictLabel = "Không triển vọng";
    recommendAction =
      missingPersonalInfo.length > 0
        ? "Cảnh báo Cờ đỏ: Thiếu thông tin liên hệ/CV thiết yếu — chưa đạt điều kiện phỏng vấn"
        : "Phát hiện cờ đỏ / làm hồ sơ qua loa — không đề xuất phỏng vấn";
  } else if (totalScore >= 75) {
    verdict = "HIGH_POTENTIAL";
    verdictLabel = "Triển vọng cao";
    recommendAction = "Hồ sơ đạt chuẩn 4 tiêu chí — đề xuất Admin/HR mời phỏng vấn thử";
  } else {
    verdict = "POTENTIAL";
    verdictLabel = "Có tiềm năng";
    recommendAction = "Đủ nền tảng cơ bản — có thể mời phỏng vấn thử để kiểm chứng thêm";
  }

  return {
    applicationId: app.id,
    scanVersion: 4,
    score: totalScore,
    verdict,
    verdictLabel,
    recommendAction,
    categories,
    improvementItems,
    positiveFactors,
    deductions,
    redFlags,
    missingPersonalInfo,
    sloppyWarnings,
    strengths: positiveFactors,
    extractedTextSnippet: cv.text.slice(0, 300),
    cvFileChecked: cv.exists,
    cvFileSizeKb: Math.round(cv.size / 1024),
    scannedAt: new Date().toISOString(),
  };
}
