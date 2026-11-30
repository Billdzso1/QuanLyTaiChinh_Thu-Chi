export interface StickerItem {
  id: string;
  label: string;
  url: string;
}

export const CHIBI_STICKERS: StickerItem[] = [
  { id: "duoc-cua-no", label: "Được của nó", url: "/stickers/duoc-cua-no.png" },
  { id: "quy-hoa-qua", label: "Quý hóa quá", url: "/stickers/quy-hoa-qua.png" },
  { id: "uiii-gioi", label: "Úiii Giời", url: "/stickers/uiii-gioi.png" },
  { id: "trom-via", label: "Trộm víaa", url: "/stickers/trom-via.png" },
  { id: "an-com-chua", label: "Ăn côm chưa", url: "/stickers/an-com-chua.png" },
  { id: "que-de", label: "Qué đẽ", url: "/stickers/que-de.png" },
  { id: "chu-choa", label: "Chu choa", url: "/stickers/chu-choa.png" },
  { id: "cai-chi-rua", label: "Cái chi rứa?", url: "/stickers/cai-chi-rua.png" },
  { id: "goi-xong", label: "Gòi xong", url: "/stickers/goi-xong.png" },
  { id: "het-say", label: "Hết sẩy", url: "/stickers/het-say.png" },
  { id: "hong-chiu-dau", label: "Hổng chịu đâu", url: "/stickers/hong-chiu-dau.png" },
  { id: "cuc-dang-oi", label: "Cục dàng ơiii", url: "/stickers/cuc-dang-oi.png" },
];

export const BOT_EMOJI_GROUPS: { id: string; icon: string; label: string; emojis: string[] }[] = [
  {
    id: "SMILEYS",
    icon: "😀",
    label: "Cảm xúc",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "😉", "😊", "😇",
      "🥰", "😍", "🤩", "😘", "😋", "😜", "🤪", "🤗", "🤭", "🤔", "🫡", "😎",
      "🥳", "🥺", "😭", "😤", "🤯", "😴",
    ],
  },
  {
    id: "HANDS",
    icon: "👍",
    label: "Cử chỉ",
    emojis: [
      "👍", "👎", "👏", "🙌", "🤝", "🙏", "💪", "✌️", "🤞", "🫰", "👌", "👋",
      "🫶", "👑", "🔥", "⚡", "💯", "🎉", "🚀", "💎",
    ],
  },
  {
    id: "WORK",
    icon: "💼",
    label: "Công việc",
    emojis: [
      "💼", "📌", "📋", "✅", "❌", "⚠️", "🚨", "📅", "⏰", "💻", "🏠", "💰",
      "📊", "📈", "📝", "🔍", "🔒", "📣", "🏆", "☕",
    ],
  },
];
