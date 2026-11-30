"use client";

import React, { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { AttachmentPreviewModal } from "@/components/AttachmentPreviewModal";
import { FloodWarningCenter } from "@/components/FloodWarningCenter";
import { checkSensitiveOrProfaneText } from "@/lib/chatFilter";
import {
  MessageSquare,
  Send,
  Image as ImageIcon,
  Smile,
  Crown,
  Calculator,
  Building2,
  Cpu,
  Megaphone,
  Home,
  GraduationCap,
  ShieldAlert,
  ShieldCheck,
  VolumeX,
  Volume2,
  UserMinus,
  UserPlus,
  Ban,
  Unlock,
  Trash2,
  Users,
  Hash,
  X,
  Sparkles,
  Reply,
  Pin,
  Copy,
  MoreHorizontal,
  ArrowLeftRight,
  Globe2,
  Handshake,
  Check,
  CheckCheck,
  Zap,
  Plus,
  RotateCcw,
  AlertTriangle,
  Sticker,
  Palette,
} from "lucide-react";

interface ChatChannel {
  id: string;
  name: string;
  desc: string;
}

interface ChatReplyRef {
  id: string;
  senderName: string;
  text: string;
}

interface ChatMsg {
  id: string;
  channelId: string;
  senderId: string;
  senderName: string;
  senderCode: string;
  senderRole: string;
  senderDept: string;
  senderEmpType: string;
  senderAvatar?: string | null;
  text: string;
  imageUrl?: string | null;
  stickerUrl?: string | null;
  replyTo?: ChatReplyRef | null;
  isPinned?: boolean;
  isSystemNotice?: boolean;
  reactions: Record<string, string[]>;
  createdAt: string;
}

interface ChatTypingUser {
  userId: string;
  fullName: string;
  role: string;
  empType: string;
  deptName: string;
  avatar?: string | null;
  updatedAt: number;
}

interface ChatMember {
  id: string;
  employeeCode: string;
  fullName: string;
  role: string;
  position: string;
  employmentType: string;
  isTeamLead: boolean;
  isActive: boolean;
  avatar?: string | null;
  departmentName: string;
  isMuted: boolean;
  muteLabel: string;
  isKickedFromChannel: boolean;
  violationCount?: number;
  isOnline?: boolean;
  isTypingInChannel?: boolean;
}

interface MeProfile {
  id: string;
  fullName: string;
  role: string;
  employmentType?: string;
  avatar?: string | null;
  departmentName: string;
}

const EMOJI_CHOICES = ["👍", "❤️", "😂", "🎉", "🔥", "👏", "😍", "🚀", "💯", "🥰", "🤩", "🤝"];

const EMOJI_CATEGORIES: { id: string; icon: string; label: string; emojis: string[] }[] = [
  {
    id: "SMILEYS",
    icon: "😀",
    label: "Cảm xúc",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "🙃", "😉", "😊",
      "😇", "🥰", "😍", "🤩", "😘", "😗", "😚", "😙", "🥲", "😋", "😛", "😜",
      "🤪", "😝", "🤑", "🤗", "🤭", "🫢", "🫣", "🤫", "🤔", "🫡", "🤐", "🤨",
      "😐", "😑", "😶", "🫥", "😏", "😒", "🙄", "😬", "😮‍💨", "🤥", "😌", "😔",
      "😪", "🤤", "😴", "😷", "🤒", "🤕", "🤢", "🤮", "🤧", "🥵", "🥶", "🥴",
      "😵", "🤯", "🤠", "🥳", "🥸", "😎", "🤓", "🧐", "😕", "🫤", "😟", "🙁",
      "😮", "😯", "😲", "😳", "🥺", "🥹", "😦", "😧", "😨", "😰", "😥", "😢",
      "😭", "😱", "😖", "😣", "😞", "😓", "😩", "😫", "🥱", "😤", "😡", "😠",
    ],
  },
  {
    id: "HANDS",
    icon: "👋",
    label: "Cử chỉ",
    emojis: [
      "👍", "👎", "👊", "✊", "🤛", "🤜", "🤞", "✌️", "🫰", "🤟", "🤘", "👌",
      "🤌", "🤏", "👈", "👉", "👆", "👇", "☝️", "✋", "🤚", "🖐️", "🖖", "👋",
      "🤙", "🫲", "🫱", "🫳", "🫴", "💪", "🦾", "🙏", "🤝", "👏", "🙌", "🫶",
      "👐", "🤲", "🫡", "🤦", "🤷", "🙇", "🙋", "💃", "🕺", "👑", "🎓", "🧑‍💻",
    ],
  },
  {
    id: "HEARTS",
    icon: "❤️",
    label: "Trái tim",
    emojis: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍", "🤎", "🩷", "🩵", "🩶",
      "💔", "❤️‍🔥", "❤️‍🩹", "❣️", "💕", "💞", "💓", "💗", "💖", "💘", "💝", "💟",
      "💌", "💋", "💯", "💢", "💥", "💫", "💦", "💨", "✨", "🌟", "⭐", "🌈",
      "🎀", "🌹", "💐", "🌸",
    ],
  },
  {
    id: "PARTY",
    icon: "🎉",
    label: "Chốt đơn & Tiệc",
    emojis: [
      "🎉", "🎊", "🎈", "🎂", "🎁", "🎆", "🎇", "🧨", "🏆", "🥇", "🥈", "🥉",
      "🏅", "🎖️", "🎯", "🚀", "🔥", "⚡", "💎", "💰", "💵", "💴", "💶", "💸",
      "💳", "📈", "📊", "🥂", "🍻", "🍺", "🍷", "🍸", "☕", "🧋", "🍵", "🧃",
      "🍕", "🍔", "🍟", "🍗", "🍜", "🍣", "🍰", "🧁", "🍩", "🍉", "🍓", "🥭",
    ],
  },
  {
    id: "WORK",
    icon: "🏢",
    label: "Công việc & Nhà",
    emojis: [
      "🏠", "🏡", "🏢", "🏬", "🏗️", "🔑", "🗝️", "🛋️", "🛏️", "🚿", "🛁", "💡",
      "🔌", "🧰", "🔧", "🔨", "⚙️", "🛡️", "📄", "📋", "📑", "📌", "📍", "📎",
      "✅", "☑️", "✔️", "❌", "⚠️", "🚨", "🔔", "📣", "📢", "💻", "🖥️", "📱",
      "☎️", "📞", "📅", "⏰", "⏳", "💼", "🗂️", "📝", "🔍", "🔒", "🔓", "🛵",
    ],
  },
  {
    id: "NATURE",
    icon: "🌤️",
    label: "Thời tiết",
    emojis: [
      "☀️", "🌤️", "⛅", "🌥️", "☁️", "🌦️", "🌧️", "⛈️", "🌩️", "🌨️", "❄️", "🌬️",
      "🌊", "💧", "💦", "☔", "☂️", "🌙", "⭐", "🌞", "🍀", "🌿", "🌱", "🌴",
      "🌳", "🌵", "🌻", "🌺", "🌷", "🌼", "🍁", "🍂", "🌍", "🏖️", "⛰️", "🏕️",
    ],
  },
  {
    id: "ANIMALS",
    icon: "🐱",
    label: "Đáng yêu",
    emojis: [
      "🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼", "🐻‍❄️", "🐨", "🐯", "🦁",
      "🐮", "🐷", "🐸", "🐵", "🙈", "🙉", "🙊", "🐔", "🐧", "🐦", "🐤", "🐣",
      "🦆", "🦅", "🦉", "🦄", "🐝", "🦋", "🐞", "🐢", "🐬", "🐳", "🦈", "🦖",
    ],
  },
];

const QUICK_VIBE_PHRASES = [
  { emoji: "🎉", text: "Chúc mừng chốt đơn rực rỡ nhé!" },
  { emoji: "🔥", text: "Quá đỉnh luôn đồng đội ơi!" },
  { emoji: "✅", text: "Đã nhận thông tin, triển khai ngay ạ!" },
  { emoji: "🚀", text: "Tăng tốc về đích KPI tháng này thôi!" },
  { emoji: "🤝", text: "Cần hỗ trợ phối hợp nhắn mình nhé!" },
  { emoji: "☕", text: "Chúc cả nhà ngày làm việc năng lượng!" },
];

