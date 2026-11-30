import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getKvJson, setKvJson } from "@/lib/dbStore";
import { evaluateCandidateCv, type CvScanResult } from "@/lib/cvScanner";
import { getEffectivePermissions } from "@/lib/permissionsServer";

const CV_SCAN_STORE_KEY = "cv_ai_scans";

async function canAccessApplications(user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>) {
  return user.role === "ADMIN";
}

function norm(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await canAccessApplications(user))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [applications, stored] = await Promise.all([
    prisma.jobApplication.findMany({ orderBy: { createdAt: "desc" } }),
    getKvJson<Record<string, CvScanResult>>(CV_SCAN_STORE_KEY),
  ]);

  const scans: Record<string, CvScanResult> = stored ? { ...stored } : {};
  let changed = false;

  // Tự động quét các hồ sơ mới hoặc cập nhật sang bộ xét 4 nhóm v4
  for (const app of applications) {
    if (!scans[app.id] || scans[app.id].scanVersion !== 8) {
      scans[app.id] = await evaluateCandidateCv(app);
      changed = true;
    }
  }

  if (changed) {
    await setKvJson(CV_SCAN_STORE_KEY, scans).catch(() => undefined);
  }

  return NextResponse.json({ scans });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await canAccessApplications(user))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await request.json();
  const action = String(body.action || "SCAN_ALL");
  const scans = (await getKvJson<Record<string, CvScanResult>>(CV_SCAN_STORE_KEY)) || {};

  if (action === "SCAN_ONE") {
    const applicationId = String(body.applicationId || "");
    const app = await prisma.jobApplication.findUnique({ where: { id: applicationId } });
    if (!app) {
      return NextResponse.json({ error: "Không tìm thấy hồ sơ ứng viên" }, { status: 404 });
    }
    const result = await evaluateCandidateCv(app);
    scans[app.id] = result;
    await setKvJson(CV_SCAN_STORE_KEY, scans);
    return NextResponse.json({ result, scans });
  }

  if (action === "SCAN_ALL") {
    const applications = await prisma.jobApplication.findMany({ orderBy: { createdAt: "desc" } });
    for (const app of applications) {
      scans[app.id] = await evaluateCandidateCv(app);
    }
    await setKvJson(CV_SCAN_STORE_KEY, scans);
    return NextResponse.json({ scans, totalScanned: applications.length });
  }

  if (action === "AI_CHAT") {
    const question = String(body.question || "").trim();
    const applicationId = body.applicationId ? String(body.applicationId) : null;
    if (!question) {
      return NextResponse.json({ error: "Vui lòng nhập câu hỏi cho AI Tuyển dụng" }, { status: 400 });
    }

    const applications = await prisma.jobApplication.findMany({ orderBy: { createdAt: "desc" } });
    let changed = false;
    for (const app of applications) {
      if (!scans[app.id] || scans[app.id].scanVersion !== 8) {
        scans[app.id] = await evaluateCandidateCv(app);
        changed = true;
      }
    }
    if (changed) {
      await setKvJson(CV_SCAN_STORE_KEY, scans);
    }

    const q = norm(question);
    const isListQuery =
      q.includes("ung vien nao") ||
      q.includes("nhung ai") ||
      q.includes("loc ") ||
      q.includes("tong hop") ||
      q.includes("danh sach") ||
      q.includes("tat ca");

    // Nếu câu hỏi nhắc tên/mã ứng viên cụ thể, hoặc đang xem ứng viên nhưng không phải câu hỏi lọc toàn danh sách
    const namedApp = applications.find((a) => q.includes(norm(a.fullName)) || q.includes(norm(a.code)));
    const selectedApp =
      namedApp || (!isListQuery && applicationId ? applications.find((a) => a.id === applicationId) : undefined);

    if (selectedApp) {
      const s = scans[selectedApp.id];
      const cats = (s.categories || [])
        .map((c) => `• **${c.label}:** ${c.score}/${c.maxScore}đ`)
        .join("\n");
      const ded = s.deductions || [...s.missingPersonalInfo, ...s.sloppyWarnings];
      const lines = [
        `🤖 **Đánh giá Talent Acquisition — ${selectedApp.fullName}** (${selectedApp.code} • ${selectedApp.position}):`,
        `• **Tổng điểm:** **${s.score}/100đ** — **${s.verdictLabel}**`,
        `• **Đề xuất:** ${s.recommendAction}`,
      ];
      if (cats) lines.push(`\n📊 **Chi tiết 4 nhóm tiêu chí:**\n${cats}`);
      const imps = s.improvementItems || [];
      if (imps.length > 0) {
        const impTxt = imps
          .map((it) => `• **${it.missing}** (${it.pointsImpact || "lưu ý"})\n  → *Nâng cấp:* ${it.howToUpgrade}`)
          .join("\n");
        lines.push(`\n⚠️ **Thiếu sót / Điểm trừ & Cách nâng cấp:**\n${impTxt}`);
      } else if (ded.length > 0) {
        lines.push(`\n⚠️ **Điểm trừ / Cờ đỏ (-):**\n• ${ded.join("\n• ")}`);
      } else {
        lines.push(`\n✅ **Điểm trừ / Cờ đỏ:** Không phát hiện thiếu sót hay cờ đỏ.`);
      }
      if (s.verdict !== "NOT_POTENTIAL") {
        lines.push(
          `\n💡 **Gợi ý câu hỏi phỏng vấn thử:**\n` +
            `1. Em hãy chia sẻ kết quả/sản phẩm thực tế rõ nhất liên quan đến vị trí **${selectedApp.position}**?\n` +
            `2. Nếu thử việc tuần đầu tại NDAHOME, em dự định ưu tiên làm gì trước?`
        );
      }
      return NextResponse.json({ answer: lines.join("\n"), scans });
    }

    // Thống kê tổng quan / lọc danh sách ứng viên
    const highList = applications.filter((a) => scans[a.id]?.verdict === "HIGH_POTENTIAL");
    const potList = applications.filter((a) => scans[a.id]?.verdict === "POTENTIAL");
    const badList = applications.filter((a) => scans[a.id]?.verdict === "NOT_POTENTIAL");

    if (q.includes("au ta") || q.includes("thieu") || q.includes("khong trien vong") || q.includes("loai")) {
      if (badList.length === 0) {
        return NextResponse.json({
          answer: "✅ Hiện tại không có hồ sơ nào bị đánh giá **Không triển vọng**.",
          scans,
        });
      }
      const details = badList
        .slice(0, 8)
        .map((a) => {
          const s = scans[a.id];
          const reason = [...s.missingPersonalInfo, ...s.sloppyWarnings].join(", ");
          return `• **${a.fullName}** (${a.position}) — ${s.score}/100đ: ${reason || "Hồ sơ yếu"}`;
        })
        .join("\n");
      return NextResponse.json({
        answer: `⚠️ **Các hồ sơ bị đánh giá Không triển vọng (${badList.length}):**\n${details}`,
        scans,
      });
    }

    if (
      q.includes("trien vong") ||
      q.includes("tiem nang") ||
      q.includes("phong van") ||
      q.includes("tot nhat") ||
      q.includes("chon")
    ) {
      const candidates = [...highList, ...potList]
        .filter((a) => a.status !== "REJECTED" && a.status !== "ONBOARDED")
        .sort((a, b) => (scans[b.id]?.score || 0) - (scans[a.id]?.score || 0));
      if (candidates.length === 0) {
        return NextResponse.json({
          answer:
            "⚠️ Hiện chưa có hồ sơ nào đạt ngưỡng **Triển vọng / Có tiềm năng** để mời phỏng vấn thử. Bạn có thể yêu cầu ứng viên bổ sung đầy đủ thông tin & CV chuẩn hơn.",
          scans,
        });
      }
      const listTxt = candidates
        .slice(0, 8)
        .map((a) => {
          const s = scans[a.id];
          return `• **${a.fullName}** (${a.position}, ${a.applicantType === "INTERN" ? "Thực tập sinh" : "Chính thức"}) — **${s.score}/100đ** (${s.verdictLabel})`;
        })
        .join("\n");
      return NextResponse.json({
        answer: `🌟 **Ứng viên đề xuất mời phỏng vấn thử (${candidates.length}):**\n${listTxt}`,
        scans,
      });
    }

    return NextResponse.json({
      answer:
        `📊 **Báo cáo quét CV tự động toàn hệ thống (${applications.length} hồ sơ):**\n` +
        `• 🌟 Triển vọng cao (nên PV thử): **${highList.length}**\n` +
        `• 👍 Có tiềm năng: **${potList.length}**\n` +
        `• ❌ Không triển vọng (thiếu thông tin / viết ẩu tả): **${badList.length}**\n\n` +
        `Bạn có thể hỏi: *"Ứng viên nào triển vọng để phỏng vấn thử?"*, *"Lọc CV thiếu thông tin hoặc viết ẩu tả"*, hoặc bấm vào từng ứng viên để AI phân tích chi tiết!`,
      scans,
    });
  }

  return NextResponse.json({ error: "Hành động không hợp lệ" }, { status: 400 });
}
