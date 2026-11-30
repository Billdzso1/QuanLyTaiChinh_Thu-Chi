// Bộ lọc ngôn từ nhạy cảm, tục tĩu cho Nhóm Chat Nội Bộ NDAHOME

const BANNED_PHRASES = [
  // Từ viết tắt / tiếng lóng tục tĩu phổ biến tiếng Việt
  "dm",
  "đm",
  "đmm",
  "dmm",
  "đkm",
  "dkm",
  "đcm",
  "dcm",
  "vcl",
  "vl",
  "vkl",
  "clm",
  "cl",
  "cc",
  "ccc",
  "đéo",
  "deo",
  "đếch",
  "địt",
  "dit",
  "đụ",
  "du ma",
  "đụ má",
  "đụ mẹ",
  "du me",
  "địt mẹ",
  "dit me",
  "địt cụ",
  "dit cu",
  "lồn",
  "loz",
  "lồz",
  "vãi lon",
  "vai lon",
  "vãi lồn",
  "cặc",
  "cac",
  "cak",
  "cặk",
  "vãi cac",
  "vai cac",
  "buồi",
  "buoi",
  "đĩ",
  "điếm",
  "chó đẻ",
  "cho de",
  "óc chó",
  "oc cho",
  "mẹ mày",
  "me may",
  "má mày",
  "ma may",
  "bố mày",
  "bo may",
  "cha mày",
  "tiên sư",
  "khốn nạn",
  "mất dạy",
  "mat day",
  "ngu lồn",
  "ngu vl",
  "xạo lồn",
  "xao lon",
  "đồ ngu",
  "cút đi",
  // Tiếng Anh thô tục / nhạy cảm
  "fuck",
  "fucking",
  "fucker",
  "motherfucker",
  "fck",
  "wtf",
  "stfu",
  "shit",
  "bullshit",
  "bitch",
  "asshole",
  "bastard",
  "dick",
  "pussy",
  "cunt",
  "whore",
  "slut",
  "porn",
  "xxx",
  "sex",
  // Nội dung nhạy cảm / tệ nạn
  "khiêu dâm",
  "khieu dam",
  "cá độ",
  "đánh bạc",
];

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface ProfanityCheckResult {
  violated: boolean;
  matchedWord?: string;
}

export function checkSensitiveOrProfaneText(input: string): ProfanityCheckResult {
  const rawLower = String(input || "")
    .toLowerCase()
    .replace(/[._\-*+~`'"/\\|@#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!rawLower) return { violated: false };

  // Thu gọn ký tự lặp cố tình lách luật (VD: "địttttt" -> "địt", "fuuuuck" -> "fuck", "đmmmm" -> "đm")
  const squashedLower = rawLower.replace(/(.)\1{2,}/g, "$1");

  for (const phrase of BANNED_PHRASES) {
    const escaped = escapeRegex(phrase);
    const pattern = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, "iu");
    if (pattern.test(rawLower) || pattern.test(squashedLower)) {
      return { violated: true, matchedWord: phrase };
    }
  }

  return { violated: false };
}
