import { NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getEffectivePermissions } from "@/lib/permissionsServer";
import { formatVND, generateCode } from "@/lib/finance";
import { getKvJson, setKvJson } from "@/lib/dbStore";

export interface BotTaskInfo {
  taskId: string;
  title: string;
  projectId?: string | null;
  projectName?: string | null;
  assigneeId: string;
  assigneeName: string;
  priority: string;
  dueDate?: string | null;
}

export interface StoredBotMessage {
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
  recalledAt?: string | null;
  deletedForUser?: boolean;
  sharedPairId?: string | null;
  targetUserId?: string | null;
  createdAt: string;
}

function canUseChatbot(user: { role: string; employmentType?: string | null }): boolean {
  if (user.role === "LANDLORD") return false;
  return user.role === "ADMIN" || user.employmentType === "FULL_TIME";
}

function historyKey(userId: string): string {
  return `chatbot_history_${userId}`;
}

async function readJsonSafe<T>(fileName: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(path.join(process.cwd(), "data", fileName), "utf-8");
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

async function getOrInitHistory(userId: string, fullName: string): Promise<StoredBotMessage[]> {
  const existing = await getKvJson<StoredBotMessage[]>(historyKey(userId));
  if (existing && Array.isArray(existing) && existing.length > 0) {
    return existing;
  }
  const welcome: StoredBotMessage[] = [
    {
      id: "welcome",
      role: "bot",
      senderName: "Trợ lý AI NDAHOME",
      text: `Chào **${fullName}**! Mình là **Trợ lý AI Dữ liệu NDAHOME** (dành riêng cho Admin & Nhân viên chính thức). Bạn có thể tra cứu số liệu, gửi ảnh/meme/emoji, ghim tin nhắn hoặc lưu nội dung vào dự án để giao việc nhé!`,
      createdAt: new Date().toISOString(),
    },
  ];
  await setKvJson(historyKey(userId), welcome);
  return welcome;
}

function visibleHistory(history: StoredBotMessage[]): StoredBotMessage[] {
  return history.filter((m) => !m.deletedForUser);
}

async function buildLookupData() {
  const [projects, employees] = await Promise.all([
    prisma.project.findMany({
      select: { id: true, code: true, name: true, departmentId: true, status: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.user.findMany({
      where: { isActive: true, role: { not: "LANDLORD" } },
      select: {
        id: true,
        fullName: true,
        employeeCode: true,
        role: true,
        employmentType: true,
        departmentId: true,
        department: { select: { name: true } },
      },
      orderBy: { fullName: "asc" },
    }),
  ]);
  return {
    projects,
    employees: employees.map((e) => ({
      id: e.id,
      fullName: e.fullName,
      employeeCode: e.employeeCode,
      role: e.role,
      employmentType: e.employmentType,
      departmentId: e.departmentId,
      departmentName: e.department.name,
    })),
  };
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUseChatbot(user)) {
    return NextResponse.json(
      { error: "Trợ lý AI chỉ dành cho Admin và Nhân viên chính thức." },
      { status: 403 }
    );
  }

  const [history, lookup] = await Promise.all([
    getOrInitHistory(user.id, user.fullName),
    buildLookupData(),
  ]);

  return NextResponse.json({
    messages: visibleHistory(history),
    projects: lookup.projects,
    employees: lookup.employees,
    canAssignToOthers: user.role === "ADMIN",
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUseChatbot(user)) {
    return NextResponse.json(
      { error: "Trợ lý AI chỉ dành cho Admin và Nhân viên chính thức." },
      { status: 403 }
    );
  }

  const body = await request.json();
  const action = String(body.action || "SEND");

  if (action === "ASSIGN_TASK") {
    const title = String(body.title || "").trim();
    const description = String(body.description || "").trim();
    const requestedAssigneeId = String(body.assigneeId || user.id).trim();
    const projectIdInput = body.projectId ? String(body.projectId).trim() : null;
    const newProjectName = body.newProjectName ? String(body.newProjectName).trim() : "";
    const priority = ["LOW", "MEDIUM", "HIGH", "URGENT"].includes(String(body.priority))
      ? String(body.priority)
      : "MEDIUM";
    const dueDateRaw = body.dueDate ? String(body.dueDate).trim() : "";
    const parsedDueDate = dueDateRaw ? new Date(dueDateRaw) : null;

    if (!title) {
      return NextResponse.json({ error: "Vui lòng nhập tiêu đề nhiệm vụ" }, { status: 400 });
    }
    if (requestedAssigneeId !== user.id && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Chỉ Admin (Sếp) mới có quyền giao nhiệm vụ cho nhân viên khác." },
        { status: 403 }
      );
    }

    const assignee = await prisma.user.findUnique({
      where: { id: requestedAssigneeId },
      select: { id: true, fullName: true, departmentId: true, role: true, employmentType: true, isActive: true },
    });
    if (!assignee || !assignee.isActive) {
      return NextResponse.json({ error: "Không tìm thấy nhân viên nhận việc" }, { status: 404 });
    }

    let finalProjectId = projectIdInput || null;
    let finalProjectName: string | null = null;

    if (newProjectName) {
      if (user.role !== "ADMIN") {
        return NextResponse.json(
          { error: "Chỉ Admin mới được tạo dự án mới trực tiếp từ Botchat." },
          { status: 403 }
        );
      }
      const createdProject = await prisma.project.create({
        data: {
          code: generateCode("PRJ"),
          name: newProjectName,
          description: `Tạo từ Trợ lý AI bởi ${user.fullName}`,
          departmentId: assignee.departmentId,
          managerId: user.id,
          status: "IN_PROGRESS",
        },
      });
      finalProjectId = createdProject.id;
      finalProjectName = createdProject.name;
    } else if (finalProjectId) {
      const proj = await prisma.project.findUnique({
        where: { id: finalProjectId },
        select: { id: true, name: true },
      });
      if (proj) finalProjectName = proj.name;
      else finalProjectId = null;
    }

    const task = await prisma.task.create({
      data: {
        title,
        description: description || null,
        priority,
        status: "TODO",
        dueDate: parsedDueDate && !Number.isNaN(parsedDueDate.getTime()) ? parsedDueDate : null,
        projectId: finalProjectId,
        departmentId: assignee.departmentId,
        assigneeId: assignee.id,
        createdById: user.id,
      },
    });

    if (assignee.id !== user.id) {
      await prisma.notification.create({
        data: {
          userId: assignee.id,
          title: `Nhiệm vụ mới từ ${user.fullName}`,
          message: `${title}${finalProjectName ? ` • Dự án: ${finalProjectName}` : ""}`,
          link: "/it",
        },
      });
    }

    const now = new Date().toISOString();
    const sharedPairId = `task-${task.id}`;
    const taskInfo: BotTaskInfo = {
      taskId: task.id,
      title: task.title,
      projectId: finalProjectId,
      projectName: finalProjectName,
      assigneeId: assignee.id,
      assigneeName: assignee.fullName,
      priority,
      dueDate: dueDateRaw || null,
    };

    const history = await getOrInitHistory(user.id, user.fullName);
    const senderMsg: StoredBotMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      senderId: user.id,
      senderName: user.fullName,
      text:
        `📌 **Giao nhiệm vụ:** ${task.title}` +
        (description ? `\n${description}` : ""),
      taskInfo,
      sharedPairId,
      targetUserId: assignee.id !== user.id ? assignee.id : null,
      createdAt: now,
    };
    const botConfirm: StoredBotMessage = {
      id: `b-${Date.now() + 1}`,
      role: "bot",
      senderName: "Trợ lý AI NDAHOME",
      text:
        `✅ Đã lưu vào hệ thống & giao cho **${assignee.fullName}**` +
        (finalProjectName ? ` (Dự án: **${finalProjectName}**)` : "") +
        `!`,
      links: [{ label: "Xem Dự án & Công việc", href: "/it" }],
      sharedPairId,
      targetUserId: assignee.id !== user.id ? assignee.id : null,
      createdAt: now,
    };

    const nextHistory = [...history, senderMsg, botConfirm];
    await setKvJson(historyKey(user.id), nextHistory);

    if (assignee.id !== user.id && canUseChatbot(assignee)) {
      const targetHistory = await getOrInitHistory(assignee.id, assignee.fullName);
      const targetBotMsg: StoredBotMessage = {
        id: `b-task-${Date.now()}`,
        role: "bot",
        senderName: `Nhiệm vụ từ ${user.fullName}`,
        text:
          `📌 **Sếp ${user.fullName} vừa giao nhiệm vụ cho bạn:**\n` +
          `• **${task.title}**` +
          (description ? `\n• Ghi chú: ${description}` : "") +
          (finalProjectName ? `\n• Dự án: **${finalProjectName}**` : ""),
        taskInfo,
        links: [{ label: "Mở bảng công việc", href: "/it" }],
        sharedPairId,
        createdAt: now,
      };
      await setKvJson(historyKey(assignee.id), [...targetHistory, targetBotMsg]);
    }

    const lookup = await buildLookupData();
    return NextResponse.json(
      {
        task,
        messages: visibleHistory(nextHistory),
        projects: lookup.projects,
      },
      { status: 201 }
    );
  }

  // Default action: SEND
  const question = String(body.question || "").trim();
  const imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
  const stickerUrl = body.stickerUrl ? String(body.stickerUrl).trim() : null;

  if (!question && !imageUrl && !stickerUrl) {
    return NextResponse.json(
      { error: "Vui lòng nhập câu hỏi, chọn ảnh hoặc meme" },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();
  const history = await getOrInitHistory(user.id, user.fullName);
  const userMsg: StoredBotMessage = {
    id: `u-${Date.now()}`,
    role: "user",
    senderId: user.id,
    senderName: user.fullName,
    text: question,
    imageUrl,
    stickerUrl,
    createdAt: now,
  };

  const replies: string[] = [];
  const links: { label: string; href: string }[] = [];

  if (question) {
    const q = norm(question);
    const perms = await getEffectivePermissions(user.id, user.role, user.employmentType);
    const canSeeFinance = (user.role === "ADMIN" || user.role === "ACCOUNTANT") && perms.finance?.view;
    const isSales = user.role === "SALES";

    // 1. Phòng trọ / Phòng trống / Giá phòng
    if (q.includes("phong") || q.includes("tro") || q.includes("trong") || q.includes("nha")) {
      const rooms = await prisma.room.findMany({
        include: { property: true },
        orderBy: [{ status: "asc" }, { price: "asc" }],
      });
      const available = rooms.filter((r) => r.status === "AVAILABLE");
      const reserved = rooms.filter((r) => r.status === "RESERVED");
      const rented = rooms.filter((r) => r.status === "RENTED");

      const sampleList = available
        .slice(0, 6)
        .map((r) => `• **${r.property.name} — ${r.roomNumber}** (${r.property.district}): ${formatVND(r.price)}/tháng`)
        .join("\n");

      replies.push(
        `📊 **Tình hình quỹ phòng hiện tại (${rooms.length} phòng):**\n` +
          `- Còn trống: **${available.length}** phòng\n` +
          `- Đã đặt cọc: **${reserved.length}** phòng\n` +
          `- Đang thuê: **${rented.length}** phòng` +
          (sampleList ? `\n\n🏠 **Danh sách phòng đang trống:**\n${sampleList}` : "")
      );
      if (perms.sales?.view || perms.rooms?.view) links.push({ label: "Mở Sales & Phòng trọ", href: "/sales" });
      if (perms.landlord?.view) links.push({ label: "Mở Cổng Chủ trọ", href: "/landlord" });
    }

    // 2. Doanh thu / Thu chi / Tài chính / Lợi nhuận / Công nợ
    if (
      q.includes("doanh thu") ||
      q.includes("thu chi") ||
      q.includes("loi nhuan") ||
      q.includes("cong no") ||
      q.includes("tai chinh") ||
      q.includes("tien")
    ) {
      if (!canSeeFinance || isSales) {
        replies.push(
          "🔒 **Thông tin doanh thu & tài chính toàn công ty** được bảo mật — chỉ Giám đốc và Kế toán có quyền xem."
        );
      } else {
        const txs = await prisma.transaction.findMany({ where: { approvalStatus: "APPROVED" } });
        const totalIncome = txs.filter((t) => t.type === "INCOME").reduce((s, t) => s + t.amount, 0);
        const totalExpense = txs.filter((t) => t.type === "EXPENSE").reduce((s, t) => s + t.amount, 0);
        const unpaidDebt = txs
          .filter((t) => t.type === "EXPENSE" && t.paymentStatus === "UNPAID")
          .reduce((s, t) => s + t.amount, 0);
        replies.push(
          `💰 **Tổng quan Tài chính (đã duyệt):**\n` +
            `- Tổng Thu: **${formatVND(totalIncome)}**\n` +
            `- Tổng Chi: **${formatVND(totalExpense)}**\n` +
            `- Lợi nhuận: **${formatVND(totalIncome - totalExpense)}**\n` +
            `- Công nợ chi chưa thanh toán: **${formatVND(unpaidDebt)}**`
        );
        links.push({ label: "Xem sổ Thu Chi", href: "/finance" });
      }
    }

    // 3. Lương / Hoa hồng cá nhân hoặc bảng lương
    if (q.includes("luong") || q.includes("hoa hong") || q.includes("thu nhap") || q.includes("kpi")) {
      const myPayrolls = await prisma.payroll.findMany({
        where: { userId: user.id },
        orderBy: [{ year: "desc" }, { month: "desc" }],
        take: 2,
      });
      if (myPayrolls.length > 0) {
        const p = myPayrolls[0];
        replies.push(
          `💵 **Phiếu lương gần nhất của bạn (Tháng ${p.month}/${p.year}):**\n` +
            `- Lương cơ bản: **${formatVND(p.baseSalary)}**\n` +
            `- Hoa hồng (${(p.commissionRate * 100).toFixed(0)}%): **${formatVND(p.commissionAmount)}**\n` +
            `- Phụ cấp & Thưởng: **${formatVND(p.allowance + p.bonus)}**\n` +
            `- Thực nhận: **${formatVND(p.netSalary)}** (${p.status})`
        );
      } else {
        replies.push(
          `💵 Lương cơ bản hiện tại trên hồ sơ của bạn là **${formatVND(user.baseSalary)}**, phụ cấp **${formatVND(user.allowance)}**.`
        );
      }
      links.push({ label: "Xem Hồ sơ & Lương cá nhân", href: "/profile" });
    }

    // 4. Nhân sự / Thực tập sinh / Phỏng vấn / Ứng viên
    if (
      q.includes("nhan su") ||
      q.includes("nhan vien") ||
      q.includes("thuc tap") ||
      q.includes("phong van") ||
      q.includes("ung vien")
    ) {
      if (perms.employees?.view || user.role === "ADMIN") {
        const [allUsers, apps, extraProfiles] = await Promise.all([
          prisma.user.findMany({ include: { department: true } }),
          prisma.jobApplication.findMany({ orderBy: { createdAt: "desc" } }),
          readJsonSafe<Record<string, { interviewAt?: string; recruitmentStatus?: string }>>(
            "employee-profiles.json",
            {}
          ),
        ]);
        const activeCount = allUsers.filter((u) => u.isActive).length;
        const internCount = allUsers.filter((u) => u.employmentType === "INTERN").length;
        const pendingCount = allUsers.filter((u) => !u.isActive).length;
        const interviewUsers = allUsers.filter((u) => extraProfiles[u.id]?.interviewAt);
        const interviewApps = apps.filter((a) => a.interviewDate);

        replies.push(
          `👥 **Thống kê Nhân sự & Tuyển dụng:**\n` +
            `- Tổng tài khoản: **${allUsers.length}** (Đang hoạt động: ${activeCount}, Thực tập sinh: ${internCount}, Chờ duyệt/Khóa: ${pendingCount})\n` +
            `- Hồ sơ ứng viên: **${apps.length}**\n` +
            `- Lịch hẹn phỏng vấn đang có: **${interviewUsers.length + interviewApps.length}** lịch`
        );
        links.push({ label: "Mở Nhân sự & Phân quyền", href: "/employees" });
      } else {
        const deptUsers = await prisma.user.count({
          where: { departmentId: user.departmentId, isActive: true },
        });
        replies.push(
          `👥 Phòng **${user.department.name}** hiện có **${deptUsers}** thành viên đang hoạt động.`
        );
      }
    }

    // 5. Chấm công / Nghỉ phép / Đề xuất / Phê duyệt
    if (q.includes("cham cong") || q.includes("nghi phep") || q.includes("phe duyet") || q.includes("de xuat")) {
      const [myAtt, pendingApprovals] = await Promise.all([
        prisma.attendance.findMany({
          where: { userId: user.id },
          orderBy: { date: "desc" },
          take: 5,
        }),
        prisma.approval.count({
          where:
            user.role === "ADMIN" || user.role === "ACCOUNTANT"
              ? { status: { in: ["PENDING", "ACCOUNTANT_CHECKED"] } }
              : { createdById: user.id, status: { in: ["PENDING", "ACCOUNTANT_CHECKED"] } },
        }),
      ]);
      const latestAtt = myAtt[0];
      replies.push(
        `🕒 **Chấm công & Đề xuất:**\n` +
          `- Số buổi công ghi nhận gần đây: **${myAtt.length}** buổi${
            latestAtt ? ` (gần nhất ngày ${latestAtt.date}: ${latestAtt.workHours}h)` : ""
          }\n` +
          `- Đề xuất đang chờ xử lý: **${pendingApprovals}**`
      );
      if (perms.attendance?.view) links.push({ label: "Chấm công", href: "/attendance" });
      if (perms.approvals?.view) links.push({ label: "Ngân sách & Phê duyệt", href: "/approvals" });
    }

    // 6. IT / Dự án / Thiết bị
    if (q.includes("du an") || q.includes("cong viec") || q.includes("thiet bi") || q.includes("it")) {
      if (perms.it?.view) {
        const [prjCount, todoCount, devCount] = await Promise.all([
          prisma.project.count(),
          prisma.task.count({ where: { status: { not: "DONE" } } }),
          prisma.device.count(),
        ]);
        replies.push(
          `💻 **Phòng IT & Dự án:**\n` +
            `- Dự án: **${prjCount}**\n` +
            `- Công việc chưa hoàn thành: **${todoCount}**\n` +
            `- Thiết bị IT đang quản lý: **${devCount}**`
        );
        links.push({ label: "Mở Phòng IT", href: "/it" });
      }
    }

    // 7. Gợi ý giao việc cho Sếp
    if (user.role === "ADMIN" && (q.includes("giao viec") || q.includes("giao nhiem vu"))) {
      replies.push(
        `📌 Sếp có thể bấm nút **Giao nhiệm vụ** ở góc trên khung chat hoặc bấm icon **Lưu vào dự án** ngay trên tin nhắn bất kỳ để giao việc trực tiếp cho nhân viên nhé!`
      );
      links.push({ label: "Quản lý Dự án & Việc", href: "/it" });
    }

    if (replies.length === 0) {
      replies.push(
        `Xin chào **${user.fullName}** (${user.department.name})! Tôi đã ghi nhận tin nhắn của bạn.\n\n` +
          `Bạn có thể hỏi số liệu hệ thống (phòng trống, lương, chấm công, nhân sự, dự án${
            canSeeFinance ? ", doanh thu & công nợ" : ""
          }) hoặc **Ghim** / **Lưu vào dự án** ngay trên tin nhắn này nhé!`
      );
    }
  } else if (imageUrl) {
    replies.push(
      "🖼️ Đã nhận hình ảnh! Bạn có thể bấm **Ghim** hoặc **Lưu vào dự án** ngay trên tin nhắn này để đính kèm vào công việc nhé."
    );
  } else if (stickerUrl) {
    replies.push("😄 Meme quá chất luôn! Cần tra cứu dữ liệu hay giao việc cứ nhắn mình nhé.");
  }

  const botMsg: StoredBotMessage = {
    id: `b-${Date.now() + 1}`,
    role: "bot",
    senderName: "Trợ lý AI NDAHOME",
    text: replies.join("\n\n"),
    links,
    createdAt: new Date().toISOString(),
  };

  const nextHistory = [...history, userMsg, botMsg];
  await setKvJson(historyKey(user.id), nextHistory);

  return NextResponse.json({
    userMsg,
    botMsg,
    messages: visibleHistory(nextHistory),
  });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canUseChatbot(user)) {
    return NextResponse.json(
      { error: "Trợ lý AI chỉ dành cho Admin và Nhân viên chính thức." },
      { status: 403 }
    );
  }

  const body = await request.json();
  const action = String(body.action || "");
  const messageId = String(body.messageId || "");

  if (!messageId) {
    return NextResponse.json({ error: "Thiếu messageId" }, { status: 400 });
  }

  const history = await getOrInitHistory(user.id, user.fullName);
  const idx = history.findIndex((m) => m.id === messageId && !m.deletedForUser);
  if (idx === -1) {
    return NextResponse.json({ error: "Không tìm thấy tin nhắn" }, { status: 404 });
  }

  const target = history[idx];

  if (action === "EDIT") {
    if (target.role !== "user") {
      return NextResponse.json({ error: "Chỉ có thể sửa tin nhắn của chính bạn" }, { status: 403 });
    }
    if (target.isRecalled) {
      return NextResponse.json({ error: "Tin nhắn đã thu hồi, không thể sửa" }, { status: 400 });
    }
    const otherMessagesAfter = history
      .slice(idx + 1)
      .filter((m) => m.role !== "user" && !m.deletedForUser).length;
    if (otherMessagesAfter >= 3) {
      return NextResponse.json(
        { error: "Đã có từ 3 tin nhắn từ phía khác trở lên sau tin nhắn này, không được sửa nữa." },
        { status: 400 }
      );
    }
    const newText = String(body.text || "").trim();
    if (!newText && !target.imageUrl && !target.stickerUrl) {
      return NextResponse.json({ error: "Nội dung tin nhắn không được để trống" }, { status: 400 });
    }
    history[idx] = {
      ...target,
      text: newText,
      isEdited: true,
      editedAt: new Date().toISOString(),
    };
    await setKvJson(historyKey(user.id), history);
    return NextResponse.json({ messages: visibleHistory(history) });
  }

  if (action === "PIN") {
    if (target.isRecalled) {
      return NextResponse.json({ error: "Không thể ghim tin nhắn đã thu hồi" }, { status: 400 });
    }
    history[idx] = { ...target, isPinned: !target.isPinned };
    await setKvJson(historyKey(user.id), history);
    return NextResponse.json({ messages: visibleHistory(history) });
  }

  if (action === "DELETE_FOR_ME") {
    history[idx] = { ...target, deletedForUser: true, isPinned: false };
    await setKvJson(historyKey(user.id), history);
    return NextResponse.json({ messages: visibleHistory(history) });
  }

  if (action === "RECALL_BOTH") {
    if (target.role !== "user" && user.role !== "ADMIN") {
      return NextResponse.json(
        { error: "Bạn chỉ có thể thu hồi tin nhắn của mình" },
        { status: 403 }
      );
    }
    const now = new Date().toISOString();
    history[idx] = {
      ...target,
      isRecalled: true,
      recalledAt: now,
      text: "Tin nhắn đã được thu hồi",
      imageUrl: null,
      stickerUrl: null,
      links: [],
      taskInfo: null,
      isPinned: false,
    };

    // Sync recall to target employee's botchat if this was a synced task message
    if (target.sharedPairId && target.targetUserId) {
      const targetHistory = await getKvJson<StoredBotMessage[]>(historyKey(target.targetUserId));
      if (targetHistory && Array.isArray(targetHistory)) {
        const updatedTarget = targetHistory.map((m) =>
          m.sharedPairId === target.sharedPairId
            ? {
                ...m,
                isRecalled: true,
                recalledAt: now,
                text: "Tin nhắn đã được thu hồi",
                imageUrl: null,
                stickerUrl: null,
                links: [],
                taskInfo: null,
                isPinned: false,
              }
            : m
        );
        await setKvJson(historyKey(target.targetUserId), updatedTarget);
      }
    }

    await setKvJson(historyKey(user.id), history);
    return NextResponse.json({ messages: visibleHistory(history) });
  }

  return NextResponse.json({ error: "Hành động không hợp lệ" }, { status: 400 });
}
