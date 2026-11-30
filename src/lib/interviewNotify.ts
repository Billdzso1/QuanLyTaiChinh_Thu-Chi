import nodemailer from "nodemailer";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";

export const DEFAULT_INTERVIEW_LOCATION =
  "Tòa nhà More Building, Số 36 Mạc Đĩnh Chi, Phường Tân Định, TP.HCM";
export const COMPANY_CONTACT_PHONE = "098.48.43.052";
export const COMPANY_CONTACT_EMAIL = "contact@ndahome.com";

interface NotifyInterviewParams {
  actorId: string;
  candidateName: string;
  candidateEmail?: string | null;
  candidatePhone?: string | null;
  position: string;
  interviewTime: string;
  interviewMode?: "ONSITE" | "ONLINE";
  interviewLocation?: string | null;
  note?: string | null;
  link: string;
  targetUserId?: string;
}

/**
 * Gửi thông báo nội bộ (chuông thông báo) và email mời phỏng vấn (nếu đã cấu hình SMTP).
 */
export async function notifyInterviewSchedule(params: NotifyInterviewParams) {
  const {
    actorId,
    candidateName,
    candidateEmail,
    candidatePhone,
    position,
    interviewTime,
    interviewMode = "ONSITE",
    interviewLocation,
    note,
    link,
    targetUserId,
  } = params;

  const isOnline = interviewMode === "ONLINE";
  const modeLabel = isOnline ? "Phỏng vấn Online" : "Phỏng vấn Tại Công Ty";
  const location =
    (interviewLocation || "").trim() ||
    (isOnline ? "Sẽ gửi link Google Meet / Zoom trước giờ phỏng vấn" : DEFAULT_INTERVIEW_LOCATION);
  const formattedTime = (() => {
    const d = new Date(interviewTime);
    return Number.isNaN(d.getTime()) ? interviewTime : d.toLocaleString("vi-VN");
  })();

  const admins = await prisma.user.findMany({
    where: { role: "ADMIN", isActive: true },
    select: { id: true },
  });

  const recipientIds = new Set<string>(admins.map((a) => a.id));
  if (targetUserId) recipientIds.add(targetUserId);

  if (recipientIds.size > 0) {
    await prisma.notification.createMany({
      data: Array.from(recipientIds).map((uid) => ({
        userId: uid,
        title: `Lịch hẹn phỏng vấn: ${candidateName}`,
        message: `Ứng viên ${candidateName} (${position}) có lịch phỏng vấn lúc ${formattedTime} tại ${location}.`,
        type: "INFO",
        link,
      })),
    });
  }

  await logAudit({
    userId: actorId,
    action: "SCHEDULE_INTERVIEW",
    entity: "JobApplication",
    details: `Đặt lịch phỏng vấn cho ${candidateName} (${position}) lúc ${formattedTime} tại ${location}`,
  });

  const confirmationText =
    `[NDAHOME TUYỂN DỤNG] Xin chào ${candidateName},\n` +
    `Chúc mừng bạn đã vượt qua vòng lọc hồ sơ và được mời tham gia buổi phỏng vấn vị trí: ${position}.\n` +
    `• Hình thức: ${modeLabel}\n` +
    `• Thời gian: ${formattedTime}\n` +
    `• ${isOnline ? "Link / Kênh tham gia" : "Địa điểm"}: ${location}\n` +
    (note ? `• Lưu ý: ${note}\n` : "") +
    `• Thông tin liên hệ Công ty NDAHOME:\n` +
    `  - Hotline/Zalo HR: ${COMPANY_CONTACT_PHONE}\n` +
    `  - Email: ${COMPANY_CONTACT_EMAIL}\n` +
    `  - Địa chỉ: ${DEFAULT_INTERVIEW_LOCATION}\n` +
    `Vui lòng xác nhận lại giúp Phòng Nhân sự khi nhận được thông báo này nhé!`;

  let emailSent = false;
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  if (smtpUser && smtpPass && candidateEmail) {
    try {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from: `"NDAHOME Tuyển dụng" <${smtpUser}>`,
        to: candidateEmail,
        subject: `[NDAHOME] Thư mời ${modeLabel} — Vị trí ${position}`,
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 580px; margin: auto; border: 1px solid #f59e0b; border-radius: 12px; padding: 24px;">
            <h2 style="color: #111; margin-top: 0;">Thư mời phỏng vấn — Công ty NDAHOME</h2>
            <p>Xin chào <strong>${candidateName}</strong>,</p>
            <p>Chúc mừng bạn đã được chọn vào vòng phỏng vấn cho vị trí <strong>${position}</strong> tại Công ty NDAHOME.</p>
            <div style="background: #fffbeb; border-left: 4px solid #f59e0b; padding: 12px 16px; border-radius: 6px; margin: 16px 0;">
              <div><strong>Hình thức:</strong> ${modeLabel}</div>
              <div><strong>Thời gian:</strong> ${formattedTime}</div>
              <div><strong>${isOnline ? "Link / Kênh tham gia" : "Địa điểm phỏng vấn"}:</strong> ${location}</div>
              ${note ? `<div><strong>Lưu ý:</strong> ${note}</div>` : ""}
            </div>
            <div style="background: #f8fafc; border-radius: 8px; padding: 12px 16px; font-size: 13px; color: #334155;">
              <div><strong>Thông tin liên hệ Công ty NDAHOME:</strong></div>
              <div>• Hotline / Zalo HR: <strong>${COMPANY_CONTACT_PHONE}</strong></div>
              <div>• Email: <strong>${COMPANY_CONTACT_EMAIL}</strong></div>
              <div>• Trụ sở: ${DEFAULT_INTERVIEW_LOCATION}</div>
            </div>
            <p style="font-size: 13px; color: #555; margin-top: 14px;">Vui lòng phản hồi email hoặc liên hệ hotline trên để xác nhận tham gia phỏng vấn.</p>
          </div>
        `,
      });
      emailSent = true;
    } catch (err) {
      console.error("Send interview email error:", err);
    }
  }

  return {
    emailSent,
    targetEmail: candidateEmail || null,
    targetPhone: candidatePhone || null,
    confirmationText,
  };
}
