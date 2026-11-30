"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  Send,
  X,
  Sparkles,
  ArrowRight,
  Pin,
  Pencil,
  Trash2,
  RotateCcw,
  Image as ImageIcon,
  Smile,
  Sticker,
  FolderPlus,
  Briefcase,
  Check,
  ChevronDown,
  ChevronUp,
  Palette,
  Upload,
} from "lucide-react";
import { BOT_EMOJI_GROUPS, CHIBI_STICKERS } from "@/lib/chatMedia";
import { AttachmentPreviewModal } from "./AttachmentPreviewModal";

interface BotTaskInfo {
  taskId: string;
  title: string;
  projectId?: string | null;
  projectName?: string | null;
  assigneeId: string;
  assigneeName: string;
  priority: string;
  dueDate?: string | null;
}

interface ChatMessage {
  id: string;
  role: "user" | "bot";
  senderId?: string;
  senderName?: string;
  text: string;
  imageUrl?: string | null;
  stickerUrl?: string | null;
  links?: { label: string; href: string }[];
  taskInfo?: BotTaskInfo | null;
  isPinned?: boolean;
  isEdited?: boolean;
  editedAt?: string | null;
  isRecalled?: boolean;
  createdAt?: string;
}

interface ProjectOption {
  id: string;
  code: string;
  name: string;
  departmentId: string;
  status: string;
}

interface EmployeeOption {
  id: string;
  fullName: string;
  employeeCode: string;
  role: string;
  employmentType: string;
  departmentId: string;
  departmentName: string;
}

interface ChatbotWidgetProps {
  userId?: string;
  userRole?: string;
  employmentType?: string;
  userName?: string;
}

const QUICK_QUESTIONS = [
  "Hiện có bao nhiêu phòng trống?",
  "Lương tháng này của tôi?",
  "Chấm công & đề xuất của tôi?",
  "Thống kê nhân sự & phỏng vấn?",
];

type BotWallpaperKey = "AURORA" | "OCEAN" | "SUNSET" | "CYBER" | "CUSTOM";

const BOT_WALLPAPERS: Record<
  Exclude<BotWallpaperKey, "CUSTOM">,
  { label: string; dotCls: string; isDark?: boolean; style: React.CSSProperties }
> = {
  AURORA: {
    label: "Aurora Mây Trời",
    dotCls: "bg-gradient-to-br from-indigo-400 via-sky-300 to-pink-300",
    style: {
      backgroundImage:
        "radial-gradient(circle at 18% 12%, rgba(99, 102, 241, 0.18), transparent 45%), radial-gradient(circle at 85% 80%, rgba(6, 182, 212, 0.18), transparent 45%), radial-gradient(circle at 50% 48%, rgba(236, 72, 153, 0.10), transparent 58%), linear-gradient(160deg, #f8fafc 0%, #eef2ff 50%, #ecfeff 100%)",
    },
  },
  OCEAN: {
    label: "Biển Xanh Ngọc",
    dotCls: "bg-gradient-to-br from-sky-400 to-teal-400",
    style: {
      backgroundImage:
        "radial-gradient(circle at 82% 14%, rgba(14, 165, 233, 0.24), transparent 45%), radial-gradient(circle at 15% 85%, rgba(20, 184, 166, 0.22), transparent 50%), linear-gradient(180deg, #f0f9ff 0%, #e0f2fe 55%, #ccfbf1 100%)",
    },
  },
  SUNSET: {
    label: "Hoàng Hôn Pastel",
    dotCls: "bg-gradient-to-br from-rose-400 via-amber-300 to-fuchsia-400",
    style: {
      backgroundImage:
        "radial-gradient(circle at 20% 20%, rgba(244, 114, 182, 0.22), transparent 45%), radial-gradient(circle at 85% 75%, rgba(251, 146, 60, 0.20), transparent 45%), linear-gradient(160deg, #fff1f2 0%, #fef3c7 55%, #fae8ff 100%)",
    },
  },
  CYBER: {
    label: "Đêm Vũ Trụ",
    dotCls: "bg-gradient-to-br from-slate-900 via-indigo-900 to-cyan-700",
    isDark: true,
    style: {
      backgroundImage:
        "radial-gradient(circle at 25% 18%, rgba(99, 102, 241, 0.42), transparent 45%), radial-gradient(circle at 80% 82%, rgba(6, 182, 212, 0.32), transparent 45%), linear-gradient(160deg, #0f172a 0%, #1e1b4b 55%, #083344 100%)",
    },
  },
};

