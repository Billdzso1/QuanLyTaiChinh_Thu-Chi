import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { getKvJson, setKvJson } from "@/lib/dbStore";
import { checkSensitiveOrProfaneText } from "@/lib/chatFilter";

export interface ChatReplyRef {
  id: string;
  senderName: string;
  text: string;
}

export interface ChatMessageItem {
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
  reactions: Record<string, string[]>; // emoji -> userIds
  createdAt: string;
}

export interface ChatTypingUser {
  userId: string;
  fullName: string;
  role: string;
  empType: string;
  deptName: string;
  avatar?: string | null;
  updatedAt: number;
}

export interface ChatModerationState {
  mutedUntil: Record<string, number>; // userId -> epoch ms (-1 = forever)
  kicked: Record<string, string[]>; // channelId -> userIds[]
  violationCounts: Record<string, number>; // userId -> số lần vi phạm ngôn từ (1, 2, 3)
}

interface ChatStore {
  messages: ChatMessageItem[];
  moderation: ChatModerationState;
}

interface ChatLiveState {
  presence: Record<string, number>;
  typing: Record<string, Record<string, ChatTypingUser>>;
}

const CHAT_FILE = path.join(process.cwd(), "data", "company-chat.json");

const CHAT_CHANNELS = [
  { id: "GENERAL", name: "Nhóm Chung Toàn Công Ty", desc: "Tất cả phòng ban trao đổi & thông báo chung" },
  { id: "CROSS_DEPT", name: "Liên Phòng Ban (Phối hợp)", desc: "Kết nối Sales • IT • Kế toán" },
  { id: "SALES", name: "Phòng Sales & Hợp đồng", desc: "Trao đổi khách hàng, quỹ phòng & lịch dẫn" },
  { id: "IT", name: "Phòng IT & Kỹ thuật", desc: "Hỗ trợ kỹ thuật, dự án & hạ tầng" },
  { id: "ACCOUNTING", name: "Phòng Kế toán & Tài chính", desc: "Chứng từ, thu chi, lương & thanh toán" },
];

const CHAT_KV_KEY = "company_chat_store";
const CHAT_LIVE_KV_KEY = "company_chat_live_state";
const TYPING_TTL_MS = 8500;
const ONLINE_TTL_MS = 35000;

function defaultChatStore(): ChatStore {
  return {
    messages: [
      {
        id: "welcome-msg-1",
        channelId: "GENERAL",
        senderId: "system",
        senderName: "Hệ thống NDAHOME",
        senderCode: "SYS",
        senderRole: "ADMIN",
        senderDept: "Ban Giám đốc",
        senderEmpType: "FULL_TIME",
        text: "Chào mừng toàn thể nhân sự NDAHOME đến với Không Gian Trò Chuyện Nội Bộ! Mọi phòng ban có thể trao đổi công việc sôi nổi, trả lời tin nhắn, gửi ảnh và thả cảm xúc tại đây.",
        reactions: { "🎉": [], "🔥": [], "❤️": [] },
        createdAt: new Date().toISOString(),
      },
    ],
    moderation: { mutedUntil: {}, kicked: {}, violationCounts: {} },
  };
}