const CHIBI_STICKERS = [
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

type ChatWallpaperKey = "AURORA" | "OCEAN" | "SUNSET" | "MIDNIGHT";

const CHAT_WALLPAPERS: Record<
  ChatWallpaperKey,
  { label: string; dotCls: string; style: React.CSSProperties; isDark?: boolean }
> = {
  AURORA: {
    label: "Aurora Mây Trời",
    dotCls: "bg-gradient-to-tr from-indigo-500 via-sky-400 to-rose-300",
    style: {
      backgroundColor: "#f3f6ff",
      backgroundImage:
        "radial-gradient(at 15% 15%, rgba(99, 102, 241, 0.22) 0px, transparent 52%), radial-gradient(at 88% 12%, rgba(34, 211, 238, 0.24) 0px, transparent 48%), radial-gradient(at 80% 88%, rgba(244, 114, 182, 0.16) 0px, transparent 50%), radial-gradient(at 12% 85%, rgba(56, 189, 248, 0.18) 0px, transparent 50%), linear-gradient(135deg, rgba(255,255,255,0.65) 0%, rgba(238,242,255,0.55) 100%)",
    },
  },
  OCEAN: {
    label: "Biển Ngọc Cyan",
    dotCls: "bg-gradient-to-tr from-cyan-500 via-sky-400 to-emerald-300",
    style: {
      backgroundColor: "#ecfeff",
      backgroundImage:
        "radial-gradient(at 20% 20%, rgba(6, 182, 212, 0.25) 0px, transparent 55%), radial-gradient(at 85% 30%, rgba(59, 130, 246, 0.20) 0px, transparent 50%), radial-gradient(at 50% 90%, rgba(16, 185, 129, 0.16) 0px, transparent 55%)",
    },
  },
  SUNSET: {
    label: "Hoàng Hôn Pastel",
    dotCls: "bg-gradient-to-tr from-rose-400 via-amber-300 to-indigo-400",
    style: {
      backgroundColor: "#fff7f5",
      backgroundImage:
        "radial-gradient(at 18% 18%, rgba(251, 146, 60, 0.20) 0px, transparent 52%), radial-gradient(at 85% 22%, rgba(244, 63, 94, 0.18) 0px, transparent 50%), radial-gradient(at 50% 88%, rgba(129, 140, 248, 0.20) 0px, transparent 55%)",
    },
  },
  MIDNIGHT: {
    label: "Đêm Ngân Hà",
    dotCls: "bg-gradient-to-tr from-slate-900 via-indigo-800 to-cyan-500",
    isDark: true,
    style: {
      backgroundColor: "#0f172a",
      backgroundImage:
        "radial-gradient(at 18% 20%, rgba(79, 70, 229, 0.34) 0px, transparent 55%), radial-gradient(at 85% 18%, rgba(6, 182, 212, 0.26) 0px, transparent 50%), radial-gradient(at 50% 88%, rgba(168, 85, 247, 0.22) 0px, transparent 55%)",
    },
  },
};

function getInitials(fullName: string): string {
  const parts = String(fullName || "N")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "ND";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[parts.length - 2][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
}

function isPureEmojiMessage(text?: string | null): boolean {
  const s = String(text || "").trim();
  if (!s || s.length > 22) return false;
  // Loại bỏ khoảng trắng và kiểm tra không chứa chữ cái / số thông thường
  const noSpace = s.replace(/\s+/g, "");
  if (!noSpace) return false;
  if (/[\p{L}\p{N}.,?!:;'"()[\]{}\-_/\\@#$%^&*+=<>~`|]/u.test(noSpace)) return false;
  return /\p{Extended_Pictographic}/u.test(noSpace);
}

function detectMessageSpecialEffect(text?: string | null): "CELEBRATE" | "ENERGY" | "NONE" {
  const lower = String(text || "").toLowerCase();
  if (!lower) return "NONE";
  if (
    lower.includes("chúc mừng") ||
    lower.includes("chốt đơn") ||
    lower.includes("chốt cọc") ||
    lower.includes("ký hđ") ||
    lower.includes("thưởng") ||
    lower.includes("🎉") ||
    lower.includes("🎊") ||
    lower.includes("🏆")
  ) {
    return "CELEBRATE";
  }
  if (
    lower.includes("quá đỉnh") ||
    lower.includes("tăng tốc") ||
    lower.includes("chiến thôi") ||
    lower.includes("🚀") ||
    lower.includes("🔥")
  ) {
    return "ENERGY";
  }
  return "NONE";
}

function getChannelVisual(channelId: string) {
  const map: Record<
    string,
    {
      Icon: React.ComponentType<{ className?: string }>;
      iconBg: string;
      activeGrad: string;
    }
  > = {
    GENERAL: {
      Icon: Globe2,
      iconBg: "bg-gradient-to-br from-indigo-500 to-cyan-500 text-white",
      activeGrad: "from-indigo-600 via-blue-600 to-cyan-500",
    },
    CROSS_DEPT: {
      Icon: Handshake,
      iconBg: "bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white",
      activeGrad: "from-violet-600 via-indigo-600 to-blue-600",
    },
    SALES: {
      Icon: Building2,
      iconBg: "bg-gradient-to-br from-sky-500 to-cyan-400 text-white",
      activeGrad: "from-sky-600 via-blue-600 to-cyan-500",
    },
    IT: {
      Icon: Cpu,
      iconBg: "bg-gradient-to-br from-purple-600 to-indigo-500 text-white",
      activeGrad: "from-purple-600 via-violet-600 to-indigo-600",
    },
    ACCOUNTING: {
      Icon: Calculator,
      iconBg: "bg-gradient-to-br from-emerald-500 to-teal-500 text-white",
      activeGrad: "from-emerald-600 via-teal-600 to-cyan-600",
    },
  };
  return (
    map[channelId] || {
      Icon: Hash,
      iconBg: "bg-gradient-to-br from-indigo-500 to-blue-500 text-white",
      activeGrad: "from-indigo-600 to-blue-600",
    }
  );
}

function getRoleTheme(role: string, empType?: string) {
  if (empType === "INTERN") {
    return {
      frame: "bg-gradient-to-tr from-teal-400 via-emerald-400 to-cyan-400 shadow-sm shadow-teal-400/30",
      avatarFill: "bg-gradient-to-br from-teal-500 to-emerald-600",
      pill: "bg-teal-50 text-teal-800 border-teal-300",
      myBubble: "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white border-indigo-400/30",
      otherBubble: "bg-gradient-to-br from-white via-teal-50/45 to-emerald-50/55 border-teal-200/90 text-slate-800",
      dotColor: "bg-teal-500",
      label: "Thực tập sinh",
      Icon: GraduationCap,
    };
  }
  const map: Record<
    string,
    {
      frame: string;
      avatarFill: string;
      pill: string;
      myBubble: string;
      otherBubble: string;
      dotColor: string;
      label: string;
      Icon: React.ComponentType<{ className?: string }>;
    }
  > = {
    ADMIN: {
      frame: "bg-gradient-to-tr from-amber-400 via-indigo-500 to-cyan-400 shadow-md shadow-indigo-500/35",
      avatarFill: "bg-gradient-to-br from-indigo-700 via-blue-600 to-cyan-500",
      pill: "bg-gradient-to-r from-amber-100 to-indigo-100 text-indigo-900 border-amber-300",
      myBubble: "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white border-indigo-400/30",
      otherBubble: "bg-gradient-to-br from-white via-indigo-50/55 to-amber-50/45 border-indigo-200 text-slate-800",
      dotColor: "bg-indigo-600",
      label: "Giám đốc",
      Icon: Crown,
    },
    ACCOUNTANT: {
      frame: "bg-gradient-to-tr from-emerald-400 via-teal-500 to-cyan-400 shadow-sm shadow-emerald-500/30",
      avatarFill: "bg-gradient-to-br from-emerald-500 to-teal-600",
      pill: "bg-emerald-50 text-emerald-800 border-emerald-300",
      myBubble: "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white border-indigo-400/30",
      otherBubble: "bg-gradient-to-br from-white via-emerald-50/50 to-teal-50/45 border-emerald-200 text-slate-800",
      dotColor: "bg-emerald-500",
      label: "Kế toán",
      Icon: Calculator,
    },
    SALES: {
      frame: "bg-gradient-to-tr from-sky-400 via-blue-500 to-cyan-300 shadow-sm shadow-sky-500/30",
      avatarFill: "bg-gradient-to-br from-sky-500 via-blue-600 to-cyan-500",
      pill: "bg-sky-50 text-sky-800 border-sky-300",
      myBubble: "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white border-indigo-400/30",
      otherBubble: "bg-gradient-to-br from-white via-sky-50/55 to-cyan-50/45 border-sky-200 text-slate-800",
      dotColor: "bg-sky-500",
      label: "Sales",
      Icon: Building2,
    },
    IT: {
      frame: "bg-gradient-to-tr from-violet-500 via-purple-500 to-fuchsia-400 shadow-sm shadow-violet-500/30",
      avatarFill: "bg-gradient-to-br from-violet-600 to-purple-700",
      pill: "bg-violet-50 text-violet-800 border-violet-300",
      myBubble: "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white border-indigo-400/30",
      otherBubble: "bg-gradient-to-br from-white via-violet-50/50 to-purple-50/45 border-violet-200 text-slate-800",
      dotColor: "bg-violet-600",
      label: "Phòng IT",
      Icon: Cpu,
    },
    MARKETING: {
      frame: "bg-gradient-to-tr from-rose-400 via-pink-500 to-orange-400 shadow-sm shadow-rose-500/30",
      avatarFill: "bg-gradient-to-br from-rose-500 to-pink-600",
      pill: "bg-rose-50 text-rose-800 border-rose-300",
      myBubble: "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white border-indigo-400/30",
      otherBubble: "bg-gradient-to-br from-white via-rose-50/50 to-pink-50/45 border-rose-200 text-slate-800",
      dotColor: "bg-rose-500",
      label: "Marketing",
      Icon: Megaphone,
    },
    LANDLORD: {
      frame: "bg-gradient-to-tr from-amber-400 via-orange-500 to-yellow-400 shadow-sm shadow-amber-500/30",
      avatarFill: "bg-gradient-to-br from-amber-500 to-orange-600",
      pill: "bg-amber-50 text-amber-900 border-amber-300",
      myBubble: "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white border-indigo-400/30",
      otherBubble: "bg-gradient-to-br from-white via-amber-50/55 to-orange-50/45 border-amber-200 text-slate-800",
      dotColor: "bg-amber-500",
      label: "Chủ trọ",
      Icon: Home,
    },
  };
  return (
    map[role] || {
      frame: "bg-gradient-to-tr from-slate-400 to-indigo-400",
      avatarFill: "bg-gradient-to-br from-slate-600 to-slate-700",
      pill: "bg-slate-100 text-slate-800 border-slate-300",
      myBubble: "bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white border-indigo-400/30",
      otherBubble: "bg-white border-slate-200 text-slate-800",
      dotColor: "bg-indigo-500",
      label: role,
      Icon: Users,
    }
  );
}

function UserAvatarBadge({
  name,
  avatar,
  role,
  empType,
  size = "md",
  isOnline = true,
  isTyping = false,
}: {
  name: string;
  avatar?: string | null;
  role: string;
  empType?: string;
  size?: "sm" | "md" | "lg";
  isOnline?: boolean;
  isTyping?: boolean;
}) {
  const theme = getRoleTheme(role, empType);
  const RoleIcon = theme.Icon;
  const dim =
    size === "lg" ? "w-11 h-11 text-xs" : size === "sm" ? "w-8 h-8 text-[10px]" : "w-10 h-10 text-xs";

  return (
    <div className="relative shrink-0 select-none">
      <div
        className={`p-[2.5px] rounded-full transition-transform duration-300 ${theme.frame} ${
          isTyping ? "scale-105 ring-4 ring-cyan-400/30" : "group-hover:scale-105"
        }`}
      >
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatar}
            alt={name}
            className={`${dim} rounded-full object-cover bg-white ring-2 ring-white`}
          />
        ) : (
          <div
            className={`${dim} rounded-full ${theme.avatarFill} text-white flex items-center justify-center font-black tracking-tight ring-2 ring-white`}
          >
            {getInitials(name)}
          </div>
        )}
      </div>

      {isOnline && (
        <span
          className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-emerald-400 ring-2 ring-white shadow-xs"
          title="Đang trực tuyến"
        />
      )}

      <span
        className={`absolute -bottom-1 -right-1 w-4.5 h-4.5 rounded-full border flex items-center justify-center shadow-xs ${theme.pill}`}
        title={theme.label}
      >
        <RoleIcon className="w-2.5 h-2.5" />
      </span>
    </div>
  );
}

function AnimatedTypingDots({ colorClass = "bg-indigo-600" }: { colorClass?: string }) {
  return (
    <span className="inline-flex items-center gap-1 px-1 py-0.5" aria-label="Đang nhập tin nhắn">
      <span className={`nda-typing-dot nda-typing-dot-1 ${colorClass}`} />
      <span className={`nda-typing-dot nda-typing-dot-2 ${colorClass}`} />
      <span className={`nda-typing-dot nda-typing-dot-3 ${colorClass}`} />
      <span className={`nda-typing-dot nda-typing-dot-1 opacity-75 ${colorClass}`} />
      <span className={`nda-typing-dot nda-typing-dot-2 opacity-60 ${colorClass}`} />
    </span>
  );
}

export default function CompanyChatPage() {
  const [channels, setChannels] = useState<ChatChannel[]>([]);
  const [channelCounts, setChannelCounts] = useState<Record<string, number>>({});
  const [channelLastMsg, setChannelLastMsg] = useState<
    Record<string, { senderName: string; text: string; createdAt: string }>
  >({});
  const [activeChannel, setActiveChannel] = useState("GENERAL");
  const [messages, setMessages] = useState<ChatMsg[]>([]);
  const [typingUsers, setTypingUsers] = useState<ChatTypingUser[]>([]);
  const [members, setMembers] = useState<ChatMember[]>([]);
  const [isKickedHere, setIsKickedHere] = useState(false);
  const [myMute, setMyMute] = useState<{ isMuted: boolean; label: string }>({ isMuted: false, label: "" });
  const [myViolations, setMyViolations] = useState(0);
  const [me, setMe] = useState<MeProfile | null>(null);

  const [mineOnLeft, setMineOnLeft] = useState(true);
  const [chatWallpaper, setChatWallpaper] = useState<ChatWallpaperKey>("AURORA");

  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<ChatReplyRef | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);
  const [sending, setSending] = useState(false);

  const [pickerMode, setPickerMode] = useState<"NONE" | "STICKER" | "EMOJI">("NONE");
  const [activeEmojiCat, setActiveEmojiCat] = useState("SMILEYS");
  const [recentEmojis, setRecentEmojis] = useState<string[]>(["🔥", "❤️", "😂", "🎉", "🚀", "👍", "😍", "💯"]);
  const [reactPickerMsgId, setReactPickerMsgId] = useState<string | null>(null);

  const [showQuickVibes, setShowQuickVibes] = useState(true);
  const [openMenuMsgId, setOpenMenuMsgId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [strikeAlert, setStrikeAlert] = useState<{ strike: number; message: string } | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);
  const [modMember, setModMember] = useState<ChatMember | null>(null);
  const [muteMinutes, setMuteMinutes] = useState("60");

  const messagesStreamRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const typingCooldownRef = useRef<boolean>(false);
  const stopTypingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function sendTypingSignal(isTyping: boolean, ch = activeChannel) {
    try {
      await fetch("/api/chat", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TYPING", channelId: ch, isTyping }),
      });
    } catch {
      // Ignore transient network errors
    }
  }

  async function loadChat(ch = activeChannel) {
    try {
      const [res, meRes] = await Promise.all([
        fetch(`/api/chat?channelId=${ch}`, { cache: "no-store" }),
        me ? Promise.resolve(null) : fetch("/api/auth/me", { cache: "no-store" }),
      ]);
      if (meRes && meRes.ok) {
        const m = await meRes.json().catch(() => null);
        if (m?.user) {
          setMe({
            id: m.user.id,
            fullName: m.user.fullName,
            role: m.user.role,
            employmentType: m.user.employmentType,
            avatar: m.user.avatar,
            departmentName: m.user.department?.name || "NDAHOME",
          });
        }
      }
      if (res.ok) {
        const d = await res.json().catch(() => null);
        if (d) {
          setChannels(d.channels || []);
          setChannelCounts(d.channelCounts || {});
          setChannelLastMsg(d.channelLastMsg || {});
          setMessages(d.messages || []);
          setTypingUsers(d.typingUsers || []);
          setMembers(d.members || []);
          setIsKickedHere(Boolean(d.isKickedHere));
          setMyMute(d.myMute || { isMuted: false, label: "" });
          setMyViolations(Number(d.myViolations || 0));
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }

  useEffect(() => {
    let active = true;
    const syncNow = () => {
      if (active) void loadChat(activeChannel);
    };
    const kickoff = setTimeout(syncNow, 0);
    const timer = setInterval(syncNow, 2500);
    return () => {
      active = false;
      clearTimeout(kickoff);
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChannel]);

  const liveProfanityDraft = checkSensitiveOrProfaneText(text);
  const isLocalTyping =
    (text.trim().length > 0 && !liveProfanityDraft.violated && !myMute.isMuted) ||
    uploadingImg ||
    sending;
  const otherTypingUsers = typingUsers.filter((t) => t.userId !== me?.id);

  useEffect(() => {
    const container = messagesStreamRef.current;
    if (!container) return;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: "smooth",
    });
  }, [messages.length, otherTypingUsers.length, isLocalTyping]);

  function pushRecentEmoji(em: string) {
    setRecentEmojis((prev) => [em, ...prev.filter((x) => x !== em)].slice(0, 16));
  }

  function handleTextChange(val: string) {
    setText(val);
    const hasContent = val.trim().length > 0;

    if (stopTypingTimerRef.current) {
      clearTimeout(stopTypingTimerRef.current);
    }

    if (hasContent && !checkSensitiveOrProfaneText(val).violated && !myMute.isMuted) {
      if (!typingCooldownRef.current) {
        typingCooldownRef.current = true;
        sendTypingSignal(true, activeChannel);
        setTimeout(() => {
          typingCooldownRef.current = false;
        }, 2400);
      }
      stopTypingTimerRef.current = setTimeout(() => {
        sendTypingSignal(false, activeChannel);
      }, 5500);
    } else {
      typingCooldownRef.current = false;
      sendTypingSignal(false, activeChannel);
    }
  }

  async function handleUploadImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setErrorMsg("");
    sendTypingSignal(true, activeChannel);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.url) {
        setImageUrl(d.url);
      } else {
        setErrorMsg(d.error || "Không tải được ảnh lên máy chủ");
      }
    } catch {
      setErrorMsg("Lỗi kết nối khi tải ảnh lên");
    } finally {
      setUploadingImg(false);
    }
  }

  async function submitMessage(customText?: string, customStickerUrl?: string) {
    setErrorMsg("");
    setStrikeAlert(null);
    const finalText = customText !== undefined ? customText : text;
    if (sending || (!finalText.trim() && !imageUrl && !customStickerUrl)) return;
    setSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channelId: activeChannel,
          text: finalText,
          imageUrl: customText !== undefined || customStickerUrl ? null : imageUrl || null,
          stickerUrl: customStickerUrl || null,
          replyTo: customText !== undefined || customStickerUrl ? null : replyTo,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (d.code === "PROFANITY_STRIKE") {
          setText("");
          setStrikeAlert({
            strike: Number(d.strike || 1),
            message: d.error || "Tin nhắn chứa ngôn từ vi phạm quy định!",
          });
          await loadChat(activeChannel);
        } else {
          setErrorMsg(d.error || `Không gửi được tin nhắn (mã ${res.status})`);
        }
        return;
      }
      if (customText === undefined && !customStickerUrl) {
        setText("");
        setImageUrl("");
        setReplyTo(null);
      }
      setPickerMode("NONE");
      typingCooldownRef.current = false;
      await loadChat(activeChannel);
    } catch {
      setErrorMsg("Lỗi kết nối máy chủ khi gửi tin nhắn. Vui lòng thử lại.");
    } finally {
      setSending(false);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    await submitMessage();
  }

  async function handleReact(messageId: string, emoji: string) {
    pushRecentEmoji(emoji);
    setReactPickerMsgId(null);
    try {
      await fetch("/api/chat", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REACT", messageId, emoji }),
      });
      loadChat(activeChannel);
    } catch {
      setErrorMsg("Không thể thả cảm xúc lúc này.");
    }
  }

  async function handlePinMsg(messageId: string) {
    try {
      await fetch("/api/chat", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "PIN_MSG", messageId }),
      });
      setOpenMenuMsgId(null);
      loadChat(activeChannel);
    } catch {
      setErrorMsg("Không thể ghim tin nhắn lúc này.");
    }
  }

  async function handleDeleteMsg(messageId: string) {
    try {
      await fetch("/api/chat", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_MSG", messageId }),
      });
      setOpenMenuMsgId(null);
      loadChat(activeChannel);
    } catch {
      setErrorMsg("Không thể xóa tin nhắn lúc này.");
    }
  }

  async function handleResetViolations(targetUserId: string) {
    try {
      const res = await fetch("/api/chat", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RESET_VIOLATIONS", targetUserId }),
      });
      if (res.ok) {
        setStrikeAlert(null);
        setErrorMsg("");
        setModMember(null);
        await loadChat(activeChannel);
      }
    } catch {
      setErrorMsg("Không thể gỡ phạt lúc này.");
    }
  }

  async function handleModerate(
    action: "MUTE" | "UNMUTE" | "KICK" | "UNKICK" | "BAN_USER" | "UNBAN_USER",
    targetUserId: string,
    extra?: { minutes?: number }
  ) {
    try {
      const res = await fetch("/api/chat", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          targetUserId,
          channelId: activeChannel,
          minutes: extra?.minutes,
        }),
      });
      if (res.ok) {
        setModMember(null);
        loadChat(activeChannel);
      }
    } catch {
      setErrorMsg("Không thể thực hiện kiểm duyệt lúc này.");
    }
  }

  const currentChannelInfo = channels.find((c) => c.id === activeChannel);
  const isAdmin = me?.role === "ADMIN";
  const onlineMembers = members.filter((m) => m.isActive && m.isOnline);
  const pinnedMsg = [...messages].reverse().find((m) => m.isPinned);
  const activeCategoryObj =
    EMOJI_CATEGORIES.find((c) => c.id === activeEmojiCat) || EMOJI_CATEGORIES[0];

  function getMemberNameById(uid: string): string {
    return members.find((x) => x.id === uid)?.fullName || "Đồng nghiệp";
  }

  return (
    <AppShell>
      <div className="space-y-2.5">
        {/* Compact Sleek Workspace Messenger Header */}
        <div className="relative overflow-hidden rounded-2xl border border-indigo-400/30 bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 px-4 py-2.5 sm:px-5 text-white shadow-md">
          <div
            className="pointer-events-none absolute inset-0 opacity-35"
            style={{
              backgroundImage:
                "radial-gradient(circle at 88% 20%, rgba(34,211,238,0.45), transparent 42%), radial-gradient(circle at 14% 85%, rgba(99,102,241,0.45), transparent 45%)",
            }}
          />

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-400 to-indigo-600 flex items-center justify-center shadow-sm">
                <MessageSquare className="w-4 h-4 text-white" />
              </span>
              <h1 className="text-base sm:text-lg font-black tracking-tight bg-gradient-to-r from-white via-sky-100 to-cyan-300 bg-clip-text text-transparent">
                Không Gian Nhóm Chat Toàn Công Ty NDAHOME
              </h1>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 border border-emerald-400/35 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                <ShieldCheck className="w-3 h-3" /> Lá chắn lọc từ 3 cấp (5p • 1h • Kick)
              </span>
            </div>

            <div className="flex items-center gap-2.5 rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 backdrop-blur-md">
              <div className="flex -space-x-2">
                {onlineMembers.slice(0, 5).map((om) => {
                  const t = getRoleTheme(om.role, om.employmentType);
                  return om.avatar ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={om.id}
                      src={om.avatar}
                      alt={om.fullName}
                      title={`${om.fullName} (Đang trực tuyến)`}
                      className="w-6 h-6 rounded-full object-cover ring-2 ring-indigo-950 bg-white"
                    />
                  ) : (
                    <div
                      key={om.id}
                      title={`${om.fullName} (Đang trực tuyến)`}
                      className={`w-6 h-6 rounded-full ${t.avatarFill} text-white text-[9px] font-black flex items-center justify-center ring-2 ring-indigo-950`}
                    >
                      {getInitials(om.fullName)}
                    </div>
                  );
                })}
              </div>
              <span className="text-[11px] font-extrabold text-emerald-300 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
                {onlineMembers.length} đang trực tuyến
              </span>
            </div>
          </div>
        </div>

        <FloodWarningCenter
          portalContext="CHAT"
          compactChatMode
          onDataUpdated={() => {
            setActiveChannel("GENERAL");
            loadChat("GENERAL");
          }}
        />

        <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)_255px] gap-3.5 h-[calc(100vh-195px)] min-h-[540px] max-h-[760px]">
          {/* LEFT SIDEBAR: Vibrant Department Channels */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-3 flex flex-col overflow-hidden shadow-sm">
            <div className="px-2 py-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-700 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-indigo-600" /> Kênh Liên Phòng Ban
              </span>
              <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 text-[10px] font-bold">
                {channels.length} kênh
              </span>
            </div>

            <div className="mt-2 space-y-2 overflow-y-auto flex-1 pr-0.5">
              {channels.map((ch) => {
                const active = ch.id === activeChannel;
                const vis = getChannelVisual(ch.id);
                const ChIcon = vis.Icon;
                const count = channelCounts[ch.id] || 0;
                const last = channelLastMsg[ch.id];

                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setActiveChannel(ch.id);
                      setReplyTo(null);
                      setPickerMode("NONE");
                    }}
                    className={`w-full text-left p-3 rounded-2xl transition-all duration-200 cursor-pointer flex items-start gap-2.5 border ${
                      active
                        ? `bg-gradient-to-r ${vis.activeGrad} text-white border-transparent shadow-md shadow-indigo-500/25 -translate-y-0.5`
                        : "bg-slate-50/70 hover:bg-indigo-50/60 text-slate-800 border-slate-200/70 hover:border-indigo-200"
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${
                        active ? "bg-white/20 text-white" : vis.iconBg
                      }`}
                    >
                      <ChIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-extrabold truncate">{ch.name}</span>
                        {count > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                              active ? "bg-white/20 text-white" : "bg-indigo-100 text-indigo-700"
                            }`}
                          >
                            {count}
                          </span>
                        )}
                      </div>
                      <div
                        className={`text-[11px] mt-0.5 truncate ${
                          active ? "text-cyan-100 font-medium" : "text-slate-500"
                        }`}
                      >
                        {last ? `${last.senderName.split(" ").slice(-1)[0]}: ${last.text}` : ch.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CENTER: Main Lively Chat Stream */}
          <div className="bg-white rounded-3xl border border-indigo-200/80 flex flex-col overflow-hidden shadow-[0_12px_36px_-12px_rgba(79,70,229,0.14)] relative">
            {/* Channel Top Bar */}
            <div className="px-4 py-3 border-b border-slate-200/90 bg-gradient-to-r from-white via-indigo-50/40 to-cyan-50/40 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                {(() => {
                  const vis = getChannelVisual(activeChannel);
                  const ChIcon = vis.Icon;
                  return (
                    <span className={`w-9 h-9 rounded-xl flex items-center justify-center shadow-xs shrink-0 ${vis.iconBg}`}>
                      <ChIcon className="w-4 h-4" />
                    </span>
                  );
                })()}
                <div className="min-w-0">
                  <div className="text-sm font-black text-slate-900 truncate flex items-center gap-2">
                    <span>{currentChannelInfo?.name || "Nhóm Chung Toàn Công Ty"}</span>
                    {myViolations > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-800 text-[10px] font-extrabold">
                        Cảnh cáo ngôn từ: {myViolations}/3
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {otherTypingUsers.length > 0 ? (
                      <span className="text-indigo-600 font-bold">
                        {otherTypingUsers.map((u) => u.fullName).join(", ")} đang nhập tin...
                      </span>
                    ) : (
                      currentChannelInfo?.desc
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-white border border-slate-200"
                  title="Đổi nền khung tin nhắn"
                >
                  <Palette className="w-3 h-3 text-indigo-600 mr-0.5" />
                  {(Object.keys(CHAT_WALLPAPERS) as ChatWallpaperKey[]).map((wk) => {
                    const wp = CHAT_WALLPAPERS[wk];
                    const active = chatWallpaper === wk;
                    return (
                      <button
                        key={wk}
                        type="button"
                        onClick={() => setChatWallpaper(wk)}
                        title={wp.label}
                        className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${wp.dotCls} ${
                          active ? "ring-2 ring-indigo-600 ring-offset-1 scale-110" : "opacity-75 hover:opacity-100"
                        }`}
                      />
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setMineOnLeft((v) => !v)}
                  className="px-2.5 py-1 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-[11px] font-bold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                  title="Đổi vị trí bong bóng tin nhắn"
                >
                  <ArrowLeftRight className="w-3 h-3 text-indigo-600" />
                  {mineOnLeft ? "Mình: Trái • Đồng đội: Phải" : "Đồng đội: Trái • Mình: Phải"}
                </button>
              </div>
            </div>

            {/* Pinned Message Banner */}
            {pinnedMsg && (
              <div className="px-4 py-2 bg-gradient-to-r from-amber-50 via-indigo-50/60 to-cyan-50/60 border-b border-indigo-200/70 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Pin className="w-3.5 h-3.5 text-indigo-600 shrink-0 rotate-12" />
                  <span className="truncate text-slate-700">
                    <strong className="text-indigo-800">Tin ghim ({pinnedMsg.senderName}):</strong>{" "}
                    {pinnedMsg.text || "[Hình ảnh đính kèm]"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handlePinMsg(pinnedMsg.id)}
                  className="text-[10px] font-bold text-slate-500 hover:text-rose-600 shrink-0 cursor-pointer"
                >
                  Bỏ ghim
                </button>
              </div>
            )}

            {isKickedHere ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 bg-gradient-to-b from-rose-50/40 to-white">
                <div className="w-16 h-16 rounded-3xl bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center shadow-sm">
                  <UserMinus className="w-8 h-8" />
                </div>
                <div className="font-black text-base text-slate-900">
                  Bạn đã bị mời khỏi kênh #{currentChannelInfo?.name}
                </div>
                <div className="text-xs text-slate-600 max-w-md leading-relaxed">
                  Tài khoản đã bị mời khỏi nhóm (do vi phạm ngôn từ nhạy cảm lần 3/3 hoặc quyết định của Giám đốc). Vui lòng liên hệ Ban Giám đốc nếu cần cấp quyền tham gia lại.
                </div>
                {isAdmin && me && (
                  <button
                    type="button"
                    onClick={() => handleResetViolations(me.id)}
                    className="mt-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md cursor-pointer"
                  >
                    <Crown className="w-3.5 h-3.5" /> Quyền Giám đốc: Vào lại nhóm &amp; Reset vi phạm về 0
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Message Stream Canvas */}
                <div
                  ref={messagesStreamRef}
                  className="flex-1 p-4 sm:p-5 overflow-y-auto overscroll-contain space-y-4 relative"
                  onClick={() => {
                    setOpenMenuMsgId(null);
                    setReactPickerMsgId(null);
                  }}
                  style={CHAT_WALLPAPERS[chatWallpaper].style}
                >
                  {messages.length === 0 ? (
                    <div className="text-center py-14 space-y-2">
                      <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-indigo-500 to-cyan-400 text-white flex items-center justify-center shadow-lg shadow-indigo-500/25">
                        <Sparkles className="w-7 h-7" />
                      </div>
                      <div className="font-extrabold text-sm text-slate-800">
                        Bắt đầu cuộc trò chuyện sôi nổi nào!
                      </div>
                      <div className="text-xs text-slate-500">
                        Gửi lời chào, thả icon hoặc chọn câu chúc nhanh bên dưới để khuấy động kênh.
                      </div>
                    </div>
                  ) : (
                    messages.map((m) => {
                      // Dải thông báo tự động từ Lá Chắn Văn Hóa NDAHOME
                      if (m.isSystemNotice || m.text?.includes("[LÁ CHẮN VĂN HÓA NDAHOME]")) {
                        const isKickNotice = m.text?.includes("lần 3/3") || m.text?.includes("MỜI KHỎI KÊNH");
                        return (
                          <div key={m.id} className="nda-bubble-in flex justify-center my-2">
                            <div
                              className={`max-w-[92%] px-4 py-2 rounded-2xl border text-[11px] font-bold flex items-center gap-2 shadow-2xs ${
                                isKickNotice
                                  ? "bg-rose-50/95 border-rose-300 text-rose-800"
                                  : "bg-amber-50/95 border-amber-300 text-amber-900"
                              }`}
                            >
                              <ShieldAlert className="w-4 h-4 shrink-0" />
                              <span>{m.text}</span>
                              {isAdmin && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMsg(m.id)}
                                  className="ml-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  title="Xóa thông báo hệ thống"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      }

                      const theme = getRoleTheme(m.senderRole, m.senderEmpType);
                      const RoleIcon = theme.Icon;
                      const isMine = me?.id === m.senderId;
                      const alignRight = mineOnLeft ? !isMine : isMine;

                      const isFloodAlert = m.text?.includes("[BÁO NGẬP KHU TRỌ 1 CHẠM]");
                      const isFloodResolved =
                        m.text?.includes("[ĐÃ KÍCH HOẠT CHỐNG NGẬP") ||
                        m.text?.includes("[NƯỚC ĐÃ RÚT AN TOÀN]");
                      const jumboEmoji = !m.imageUrl && isPureEmojiMessage(m.text);
                      const specialFx = detectMessageSpecialEffect(m.text);

                      const memberOnline =
                        isMine || members.find((mb) => mb.id === m.senderId)?.isOnline || false;

                      let bubbleClass = "";
                      if (jumboEmoji) {
                        bubbleClass =
                          "bg-white/75 backdrop-blur-xs border border-indigo-100/80 px-3.5 py-2 shadow-sm";
                      } else if (isFloodAlert) {
                        bubbleClass =
                          "bg-gradient-to-r from-amber-50 via-rose-50 to-orange-50 border-rose-300 border-l-4 border-l-rose-600 text-slate-900 px-4 py-2.5 shadow-sm";
                      } else if (isFloodResolved) {
                        bubbleClass =
                          "bg-gradient-to-r from-indigo-50 to-emerald-50 border-indigo-200 border-l-4 border-l-indigo-600 text-slate-900 px-4 py-2.5 shadow-sm";
                      } else if (specialFx === "CELEBRATE") {
                        bubbleClass = isMine
                          ? "nda-celebrate-bubble bg-gradient-to-r from-indigo-600 via-fuchsia-600 to-cyan-500 text-white border border-amber-300/60 px-4 py-2.5 shadow-lg shadow-fuchsia-500/20"
                          : "nda-celebrate-bubble bg-gradient-to-r from-amber-50 via-pink-50/70 to-cyan-50 text-slate-900 border-2 border-amber-300/80 px-4 py-2.5 shadow-md shadow-amber-500/10";
                      } else if (specialFx === "ENERGY") {
                        bubbleClass = isMine
                          ? "bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-500 text-white border border-cyan-300/50 px-4 py-2.5 shadow-lg shadow-cyan-500/25"
                          : "bg-gradient-to-r from-sky-50 via-indigo-50/70 to-cyan-50 text-slate-900 border border-cyan-300 px-4 py-2.5 shadow-md shadow-cyan-500/10";
                      } else if (isMine) {
                        bubbleClass = `${theme.myBubble} px-4 py-2.5 shadow-md shadow-indigo-500/20`;
                      } else {
                        bubbleClass = `${theme.otherBubble} px-4 py-2.5 shadow-sm`;
                      }

                      const cornerClass = alignRight
                        ? "rounded-2xl rounded-tr-xs"
                        : "rounded-2xl rounded-tl-xs";

                      return (
                        <div
                          key={m.id}
                          className={`nda-bubble-in group flex items-start gap-3 ${
                            alignRight ? "flex-row-reverse" : "flex-row"
                          }`}
                        >
                          <UserAvatarBadge
                            name={m.senderName}
                            avatar={m.senderAvatar}
                            role={m.senderRole}
                            empType={m.senderEmpType}
                            isOnline={memberOnline}
                          />

                          <div
                            className={`flex flex-col max-w-[80%] sm:max-w-[75%] min-w-0 ${
                              alignRight ? "items-end" : "items-start"
                            }`}
                          >
                            {/* Name + Role Pill + Special Badge + Time + ••• */}
                            <div
                              className={`flex flex-wrap items-center gap-1.5 mb-1 ${
                                alignRight ? "flex-row-reverse" : "flex-row"
                              }`}
                            >
                              <span
                                className={`text-xs font-extrabold ${
                                  CHAT_WALLPAPERS[chatWallpaper].isDark ? "text-white" : "text-slate-900"
                                }`}
                              >
                                {isMine ? `${m.senderName} (Bạn)` : m.senderName}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${theme.pill}`}
                              >
                                <RoleIcon className="w-2.5 h-2.5" />
                                {theme.label}
                              </span>

                              {specialFx === "CELEBRATE" && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-gradient-to-r from-amber-100 to-pink-100 border border-amber-300 text-amber-900 text-[9px] font-extrabold">
                                  ✨ Tin vui
                                </span>
                              )}

                              <span className="text-[10px] text-slate-400 font-medium inline-flex items-center gap-0.5">
                                {new Date(m.createdAt).toLocaleTimeString("vi-VN", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                                {isMine && <CheckCheck className="w-3 h-3 text-cyan-500" />}
                              </span>

                              {m.isPinned && (
                                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
                                  <Pin className="w-2.5 h-2.5" /> Đã ghim
                                </span>
                              )}

                              <div className="relative" onClick={(e) => e.stopPropagation()}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenMenuMsgId((prev) => (prev === m.id ? null : m.id))
                                  }
                                  className="px-1.5 py-0.5 rounded-full bg-white/90 hover:bg-indigo-50 border border-slate-200 text-slate-500 hover:text-indigo-700 transition cursor-pointer inline-flex items-center"
                                  title="Tùy chọn tin nhắn (•••)"
                                >
                                  <MoreHorizontal className="w-3.5 h-3.5" />
                                </button>

                                {openMenuMsgId === m.id && (
                                  <div
                                    className={`absolute z-30 mt-1 w-40 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 text-xs ${
                                      alignRight ? "right-0" : "left-0"
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReplyTo({
                                          id: m.id,
                                          senderName: m.senderName,
                                          text: m.text || "[Hình ảnh]",
                                        });
                                        setOpenMenuMsgId(null);
                                        inputRef.current?.focus();
                                      }}
                                      className="w-full px-3 py-1.5 text-left hover:bg-indigo-50 text-slate-700 font-semibold flex items-center gap-2 cursor-pointer"
                                    >
                                      <Reply className="w-3.5 h-3.5 text-indigo-600" /> Trả lời tin nhắn
                                    </button>
                                    {m.text && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          navigator.clipboard?.writeText(m.text);
                                          setCopiedMsgId(m.id);
                                          setOpenMenuMsgId(null);
                                          setTimeout(() => setCopiedMsgId(null), 2000);
                                        }}
                                        className="w-full px-3 py-1.5 text-left hover:bg-indigo-50 text-slate-700 font-semibold flex items-center gap-2 cursor-pointer"
                                      >
                                        {copiedMsgId === m.id ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5 text-sky-600" />
                                        )}
                                        Sao chép chữ
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handlePinMsg(m.id)}
                                      className="w-full px-3 py-1.5 text-left hover:bg-indigo-50 text-slate-700 font-semibold flex items-center gap-2 cursor-pointer"
                                    >
                                      <Pin className="w-3.5 h-3.5 text-amber-600" />
                                      {m.isPinned ? "Bỏ ghim tin" : "Ghim lên đầu kênh"}
                                    </button>
                                    {(isAdmin || isMine) && m.senderId !== "system" && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteMsg(m.id)}
                                        className="w-full px-3 py-1.5 text-left hover:bg-rose-50 text-rose-600 font-bold flex items-center gap-2 cursor-pointer border-t border-slate-100 mt-1 pt-1.5"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" /> Xóa tin nhắn
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            {m.replyTo && (
                              <div
                                className={`mb-1 px-3 py-1.5 rounded-xl text-[11px] border-l-3 max-w-full truncate ${
                                  alignRight
                                    ? "bg-slate-100/90 border-l-indigo-500 text-slate-600"
                                    : "bg-indigo-50/90 border-l-cyan-500 text-indigo-900"
                                }`}
                              >
                                <span className="font-bold">↩ {m.replyTo.senderName}: </span>
                                <span className="opacity-85">{m.replyTo.text}</span>
                              </div>
                            )}

                            {/* Message Bubble with Dynamic Effects & Chibi Sticker */}
                            {m.stickerUrl ? (
                              <div className="py-1">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={m.stickerUrl}
                                  alt={m.text || "Sticker Chibi"}
                                  className="nda-sticker-pop w-32 h-32 sm:w-36 sm:h-36 object-contain drop-shadow-md hover:scale-110 transition-transform cursor-pointer select-none"
                                />
                              </div>
                            ) : (
                              <div
                                className={`${cornerClass} transition-all duration-200 hover:-translate-y-0.5 ${bubbleClass}`}
                              >
                                {m.text && (
                                  <p
                                    className={
                                      jumboEmoji
                                        ? "nda-jumbo-emoji text-2xl sm:text-3xl leading-snug tracking-wider select-none"
                                        : "text-[13.5px] leading-relaxed whitespace-pre-wrap break-words font-medium"
                                    }
                                  >
                                    {m.text}
                                  </p>
                                )}
                                {m.imageUrl && (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={m.imageUrl}
                                    alt="Ảnh đính kèm"
                                    onClick={() => setPreviewImg(m.imageUrl || null)}
                                    className="mt-2 max-h-60 rounded-xl border border-white/30 object-cover cursor-pointer hover:opacity-95 shadow-sm"
                                  />
                                )}
                              </div>
                            )}

                            {/* Reactions & Expanded Emoji Bar */}
                            <div
                              className={`mt-1.5 flex flex-wrap items-center gap-1 relative ${
                                alignRight ? "justify-end" : "justify-start"
                              }`}
                              onClick={(e) => e.stopPropagation()}
                            >
                              {Object.entries(m.reactions || {}).map(([emoji, uids]) => {
                                if (!uids || uids.length === 0) return null;
                                const reacted = me ? uids.includes(me.id) : false;
                                const whoNames = uids.map(getMemberNameById).join(", ");
                                return (
                                  <button
                                    key={emoji}
                                    type="button"
                                    title={`Đã thả bởi: ${whoNames}`}
                                    onClick={() => handleReact(m.id, emoji)}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border cursor-pointer transition-transform hover:scale-110 shadow-2xs ${
                                      reacted
                                        ? "bg-gradient-to-r from-indigo-50 to-cyan-50 border-indigo-400 text-indigo-800 font-extrabold"
                                        : "bg-white border-slate-200 text-slate-700"
                                    }`}
                                  >
                                    <span>{emoji}</span>
                                    <span>{uids.length}</span>
                                  </button>
                                );
                              })}

                              <div className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 bg-white/95 backdrop-blur-xs border border-indigo-200/80 rounded-full px-2 py-0.5 shadow-sm transition-opacity">
                                {EMOJI_CHOICES.slice(0, 8).map((em) => (
                                  <button
                                    key={em}
                                    type="button"
                                    onClick={() => handleReact(m.id, em)}
                                    className="hover:scale-125 transition-transform text-xs px-0.5 cursor-pointer"
                                    title={`Thả ${em}`}
                                  >
                                    {em}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReactPickerMsgId((prev) => (prev === m.id ? null : m.id))
                                  }
                                  className="px-1 text-slate-500 hover:text-indigo-600 cursor-pointer"
                                  title="Chọn thêm hàng trăm biểu tượng khác"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReplyTo({
                                      id: m.id,
                                      senderName: m.senderName,
                                      text: m.text || "[Hình ảnh]",
                                    });
                                    inputRef.current?.focus();
                                  }}
                                  className="ml-0.5 pl-1 border-l border-slate-200 text-indigo-600 hover:text-indigo-800 cursor-pointer"
                                  title="Trả lời"
                                >
                                  <Reply className="w-3 h-3" />
                                </button>
                              </div>

                              {/* Mini Full Reaction Picker for a specific message */}
                              {reactPickerMsgId === m.id && (
                                <div
                                  className={`absolute bottom-7 z-30 w-64 rounded-2xl bg-white border border-indigo-200 shadow-2xl p-2 ${
                                    alignRight ? "right-0" : "left-0"
                                  }`}
                                >
                                  <div className="text-[10px] font-bold text-slate-500 px-1 mb-1">
                                    Thả cảm xúc bất kỳ:
                                  </div>
                                  <div className="grid grid-cols-8 gap-1 max-h-36 overflow-y-auto">
                                    {EMOJI_CATEGORIES.flatMap((c) => c.emojis.slice(0, 24)).map(
                                      (em, idx) => (
                                        <button
                                          key={`${em}-${idx}`}
                                          type="button"
                                          onClick={() => handleReact(m.id, em)}
                                          className="text-base hover:scale-125 hover:bg-indigo-50 rounded p-0.5 cursor-pointer"
                                        >
                                          {em}
                                        </button>
                                      )
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* 1. BONG BÓNG ĐANG NHẮN CỦA MÌNH (Chỉ hiện các dấu • • • • •, không hiện chữ nháp) */}
                  {isLocalTyping && me && (
                    <div
                      className={`nda-bubble-in flex items-start gap-3 ${
                        mineOnLeft ? "flex-row" : "flex-row-reverse"
                      }`}
                    >
                      <UserAvatarBadge
                        name={me.fullName}
                        avatar={me.avatar}
                        role={me.role}
                        empType={me.employmentType}
                        isOnline
                        isTyping
                      />
                      <div className={`flex flex-col ${mineOnLeft ? "items-start" : "items-end"}`}>
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-xs font-extrabold text-indigo-700">
                            {me.fullName} (Bạn)
                          </span>
                          <span className="text-[10px] font-bold text-cyan-600">đang gõ tin nhắn...</span>
                        </div>
                        <div
                          className={`rounded-2xl ${
                            mineOnLeft ? "rounded-tl-xs" : "rounded-tr-xs"
                          } bg-gradient-to-r from-indigo-600/15 via-blue-500/15 to-cyan-400/20 border border-indigo-300/80 px-4 py-2.5 shadow-sm flex items-center`}
                        >
                          <AnimatedTypingDots colorClass="bg-indigo-600" />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 2. BONG BÓNG ĐANG NHẮN CỦA NGƯỜI KHÁC (Hiện bên Phải + các dấu • • • • •) */}
                  {otherTypingUsers.map((tu) => {
                    const tuTheme = getRoleTheme(tu.role, tu.empType);
                    const otherAlignRight = mineOnLeft;
                    return (
                      <div
                        key={tu.userId}
                        className={`nda-bubble-in flex items-start gap-3 ${
                          otherAlignRight ? "flex-row-reverse" : "flex-row"
                        }`}
                      >
                        <UserAvatarBadge
                          name={tu.fullName}
                          avatar={tu.avatar}
                          role={tu.role}
                          empType={tu.empType}
                          isOnline
                          isTyping
                        />
                        <div className={`flex flex-col ${otherAlignRight ? "items-end" : "items-start"}`}>
                          <div
                            className={`flex items-center gap-1.5 mb-1 ${
                              otherAlignRight ? "flex-row-reverse" : "flex-row"
                            }`}
                          >
                            <span className="text-xs font-extrabold text-slate-900">{tu.fullName}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded-full border text-[9px] font-bold ${tuTheme.pill}`}
                            >
                              {tuTheme.label}
                            </span>
                            <span className="text-[10px] font-bold text-indigo-600">đang nhập...</span>
                          </div>
                          <div
                            className={`rounded-2xl ${
                              otherAlignRight ? "rounded-tr-xs" : "rounded-tl-xs"
                            } bg-white border border-indigo-200 px-4 py-2.5 shadow-md flex items-center gap-2`}
                          >
                            <AnimatedTypingDots colorClass={tuTheme.dotColor} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* FLOATING UNIFIED PICKER: STICKER CHIBI VIỆT (12) + 300+ EMOJI */}
                {pickerMode !== "NONE" && (
                  <div className="absolute bottom-[106px] left-3 right-3 sm:right-auto sm:w-[430px] z-30 rounded-3xl bg-white/98 backdrop-blur-md border border-indigo-200 shadow-[0_24px_60px_-12px_rgba(30,41,59,0.32)] overflow-hidden">
                    <div className="px-3.5 py-2 bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 text-white flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPickerMode("STICKER")}
                          className={`px-3 py-1 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                            pickerMode === "STICKER"
                              ? "bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-sm"
                              : "bg-white/10 text-slate-200 hover:bg-white/20"
                          }`}
                        >
                          <Sticker className="w-3.5 h-3.5" /> Sticker Chibi Việt (12)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPickerMode("EMOJI")}
                          className={`px-3 py-1 rounded-xl text-[11px] font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer ${
                            pickerMode === "EMOJI"
                              ? "bg-gradient-to-r from-cyan-400 to-indigo-500 text-white shadow-sm"
                              : "bg-white/10 text-slate-200 hover:bg-white/20"
                          }`}
                        >
                          <Smile className="w-3.5 h-3.5" /> 300+ Emoji
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPickerMode("NONE")}
                        className="p-1 rounded-lg hover:bg-white/15 text-white/80 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {pickerMode === "STICKER" ? (
                      <div className="p-3 space-y-2 bg-gradient-to-b from-amber-50/30 to-white">
                        <div className="text-[11px] font-bold text-slate-600 px-1 flex items-center justify-between">
                          <span>Bấm 1 chạm để gửi Sticker Chibi ngay:</span>
                          <span className="text-indigo-600">12 biểu cảm cực lầy</span>
                        </div>
                        <div className="grid grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-0.5">
                          {CHIBI_STICKERS.map((st) => (
                            <button
                              key={st.id}
                              type="button"
                              disabled={sending || myMute.isMuted}
                              onClick={() => submitMessage("", st.url)}
                              className="group/stk flex flex-col items-center p-1.5 rounded-2xl border border-slate-200/80 bg-white hover:border-indigo-400 hover:bg-indigo-50/50 hover:shadow-md transition-all cursor-pointer"
                              title={`Gửi sticker: ${st.label}`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={st.url}
                                alt={st.label}
                                className="w-16 h-16 object-contain group-hover/stk:scale-110 transition-transform"
                              />
                              <span className="text-[10px] font-bold text-slate-700 mt-0.5 truncate w-full text-center">
                                {st.label}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <>
                        {/* Category Tabs */}
                        <div className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-50 border-b border-slate-200 overflow-x-auto no-scrollbar">
                          {EMOJI_CATEGORIES.map((cat) => {
                            const active = activeEmojiCat === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => setActiveEmojiCat(cat.id)}
                                className={`shrink-0 px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition cursor-pointer ${
                                  active
                                    ? "bg-indigo-600 text-white shadow-xs"
                                    : "text-slate-600 hover:bg-indigo-50"
                                }`}
                              >
                                <span>{cat.icon}</span>
                                <span>{cat.label}</span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Recent Row */}
                        {recentEmojis.length > 0 && (
                          <div className="px-3 py-1.5 bg-indigo-50/40 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                            <span className="text-[10px] font-bold text-indigo-700 shrink-0">Gần đây:</span>
                            {recentEmojis.map((em) => (
                              <button
                                key={`rec-${em}`}
                                type="button"
                                onClick={() => {
                                  pushRecentEmoji(em);
                                  handleTextChange(text + em);
                                  inputRef.current?.focus();
                                }}
                                className="text-base hover:scale-125 transition-transform px-0.5 cursor-pointer"
                              >
                                {em}
                              </button>
                            ))}
                          </div>
                        )}

                        {/* Emoji Grid */}
                        <div className="p-2.5 grid grid-cols-9 sm:grid-cols-10 gap-1 max-h-48 overflow-y-auto">
                          {activeCategoryObj.emojis.map((em, idx) => (
                            <button
                              key={`${activeCategoryObj.id}-${idx}`}
                              type="button"
                              onClick={() => {
                                pushRecentEmoji(em);
                                handleTextChange(text + em);
                                inputRef.current?.focus();
                              }}
                              className="text-lg hover:scale-125 hover:bg-indigo-50 rounded-xl py-1 transition-transform cursor-pointer"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {/* AURORA GLASS COMPOSE DOCK */}
                <div className="p-3 border-t border-slate-200/90 bg-gradient-to-b from-white via-slate-50/70 to-indigo-50/30 space-y-2">
                  {/* Strike Penalty Banner */}
                  {strikeAlert && (
                    <div className="px-3.5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-50 via-amber-50 to-rose-50 border border-rose-300 text-rose-800 text-xs font-bold flex items-center justify-between gap-2 shadow-xs">
                      <span className="flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>{strikeAlert.message}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setStrikeAlert(null)}
                        className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  {/* Mute Banner (5 mins / 1 hour / Admin mute) */}
                  {myMute.isMuted && (
                    <div className="px-3.5 py-2 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        <VolumeX className="w-4 h-4 text-rose-600 shrink-0" />
                        <span>
                          Bạn đang bị tạm khóa nhắn tin ({myMute.label})
                          {myViolations > 0 ? ` • Mức vi phạm ngôn từ: ${myViolations}/3` : ""}.
                        </span>
                      </span>
                      {isAdmin && me && (
                        <button
                          type="button"
                          onClick={() => handleResetViolations(me.id)}
                          className="px-2.5 py-1 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" /> Gỡ khóa &amp; Reset (Admin)
                        </button>
                      )}
                    </div>
                  )}

                  {/* Live Pre-send Sensitive Word Warning */}
                  {liveProfanityDraft.violated && !myMute.isMuted && (
                    <div className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>
                        Phát hiện từ ngữ nhạy cảm/không chuẩn mực! Nếu cố gửi sẽ bị phạt tự động (Lần 1: Cấm chat 5p • Lần 2: 1 tiếng • Lần 3: Kick khỏi nhóm).
                      </span>
                    </div>
                  )}

                  {errorMsg && (
                    <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                      {errorMsg}
                    </div>
                  )}

                  {replyTo && (
                    <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-indigo-50/90 border border-indigo-200 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Reply className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="truncate text-slate-700">
                          Đang trả lời <strong className="text-indigo-800">{replyTo.senderName}</strong>:{" "}
                          {replyTo.text}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReplyTo(null)}
                        className="p-1 rounded-lg hover:bg-indigo-100 text-slate-500 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {imageUrl && (
                    <div className="relative inline-block">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageUrl}
                        alt="Preview"
                        className="h-16 rounded-2xl border-2 border-indigo-300 object-cover shadow-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setImageUrl("")}
                        className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-xs font-bold shadow cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  )}

                  {/* Sleek Quick Vibe Chips (No ugly gray scrollbar!) */}
                  {showQuickVibes && !myMute.isMuted && (
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
                      {QUICK_VIBE_PHRASES.map((vp) => (
                        <button
                          key={vp.text}
                          type="button"
                          disabled={myMute.isMuted || sending}
                          onClick={() => submitMessage(`${vp.emoji} ${vp.text}`)}
                          className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white hover:bg-gradient-to-r hover:from-indigo-50 hover:to-cyan-50 border border-indigo-200/80 hover:border-indigo-400 text-[11px] font-bold text-indigo-900 shadow-2xs transition cursor-pointer"
                        >
                          <span>{vp.emoji}</span>
                          <span>{vp.text}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Aurora Gradient Frame Compose Box */}
                  <div
                    className={`p-[1.5px] rounded-[20px] transition-all shadow-md ${
                      liveProfanityDraft.violated
                        ? "bg-gradient-to-r from-rose-500 via-amber-500 to-rose-500 shadow-rose-500/15"
                        : "bg-gradient-to-r from-indigo-500/60 via-blue-500/60 to-cyan-400/60 focus-within:from-indigo-600 focus-within:via-blue-500 focus-within:to-cyan-400 shadow-indigo-500/10"
                    }`}
                  >
                    <form
                      onSubmit={handleSend}
                      className="flex items-center gap-1.5 p-1.5 rounded-[18.5px] bg-white"
                    >
                      <label
                        className="p-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-600 cursor-pointer shrink-0 transition"
                        title="Gửi hình ảnh"
                      >
                        <ImageIcon className="w-4 h-4" />
                        <input
                          type="file"
                          accept="image/*"
                          disabled={myMute.isMuted}
                          onChange={handleUploadImage}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        disabled={myMute.isMuted}
                        onClick={() =>
                          setPickerMode((m) => (m === "STICKER" ? "NONE" : "STICKER"))
                        }
                        className={`p-2 rounded-xl cursor-pointer shrink-0 transition ${
                          pickerMode === "STICKER"
                            ? "bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-xs"
                            : "bg-orange-50 hover:bg-orange-100 text-orange-600"
                        }`}
                        title="Bộ Sticker Chibi Việt siêu dễ thương"
                      >
                        <Sticker className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        disabled={myMute.isMuted}
                        onClick={() =>
                          setPickerMode((m) => (m === "EMOJI" ? "NONE" : "EMOJI"))
                        }
                        className={`p-2 rounded-xl cursor-pointer shrink-0 transition ${
                          pickerMode === "EMOJI"
                            ? "bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-xs"
                            : "bg-amber-50 hover:bg-amber-100 text-amber-600"
                        }`}
                        title="Kho 300+ Emoji đa chủ đề"
                      >
                        <Smile className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowQuickVibes((v) => !v)}
                        className={`hidden sm:inline-flex p-2 rounded-xl cursor-pointer shrink-0 transition ${
                          showQuickVibes
                            ? "bg-cyan-100 text-cyan-700"
                            : "bg-slate-100 hover:bg-cyan-50 text-slate-600"
                        }`}
                        title="Ẩn/Hiện câu chúc nhanh"
                      >
                        <Sparkles className="w-4 h-4" />
                      </button>

                      <input
                        ref={inputRef}
                        disabled={myMute.isMuted || uploadingImg}
                        value={text}
                        onChange={(e) => handleTextChange(e.target.value)}
                        placeholder={
                          myMute.isMuted
                            ? `Đang tạm khóa nhắn tin (${myMute.label})...`
                            : uploadingImg
                              ? "Đang tải ảnh lên..."
                              : `Nhắn tin tới #${currentChannelInfo?.name || "Nhóm công ty"}...`
                        }
                        className="flex-1 px-2 py-1.5 bg-transparent text-xs sm:text-[13px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none border-none shadow-none!"
                      />

                      <button
                        type="submit"
                        disabled={sending || myMute.isMuted || (!text.trim() && !imageUrl)}
                        className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md shadow-indigo-500/25 disabled:opacity-45 cursor-pointer shrink-0"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{sending ? "Đang gửi" : "Gửi"}</span>
                      </button>
                    </form>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* RIGHT SIDEBAR: Vibrant Members Roster & Violation / Online Status */}
          <div className="bg-white rounded-3xl border border-slate-200/90 p-3 flex flex-col overflow-hidden shadow-sm">
            <div className="px-2 py-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-700 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-indigo-600" /> Đội ngũ ({members.length})
              </span>
              {isAdmin ? (
                <span className="text-[10px] font-bold text-rose-600 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                  Admin kiểm duyệt
                </span>
              ) : (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  {onlineMembers.length} online
                </span>
              )}
            </div>

            <div className="mt-2 space-y-2 overflow-y-auto flex-1 pr-1">
              {[...members]
                .sort((a, b) => Number(Boolean(b.isOnline)) - Number(Boolean(a.isOnline)))
                .map((mb) => {
                  const theme = getRoleTheme(mb.role, mb.employmentType);
                  const RoleIcon = theme.Icon;
                  const isMeRow = mb.id === me?.id;
                  const memberTyping = isMeRow ? isLocalTyping : Boolean(mb.isTypingInChannel);

                  return (
                    <div
                      key={mb.id}
                      className={`p-2.5 rounded-2xl border transition-all flex items-center justify-between gap-2 ${
                        !mb.isActive
                          ? "bg-rose-50/60 border-rose-200"
                          : mb.isKickedFromChannel
                            ? "bg-slate-100 border-slate-200 opacity-70"
                            : memberTyping
                              ? "bg-gradient-to-r from-indigo-50/90 to-cyan-50/80 border-indigo-300 shadow-xs"
                              : "bg-slate-50/70 border-slate-200/80 hover:border-indigo-200 hover:bg-white"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatarBadge
                          name={mb.fullName}
                          avatar={mb.avatar}
                          role={mb.role}
                          empType={mb.employmentType}
                          size="sm"
                          isOnline={Boolean(mb.isOnline)}
                          isTyping={memberTyping}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-slate-900 truncate flex items-center gap-1">
                            <span>{mb.fullName}</span>
                            {isMeRow && (
                              <span className="text-[10px] text-indigo-600 font-bold">(Bạn)</span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-1 mt-0.5">
                            <span
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border text-[9px] font-bold ${theme.pill}`}
                            >
                              <RoleIcon className="w-2.5 h-2.5" />
                              {theme.label}
                            </span>

                            {memberTyping && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full bg-indigo-600 text-white text-[9px] font-bold animate-pulse">
                                đang gõ •••
                              </span>
                            )}

                            {Boolean(mb.violationCount && mb.violationCount > 0) && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 text-[9px] font-extrabold">
                                Vi phạm {mb.violationCount}/3
                              </span>
                            )}

                            {mb.isMuted && (
                              <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                                Khóa ({mb.muteLabel})
                              </span>
                            )}
                            {mb.isKickedFromChannel && (
                              <span className="px-1.5 py-0.2 rounded bg-slate-200 text-slate-700 text-[9px] font-bold">
                                Đã kick
                              </span>
                            )}
                            {!mb.isActive && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                                Đã ban
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {isAdmin && mb.id !== me?.id && (
                        <button
                          type="button"
                          onClick={() => setModMember(mb)}
                          className="p-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 text-slate-600 hover:text-indigo-700 cursor-pointer shrink-0"
                          title="Quản lý / Kiểm duyệt thành viên"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>

        {/* Admin Moderation Modal */}
        {modMember && isAdmin && (
          <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-indigo-200">
              <div className="px-5 py-4 bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 text-white flex items-center justify-between">
                <div>
                  <h3 className="font-extrabold text-sm">Kiểm duyệt thành viên: {modMember.fullName}</h3>
                  <p className="text-[11px] text-cyan-200">
                    {modMember.employeeCode} • {modMember.departmentName} • Vi phạm ngôn từ:{" "}
                    {modMember.violationCount || 0}/3
                  </p>
                </div>
                <button
                  onClick={() => setModMember(null)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 space-y-3.5">
                {Boolean(
                  (modMember.violationCount && modMember.violationCount > 0) ||
                    modMember.isMuted ||
                    modMember.isKickedFromChannel
                ) && (
                  <button
                    type="button"
                    onClick={() => handleResetViolations(modMember.id)}
                    className="w-full py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Xóa lịch sử vi phạm ngôn từ &amp; Mở chat lại
                  </button>
                )}

                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                  <div className="text-xs font-bold text-slate-900">1. Cấm nhắn tin (Mute) thủ công</div>
                  <div className="flex gap-2">
                    <select
                      value={muteMinutes}
                      onChange={(e) => setMuteMinutes(e.target.value)}
                      className="flex-1 border border-amber-300 bg-white rounded-xl px-3 py-1.5 text-xs"
                    >
                      <option value="5">5 phút</option>
                      <option value="60">1 giờ</option>
                      <option value="1440">24 giờ (1 ngày)</option>
                      <option value="10080">7 ngày</option>
                      <option value="-1">Vĩnh viễn</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => handleModerate("MUTE", modMember.id, { minutes: Number(muteMinutes) })}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <VolumeX className="w-3.5 h-3.5" /> Cấm chat
                    </button>
                  </div>
                  {modMember.isMuted && (
                    <button
                      type="button"
                      onClick={() => handleModerate("UNMUTE", modMember.id)}
                      className="w-full py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" /> Gỡ cấm nhắn tin ngay
                    </button>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      2. Kick khỏi kênh #{currentChannelInfo?.name}
                    </div>
                    <div className="text-[11px] text-slate-500">Không xem và không nhắn được trong kênh này</div>
                  </div>
                  {modMember.isKickedFromChannel ? (
                    <button
                      type="button"
                      onClick={() => handleModerate("UNKICK", modMember.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Mời lại
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleModerate("KICK", modMember.id)}
                      className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <UserMinus className="w-3.5 h-3.5" /> Kick nhóm
                    </button>
                  )}
                </div>

                <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-rose-900">3. Ban / Khóa tài khoản hệ thống</div>
                    <div className="text-[11px] text-rose-700">Ngắt quyền đăng nhập toàn hệ thống NDAHOME</div>
                  </div>
                  {modMember.isActive ? (
                    <button
                      type="button"
                      onClick={() => handleModerate("BAN_USER", modMember.id)}
                      className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Ban className="w-3.5 h-3.5" /> Ban Acc
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleModerate("UNBAN_USER", modMember.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Mở Acc
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        <AttachmentPreviewModal url={previewImg} title="Ảnh trong nhóm chat" onClose={() => setPreviewImg(null)} />
      </div>
    </AppShell>
  );
}