export function ChatbotWidget({ userId, userRole, employmentType }: ChatbotWidgetProps) {
  const canUse =
    Boolean(userRole) &&
    userRole !== "LANDLORD" &&
    (userRole === "ADMIN" || employmentType === "FULL_TIME");

  const isAdmin = userRole === "ADMIN";

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Media / Pickers
  const [pendingImageUrl, setPendingImageUrl] = useState<string | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [pickerMode, setPickerMode] = useState<"NONE" | "EMOJI" | "MEME">("NONE");
  const [emojiGroup, setEmojiGroup] = useState("SMILEYS");
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Pinned bar
  const [showPinnedList, setShowPinnedList] = useState(false);

  // Background / Wallpaper
  const [wallpaper, setWallpaper] = useState<BotWallpaperKey>("AURORA");
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [showBgPicker, setShowBgPicker] = useState(false);
  const [uploadingBg, setUploadingBg] = useState(false);
  const bgFileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline Edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  // Assign Task / Save to Project modal
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskProjectId, setTaskProjectId] = useState("");
  const [newProjectName, setNewProjectName] = useState("");
  const [taskAssigneeId, setTaskAssigneeId] = useState(userId || "");
  const [taskPriority, setTaskPriority] = useState("MEDIUM");
  const [taskDueDate, setTaskDueDate] = useState("");
  const [savingTask, setSavingTask] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!canUse || !open || historyLoaded) return;
    let active = true;
    fetch("/api/chatbot")
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((d) => {
        if (!active || !d) return;
        setMessages(d.messages || []);
        setProjects(d.projects || []);
        setEmployees(d.employees || []);
        setHistoryLoaded(true);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [canUse, open, historyLoaded]);

  useEffect(() => {
    if (open && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, open]);

  useEffect(() => {
    if (userId && !taskAssigneeId) {
      setTaskAssigneeId(userId);
    }
  }, [userId, taskAssigneeId]);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(`ndahome_bot_bg_${userId || "default"}`);
      if (saved) {
        const parsed = JSON.parse(saved) as { key?: BotWallpaperKey; customUrl?: string | null };
        if (parsed.key) setWallpaper(parsed.key);
        if (parsed.customUrl) setCustomBgUrl(parsed.customUrl);
      }
    } catch {
      // ignore localStorage errors
    }
  }, [userId]);

  function saveWallpaperPref(key: BotWallpaperKey, customUrl: string | null = customBgUrl) {
    setWallpaper(key);
    setCustomBgUrl(customUrl);
    try {
      localStorage.setItem(
        `ndahome_bot_bg_${userId || "default"}`,
        JSON.stringify({ key, customUrl })
      );
    } catch {
      // ignore
    }
  }

  async function handleUploadBgImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingBg(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const d = await res.json();
      if (!res.ok) {
        showTransientError(d.error || "Tải ảnh nền thất bại");
        return;
      }
      saveWallpaperPref("CUSTOM", d.url);
      setShowBgPicker(false);
    } catch {
      showTransientError("Lỗi tải ảnh nền");
    } finally {
      setUploadingBg(false);
    }
  }

  const pinnedMessages = useMemo(
    () => messages.filter((m) => m.isPinned && !m.isRecalled),
    [messages]
  );

  if (!canUse) return null;

  function showTransientError(msg: string) {
    setErrorBanner(msg);
    setTimeout(() => setErrorBanner(null), 4000);
  }

  async function askBot(questionText?: string, customStickerUrl?: string) {
    const q = (questionText ?? input).trim();
    const img = customStickerUrl ? null : pendingImageUrl;
    if ((!q && !img && !customStickerUrl) || loading) return;

    setInput("");
    setPendingImageUrl(null);
    setPickerMode("NONE");
    setLoading(true);
    try {
      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SEND",
          question: q,
          imageUrl: img,
          stickerUrl: customStickerUrl || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        showTransientError(d.error || "Không thể gửi tin nhắn lúc này.");
        return;
      }
      setMessages(d.messages || []);
    } catch {
      showTransientError("Lỗi kết nối máy chủ chatbot.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUploadImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploadingImg(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: form });
      const d = await res.json();
      if (!res.ok) {
        showTransientError(d.error || "Tải ảnh thất bại");
        return;
      }
      setPendingImageUrl(d.url);
    } catch {
      showTransientError("Lỗi tải ảnh lên máy chủ");
    } finally {
      setUploadingImg(false);
    }
  }

  async function runMessageAction(
    action: "PIN" | "DELETE_FOR_ME" | "RECALL_BOTH" | "EDIT",
    messageId: string,
    text?: string
  ) {
    try {
      const res = await fetch("/api/chatbot", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, messageId, text }),
      });
      const d = await res.json();
      if (!res.ok) {
        showTransientError(d.error || "Thao tác không thành công");
        return false;
      }
      setMessages(d.messages || []);
      return true;
    } catch {
      showTransientError("Lỗi kết nối máy chủ");
      return false;
    }
  }

  function openAssignModalFromMessage(msg?: ChatMessage) {
    if (msg) {
      const cleanLine = msg.text.replace(/\*\*/g, "").split("\n")[0].slice(0, 80);
      setTaskTitle(cleanLine || "Nhiệm vụ từ Trợ lý AI");
      setTaskDescription(msg.text.replace(/\*\*/g, "") + (msg.imageUrl ? `\n[Ảnh đính kèm: ${msg.imageUrl}]` : ""));
    } else {
      setTaskTitle("");
      setTaskDescription("");
    }
    setNewProjectName("");
    setTaskAssigneeId(isAdmin && employees.length > 0 ? employees[0].id : userId || "");
    setTaskPriority("MEDIUM");
    setTaskDueDate("");
    setShowTaskModal(true);
  }

  async function handleSaveTask(e: React.FormEvent) {
    e.preventDefault();
    if (!taskTitle.trim() || savingTask) return;
    setSavingTask(true);
    try {
      const res = await fetch("/api/chatbot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ASSIGN_TASK",
          title: taskTitle.trim(),
          description: taskDescription.trim(),
          projectId: newProjectName.trim() ? null : taskProjectId || null,
          newProjectName: isAdmin ? newProjectName.trim() : "",
          assigneeId: isAdmin ? taskAssigneeId || userId : userId,
          priority: taskPriority,
          dueDate: taskDueDate || null,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        showTransientError(d.error || "Không thể lưu nhiệm vụ");
        return;
      }
      setMessages(d.messages || []);
      if (d.projects) setProjects(d.projects);
      setShowTaskModal(false);
    } catch {
      showTransientError("Lỗi kết nối khi lưu nhiệm vụ");
    } finally {
      setSavingTask(false);
    }
  }

  function canEditMessage(msg: ChatMessage, index: number): { allowed: boolean; reason?: string } {
    if (msg.role !== "user" || msg.isRecalled) return { allowed: false };
    const otherAfter = messages.slice(index + 1).filter((m) => m.role !== "user").length;
    if (otherAfter >= 3) {
      return {
        allowed: false,
        reason: "Đã có từ 3 tin nhắn từ phía khác trở lên sau tin này — không được sửa nữa",
      };
    }
    return { allowed: true };
  }

  function formatTime(iso?: string) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
    } catch {
      return "";
    }
  }

  function renderFormattedText(text: string) {
    return text.split("\n").map((line, i) => {
      const parts = line.split(/(\*\*[^*]+\*\*)/g);
      return (
        <div key={i} className={line.trim() === "" ? "h-1.5" : "leading-relaxed"}>
          {parts.map((part, idx) =>
            part.startsWith("**") && part.endsWith("**") ? (
              <strong key={idx} className="font-bold">
                {part.slice(2, -2)}
              </strong>
            ) : (
              <span key={idx}>{part}</span>
            )
          )}
        </div>
      );
    });
  }

  const activeEmojiGroup =
    BOT_EMOJI_GROUPS.find((g) => g.id === emojiGroup) || BOT_EMOJI_GROUPS[0];

  return (
    <div className="fixed bottom-6 left-6 z-40 no-print">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="group flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 hover:from-indigo-700 hover:to-cyan-600 text-white shadow-xl shadow-indigo-500/35 hover:-translate-y-1 transition-all duration-300 cursor-pointer"
          title="Mở Trợ lý dữ liệu NDAHOME"
        >
          <span className="relative flex h-6 w-6 items-center justify-center rounded-full bg-white/20">
            <Bot className="w-4 h-4" />
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-indigo-600 animate-pulse" />
          </span>
          <span className="text-xs font-bold tracking-wide">Trợ lý AI Dữ liệu</span>
        </button>
      ) : (
        <div className="w-[360px] sm:w-[430px] h-[580px] max-h-[85vh] bg-white rounded-3xl border border-indigo-200 shadow-2xl shadow-indigo-950/25 flex flex-col overflow-hidden relative">
          {/* Header */}
          <div className="px-4 py-3 bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-extrabold flex items-center gap-1.5">
                  Trợ lý AI NDAHOME
                  <span className="px-1.5 py-0.5 rounded-full bg-white/20 text-[9px] font-semibold">
                    {isAdmin ? "Admin" : "Chính thức"}
                  </span>
                </div>
                <div className="text-[10px] text-sky-100">
                  {isAdmin ? "Tra cứu • Giao việc • Ghim & Lưu dự án" : "Tra cứu dữ liệu • Ghim • Lưu dự án"}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowBgPicker((v) => !v)}
                className={`w-7 h-7 rounded-xl flex items-center justify-center cursor-pointer transition ${
                  showBgPicker ? "bg-white text-indigo-600" : "bg-white/15 hover:bg-white/25 text-white"
                }`}
                title="Đổi ảnh nền & giao diện"
              >
                <Palette className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => openAssignModalFromMessage()}
                className="px-2.5 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer transition"
                title={isAdmin ? "Sếp giao nhiệm vụ thẳng vào dự án" : "Lưu ghi chú vào dự án"}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>{isAdmin ? "Giao việc" : "Lưu việc"}</span>
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-7 h-7 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                title="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Wallpaper Picker Bar */}
          {showBgPicker && (
            <div className="bg-white/95 backdrop-blur-md border-b border-indigo-100 px-3 py-2.5 shrink-0 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-700">Chọn nền khung Trợ lý AI</span>
                <button
                  type="button"
                  onClick={() => setShowBgPicker(false)}
                  className="text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {(Object.keys(BOT_WALLPAPERS) as Exclude<BotWallpaperKey, "CUSTOM">[]).map((k) => {
                  const wp = BOT_WALLPAPERS[k];
                  const active = wallpaper === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        saveWallpaperPref(k);
                        setShowBgPicker(false);
                      }}
                      className={`flex items-center gap-1.5 px-2 py-1 rounded-xl border text-[11px] font-medium cursor-pointer transition ${
                        active
                          ? "border-indigo-500 bg-indigo-50 text-indigo-700 shadow-2xs"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-full border border-white shadow-xs ${wp.dotCls}`} />
                      <span>{wp.label}</span>
                    </button>
                  );
                })}
                <input
                  ref={bgFileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadBgImage}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => bgFileInputRef.current?.click()}
                  disabled={uploadingBg}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer transition ${
                    wallpaper === "CUSTOM"
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                      : "border-dashed border-indigo-300 bg-indigo-50/40 text-indigo-700 hover:bg-indigo-50"
                  }`}
                >
                  <Upload className="w-3 h-3" />
                  <span>{uploadingBg ? "Đang tải..." : "Tải ảnh nền riêng"}</span>
                </button>
              </div>
            </div>
          )}

          {/* Pinned Bar */}
          {pinnedMessages.length > 0 && (
            <div className="bg-amber-50 border-b border-amber-200 px-3 py-1.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowPinnedList((v) => !v)}
                  className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 cursor-pointer truncate flex-1 text-left"
                >
                  <Pin className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="truncate">
                    Đã ghim ({pinnedMessages.length}):{" "}
                    {pinnedMessages[pinnedMessages.length - 1].text.replace(/\*\*/g, "") || "[Hình ảnh/Meme]"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPinnedList((v) => !v)}
                  className="text-amber-700 hover:text-amber-900 cursor-pointer"
                >
                  {showPinnedList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
              </div>
              {showPinnedList && (
                <div className="mt-1.5 max-h-28 overflow-y-auto space-y-1 border-t border-amber-200/70 pt-1.5">
                  {pinnedMessages.map((pm) => (
                    <div
                      key={pm.id}
                      className="flex items-center justify-between gap-2 bg-white/80 rounded-lg px-2 py-1 text-[11px]"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          msgRefs.current[pm.id]?.scrollIntoView({ behavior: "smooth", block: "center" });
                          setShowPinnedList(false);
                        }}
                        className="truncate text-slate-700 hover:text-indigo-600 text-left flex-1 cursor-pointer"
                      >
                        {pm.text.replace(/\*\*/g, "") || "[Hình ảnh/Meme]"}
                      </button>
                      <button
                        type="button"
                        onClick={() => runMessageAction("PIN", pm.id)}
                        className="text-[10px] text-amber-700 hover:underline shrink-0 cursor-pointer"
                      >
                        Bỏ ghim
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Error Banner */}
          {errorBanner && (
            <div className="px-3 py-1.5 bg-rose-50 border-b border-rose-200 text-rose-700 text-[11px] font-medium flex items-center justify-between shrink-0">
              <span>{errorBanner}</span>
              <button type="button" onClick={() => setErrorBanner(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Messages */}
          <div
            className="flex-1 p-3.5 overflow-y-auto space-y-3 relative"
            style={
              wallpaper === "CUSTOM" && customBgUrl
                ? {
                    backgroundImage: `linear-gradient(rgba(255,255,255,0.22), rgba(248,250,252,0.28)), url("${customBgUrl}")`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }
                : BOT_WALLPAPERS[wallpaper === "CUSTOM" ? "AURORA" : wallpaper].style
            }
          >
            {messages.map((m, idx) => {
              const editCheck = canEditMessage(m, idx);
              const isEditing = editingId === m.id;

              return (
                <div
                  key={m.id}
                  ref={(el) => {
                    msgRefs.current[m.id] = el;
                  }}
                  className={`group flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[90%] px-3.5 py-2.5 rounded-2xl text-xs shadow-2xs relative ${
                      m.isRecalled
                        ? "bg-slate-100 text-slate-400 italic border border-slate-200"
                        : m.role === "user"
                        ? "bg-gradient-to-r from-indigo-600/95 to-blue-600/95 backdrop-blur-sm text-white rounded-br-sm shadow-md shadow-indigo-500/20"
                        : "bg-white/92 backdrop-blur-md text-slate-800 border border-white/80 rounded-bl-sm shadow-sm"
                    } ${m.isPinned && !m.isRecalled ? "ring-2 ring-amber-400" : ""}`}
                  >
                    {m.isPinned && !m.isRecalled && (
                      <div
                        className={`flex items-center gap-1 text-[10px] font-bold mb-1 ${
                          m.role === "user" ? "text-amber-200" : "text-amber-600"
                        }`}
                      >
                        <Pin className="w-3 h-3" /> Đã ghim
                      </div>
                    )}

                    {m.isRecalled ? (
                      <span>Tin nhắn đã được thu hồi</span>
                    ) : isEditing ? (
                      <div className="space-y-1.5 min-w-[210px]">
                        <textarea
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          rows={2}
                          className="w-full rounded-lg bg-white text-slate-800 px-2 py-1 text-xs focus:outline-none"
                        />
                        <div className="flex justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null);
                              setEditingText("");
                            }}
                            className="px-2 py-0.5 rounded bg-white/20 text-white text-[11px] cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const ok = await runMessageAction("EDIT", m.id, editingText);
                              if (ok) {
                                setEditingId(null);
                                setEditingText("");
                              }
                            }}
                            className="px-2 py-0.5 rounded bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3 h-3" /> Lưu
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {m.stickerUrl && (
                          <div className="mb-1.5">
                            <img
                              src={m.stickerUrl}
                              alt="Meme"
                              className="w-28 h-28 object-contain rounded-xl bg-white/90 p-1"
                            />
                          </div>
                        )}
                        {m.imageUrl && (
                          <button
                            type="button"
                            onClick={() => setPreviewImage(m.imageUrl || null)}
                            className="block mb-1.5 cursor-pointer"
                          >
                            <img
                              src={m.imageUrl}
                              alt="Ảnh đính kèm"
                              className="max-h-44 rounded-xl object-cover border border-white/20"
                            />
                          </button>
                        )}
                        {m.text && renderFormattedText(m.text)}
                        {m.taskInfo && (
                          <div
                            className={`mt-2 p-2 rounded-xl text-[11px] border ${
                              m.role === "user"
                                ? "bg-white/15 border-white/25 text-white"
                                : "bg-indigo-50 border-indigo-200 text-indigo-900"
                            }`}
                          >
                            <div className="font-bold flex items-center gap-1">
                              <Briefcase className="w-3.5 h-3.5" />
                              {m.taskInfo.projectName ? `Dự án: ${m.taskInfo.projectName}` : "Nhiệm vụ trực tiếp"}
                            </div>
                            <div>Giao cho: {m.taskInfo.assigneeName}</div>
                            <div>
                              Ưu tiên: {m.taskInfo.priority}
                              {m.taskInfo.dueDate ? ` • Hạn: ${m.taskInfo.dueDate}` : ""}
                            </div>
                          </div>
                        )}
                        {m.links && m.links.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                            {m.links.map((lk) => (
                              <Link
                                key={lk.href}
                                href={lk.href}
                                onClick={() => setOpen(false)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px]"
                              >
                                {lk.label} <ArrowRight className="w-3 h-3" />
                              </Link>
                            ))}
                          </div>
                        )}
                      </>
                    )}

                    {/* Timestamp + Edited indicator */}
                    <div
                      className={`mt-1 text-[10px] flex items-center gap-1.5 ${
                        m.isRecalled
                          ? "text-slate-400"
                          : m.role === "user"
                          ? "text-indigo-100 justify-end"
                          : "text-slate-400"
                      }`}
                    >
                      <span>{formatTime(m.createdAt)}</span>
                      {m.isEdited && !m.isRecalled && (
                        <span className="italic font-medium">(đã sửa)</span>
                      )}
                    </div>
                  </div>

                  {/* Message Action Toolbar */}
                  {!m.isRecalled && !isEditing && (
                    <div className="mt-1 flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => runMessageAction("PIN", m.id)}
                        className={`p-1 rounded-lg text-[10px] flex items-center gap-0.5 cursor-pointer ${
                          m.isPinned
                            ? "bg-amber-100 text-amber-700"
                            : "bg-white border border-slate-200 text-slate-600 hover:bg-amber-50"
                        }`}
                        title={m.isPinned ? "Bỏ ghim" : "Ghim tin nhắn"}
                      >
                        <Pin className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => openAssignModalFromMessage(m)}
                        className="p-1 rounded-lg bg-white border border-slate-200 text-indigo-600 hover:bg-indigo-50 text-[10px] flex items-center gap-0.5 cursor-pointer"
                        title={isAdmin ? "Lưu vào dự án & Giao nhân viên" : "Lưu vào dự án"}
                      >
                        <FolderPlus className="w-3 h-3" />
                      </button>

                      {m.role === "user" && (
                        <button
                          type="button"
                          disabled={!editCheck.allowed}
                          onClick={() => {
                            if (!editCheck.allowed) return;
                            setEditingId(m.id);
                            setEditingText(m.text);
                          }}
                          className={`p-1 rounded-lg border text-[10px] flex items-center gap-0.5 ${
                            editCheck.allowed
                              ? "bg-white border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                              : "bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed"
                          }`}
                          title={editCheck.allowed ? "Sửa tin nhắn" : editCheck.reason}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => runMessageAction("DELETE_FOR_ME", m.id)}
                        className="p-1 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 text-[10px] flex items-center gap-0.5 cursor-pointer"
                        title="Xoá ở phía tôi (1 phía)"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>

                      {(m.role === "user" || isAdmin) && (
                        <button
                          type="button"
                          onClick={() => runMessageAction("RECALL_BOTH", m.id)}
                          className="p-1 rounded-lg bg-white border border-slate-200 text-rose-600 hover:bg-rose-50 text-[10px] flex items-center gap-0.5 cursor-pointer"
                          title="Thu hồi cả hai bên"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
            {loading && (
              <div className="text-[11px] text-slate-400 italic px-2">Đang xử lý...</div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Questions */}
          <div className="px-3 py-1.5 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto shrink-0">
            {QUICK_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => askBot(q)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-medium border border-indigo-200/70 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Emoji / Meme Picker Popover */}
          {pickerMode !== "NONE" && (
            <div className="bg-white border-t border-slate-200 p-2.5 max-h-52 overflow-y-auto shrink-0">
              {pickerMode === "EMOJI" ? (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex gap-1">
                      {BOT_EMOJI_GROUPS.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => setEmojiGroup(g.id)}
                          className={`px-2 py-1 rounded-lg text-xs cursor-pointer ${
                            emojiGroup === g.id
                              ? "bg-indigo-100 text-indigo-700 font-bold"
                              : "hover:bg-slate-100"
                          }`}
                        >
                          {g.icon} {g.label}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setPickerMode("NONE")}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-8 gap-1">
                    {activeEmojiGroup.emojis.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setInput((prev) => prev + em)}
                        className="text-lg p-1 rounded-lg hover:bg-indigo-50 cursor-pointer"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-bold text-slate-700">Gửi Meme Chibi</span>
                    <button
                      type="button"
                      onClick={() => setPickerMode("NONE")}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {CHIBI_STICKERS.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => askBot("", st.url)}
                        className="flex flex-col items-center p-1.5 rounded-xl border border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/60 cursor-pointer"
                      >
                        <img src={st.url} alt={st.label} className="w-12 h-12 object-contain" />
                        <span className="text-[10px] text-slate-600 truncate w-full text-center mt-0.5">
                          {st.label}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Pending Image Preview */}
          {pendingImageUrl && (
            <div className="px-3 py-2 bg-indigo-50/70 border-t border-indigo-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <img
                  src={pendingImageUrl}
                  alt="Xem trước"
                  className="w-10 h-10 rounded-lg object-cover border border-indigo-200"
                />
                <span className="text-[11px] font-medium text-indigo-700">Ảnh sẵn sàng gửi</span>
              </div>
              <button
                type="button"
                onClick={() => setPendingImageUrl(null)}
                className="text-slate-500 hover:text-rose-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              askBot();
            }}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-1.5 shrink-0"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleUploadImage}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImg}
              className="w-8 h-8 rounded-xl bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600 flex items-center justify-center cursor-pointer shrink-0"
              title="Thêm hình ảnh"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPickerMode((m) => (m === "MEME" ? "NONE" : "MEME"))}
              className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer shrink-0 ${
                pickerMode === "MEME"
                  ? "bg-indigo-100 text-indigo-700"
                  : "bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600"
              }`}
              title="Gửi Meme"
            >
              <Sticker className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPickerMode((m) => (m === "EMOJI" ? "NONE" : "EMOJI"))}
              className={`w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer shrink-0 ${
                pickerMode === "EMOJI"
                  ? "bg-indigo-100 text-indigo-700"
                  : "bg-slate-100 hover:bg-indigo-50 text-slate-600 hover:text-indigo-600"
              }`}
              title="Biểu tượng cảm xúc"
            >
              <Smile className="w-4 h-4" />
            </button>
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={uploadingImg ? "Đang tải ảnh..." : "Hỏi số liệu, giao việc..."}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={loading || (!input.trim() && !pendingImageUrl)}
              className="w-9 h-9 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 text-white flex items-center justify-center disabled:opacity-50 cursor-pointer shrink-0"
              title="Gửi"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>

          {/* Assign Task / Save to Project Modal Overlay */}
          {showTaskModal && (
            <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-[1px] z-20 flex items-center justify-center p-3">
              <form
                onSubmit={handleSaveTask}
                className="w-full bg-white rounded-2xl shadow-xl border border-slate-200 p-3.5 space-y-2.5 max-h-[92%] overflow-y-auto"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <div className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                    <Briefcase className="w-4 h-4 text-indigo-600" />
                    {isAdmin ? "Giao nhiệm vụ & Lưu vào dự án" : "Lưu nội dung vào dự án"}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTaskModal(false)}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Tiêu đề nhiệm vụ *
                  </label>
                  <input
                    required
                    value={taskTitle}
                    onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="VD: Kiểm tra hợp đồng phòng Q7..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Mô tả chi tiết
                  </label>
                  <textarea
                    rows={2}
                    value={taskDescription}
                    onChange={(e) => setTaskDescription(e.target.value)}
                    placeholder="Nội dung chi tiết hoặc ghi chú..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Chọn Dự án
                    </label>
                    <select
                      value={taskProjectId}
                      onChange={(e) => setTaskProjectId(e.target.value)}
                      disabled={Boolean(newProjectName.trim())}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="">-- Không gắn dự án --</option>
                      {projects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.code})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Giao cho nhân viên
                    </label>
                    <select
                      value={taskAssigneeId}
                      onChange={(e) => setTaskAssigneeId(e.target.value)}
                      disabled={!isAdmin}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white disabled:bg-slate-100"
                    >
                      {isAdmin ? (
                        employees.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.fullName} ({emp.departmentName})
                          </option>
                        ))
                      ) : (
                        <option value={userId || ""}>Chính tôi</option>
                      )}
                    </select>
                  </div>
                </div>

                {isAdmin && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Hoặc tạo nhanh Dự án mới (tùy chọn)
                    </label>
                    <input
                      value={newProjectName}
                      onChange={(e) => setNewProjectName(e.target.value)}
                      placeholder="Nhập tên dự án mới nếu chưa có..."
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Mức độ ưu tiên
                    </label>
                    <select
                      value={taskPriority}
                      onChange={(e) => setTaskPriority(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs bg-white"
                    >
                      <option value="LOW">Thấp</option>
                      <option value="MEDIUM">Trung bình</option>
                      <option value="HIGH">Cao</option>
                      <option value="URGENT">Khẩn cấp</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Hạn hoàn thành
                    </label>
                    <input
                      type="date"
                      value={taskDueDate}
                      onChange={(e) => setTaskDueDate(e.target.value)}
                      className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowTaskModal(false)}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingTask || !taskTitle.trim()}
                    className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {savingTask ? "Đang lưu..." : isAdmin ? "Giao nhiệm vụ" : "Lưu vào dự án"}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      <AttachmentPreviewModal
        url={previewImage}
        title="Hình ảnh trong Trợ lý AI"
        onClose={() => setPreviewImage(null)}
      />
    </div>
  );
}
