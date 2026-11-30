"use client";

import React, { useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { formatVND, formatDate } from "@/lib/finance";
import { exportToExcel } from "@/lib/export";
import type { CvScanResult, CvVerdict } from "@/lib/cvScanner";
import {
  Briefcase,
  Plus,
  Upload,
  FileText,
  Pencil,
  Trash2,
  X,
  UserPlus,
  Search,
  Download,
  Bot,
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Send,
  RefreshCw,
  CalendarClock,
  Copy,
  MapPin,
  Phone,
  Mail,
} from "lucide-react";

interface JobApp {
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
  createdAt: string;
}

interface AiChatMessage {
  id: string;
  role: "user" | "bot";
  text: string;
}

const APP_STATUS_LABELS: Record<string, string> = {
  NEW: "Mới nộp",
  INTERVIEWING: "Đang phỏng vấn",
  PASSED: "Đạt phỏng vấn",
  REJECTED: "Không đậu phỏng vấn",
  ONBOARDED: "Đã nhận việc",
};

const VERDICT_BADGE: Record<CvVerdict, { label: string; cls: string }> = {
  HIGH_POTENTIAL: {
    label: "Triển vọng cao",
    cls: "bg-emerald-50 text-emerald-700 border-emerald-300",
  },
  POTENTIAL: {
    label: "Có tiềm năng",
    cls: "bg-sky-50 text-sky-700 border-sky-300",
  },
  NOT_POTENTIAL: {
    label: "Không triển vọng",
    cls: "bg-rose-50 text-rose-700 border-rose-300",
  },
};

export default function ApplicationsPage() {
  const [applications, setApplications] = useState<JobApp[]>([]);
  const [scans, setScans] = useState<Record<string, CvScanResult>>({});
  const [typeFilter, setTypeFilter] = useState<"ALL" | "FULL_TIME" | "INTERN">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "INTERVIEWING" | "PASSED" | "REJECTED">("ALL");
  const [verdictFilter, setVerdictFilter] = useState<"ALL" | CvVerdict>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [msg, setMsg] = useState("");
  const [selectedApp, setSelectedApp] = useState<JobApp | null>(null);

  // Modal thêm/sửa hồ sơ
  const [showAppModal, setShowAppModal] = useState(false);
  const [editingAppId, setEditingAppId] = useState<string | null>(null);
  const [uploadingCv, setUploadingCv] = useState(false);
  const [savingApp, setSavingApp] = useState(false);
  const [appForm, setAppForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    position: "Nhân viên Sales",
    departmentCode: "SALES",
    applicantType: "FULL_TIME",
    university: "",
    expectedSalary: "6000000",
    cvUrl: "",
    interviewDate: "",
    status: "NEW",
    note: "",
  });

  // AI Scanner & Chat AI Tuyển dụng (chỉ mở khi bấm)
  const [showAiPanel, setShowAiPanel] = useState(false);
  const [breakdownApp, setBreakdownApp] = useState<JobApp | null>(null);
  const [breakdownCategory, setBreakdownCategory] = useState<
    "ALL" | "PERSONAL_JD" | "RESULTS_IMPACT" | "MINDSET_POTENTIAL" | "RED_FLAGS_TRUST"
  >("ALL");

  // Hẹn phỏng vấn / Không phỏng vấn
  const [scheduleApp, setScheduleApp] = useState<JobApp | null>(null);
  const [scheduleForm, setScheduleForm] = useState({
    interviewTime: "",
    interviewMode: "ONSITE" as "ONSITE" | "ONLINE",
    interviewLocation: "Tòa nhà More Building, Số 36 Mạc Đĩnh Chi, Phường Tân Định, TP.HCM",
    targetEmail: "",
    targetPhone: "",
    interviewNote: "",
  });
  const [scheduling, setScheduling] = useState(false);
  const [scheduleResult, setScheduleResult] = useState<{
    emailSent: boolean;
    confirmationText: string;
  } | null>(null);
  const [scanningAll, setScanningAll] = useState(false);
  const [scanningId, setScanningId] = useState<string | null>(null);
  const [aiTargetApp, setAiTargetApp] = useState<JobApp | null>(null);
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const aiChatBodyRef = useRef<HTMLDivElement | null>(null);
  const [aiMessages, setAiMessages] = useState<AiChatMessage[]>([
    {
      id: "welcome-cv-ai",
      role: "bot",
      text: "Xin chào Admin/HR! Mình là **AI Quét & Đánh giá CV**. Khi có ứng viên nộp CV, mình tự động kiểm tra thông tin cá nhân cơ bản và phân loại mức độ triển vọng để mời phỏng vấn thử. Hãy bấm vào từng ứng viên hoặc đặt câu hỏi cho mình nhé!",
    },
  ]);

  async function load() {
    const [recRes, scanRes] = await Promise.all([
      fetch("/api/recruitment"),
      fetch("/api/applications/scan"),
    ]);
    if (recRes.ok) {
      const d = await recRes.json();
      setApplications(d.applications || []);
    }
    if (scanRes.ok) {
      const sd = await scanRes.json();
      setScans(sd.scans || {});
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (showAiPanel && aiChatBodyRef.current) {
      aiChatBodyRef.current.scrollTop = aiChatBodyRef.current.scrollHeight;
    }
  }, [aiMessages.length, aiLoading, showAiPanel]);

  async function handleScanAll() {
    setScanningAll(true);
    try {
      const res = await fetch("/api/applications/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SCAN_ALL" }),
      });
      const d = await res.json();
      if (res.ok) {
        setScans(d.scans || {});
        setMsg(`Đã quét tự động xong ${d.totalScanned || 0} hồ sơ CV!`);
      }
    } finally {
      setScanningAll(false);
    }
  }

  async function handleScanOne(app: JobApp) {
    setScanningId(app.id);
    setAiTargetApp(app);
    setShowAiPanel(true);
    try {
      const res = await fetch("/api/applications/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SCAN_ONE", applicationId: app.id }),
      });
      const d = await res.json();
      if (res.ok && d.scans) {
        setScans(d.scans);
      }
    } finally {
      setScanningId(null);
    }
  }

  async function askCvAi(questionText: string, appOverride?: JobApp | null) {
    const q = questionText.trim();
    if (!q || aiLoading) return;
    const target = appOverride !== undefined ? appOverride : aiTargetApp;

    setAiMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text: q }]);
    setAiInput("");
    setAiLoading(true);
    setShowAiPanel(true);
    try {
      const res = await fetch("/api/applications/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "AI_CHAT",
          question: q,
          applicationId: target?.id || null,
        }),
      });
      const d = await res.json();
      if (d.scans) setScans(d.scans);
      setAiMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: "bot",
          text: res.ok ? d.answer : d.error || "Không thể phân tích lúc này.",
        },
      ]);
    } catch {
      setAiMessages((prev) => [
        ...prev,
        { id: `b-${Date.now()}`, role: "bot", text: "Lỗi kết nối AI đánh giá CV." },
      ]);
    } finally {
      setAiLoading(false);
    }
  }

  async function handleCvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCv(true);
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    setUploadingCv(false);
    if (res.ok) {
      const d = await res.json();
      setAppForm((prev) => ({ ...prev, cvUrl: d.url }));
    }
  }

  async function handleSaveApp(e: React.FormEvent) {
    e.preventDefault();
    if (savingApp) return;
    setSavingApp(true);
    setMsg("");
    try {
      const res = await fetch("/api/recruitment", {
        method: editingAppId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingAppId ? { id: editingAppId, ...appForm } : appForm),
      });
      const d = await res.json();
      if (!res.ok) {
        setMsg(d.error || "Có lỗi xảy ra");
        return;
      }
      setShowAppModal(false);
      setEditingAppId(null);
      setMsg(
        editingAppId
          ? "Đã cập nhật & tự động quét lại CV bằng AI!"
          : "Đã thêm hồ sơ & AI đã tự động quét đánh giá CV!"
      );
      await load();
    } finally {
      setSavingApp(false);
    }
  }

  async function handleDeleteApp(id: string) {
    if (!confirm("Xóa hồ sơ xin việc này?")) return;
    const res = await fetch(`/api/recruitment?id=${id}`, { method: "DELETE" });
    if (res.ok) {
      if (aiTargetApp?.id === id) setAiTargetApp(null);
      load();
    }
  }

  async function handleUpdateAppStatus(id: string, status: string) {
    await fetch("/api/recruitment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    load();
  }

  async function handleNoInterview(app: JobApp) {
    if (!confirm(`Đánh dấu "${app.fullName}" là Không phỏng vấn (Không đậu phỏng vấn)?`)) return;
    const res = await fetch("/api/recruitment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "NO_INTERVIEW", id: app.id }),
    });
    if (res.ok) {
      setMsg(`Đã chuyển "${app.fullName}" sang trạng thái Không đậu phỏng vấn.`);
      load();
    }
  }

  function openScheduleModal(app: JobApp) {
    const scan = scans[app.id];
    const defaultDt = app.interviewDate
      ? app.interviewDate.includes("T")
        ? app.interviewDate.slice(0, 16)
        : `${app.interviewDate}T09:00`
      : "";
    setScheduleApp(app);
    setScheduleResult(null);
    setScheduleForm({
      interviewTime: defaultDt,
      interviewMode: "ONSITE",
      interviewLocation: "Tòa nhà More Building, Số 36 Mạc Đĩnh Chi, Phường Tân Định, TP.HCM",
      targetEmail: scan?.cvEmail || app.email || "",
      targetPhone: scan?.cvPhone || app.phone || "",
      interviewNote: "",
    });
  }

  async function handleScheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!scheduleApp || !scheduleForm.interviewTime || scheduling) return;
    setScheduling(true);
    try {
      const res = await fetch("/api/recruitment", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "SCHEDULE_INTERVIEW",
          id: scheduleApp.id,
          ...scheduleForm,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setMsg(d.error || "Không thể đặt lịch phỏng vấn");
        return;
      }
      setScheduleResult({
        emailSent: Boolean(d.emailSent),
        confirmationText: d.confirmationText || "",
      });
      setMsg(
        d.emailSent
          ? `Đã hẹn phỏng vấn & gửi Email xác nhận cho ${scheduleApp.fullName} (${scheduleForm.targetEmail})!`
          : `Đã lưu lịch hẹn phỏng vấn cho ${scheduleApp.fullName}! Bạn có thể copy nội dung xác nhận gửi qua Zalo/SĐT.`
      );
      await load();
    } finally {
      setScheduling(false);
    }
  }

  async function handleOnboard(app: JobApp) {
    if (!confirm(`Nhận "${app.fullName}" vào làm chính thức và tạo tài khoản nhân sự?`)) return;
    setMsg("");
    const res = await fetch("/api/recruitment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "ONBOARD", id: app.id }),
    });
    const d = await res.json();
    if (!res.ok) {
      setMsg(d.error || "Không thể nhận việc");
      return;
    }
    setMsg(`Đã nhận ${app.fullName} vào làm! Mã NV: ${d.employeeCode}, mật khẩu mặc định: 123456`);
    load();
  }

  function openNewAppModal() {
    setEditingAppId(null);
    setAppForm({
      fullName: "",
      phone: "",
      email: "",
      position: "Nhân viên Sales",
      departmentCode: "SALES",
      applicantType: "FULL_TIME",
      university: "",
      expectedSalary: "6000000",
      cvUrl: "",
      interviewDate: "",
      status: "NEW",
      note: "",
    });
    setShowAppModal(true);
  }

  function openEditAppModal(a: JobApp) {
    setEditingAppId(a.id);
    setAppForm({
      fullName: a.fullName,
      phone: a.phone,
      email: a.email || "",
      position: a.position,
      departmentCode: a.departmentCode,
      applicantType: a.applicantType,
      university: a.university || "",
      expectedSalary: String(a.expectedSalary),
      cvUrl: a.cvUrl || "",
      interviewDate: a.interviewDate || "",
      status: a.status,
      note: a.note || "",
    });
    setShowAppModal(true);
  }

  const filteredApps = applications.filter((a) => {
    if (typeFilter !== "ALL" && a.applicantType !== typeFilter) return false;
    if (statusFilter === "INTERVIEWING" && !["NEW", "INTERVIEWING"].includes(a.status)) return false;
    if (statusFilter === "PASSED" && !["PASSED", "ONBOARDED"].includes(a.status)) return false;
    if (statusFilter === "REJECTED" && a.status !== "REJECTED") return false;
    if (verdictFilter !== "ALL" && scans[a.id]?.verdict !== verdictFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hit =
        a.fullName.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q) ||
        (a.email || "").toLowerCase().includes(q) ||
        (a.university || "").toLowerCase().includes(q) ||
        a.position.toLowerCase().includes(q);
      if (!hit) return false;
    }
    return true;
  });

  const interviewApps = applications.filter((a) => a.interviewDate);
  const potentialCount = applications.filter((a) =>
    ["HIGH_POTENTIAL", "POTENTIAL"].includes(scans[a.id]?.verdict || "")
  ).length;
  const notPotentialCount = applications.filter(
    (a) => scans[a.id]?.verdict === "NOT_POTENTIAL"
  ).length;

  function renderFormattedAiText(text: string) {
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

  const targetScan = aiTargetApp ? scans[aiTargetApp.id] : null;

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-neutral-900">
              Quản lý Hồ sơ Ứng tuyển &amp; Quét CV AI
            </h1>
            <p className="text-sm text-neutral-500">
              Theo dõi CV nhân viên chính thức &amp; thực tập sinh — AI tự động quét thông tin, phát hiện hồ sơ ẩu tả và đề xuất phỏng vấn thử
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleScanAll}
              disabled={scanningAll}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white text-sm font-semibold shadow-sm cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-4 h-4" />
              {scanningAll ? "Đang quét CV..." : "Quét tất cả CV AI"}
            </button>
            <button
              onClick={() => setShowAiPanel((v) => !v)}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-sm font-semibold cursor-pointer ${
                showAiPanel
                  ? "bg-indigo-50 border-indigo-300 text-indigo-700"
                  : "bg-white border-neutral-200 text-neutral-700 hover:bg-neutral-50"
              }`}
            >
              <Bot className="w-4 h-4" />
              {showAiPanel ? "Ẩn Chat AI CV" : "Mở Chat AI CV"}
            </button>
            <button
              onClick={() =>
                exportToExcel(
                  filteredApps.map((a) => ({
                    "Mã UV": a.code,
                    "Họ tên": a.fullName,
                    "SĐT": a.phone,
                    "Email": a.email || "",
                    "Loại hình": a.applicantType === "INTERN" ? "Thực tập sinh" : "Nhân viên chính thức",
                    "Vị trí": a.position,
                    "Trường học": a.university || "",
                    "Lương mong muốn": a.expectedSalary,
                    "Điểm AI": scans[a.id]?.score ?? "",
                    "Đánh giá AI": scans[a.id]?.verdictLabel ?? "",
                    "Trạng thái": APP_STATUS_LABELS[a.status] || a.status,
                  })),
                  "Ho_so_ung_tuyen",
                  "UngVien"
                )
              }
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white hover:bg-neutral-50 text-neutral-700 border border-neutral-200 text-sm font-medium cursor-pointer"
            >
              <Download className="w-4 h-4" /> Xuất Excel
            </button>
            <button
              onClick={openNewAppModal}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Thêm hồ sơ xin việc
            </button>
          </div>
        </div>

        {msg && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-800 text-sm flex items-center justify-between">
            <span>{msg}</span>
            <button onClick={() => setMsg("")} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => {
              setStatusFilter("ALL");
              setVerdictFilter("ALL");
              setTypeFilter("ALL");
            }}
            className="text-left bg-white p-4 rounded-2xl border border-amber-200 hover:shadow-md transition cursor-pointer"
          >
            <div className="text-xs text-neutral-500">Tổng hồ sơ xin việc</div>
            <div className="text-2xl font-bold text-neutral-900 mt-1">{applications.length} hồ sơ</div>
            <div className="text-[11px] text-amber-700 mt-1">Bấm để xem tất cả →</div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter("INTERVIEWING")}
            className="text-left bg-white p-4 rounded-2xl border border-blue-200 hover:shadow-md transition cursor-pointer"
          >
            <div className="text-xs text-neutral-500">Mới nộp / Đang phỏng vấn</div>
            <div className="text-2xl font-bold text-blue-600 mt-1">
              {applications.filter((a) => ["NEW", "INTERVIEWING"].includes(a.status)).length} ứng viên
            </div>
            <div className="text-[11px] text-blue-600 mt-1">Bấm để lọc ứng viên PV →</div>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter("PASSED")}
            className="text-left bg-white p-4 rounded-2xl border border-emerald-200 hover:shadow-md transition cursor-pointer"
          >
            <div className="text-xs text-neutral-500">Đạt / Không đậu phỏng vấn</div>
            <div className="text-2xl font-bold text-emerald-600 mt-1">
              {applications.filter((a) => ["PASSED", "ONBOARDED"].includes(a.status)).length} Đạt /{" "}
              {applications.filter((a) => a.status === "REJECTED").length} Không đậu PV
            </div>
            <div className="text-[11px] text-emerald-600 mt-1">Bấm để lọc Đạt →</div>
          </button>

          <button
            type="button"
            onClick={() =>
              setVerdictFilter((v) => (v === "HIGH_POTENTIAL" ? "NOT_POTENTIAL" : "HIGH_POTENTIAL"))
            }
            className="text-left bg-white p-4 rounded-2xl border border-violet-200 hover:shadow-md transition cursor-pointer"
          >
            <div className="text-xs text-neutral-500 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-violet-600" /> Kết quả Quét CV AI
            </div>
            <div className="text-lg font-bold text-violet-700 mt-1">
              {potentialCount} Triển vọng / {notPotentialCount} Loại
            </div>
            <div className="text-[11px] text-violet-600 mt-1">Bấm để lọc theo AI →</div>
          </button>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-200">
              <Briefcase className="w-3.5 h-3.5" /> Hồ sơ ứng tuyển ({filteredApps.length})
            </span>
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-neutral-200">
              {(["ALL", "HIGH_POTENTIAL", "POTENTIAL", "NOT_POTENTIAL"] as const).map((vf) => (
                <button
                  key={vf}
                  onClick={() => setVerdictFilter(vf)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    verdictFilter === vf
                      ? "bg-violet-600 text-white"
                      : "text-neutral-600 hover:bg-neutral-100"
                  }`}
                >
                  {vf === "ALL"
                    ? "Tất cả AI"
                    : vf === "HIGH_POTENTIAL"
                    ? "Triển vọng cao"
                    : vf === "POTENTIAL"
                    ? "Có tiềm năng"
                    : "Không triển vọng"}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên, SĐT, trường..."
                className="pl-9 pr-3 py-1.5 rounded-xl border border-neutral-200 bg-white text-sm w-48 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-neutral-200">
              {(["ALL", "FULL_TIME", "INTERN"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setTypeFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                    typeFilter === f
                      ? "bg-amber-500 text-white"
                      : "text-neutral-600 hover:bg-neutral-100"
                  }`}
                >
                  {f === "ALL" ? "Tất cả" : f === "FULL_TIME" ? "Chính thức" : "Thực tập sinh"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Main Grid: Applications List + AI CV Chat Panel */}
        <div className={`grid grid-cols-1 ${showAiPanel ? "xl:grid-cols-12" : ""} gap-5 items-start`}>
          <div className={`${showAiPanel ? "xl:col-span-8" : ""} space-y-4`}>
            {/* Lịch hẹn phỏng vấn */}
            {interviewApps.length > 0 && (
              <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <div className="text-sm font-bold text-amber-900">
                    📅 Lịch hẹn phỏng vấn ứng viên ({interviewApps.length})
                  </div>
                  <span className="text-xs text-amber-700">Bấm vào thẻ để xem chi tiết hồ sơ</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {interviewApps.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedApp(a)}
                      className="text-left bg-white border border-amber-200 rounded-xl p-3 hover:border-amber-400 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-neutral-900">{a.fullName}</span>
                        <span className="text-[11px] font-mono text-amber-700">{a.code}</span>
                      </div>
                      <div className="text-xs text-neutral-600 mt-0.5">
                        {a.position} • {a.departmentCode}
                      </div>
                      <div className="text-xs font-medium text-blue-700 mt-1">
                        🕒 Hẹn PV: {formatDate(a.interviewDate!)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Status filter pills */}
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: "ALL" as const, label: `Tất cả trạng thái (${applications.length})` },
                {
                  key: "INTERVIEWING" as const,
                  label: `Mới nộp / Đang PV (${applications.filter((a) => ["NEW", "INTERVIEWING"].includes(a.status)).length})`,
                },
                {
                  key: "PASSED" as const,
                  label: `Đạt / Nhận việc (${applications.filter((a) => ["PASSED", "ONBOARDED"].includes(a.status)).length})`,
                },
                {
                  key: "REJECTED" as const,
                  label: `Không đậu phỏng vấn (${applications.filter((a) => a.status === "REJECTED").length})`,
                },
              ].map((st) => (
                <button
                  key={st.key}
                  onClick={() => setStatusFilter(st.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer ${
                    statusFilter === st.key
                      ? "bg-indigo-600 text-white border-indigo-600"
                      : "bg-white text-neutral-600 border-neutral-200 hover:bg-neutral-50"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Applications Table */}
            <div className="bg-white rounded-2xl border border-neutral-200 overflow-hidden shadow-2xs">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-neutral-50 border-b border-neutral-200 text-xs uppercase text-neutral-500">
                    <tr>
                      <th className="px-4 py-3 text-left">Mã / Ứng viên</th>
                      <th className="px-4 py-3 text-left">Vị trí / Loại hình</th>
                      <th className="px-4 py-3 text-left">Đánh giá AI (Quét CV)</th>
                      <th className="px-4 py-3 text-left">Ngày PV / CV</th>
                      <th className="px-4 py-3 text-left">Trạng thái</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100">
                    {filteredApps.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-neutral-400">
                          Chưa có hồ sơ ứng tuyển phù hợp bộ lọc.
                        </td>
                      </tr>
                    ) : (
                      filteredApps.map((a) => {
                        const scan = scans[a.id];
                        const badge = scan ? VERDICT_BADGE[scan.verdict] : null;

                        return (
                          <tr
                            key={a.id}
                            className={`hover:bg-neutral-50/80 ${
                              aiTargetApp?.id === a.id ? "bg-indigo-50/40" : ""
                            }`}
                          >
                            <td className="px-4 py-3">
                              <div className="text-[11px] font-mono text-amber-700">{a.code}</div>
                              <div className="font-semibold text-neutral-900">{a.fullName}</div>
                              <div className="text-xs text-neutral-500">
                                {a.phone} • {a.email || "Chưa có email"}
                              </div>
                              <div className="text-[11px] text-neutral-500 mt-0.5">
                                Mong muốn: {formatVND(a.expectedSalary)}
                              </div>
                            </td>

                            <td className="px-4 py-3">
                              <div className="font-medium text-neutral-900">{a.position}</div>
                              <div className="text-xs text-neutral-500 mt-0.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                    a.applicantType === "INTERN"
                                      ? "bg-blue-50 text-blue-700"
                                      : "bg-emerald-50 text-emerald-700"
                                  }`}
                                >
                                  {a.applicantType === "INTERN" ? "Thực tập sinh" : "Chính thức"}
                                </span>{" "}
                                • {a.departmentCode}
                              </div>
                              {a.university && (
                                <div className="text-[11px] text-amber-700 mt-0.5">
                                  🎓 {a.university}
                                </div>
                              )}
                            </td>

                            <td className="px-4 py-3 max-w-[230px]">
                              {scan && badge ? (
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}
                                    >
                                      {scan.verdict === "HIGH_POTENTIAL" && (
                                        <CheckCircle2 className="w-3 h-3" />
                                      )}
                                      {scan.verdict === "POTENTIAL" && (
                                        <Sparkles className="w-3 h-3" />
                                      )}
                                      {scan.verdict === "NOT_POTENTIAL" && (
                                        <XCircle className="w-3 h-3" />
                                      )}
                                      {badge.label} ({scan.score}đ)
                                    </span>
                                  </div>
                                  <div
                                    className={`text-[11px] line-clamp-2 ${
                                      scan.verdict === "NOT_POTENTIAL"
                                        ? "text-rose-600"
                                        : "text-emerald-700"
                                    }`}
                                  >
                                    {scan.verdict === "NOT_POTENTIAL"
                                      ? "Chưa đạt tiêu chí — bấm Yếu tố (+/-) xem chi tiết"
                                      : scan.recommendAction}
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap pt-0.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setBreakdownCategory("ALL");
                                        setBreakdownApp(a);
                                      }}
                                      className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                    >
                                      Yếu tố (+/-)
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleScanOne(a)}
                                      disabled={scanningId === a.id}
                                      className="text-[11px] text-indigo-600 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <RefreshCw
                                        className={`w-3 h-3 ${
                                          scanningId === a.id ? "animate-spin" : ""
                                        }`}
                                      />{" "}
                                      Quét lại
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setAiTargetApp(a);
                                        setShowAiPanel(true);
                                        askCvAi(
                                          `Đánh giá chi tiết hồ sơ của ${a.fullName} xem có nên mời phỏng vấn thử không?`,
                                          a
                                        );
                                      }}
                                      className="text-[11px] text-violet-700 font-semibold hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <Bot className="w-3 h-3" /> Hỏi AI
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleScanOne(a)}
                                  className="px-2.5 py-1 rounded-lg bg-violet-50 text-violet-700 border border-violet-200 text-xs font-medium cursor-pointer"
                                >
                                  Quét CV AI
                                </button>
                              )}
                            </td>

                            <td className="px-4 py-3 text-xs">
                              {a.interviewDate ? (
                                <div className="text-neutral-700 font-medium">
                                  {formatDate(a.interviewDate)}
                                </div>
                              ) : (
                                <div className="text-neutral-400">Chưa hẹn PV</div>
                              )}
                              {a.cvUrl ? (
                                <a
                                  href={a.cvUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-amber-700 hover:underline mt-0.5"
                                >
                                  <FileText className="w-3 h-3" /> Xem CV
                                </a>
                              ) : (
                                <div className="text-[11px] text-rose-500 mt-0.5">Chưa có file CV</div>
                              )}
                            </td>

                            <td className="px-4 py-3">
                              <select
                                value={a.status}
                                onChange={(e) => handleUpdateAppStatus(a.id, e.target.value)}
                                className="border border-neutral-200 rounded-lg px-2 py-1 text-xs bg-white"
                              >
                                {Object.entries(APP_STATUS_LABELS).map(([k, v]) => (
                                  <option key={k} value={k}>
                                    {v}
                                  </option>
                                ))}
                              </select>
                            </td>

                            <td className="px-4 py-3 text-right">
                              <div className="inline-flex items-center gap-1 flex-wrap justify-end">
                                {scan && scan.verdict === "NOT_POTENTIAL" ? (
                                  a.status !== "REJECTED" && (
                                    <button
                                      type="button"
                                      onClick={() => handleNoInterview(a)}
                                      className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                      title="Điểm thấp / Không triển vọng — Không phỏng vấn"
                                    >
                                      <XCircle className="w-3 h-3" /> Không phỏng vấn
                                    </button>
                                  )
                                ) : (
                                  a.status !== "ONBOARDED" && (
                                    <button
                                      type="button"
                                      onClick={() => openScheduleModal(a)}
                                      className="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                      title="Hẹn phỏng vấn & gửi thông báo xác nhận"
                                    >
                                      <CalendarClock className="w-3 h-3" /> Hẹn phỏng vấn
                                    </button>
                                  )
                                )}
                                {a.status !== "ONBOARDED" && (
                                  <button
                                    onClick={() => handleOnboard(a)}
                                    className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <UserPlus className="w-3 h-3" /> Nhận làm
                                  </button>
                                )}
                                <button
                                  onClick={() => openEditAppModal(a)}
                                  className="px-2 py-1 rounded-lg border border-neutral-200 hover:bg-neutral-100 text-xs inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Pencil className="w-3 h-3" /> Sửa
                                </button>
                                <button
                                  onClick={() => handleDeleteApp(a.id)}
                                  className="px-2 py-1 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" /> Xóa
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* AI CV Scanner & Chat Panel */}
          {showAiPanel && (
            <div className="xl:col-span-4 bg-white rounded-2xl border border-indigo-200 shadow-lg overflow-hidden flex flex-col h-[650px] sticky top-20">
              <div className="px-4 py-3 bg-gradient-to-r from-violet-600 via-indigo-600 to-blue-600 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                    <Bot className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold">Chat AI Quét &amp; Lọc CV</div>
                    <div className="text-[10px] text-indigo-100">
                      {aiTargetApp
                        ? `Đang xem: ${aiTargetApp.fullName}`
                        : "Phân tích toàn bộ ứng viên"}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {aiTargetApp && (
                    <button
                      type="button"
                      onClick={() => setAiTargetApp(null)}
                      className="text-[10px] px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
                    >
                      Xem chung
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowAiPanel(false)}
                    className="w-7 h-7 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                    title="Đóng Chat AI"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Selected Candidate Scan Card */}
              {aiTargetApp && targetScan && (
                <div className="p-3 bg-slate-50 border-b border-slate-200 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{aiTargetApp.fullName}</div>
                      <div className="text-[11px] text-slate-500">
                        {aiTargetApp.position} • {aiTargetApp.code}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                        VERDICT_BADGE[targetScan.verdict].cls
                      }`}
                    >
                      {targetScan.verdictLabel} ({targetScan.score}đ)
                    </span>
                  </div>

                  {targetScan.missingPersonalInfo.length > 0 && (
                    <div className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] space-y-0.5">
                      <div className="font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> Thiếu thông tin cá nhân:
                      </div>
                      {targetScan.missingPersonalInfo.map((m, i) => (
                        <div key={i}>• {m}</div>
                      ))}
                    </div>
                  )}

                  {targetScan.sloppyWarnings.length > 0 && (
                    <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] space-y-0.5">
                      <div className="font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> Dấu hiệu viết ẩu tả / sơ sài:
                      </div>
                      {targetScan.sloppyWarnings.map((w, i) => (
                        <div key={i}>• {w}</div>
                      ))}
                    </div>
                  )}

                  {targetScan.strengths.length > 0 && (
                    <div className="text-[11px] text-emerald-700 space-y-0.5">
                      <div className="font-bold">Điểm cộng hồ sơ:</div>
                      {targetScan.strengths.map((s, i) => (
                        <div key={i}>✓ {s}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Chat Messages */}
              <div
                ref={aiChatBodyRef}
                className="flex-1 p-3 overflow-y-auto space-y-2.5 bg-gradient-to-b from-slate-50 to-indigo-50/30"
              >
                {aiMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[92%] px-3 py-2 rounded-2xl text-xs shadow-2xs ${
                        m.role === "user"
                          ? "bg-indigo-600 text-white rounded-br-sm"
                          : "bg-white text-slate-800 border border-slate-200 rounded-bl-sm"
                      }`}
                    >
                      {renderFormattedAiText(m.text)}
                    </div>
                  </div>
                ))}
                {aiLoading && (
                  <div className="text-[11px] text-slate-400 italic">AI đang phân tích CV...</div>
                )}
              </div>

              {/* Quick Prompts */}
              <div className="px-2.5 py-1.5 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto">
                {[
                  "Ứng viên nào triển vọng phỏng vấn thử?",
                  "Lọc CV viết ẩu tả hoặc thiếu thông tin",
                  "Tổng hợp kết quả quét CV",
                ].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => askCvAi(q, null)}
                    className="shrink-0 px-2.5 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-medium border border-indigo-200 cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  askCvAi(aiInput);
                }}
                className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-1.5"
              >
                <input
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder="Hỏi AI về CV ứng viên..."
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={aiLoading || !aiInput.trim()}
                  className="w-9 h-9 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white flex items-center justify-center disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Modal Thêm / Sửa hồ sơ xin việc */}
        {showAppModal && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 my-8">
              <h3 className="text-lg font-bold text-neutral-900">
                {editingAppId ? "Cập nhật hồ sơ xin việc" : "Thêm hồ sơ xin việc mới"}
              </h3>
              <form onSubmit={handleSaveApp} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Họ và tên ứng viên</label>
                    <input
                      required
                      value={appForm.fullName}
                      onChange={(e) => setAppForm({ ...appForm, fullName: e.target.value })}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Số điện thoại</label>
                    <input
                      required
                      value={appForm.phone}
                      onChange={(e) => setAppForm({ ...appForm, phone: e.target.value })}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Loại hình ứng tuyển</label>
                    <select
                      value={appForm.applicantType}
                      onChange={(e) => setAppForm({ ...appForm, applicantType: e.target.value })}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="FULL_TIME">Nhân viên chính thức</option>
                      <option value="INTERN">Sinh viên thực tập</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Phòng ban</label>
                    <select
                      value={appForm.departmentCode}
                      onChange={(e) => setAppForm({ ...appForm, departmentCode: e.target.value })}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="SALES">Phòng Sales</option>
                      <option value="IT">Phòng IT</option>
                      <option value="ACCOUNTING">Phòng Kế toán</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Vị trí ứng tuyển</label>
                    <input
                      required
                      value={appForm.position}
                      onChange={(e) => setAppForm({ ...appForm, position: e.target.value })}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Lương / Trợ cấp mong muốn</label>
                    <input
                      type="number"
                      value={appForm.expectedSalary}
                      onChange={(e) => setAppForm({ ...appForm, expectedSalary: e.target.value })}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {appForm.applicantType === "INTERN" && (
                  <div>
                    <label className="block text-xs font-medium mb-1">Trường đang theo học</label>
                    <input
                      value={appForm.university}
                      onChange={(e) => setAppForm({ ...appForm, university: e.target.value })}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                      placeholder="VD: ĐH Kinh tế TP.HCM..."
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium mb-1">Ngày phỏng vấn</label>
                    <input
                      type="date"
                      value={appForm.interviewDate}
                      onChange={(e) => setAppForm({ ...appForm, interviewDate: e.target.value })}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Email</label>
                    <input
                      type="email"
                      value={appForm.email}
                      onChange={(e) => setAppForm({ ...appForm, email: e.target.value })}
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-amber-300 bg-amber-50 text-amber-800 text-xs font-medium cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    {uploadingCv ? "Đang tải CV..." : "Tải lên CV (PDF/DOCX/Ảnh)"}
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.txt,image/*"
                      onChange={handleCvUpload}
                      className="hidden"
                    />
                  </label>
                  {appForm.cvUrl && <span className="text-xs text-emerald-700">✓ Đã đính kèm CV</span>}
                </div>

                <div>
                  <label className="block text-xs font-medium mb-1">Ghi chú / Kinh nghiệm tóm tắt</label>
                  <textarea
                    rows={2}
                    value={appForm.note}
                    onChange={(e) => setAppForm({ ...appForm, note: e.target.value })}
                    placeholder="Kinh nghiệm, kỹ năng nổi bật hoặc nhận xét..."
                    className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowAppModal(false)}
                    className="px-4 py-2 rounded-lg border border-neutral-200 text-sm cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={savingApp || uploadingCv}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
                  >
                    {savingApp ? "Đang lưu..." : "Lưu & Quét AI"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal Chi tiết hồ sơ ứng viên */}
        {selectedApp && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-neutral-900">Chi tiết hồ sơ ứng viên</h3>
                <button
                  onClick={() => setSelectedApp(null)}
                  className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-sm space-y-1.5">
                <div>
                  <span className="text-neutral-500">Mã:</span>{" "}
                  <span className="font-mono text-amber-700">{selectedApp.code}</span>
                </div>
                <div>
                  <span className="text-neutral-500">Họ tên:</span>{" "}
                  <span className="font-semibold">{selectedApp.fullName}</span>
                </div>
                <div>
                  <span className="text-neutral-500">Liên hệ:</span> {selectedApp.phone} •{" "}
                  {selectedApp.email || "Chưa có email"}
                </div>
                <div>
                  <span className="text-neutral-500">Vị trí:</span> {selectedApp.position} (
                  {selectedApp.departmentCode})
                </div>
                {selectedApp.university && (
                  <div>
                    <span className="text-neutral-500">Trường:</span> {selectedApp.university}
                  </div>
                )}
                <div>
                  <span className="text-neutral-500">Lương mong muốn:</span>{" "}
                  {formatVND(selectedApp.expectedSalary)}
                </div>
                {selectedApp.interviewDate && (
                  <div>
                    <span className="text-neutral-500">Lịch PV:</span>{" "}
                    {formatDate(selectedApp.interviewDate)}
                  </div>
                )}
                {selectedApp.note && (
                  <div>
                    <span className="text-neutral-500">Ghi chú:</span> {selectedApp.note}
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                {selectedApp.cvUrl && (
                  <a
                    href={selectedApp.cvUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-xs font-medium"
                  >
                    Mở CV
                  </a>
                )}
                <button
                  onClick={() => {
                    const target = selectedApp;
                    setSelectedApp(null);
                    openEditAppModal(target);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-white text-xs font-medium cursor-pointer"
                >
                  Chỉnh sửa
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal Chi tiết Yếu tố Triển vọng (+) & Điểm trừ (-) */}
        {breakdownApp && scans[breakdownApp.id] && (() => {
          const s = scans[breakdownApp.id];
          const pos = s.positiveFactors || s.strengths || [];
          const ded = s.deductions || [...s.missingPersonalInfo, ...s.sloppyWarnings];
          const catPrefixMap: Record<string, string> = {
            PERSONAL_JD: "Nhóm 1",
            RESULTS_IMPACT: "Nhóm 2",
            MINDSET_POTENTIAL: "Nhóm 3",
            RED_FLAGS_TRUST: "Nhóm 4",
          };
          const selectedCatObj =
            breakdownCategory === "ALL"
              ? null
              : (s.categories || []).find((c) => c.key === breakdownCategory) || null;
          const visiblePos = selectedCatObj
            ? selectedCatObj.highlights.map(
                (h) => `${selectedCatObj.label} (${selectedCatObj.score}/${selectedCatObj.maxScore}đ): ${h}`
              )
            : pos;
          const visibleImprovements = (s.improvementItems || []).filter((it) =>
            breakdownCategory === "ALL"
              ? true
              : it.area.startsWith(catPrefixMap[breakdownCategory] || "")
          );
          return (
            <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col p-5 gap-4 shadow-2xl overflow-hidden">
                <div className="flex items-center justify-between border-b border-neutral-100 pb-3 shrink-0">
                  <div>
                    <h3 className="text-base font-bold text-neutral-900">
                      Chi tiết yếu tố đánh giá CV
                    </h3>
                    <p className="text-xs text-neutral-500">
                      {breakdownApp.fullName} • {breakdownApp.position}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {breakdownCategory !== "ALL" && (
                      <button
                        type="button"
                        onClick={() => setBreakdownCategory("ALL")}
                        className="px-2.5 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-semibold border border-indigo-200 cursor-pointer"
                      >
                        Xem tất cả 4 nhóm
                      </button>
                    )}
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold border ${
                        VERDICT_BADGE[s.verdict].cls
                      }`}
                    >
                      {s.verdictLabel} ({s.score}/100 điểm)
                    </span>
                    <button
                      onClick={() => setBreakdownApp(null)}
                      className="w-7 h-7 rounded-lg hover:bg-neutral-100 text-neutral-400 hover:text-neutral-700 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {s.categories && s.categories.length > 0 && (
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 shrink-0">
                    {s.categories.map((cat) => {
                      const isActive = breakdownCategory === cat.key;
                      return (
                        <button
                          key={cat.key}
                          type="button"
                          onClick={() =>
                            setBreakdownCategory((prev) => (prev === cat.key ? "ALL" : cat.key))
                          }
                          className={`text-left rounded-xl p-2.5 border space-y-1.5 transition cursor-pointer ${
                            isActive
                              ? "bg-indigo-50 border-indigo-500 ring-2 ring-indigo-400/50 shadow-sm"
                              : "bg-slate-50/90 border-slate-200 hover:border-indigo-300 hover:bg-white"
                          }`}
                          title="Bấm để lọc chi tiết riêng nhóm này"
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px]">
                            <span
                              className={`font-semibold truncate ${
                                isActive ? "text-indigo-800" : "text-slate-700"
                              }`}
                              title={cat.label}
                            >
                              {cat.label}
                            </span>
                            <span className="font-bold text-indigo-700 shrink-0">
                              {cat.score}/{cat.maxScore}đ
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-indigo-500 to-blue-500 rounded-full"
                              style={{ width: `${Math.round((cat.score / cat.maxScore) * 100)}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* 2 cột ngang: Điểm cộng (+) | Điểm trừ (-) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 min-h-0 overflow-hidden">
                  {/* Cột trái: Điểm cộng */}
                  <div className="flex flex-col min-h-0 bg-emerald-50/50 border border-emerald-200 rounded-2xl p-3.5">
                    <div className="text-xs font-bold text-emerald-700 flex items-center gap-1.5 pb-2 border-b border-emerald-200/70 shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      {selectedCatObj
                        ? `Điểm cộng — ${selectedCatObj.label}`
                        : "Điểm cộng — Triển vọng nhờ yếu tố nào (+)"}
                    </div>
                    <div className="flex-1 overflow-y-auto pt-2.5 space-y-1.5 pr-1 text-xs text-emerald-900">
                      {visiblePos.length > 0 ? (
                        visiblePos.map((item, idx) => (
                          <div
                            key={idx}
                            className="bg-white/85 border border-emerald-200/80 rounded-xl px-2.5 py-2 leading-relaxed"
                          >
                            ✓ {item}
                          </div>
                        ))
                      ) : (
                        <div className="text-xs text-neutral-500 italic">
                          Nhóm này chưa có yếu tố cộng điểm.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Cột phải: Điểm trừ & Cách nâng cấp */}
                  <div className="flex flex-col min-h-0 bg-rose-50/40 border border-rose-200 rounded-2xl p-3.5">
                    <div className="text-xs font-bold text-rose-700 flex items-center gap-1.5 pb-2 border-b border-rose-200/70 shrink-0">
                      <XCircle className="w-4 h-4" />
                      {selectedCatObj
                        ? `Điểm trừ — ${selectedCatObj.label}`
                        : "Điểm trừ — Thiếu gì & Cách nâng cấp (-)"}
                    </div>
                    <div className="flex-1 overflow-y-auto pt-2.5 space-y-2 pr-1">
                      {visibleImprovements.length > 0 ? (
                        visibleImprovements.map((item, idx) => (
                          <div
                            key={idx}
                            className="bg-white border border-rose-200 rounded-xl p-2.5 text-xs space-y-1 shadow-2xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-rose-800">{item.area}</span>
                              {item.pointsImpact && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                                  {item.pointsImpact}
                                </span>
                              )}
                            </div>
                            <div className="text-rose-700">
                              <span className="font-semibold">Thiếu:</span> {item.missing}
                            </div>
                            <div className="text-indigo-700 bg-indigo-50/70 rounded-lg px-2 py-1 border border-indigo-100">
                              <span className="font-semibold">→ Cách nâng cấp:</span> {item.howToUpgrade}
                            </div>
                          </div>
                        ))
                      ) : breakdownCategory === "ALL" && ded.length > 0 ? (
                        ded.map((item, idx) => (
                          <div
                            key={idx}
                            className="bg-white border border-rose-200 rounded-xl p-2.5 text-xs text-rose-800"
                          >
                            • {item}
                          </div>
                        ))
                      ) : (
                        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-700">
                          ✓ {selectedCatObj ? "Nhóm này đạt chuẩn, không có điểm trừ!" : "Không có điểm trừ nào — hồ sơ đạt chuẩn hoàn chỉnh!"}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1 border-t border-neutral-100 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const app = breakdownApp;
                      setBreakdownApp(null);
                      setAiTargetApp(app);
                      setShowAiPanel(true);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold cursor-pointer"
                  >
                    Mở Chat AI
                  </button>
                  <button
                    type="button"
                    onClick={() => setBreakdownApp(null)}
                    className="px-3.5 py-1.5 rounded-lg bg-neutral-900 text-white text-xs font-medium cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Modal Hẹn phỏng vấn & Gửi thông báo xác nhận cho ứng viên */}
        {scheduleApp && (
          <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-2xl my-6">
              <div className="flex items-center justify-between border-b border-neutral-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-neutral-900 flex items-center gap-1.5">
                    <CalendarClock className="w-4 h-4 text-indigo-600" /> Hẹn phỏng vấn &amp; Gửi xác nhận
                  </h3>
                  <p className="text-xs text-neutral-500">
                    Ứng viên: <strong>{scheduleApp.fullName}</strong> • {scheduleApp.position}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setScheduleApp(null)}
                  className="text-neutral-400 hover:text-neutral-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!scheduleResult ? (
                <form onSubmit={handleScheduleSubmit} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email nhận thông báo (theo CV)
                      </label>
                      <input
                        type="email"
                        value={scheduleForm.targetEmail}
                        onChange={(e) =>
                          setScheduleForm({ ...scheduleForm, targetEmail: e.target.value })
                        }
                        placeholder="email@gmail.com"
                        className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        SĐT / Zalo (theo CV)
                      </label>
                      <input
                        value={scheduleForm.targetPhone}
                        onChange={(e) =>
                          setScheduleForm({ ...scheduleForm, targetPhone: e.target.value })
                        }
                        placeholder="09xxxxxxxx"
                        className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Thời gian phỏng vấn *
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={scheduleForm.interviewTime}
                      onChange={(e) =>
                        setScheduleForm({ ...scheduleForm, interviewTime: e.target.value })
                      }
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Hình thức phỏng vấn *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setScheduleForm((prev) => ({
                            ...prev,
                            interviewMode: "ONSITE",
                            interviewLocation:
                              prev.interviewMode === "ONLINE" || !prev.interviewLocation.trim()
                                ? "Tòa nhà More Building, Số 36 Mạc Đĩnh Chi, Phường Tân Định, TP.HCM"
                                : prev.interviewLocation,
                          }))
                        }
                        className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                          scheduleForm.interviewMode === "ONSITE"
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                            : "bg-white text-slate-700 border-neutral-300 hover:bg-slate-50"
                        }`}
                      >
                        🏢 Phỏng vấn Tại Công Ty
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setScheduleForm((prev) => ({
                            ...prev,
                            interviewMode: "ONLINE",
                            interviewLocation:
                              prev.interviewMode === "ONSITE" ? "" : prev.interviewLocation,
                          }))
                        }
                        className={`px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                          scheduleForm.interviewMode === "ONLINE"
                            ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                            : "bg-white text-slate-700 border-neutral-300 hover:bg-slate-50"
                        }`}
                      >
                        💻 Phỏng vấn Online
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {scheduleForm.interviewMode === "ONLINE"
                        ? "Link Google Meet / Zoom / Kênh Online *"
                        : "Địa điểm công ty *"}
                    </label>
                    <input
                      required
                      value={scheduleForm.interviewLocation}
                      onChange={(e) =>
                        setScheduleForm({ ...scheduleForm, interviewLocation: e.target.value })
                      }
                      placeholder={
                        scheduleForm.interviewMode === "ONLINE"
                          ? "VD: https://meet.google.com/xxx-yyyy-zzz hoặc Gọi Video Zalo"
                          : "Địa chỉ văn phòng phỏng vấn"
                      }
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ghi chú thêm cho ứng viên (tùy chọn)
                    </label>
                    <textarea
                      rows={2}
                      value={scheduleForm.interviewNote}
                      onChange={(e) =>
                        setScheduleForm({ ...scheduleForm, interviewNote: e.target.value })
                      }
                      placeholder="VD: Mang theo laptop cá nhân / đến trước 10 phút..."
                      className="w-full border border-neutral-300 rounded-lg px-3 py-2 text-xs"
                    />
                  </div>

                  <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-3 text-[11px] text-indigo-900 space-y-1">
                    <div className="font-bold">Thông tin liên hệ Công ty đính kèm tự động:</div>
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                      <span>Tòa nhà More Building, Số 36 Mạc Đĩnh Chi, P. Tân Định, TP.HCM</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3 text-indigo-600" /> 098.48.43.052
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Mail className="w-3 h-3 text-indigo-600" /> contact@ndahome.com
                      </span>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setScheduleApp(null)}
                      className="px-3.5 py-2 rounded-lg border border-neutral-200 text-xs font-medium cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="submit"
                      disabled={scheduling}
                      className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {scheduling ? "Đang gửi..." : "Xác nhận & Gửi thông báo"}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3">
                  <div
                    className={`p-3 rounded-xl border text-xs ${
                      scheduleResult.emailSent
                        ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                        : "bg-amber-50 border-amber-200 text-amber-800"
                    }`}
                  >
                    {scheduleResult.emailSent
                      ? `✅ Đã gửi Email mời phỏng vấn tới ${scheduleForm.targetEmail} thành công!`
                      : `✅ Đã lưu lịch hẹn phỏng vấn! (Chưa cấu hình SMTP nên bạn hãy copy tin nhắn bên dưới gửi qua Zalo/SĐT ${scheduleForm.targetPhone})`}
                  </div>
                  <pre className="whitespace-pre-wrap bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-700 font-sans leading-relaxed">
                    {scheduleResult.confirmationText}
                  </pre>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(scheduleResult.confirmationText);
                        setMsg("Đã copy nội dung xác nhận lịch phỏng vấn!");
                      }}
                      className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Copy gửi Zalo / SĐT
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleApp(null)}
                      className="px-3.5 py-2 rounded-lg bg-neutral-900 text-white text-xs font-medium cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