async function readChatStore(): Promise<ChatStore> {
  try {
    const dbData = await getKvJson<Partial<ChatStore>>(CHAT_KV_KEY);
    if (dbData) {
      return {
        messages: dbData.messages || [],
        moderation: {
          mutedUntil: dbData.moderation?.mutedUntil || {},
          kicked: dbData.moderation?.kicked || {},
          violationCounts: dbData.moderation?.violationCounts || {},
        },
      };
    }
  } catch {
    // Fallback below if DB query fails transiently
  }

  try {
    const raw = await readFile(CHAT_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<ChatStore>;
    const initial: ChatStore = {
      messages: parsed.messages || [],
      moderation: {
        mutedUntil: parsed.moderation?.mutedUntil || {},
        kicked: parsed.moderation?.kicked || {},
        violationCounts: parsed.moderation?.violationCounts || {},
      },
    };
    await setKvJson(CHAT_KV_KEY, initial).catch(() => undefined);
    return initial;
  } catch {
    const initial = defaultChatStore();
    await setKvJson(CHAT_KV_KEY, initial).catch(() => undefined);
    return initial;
  }
}

async function saveChatStore(store: ChatStore) {
  await setKvJson(CHAT_KV_KEY, store);
}

async function readLiveState(): Promise<ChatLiveState> {
  try {
    const data = await getKvJson<Partial<ChatLiveState>>(CHAT_LIVE_KV_KEY);
    return {
      presence: data?.presence || {},
      typing: data?.typing || {},
    };
  } catch {
    return { presence: {}, typing: {} };
  }
}

async function saveLiveState(live: ChatLiveState) {
  const now = Date.now();
  for (const [uid, ts] of Object.entries(live.presence)) {
    if (now - ts > 5 * 60 * 1000) delete live.presence[uid];
  }
  for (const ch of Object.keys(live.typing)) {
    for (const [uid, info] of Object.entries(live.typing[ch] || {})) {
      if (now - info.updatedAt > TYPING_TTL_MS) {
        delete live.typing[ch][uid];
      }
    }
  }
  await setKvJson(CHAT_LIVE_KV_KEY, live).catch(() => undefined);
}

function getMuteRemaining(mutedUntilVal?: number): { isMuted: boolean; label: string } {
  if (!mutedUntilVal) return { isMuted: false, label: "" };
  if (mutedUntilVal === -1) return { isMuted: true, label: "vô thời hạn" };
  const diff = mutedUntilVal - Date.now();
  if (diff <= 0) return { isMuted: false, label: "" };
  const secs = Math.ceil(diff / 1000);
  if (secs < 60) return { isMuted: true, label: `còn ${secs} giây` };
  const mins = Math.ceil(diff / 60000);
  if (mins < 60) return { isMuted: true, label: `còn ${mins} phút` };
  const hours = Math.ceil(mins / 60);
  if (hours < 24) return { isMuted: true, label: `còn ${hours} giờ` };
  const days = Math.ceil(hours / 24);
  return { isMuted: true, label: `còn ${days} ngày` };
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const channelId = searchParams.get("channelId") || "GENERAL";

  const [store, liveState, members] = await Promise.all([
    readChatStore(),
    readLiveState(),
    prisma.user.findMany({
      include: { department: true },
      orderBy: { employeeCode: "asc" },
    }),
  ]);

  const now = Date.now();
  if (now - (liveState.presence[user.id] || 0) > 8000) {
    liveState.presence[user.id] = now;
    await saveLiveState(liveState);
  } else {
    liveState.presence[user.id] = now;
  }

  const kickedUsers = store.moderation.kicked[channelId] || [];
  const isKickedHere = kickedUsers.includes(user.id);

  const visibleMessages = isKickedHere
    ? []
    : store.messages.filter((m) => m.channelId === channelId);

  const channelCounts: Record<string, number> = {};
  const channelLastMsg: Record<string, { senderName: string; text: string; createdAt: string }> = {};
  for (const m of store.messages) {
    channelCounts[m.channelId] = (channelCounts[m.channelId] || 0) + 1;
    channelLastMsg[m.channelId] = {
      senderName: m.senderName,
      text: m.text || (m.stickerUrl ? "[Sticker Chibi]" : m.imageUrl ? "[Hình ảnh]" : ""),
      createdAt: m.createdAt,
    };
  }

  const typingMap = liveState.typing[channelId] || {};
  const typingUsers: ChatTypingUser[] = Object.values(typingMap).filter(
    (t) => now - t.updatedAt < TYPING_TTL_MS
  );

  const myMute = getMuteRemaining(store.moderation.mutedUntil[user.id]);
  const myViolations = store.moderation.violationCounts[user.id] || 0;

  const safeMembers = members.map((m) => {
    const mMute = getMuteRemaining(store.moderation.mutedUntil[m.id]);
    const lastSeen = liveState.presence[m.id] || 0;
    const isOnline = m.id === user.id || now - lastSeen < ONLINE_TTL_MS;
    const isTypingInChannel = Boolean(
      typingMap[m.id] && now - typingMap[m.id].updatedAt < TYPING_TTL_MS
    );

    return {
      id: m.id,
      employeeCode: m.employeeCode,
      fullName: m.fullName,
      role: m.role,
      position: m.position,
      employmentType: m.employmentType,
      isTeamLead: m.isTeamLead,
      isActive: m.isActive,
      avatar: m.avatar,
      departmentName: m.department?.name || "Chưa phân phòng",
      isMuted: mMute.isMuted,
      muteLabel: mMute.label,
      isKickedFromChannel: kickedUsers.includes(m.id),
      violationCount: store.moderation.violationCounts[m.id] || 0,
      isOnline,
      isTypingInChannel,
    };
  });

  return NextResponse.json({
    channels: CHAT_CHANNELS,
    channelCounts,
    channelLastMsg,
    messages: visibleMessages,
    typingUsers,
    members: safeMembers,
    isKickedHere,
    myMute,
    myViolations,
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const channelId = String(body.channelId || "GENERAL");
  const text = String(body.text || "").trim();
  const imageUrl = body.imageUrl ? String(body.imageUrl) : null;
  const stickerUrl = body.stickerUrl ? String(body.stickerUrl) : null;
  const replyTo: ChatReplyRef | null =
    body.replyTo && body.replyTo.id
      ? {
          id: String(body.replyTo.id),
          senderName: String(body.replyTo.senderName || ""),
          text: String(body.replyTo.text || "").slice(0, 140),
        }
      : null;

  if (!text && !imageUrl && !stickerUrl) {
    return NextResponse.json({ error: "Vui lòng nhập nội dung, chọn sticker hoặc ảnh" }, { status: 400 });
  }

  const [store, liveState] = await Promise.all([readChatStore(), readLiveState()]);
  const kickedUsers = store.moderation.kicked[channelId] || [];
  if (kickedUsers.includes(user.id)) {
    return NextResponse.json({ error: "Bạn đã bị mời khỏi kênh chat này." }, { status: 403 });
  }

  const myMute = getMuteRemaining(store.moderation.mutedUntil[user.id]);
  if (myMute.isMuted) {
    return NextResponse.json(
      { error: `Bạn đang bị tạm cấm nhắn tin (${myMute.label}).` },
      { status: 403 }
    );
  }

  // BỘ LỌC TỰ ĐỘNG NGÔN TỪ NHẠY CẢM / TỤC TĨU (3 CẤP ĐỘ: 5 PHÚT -> 1 TIẾNG -> KICK KHỎI NHÓM)
  const profanity = checkSensitiveOrProfaneText(text);
  if (profanity.violated) {
    const prevStrikes = store.moderation.violationCounts[user.id] || 0;
    const nextStrike = prevStrikes + 1;
    store.moderation.violationCounts[user.id] = nextStrike;

    if (liveState.typing[channelId]?.[user.id]) {
      delete liveState.typing[channelId][user.id];
    }

    let userPenaltyError = "";
    let systemAlertText = "";

    if (nextStrike === 1) {
      store.moderation.mutedUntil[user.id] = Date.now() + 5 * 60 * 1000; // Lần 1: Cấm chat 5 phút
      userPenaltyError =
        "🛡️ Hệ thống phát hiện từ ngữ nhạy cảm/tục tĩu! Vi phạm lần 1/3: Tin nhắn đã bị chặn và bạn bị cấm chat 5 phút.";
      systemAlertText = `🛡️ [LÁ CHẮN VĂN HÓA NDAHOME] Đã tự động chặn 1 tin nhắn chứa ngôn từ không phù hợp từ ${user.fullName} • Kỷ luật lần 1/3: Tạm cấm chat 5 phút.`;
    } else if (nextStrike === 2) {
      store.moderation.mutedUntil[user.id] = Date.now() + 60 * 60 * 1000; // Lần 2: Cấm chat 1 tiếng
      userPenaltyError =
        "⚠️ Cảnh báo nghiêm trọng! Vi phạm ngôn từ lần 2/3: Bạn bị cấm chat 1 tiếng. Tái phạm lần 3 sẽ bị Kick khỏi nhóm!";
      systemAlertText = `⚠️ [LÁ CHẮN VĂN HÓA NDAHOME] Chặn tin nhắn vi phạm ngôn từ của ${user.fullName} • Kỷ luật lần 2/3: Cấm chat 1 tiếng (Tái phạm lần 3 sẽ tự động Kick khỏi nhóm).`;
    } else {
      // Lần 3: Tự động Kick khỏi nhóm chat hiện tại
      delete store.moderation.mutedUntil[user.id];
      const currentKicked = store.moderation.kicked[channelId] || [];
      if (!currentKicked.includes(user.id)) {
        store.moderation.kicked[channelId] = [...currentKicked, user.id];
      }
      userPenaltyError =
        "🚫 Vi phạm ngôn từ lần 3/3: Bạn đã bị Hệ thống tự động Kick khỏi nhóm chat này!";
      systemAlertText = `🚫 [LÁ CHẮN VĂN HÓA NDAHOME] Thành viên ${user.fullName} đã bị hệ thống tự động MỜI KHỎI KÊNH (Kick) do vi phạm ngôn từ nhạy cảm/tục tĩu lần 3/3.`;
    }

    store.messages.push({
      id: `sys-mod-${Date.now()}`,
      channelId,
      senderId: "system",
      senderName: "Lá Chắn Văn Hóa NDAHOME",
      senderCode: "MOD",
      senderRole: "ADMIN",
      senderDept: "Kiểm duyệt Tự động",
      senderEmpType: "FULL_TIME",
      text: systemAlertText,
      isSystemNotice: true,
      reactions: {},
      createdAt: new Date().toISOString(),
    });
    if (store.messages.length > 500) {
      store.messages = store.messages.slice(-500);
    }

    await Promise.all([
      saveChatStore(store),
      saveLiveState(liveState),
      logAudit({
        userId: user.id,
        action: `CHAT_AUTO_MOD_STRIKE_${Math.min(3, nextStrike)}`,
        entity: "User",
        entityId: user.id,
        details: `${user.fullName} vi phạm từ nhạy cảm tại kênh ${channelId} (Lần ${nextStrike}/3)`,
      }),
    ]);

    return NextResponse.json(
      {
        error: userPenaltyError,
        code: "PROFANITY_STRIKE",
        strike: nextStrike,
      },
      { status: 403 }
    );
  }

  try {
    const newMsg: ChatMessageItem = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      channelId,
      senderId: user.id,
      senderName: user.fullName,
      senderCode: user.employeeCode,
      senderRole: user.role,
      senderDept: user.department?.name || "Chưa phân phòng",
      senderEmpType: user.employmentType || "FULL_TIME",
      senderAvatar: user.avatar,
      text,
      imageUrl,
      stickerUrl,
      replyTo,
      reactions: {},
      createdAt: new Date().toISOString(),
    };

    store.messages.push(newMsg);
    if (store.messages.length > 500) {
      store.messages = store.messages.slice(-500);
    }

    if (liveState.typing[channelId]?.[user.id]) {
      delete liveState.typing[channelId][user.id];
    }
    liveState.presence[user.id] = Date.now();

    await Promise.all([saveChatStore(store), saveLiveState(liveState)]);

    return NextResponse.json({ message: newMsg }, { status: 201 });
  } catch (err) {
    console.error("POST /api/chat failed:", err);
    return NextResponse.json({ error: "Lỗi máy chủ khi lưu tin nhắn, vui lòng thử lại." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();

  if (body.action === "TYPING") {
    const ch = String(body.channelId || "GENERAL");
    const isTyping = Boolean(body.isTyping);
    const live = await readLiveState();
    live.presence[user.id] = Date.now();
    if (!live.typing[ch]) live.typing[ch] = {};

    if (isTyping) {
      live.typing[ch][user.id] = {
        userId: user.id,
        fullName: user.fullName,
        role: user.role,
        empType: user.employmentType || "FULL_TIME",
        deptName: user.department?.name || "NDAHOME",
        avatar: user.avatar,
        updatedAt: Date.now(),
      };
    } else {
      delete live.typing[ch][user.id];
    }

    await saveLiveState(live);
    return NextResponse.json({ ok: true });
  }

  const store = await readChatStore();

  if (body.action === "REACT") {
    const msg = store.messages.find((m) => m.id === body.messageId);
    if (!msg) return NextResponse.json({ error: "Không tìm thấy tin nhắn" }, { status: 404 });
    const emoji = String(body.emoji || "👍");
    const currentList = msg.reactions[emoji] || [];
    if (currentList.includes(user.id)) {
      msg.reactions[emoji] = currentList.filter((id) => id !== user.id);
      if (msg.reactions[emoji].length === 0) delete msg.reactions[emoji];
    } else {
      msg.reactions[emoji] = [...currentList, user.id];
    }
    await saveChatStore(store);
    return NextResponse.json({ message: msg });
  }

  if (body.action === "PIN_MSG") {
    const msg = store.messages.find((m) => m.id === body.messageId);
    if (!msg) return NextResponse.json({ error: "Not found" }, { status: 404 });
    msg.isPinned = !msg.isPinned;
    await saveChatStore(store);
    return NextResponse.json({ message: msg });
  }

  if (body.action === "DELETE_MSG") {
    const msg = store.messages.find((m) => m.id === body.messageId);
    if (!msg) return NextResponse.json({ error: "Not found" }, { status: 404 });
    if (user.role !== "ADMIN" && msg.senderId !== user.id) {
      return NextResponse.json({ error: "Không có quyền xóa tin nhắn này" }, { status: 403 });
    }
    store.messages = store.messages.filter((m) => m.id !== body.messageId);
    await saveChatStore(store);
    return NextResponse.json({ ok: true });
  }

  // Các quyền kiểm duyệt chỉ dành cho ADMIN (Giám đốc)
  if (user.role !== "ADMIN") {
    return NextResponse.json({ error: "Chỉ Giám đốc (Admin) mới có quyền kiểm duyệt thành viên" }, { status: 403 });
  }

  const targetUserId = String(body.targetUserId || "");

  // Cho phép Giám đốc reset vi phạm / gỡ phạt cho bất kỳ ai (kể cả chính mình khi test tính năng)
  if (body.action === "RESET_VIOLATIONS") {
    const uid = targetUserId || user.id;
    delete store.moderation.mutedUntil[uid];
    delete store.moderation.violationCounts[uid];
    for (const ch of Object.keys(store.moderation.kicked)) {
      store.moderation.kicked[ch] = (store.moderation.kicked[ch] || []).filter((id) => id !== uid);
    }
    await saveChatStore(store);
    return NextResponse.json({ ok: true });
  }

  if (!targetUserId || targetUserId === user.id) {
    return NextResponse.json({ error: "Không thể thực hiện trên tài khoản này" }, { status: 400 });
  }

  if (body.action === "MUTE") {
    const minutes = Number(body.minutes ?? 60);
    store.moderation.mutedUntil[targetUserId] =
      minutes === -1 ? -1 : Date.now() + minutes * 60 * 1000;
    await saveChatStore(store);
    await logAudit({
      userId: user.id,
      action: "CHAT_MUTE_USER",
      entity: "User",
      entityId: targetUserId,
      details: `Cấm nhắn tin thành viên ${targetUserId} (${minutes === -1 ? "vĩnh viễn" : `${minutes} phút`})`,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "UNMUTE") {
    delete store.moderation.mutedUntil[targetUserId];
    await saveChatStore(store);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "KICK") {
    const ch = String(body.channelId || "GENERAL");
    const list = store.moderation.kicked[ch] || [];
    if (!list.includes(targetUserId)) {
      store.moderation.kicked[ch] = [...list, targetUserId];
    }
    await saveChatStore(store);
    await logAudit({
      userId: user.id,
      action: "CHAT_KICK_USER",
      entity: "User",
      entityId: targetUserId,
      details: `Mời thành viên ${targetUserId} khỏi kênh chat ${ch}`,
    });
    return NextResponse.json({ ok: true });
  }

  if (body.action === "UNKICK") {
    const ch = String(body.channelId || "GENERAL");
    const list = store.moderation.kicked[ch] || [];
    store.moderation.kicked[ch] = list.filter((id) => id !== targetUserId);
    delete store.moderation.violationCounts[targetUserId];
    await saveChatStore(store);
    return NextResponse.json({ ok: true });
  }

  if (body.action === "BAN_USER" || body.action === "UNBAN_USER") {
    const isBan = body.action === "BAN_USER";
    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: { isActive: !isBan },
    });
    await logAudit({
      userId: user.id,
      action: isBan ? "LOCK_USER" : "APPROVE_USER",
      entity: "User",
      entityId: targetUserId,
      details: `${isBan ? "Ban (khóa) tài khoản từ nhóm chat" : "Mở khóa tài khoản"}: ${updated.fullName}`,
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
