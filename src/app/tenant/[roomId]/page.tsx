"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { formatVND, formatDate } from "@/lib/finance";
import { printUtilityBillPdf, type UtilityBillPrintData } from "@/lib/utilityBillPrint";
import { printDepositReceiptPdf } from "@/lib/depositReceiptPrint";
import {
  Home,
  Lock,
  Zap,
  Droplets,
  Wrench,
  CheckCircle2,
  Clock,
  Send,
  Phone,
  FileText,
  Printer,
  ShieldCheck,
  User,
  History,
  ExternalLink,
  Copy,
  Check,
  Calendar,
  MapPin,
  Sparkles,
  BadgeCheck,
  Receipt,
  CreditCard,
  Users,
  Car,
} from "lucide-react";

interface TenantBill {
  id: string;
  monthKey: string;
  roomLabel: string;
  roomRent: number;
  oldElectric: number;
  newElectric: number;
  electricRate: number;
  oldElectricImg?: string | null;
  newElectricImg?: string | null;
  oldWater: number;
  newWater: number;
  waterRate: number;
  waterBillingType?: "PER_PERSON" | "BY_METER";
  waterPeople?: number;
  oldWaterImg?: string | null;
  newWaterImg?: string | null;
  serviceFee: number;
  vehicleCount?: number;
  parkingFee?: number;
  extraFee?: number;
  note?: string;
  totalAmount: number;
  isPaid: boolean;
  elecCost?: number;
  waterCost?: number;
}

interface TenantContractInfo {
  contractCode: string;
  status: string;
  signedDate: string;
  startDate?: string | null;
  endDate?: string | null;
  durationMonths: number;
  monthlyPrice: number;
  depositAmount: number;
  invoiceUrl?: string | null;
  note?: string | null;
  collectedAmount?: number | null;
  customer: {
    fullName: string;
    phone: string;
    idCard?: string | null;
    email?: string | null;
  };
}

interface TenantIssue {
  id: string;
  title: string;
  status: string;
  createdAt: string;
}

interface TenantResident {
  id: string;
  fullName: string;
  phone?: string;
  idCard?: string;
  vehiclePlate?: string;
  keyCardCode?: string;
  residenceType?: "TAM_TRU" | "TAM_VANG";
  residenceNote?: string;
  tempResidenceDone: boolean;
}

function getContractProgress(startStr?: string | null, endStr?: string | null) {
  if (!startStr || !endStr) return null;
  const start = new Date(startStr).getTime();
  const end = new Date(endStr).getTime();
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  const now = Date.now();
  const totalDays = Math.max(1, Math.round((end - start) / 86400000));
  const elapsedDays = Math.max(0, Math.min(totalDays, Math.round((now - start) / 86400000)));
  const remainingDays = Math.max(0, Math.round((end - now) / 86400000));
  const pct = Math.min(100, Math.max(2, Math.round((elapsedDays / totalDays) * 100)));
  return { totalDays, elapsedDays, remainingDays, pct };
}

function TenantPortalInner() {
  const params = useParams<{ roomId: string }>();
  const searchParams = useSearchParams();
  const roomId = params?.roomId || "";
  const token = searchParams?.get("token") || "";

  const [phoneInput, setPhoneInput] = useState("");
  const [verifiedPhone, setVerifiedPhone] = useState("");
  const [loading, setLoading] = useState(true);
  const [requiresAuth, setRequiresAuth] = useState(true);
  const [blockedError, setBlockedError] = useState("");
  const [roomLabel, setRoomLabel] = useState("");
  const [authError, setAuthError] = useState("");
  const [activeTab, setActiveTab] = useState<"CONTRACT" | "BILLS" | "RESIDENTS" | "ISSUES">("CONTRACT");
  const [copiedContractLink, setCopiedContractLink] = useState(false);

  const [roomInfo, setRoomInfo] = useState<{
    roomLabel: string;
    propertyName?: string;
    roomNumber?: string;
    district?: string;
    address?: string;
    floor?: number;
    area?: number;
    price?: number;
    landlordName?: string;
    landlordPhone?: string;
  } | null>(null);
  const [contract, setContract] = useState<TenantContractInfo | null>(null);
  const [bills, setBills] = useState<TenantBill[]>([]);
  const [issues, setIssues] = useState<TenantIssue[]>([]);
  const [residents, setResidents] = useState<TenantResident[]>([]);
  const [vehicleCount, setVehicleCount] = useState(0);
  const [issueText, setIssueText] = useState("");
  const [sendingIssue, setSendingIssue] = useState(false);
  const [msg, setMsg] = useState("");

  async function fetchPortal(phoneCode = "") {
    if (!roomId) return;
    setLoading(true);
    setAuthError("");
    setBlockedError("");
    try {
      const url = `/api/tenant/${encodeURIComponent(roomId)}?token=${encodeURIComponent(token)}${
        phoneCode ? `&phone=${encodeURIComponent(phoneCode)}` : ""
      }`;
      const res = await fetch(url);
      const d = await res.json();
      if (!res.ok) {
        setBlockedError(d.error || "Mã QR không hợp lệ hoặc phòng chưa kích hoạt.");
        setRequiresAuth(true);
        return;
      }
      setRoomLabel(d.roomLabel || d.room?.roomLabel || "");
      if (d.requiresAuth) {
        setRequiresAuth(true);
        if (d.authError) setAuthError(d.authError);
      } else {
        setRequiresAuth(false);
        setVerifiedPhone(phoneCode);
        setRoomInfo(d.room);
        setContract(d.contract);
        setBills(d.bills || []);
        setIssues(d.issues || []);
        setResidents(d.residents || []);
        setVehicleCount(Number(d.vehicleCount || 0));
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchPortal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, token]);

  async function handleSubmitIssue(e: React.FormEvent) {
    e.preventDefault();
    if (!issueText.trim() || sendingIssue) return;
    setSendingIssue(true);
    setMsg("");
    try {
      const res = await fetch(`/api/tenant/${encodeURIComponent(roomId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token,
          phone: verifiedPhone,
          title: issueText.trim(),
        }),
      });
      if (res.ok) {
        setIssueText("");
        setMsg("Đã gửi báo sự cố tới Chủ trọ thành công!");
        await fetchPortal(verifiedPhone);
      }
    } finally {
      setSendingIssue(false);
    }
  }

  function buildPrintData(b: TenantBill): UtilityBillPrintData {
    return {
      monthKey: b.monthKey,
      roomLabel: b.roomLabel || roomInfo?.roomLabel || "",
      propertyName: roomInfo?.propertyName,
      roomNumber: roomInfo?.roomNumber,
      district: roomInfo?.district,
      address: roomInfo?.address,
      floor: roomInfo?.floor,
      area: roomInfo?.area,
      landlordName: roomInfo?.landlordName,
      landlordPhone: roomInfo?.landlordPhone,
      tenantName: contract?.customer.fullName,
      tenantPhone: contract?.customer.phone,
      roomRent: b.roomRent,
      oldElectric: b.oldElectric,
      newElectric: b.newElectric,
      electricRate: b.electricRate,
      oldElectricImg: b.oldElectricImg,
      newElectricImg: b.newElectricImg,
      oldWater: b.oldWater,
      newWater: b.newWater,
      waterRate: b.waterRate,
      oldWaterImg: b.oldWaterImg,
      newWaterImg: b.newWaterImg,
      serviceFee: b.serviceFee,
      vehicleCount: b.vehicleCount,
      parkingFee: b.parkingFee,
      extraFee: b.extraFee,
      note: b.note,
      totalAmount: b.totalAmount,
      isPaid: b.isPaid,
      elecCost: b.elecCost,
      waterCost: b.waterCost,
    };
  }

  function handlePrintConfirmedContract() {
    if (!contract) return;
    printDepositReceiptPdf({
      contractCode: contract.contractCode,
      customerName: contract.customer.fullName,
      customerPhone: contract.customer.phone,
      customerIdCard: contract.customer.idCard || undefined,
      roomLabel: roomInfo?.roomLabel || roomLabel,
      address: roomInfo?.address || "",
      monthlyRent: contract.monthlyPrice,
      depositAmount: contract.depositAmount,
      collectedAmount: contract.collectedAmount ?? contract.depositAmount,
      durationMonths: contract.durationMonths,
      moveInDate: contract.startDate || contract.signedDate,
      salesName: roomInfo?.landlordName || "NDAHOME",
      evidenceUrl: contract.invoiceUrl || undefined,
      note: contract.note || undefined,
    });
  }

  function handleCopyLink(url: string) {
    const absUrl = url.startsWith("http") ? url : `${window.location.origin}${url.startsWith("/") ? "" : "/"}${url}`;
    navigator.clipboard?.writeText(absUrl);
    setCopiedContractLink(true);
    setTimeout(() => setCopiedContractLink(false), 2500);
  }

  const progress = contract ? getContractProgress(contract.startDate || contract.signedDate, contract.endDate) : null;
  const resolvedInvoiceHref = contract?.invoiceUrl
    ? contract.invoiceUrl.startsWith("http") || contract.invoiceUrl.startsWith("/")
      ? contract.invoiceUrl
      : `/${contract.invoiceUrl}`
    : null;

  return (
    <div className="relative min-h-screen overflow-hidden bg-gradient-to-br from-indigo-50 via-sky-50 to-emerald-50 py-8 px-4">
      {/* Ambient colorful blobs */}
      <div className="pointer-events-none fixed -top-24 -left-24 h-80 w-80 rounded-full bg-fuchsia-300/25 blur-3xl" />
      <div className="pointer-events-none fixed top-1/3 -right-24 h-80 w-80 rounded-full bg-cyan-300/25 blur-3xl" />
      <div className="pointer-events-none fixed -bottom-24 left-1/3 h-80 w-80 rounded-full bg-amber-200/30 blur-3xl" />

      <div className="relative max-w-3xl mx-auto space-y-5">
        {/* Vibrant Hero Header */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 p-6 text-white shadow-xl shadow-indigo-500/25">
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/15 blur-2xl" />
          <div className="pointer-events-none absolute -bottom-12 left-1/3 h-36 w-36 rounded-full bg-cyan-300/20 blur-2xl" />

          <div className="relative flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-xs px-3 py-1 text-[11px] font-bold tracking-wide text-cyan-100 uppercase border border-white/20">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                Cổng Thông Tin Bảo Mật Khách Thuê NDAHOME
              </div>
              <h1 className="text-2xl font-black tracking-tight">{roomLabel || "Thông tin Phòng trọ"}</h1>
              {roomInfo?.address && (
                <p className="text-xs text-indigo-100 inline-flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  {roomInfo.address}
                </p>
              )}
            </div>

            {!requiresAuth && roomInfo && (
              <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                {roomInfo.floor !== undefined && (
                  <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/20 backdrop-blur-xs">
                    Tầng {roomInfo.floor}
                  </span>
                )}
                {roomInfo.area !== undefined && (
                  <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/20 backdrop-blur-xs">
                    {roomInfo.area}m²
                  </span>
                )}
                <span className="px-2.5 py-1 rounded-full bg-emerald-400/25 text-emerald-100 border border-emerald-300/40 inline-flex items-center gap-1">
                  <BadgeCheck className="w-3.5 h-3.5 text-emerald-300" /> Đã xác thực
                </span>
              </div>
            )}
          </div>
        </div>

        {loading ? (
          <div className="bg-white/90 backdrop-blur-md rounded-3xl p-10 text-center text-sm font-medium text-indigo-700 border border-indigo-100 shadow-lg">
            <Sparkles className="w-6 h-6 text-indigo-500 animate-pulse mx-auto mb-2" />
            Đang kiểm tra bảo mật mã QR...
          </div>
        ) : blockedError ? (
          <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-rose-200 p-8 shadow-lg text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-500 to-orange-500 text-white flex items-center justify-center mx-auto shadow-md shadow-rose-500/25">
              <Lock className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-extrabold text-rose-700">Truy cập bị từ chối</h2>
            <p className="text-xs text-slate-600 max-w-md mx-auto">{blockedError}</p>
          </div>
        ) : requiresAuth ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchPortal(phoneInput.trim());
            }}
            className="relative overflow-hidden bg-white/95 backdrop-blur-md rounded-3xl border border-indigo-200 shadow-2xl shadow-indigo-500/15 text-center"
          >
            <div className="h-2 w-full bg-gradient-to-r from-indigo-600 via-violet-500 to-cyan-500" />
            <div className="p-6 sm:p-8 space-y-5">
              <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-600 via-violet-600 to-cyan-500 text-white flex items-center justify-center mx-auto shadow-lg shadow-indigo-500/30">
                <Lock className="w-8 h-8" />
                <span className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center ring-2 ring-white">
                  <ShieldCheck className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-extrabold">
                  🔒 Xác thực 2 lớp bằng Số điện thoại
                </span>
                <h2 className="text-xl font-black text-slate-900">
                  Mở Hồ sơ &amp; Hóa đơn Phòng Trọ
                </h2>
                <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                  Mã QR được bảo mật riêng tư 100%. Chỉ đúng{" "}
                  <strong className="text-indigo-700">Số điện thoại khách thuê đã đăng ký hợp đồng phòng này</strong> mới mở được thông tin chi tiết.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 max-w-lg mx-auto text-[11px] font-bold">
                <div className="rounded-2xl bg-indigo-50/80 border border-indigo-200 px-3 py-2 text-indigo-800 flex items-center justify-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-indigo-600" /> Hợp đồng &amp; Link XN
                </div>
                <div className="rounded-2xl bg-amber-50/80 border border-amber-200 px-3 py-2 text-amber-900 flex items-center justify-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-500" /> Hóa đơn Điện – Nước
                </div>
                <div className="rounded-2xl bg-rose-50/80 border border-rose-200 px-3 py-2 text-rose-800 flex items-center justify-center gap-1.5">
                  <Wrench className="w-3.5 h-3.5 text-rose-500" /> Báo sự cố 24/7
                </div>
              </div>

              {authError && (
                <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold max-w-md mx-auto">
                  ⚠️ {authError}
                </div>
              )}

              <div className="space-y-3 max-w-sm mx-auto">
                <div className="relative">
                  <Phone className="w-4 h-4 text-indigo-500 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    required
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Nhập SĐT đăng ký (VD: 0987654310)"
                    className="w-full text-center text-sm font-mono font-bold border-2 border-indigo-200 focus:border-indigo-500 rounded-2xl pl-10 pr-4 py-3.5 bg-indigo-50/40 focus:bg-white focus:outline-none transition shadow-2xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full px-7 py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-600 hover:opacity-95 text-white text-sm font-extrabold shadow-lg shadow-indigo-500/25 cursor-pointer transition"
                >
                  Xác thực &amp; Mở Hồ Sơ Phòng →
                </button>
              </div>
            </div>
          </form>
        ) : (
          <>
            {msg && (
              <div className="p-3.5 rounded-2xl bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-300 text-emerald-800 text-xs font-bold shadow-xs">
                ✅ {msg}
              </div>
            )}

            {/* Colorful Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-white/85 backdrop-blur-md p-2 rounded-2xl border border-indigo-100 shadow-md">
              <button
                type="button"
                onClick={() => setActiveTab("CONTRACT")}
                className={`py-2.5 px-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  activeTab === "CONTRACT"
                    ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/25"
                    : "text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Hợp đồng
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("BILLS")}
                className={`py-2.5 px-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  activeTab === "BILLS"
                    ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/25"
                    : "text-slate-600 hover:bg-amber-50 hover:text-amber-700"
                }`}
              >
                <History className="w-3.5 h-3.5" /> Điện/Nước ({bills.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("RESIDENTS")}
                className={`py-2.5 px-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  activeTab === "RESIDENTS"
                    ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-md shadow-emerald-500/25"
                    : "text-slate-600 hover:bg-emerald-50 hover:text-emerald-700"
                }`}
              >
                <Users className="w-3.5 h-3.5" /> Nhân khẩu &amp; Xe ({1 + residents.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ISSUES")}
                className={`py-2.5 px-2.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  activeTab === "ISSUES"
                    ? "bg-gradient-to-r from-rose-500 to-pink-600 text-white shadow-md shadow-rose-500/25"
                    : "text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                }`}
              >
                <Wrench className="w-3.5 h-3.5" /> Báo sự cố ({issues.length})
              </button>
            </div>

            {/* TAB 1: Hợp đồng thuê & Thời hạn */}
            {activeTab === "CONTRACT" && contract && (
              <div className="space-y-4">
                <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-indigo-200/80 p-5 sm:p-6 shadow-xl shadow-indigo-500/10 space-y-5 text-xs">
                  {/* Contract Header + Status */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-indigo-100 pb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-md shadow-indigo-500/25">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-slate-500">Mã hợp đồng thuê phòng</div>
                        <div className="text-lg font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-700 to-fuchsia-600 font-mono">
                          {contract.contractCode}
                        </div>
                      </div>
                    </div>
                    <span className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-extrabold shadow-sm shadow-emerald-500/25 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Đang hiệu lực ({contract.durationMonths} tháng)
                    </span>
                  </div>

                  {/* Contract Duration Progress Bar */}
                  {progress && (
                    <div className="rounded-2xl bg-gradient-to-r from-indigo-50 via-violet-50 to-fuchsia-50 border border-indigo-100 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-indigo-800 inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                          Tiến độ thời hạn hợp đồng ({progress.pct}%)
                        </span>
                        <span className="font-extrabold text-fuchsia-700">
                          Còn lại {progress.remainingDays} ngày
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-white border border-indigo-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-fuchsia-500 transition-all"
                          style={{ width: `${progress.pct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Tenant & Landlord Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="bg-gradient-to-br from-sky-50 to-indigo-50/70 rounded-2xl p-4 border border-sky-200 space-y-2 shadow-2xs">
                      <div className="font-extrabold text-sky-800 flex items-center gap-1.5 text-sm">
                        <span className="w-6 h-6 rounded-lg bg-sky-600 text-white inline-flex items-center justify-center">
                          <User className="w-3.5 h-3.5" />
                        </span>
                        Thông tin Khách thuê
                      </div>
                      <div className="space-y-1 text-slate-700">
                        <div>Họ tên: <strong className="text-slate-900">{contract.customer.fullName}</strong></div>
                        <div>Số điện thoại: <strong className="text-sky-800 font-mono">{contract.customer.phone}</strong></div>
                        {contract.customer.idCard && (
                          <div>CCCD: <strong className="font-mono text-slate-900">{contract.customer.idCard}</strong></div>
                        )}
                        {contract.customer.email && <div>Email: <span className="text-slate-800">{contract.customer.email}</span></div>}
                      </div>
                    </div>

                    <div className="bg-gradient-to-br from-amber-50 to-orange-50/70 rounded-2xl p-4 border border-amber-200 space-y-2 shadow-2xs">
                      <div className="font-extrabold text-amber-900 flex items-center gap-1.5 text-sm">
                        <span className="w-6 h-6 rounded-lg bg-amber-500 text-white inline-flex items-center justify-center">
                          <Home className="w-3.5 h-3.5" />
                        </span>
                        Thông tin Chủ trọ
                      </div>
                      <div className="space-y-1 text-slate-700">
                        <div>Chủ trọ: <strong className="text-slate-900">{roomInfo?.landlordName || "Chủ nhà NDAHOME"}</strong></div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>SĐT liên hệ:</span>
                          <a
                            href={`tel:${roomInfo?.landlordPhone || "0984843052"}`}
                            className="font-mono font-extrabold text-amber-800 hover:underline"
                          >
                            {roomInfo?.landlordPhone || "098.48.43.052"}
                          </a>
                        </div>
                        {roomInfo?.address && <div>Địa chỉ: <span className="text-slate-800">{roomInfo.address}</span></div>}
                      </div>
                    </div>
                  </div>

                  {/* 4 Colorful KPI Tiles */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-gradient-to-br from-violet-50 to-indigo-50 rounded-2xl p-3.5 border border-violet-200">
                      <div className="text-[11px] font-semibold text-violet-700">Ngày ký / Bắt đầu</div>
                      <div className="font-extrabold text-slate-900 mt-1 text-sm">
                        {formatDate(contract.startDate || contract.signedDate)}
                      </div>
                    </div>
                    <div className="bg-gradient-to-br from-rose-50 to-pink-50 rounded-2xl p-3.5 border border-rose-200">
                      <div className="text-[11px] font-semibold text-rose-700">Ngày hết hạn</div>
                      <div className="font-extrabold text-rose-700 mt-1 text-sm">
                        {contract.endDate ? formatDate(contract.endDate) : `${contract.durationMonths} tháng`}
                      </div>
                    </div>
                    <div className="bg-gradient-to-br from-emerald-50 to-teal-50 rounded-2xl p-3.5 border border-emerald-200">
                      <div className="text-[11px] font-semibold text-emerald-700">Giá thuê/tháng</div>
                      <div className="font-extrabold text-emerald-700 mt-1 text-sm">
                        {formatVND(contract.monthlyPrice)}
                      </div>
                    </div>
                    <div className="bg-gradient-to-br from-cyan-50 to-sky-50 rounded-2xl p-3.5 border border-cyan-200">
                      <div className="text-[11px] font-semibold text-cyan-800">Tiền cọc đã đóng</div>
                      <div className="font-extrabold text-cyan-800 mt-1 text-sm">
                        {formatVND(contract.depositAmount)}
                      </div>
                    </div>
                  </div>

                  {/* Confirmed Contract Link & Official Receipt PDF */}
                  <div className="rounded-2xl bg-gradient-to-r from-emerald-50 via-teal-50 to-cyan-50 border border-emerald-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white inline-flex items-center justify-center shadow-xs">
                          <CreditCard className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-xs font-extrabold text-emerald-900">
                            Hợp đồng xác nhận &amp; Chứng từ đặt cọc
                          </div>
                          <div className="text-[11px] text-emerald-700">
                            Xem bản hợp đồng/chứng từ đã xác nhận hoặc tải phiếu xác nhận PDF
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handlePrintConfirmedContract}
                        className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition"
                      >
                        <Printer className="w-3.5 h-3.5" /> In / Tải Phiếu Xác nhận HĐ (PDF)
                      </button>
                    </div>

                    {resolvedInvoiceHref ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/90 border border-emerald-200 px-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-bold text-emerald-700 uppercase">
                            Link Hợp đồng / Chứng từ xác nhận
                          </div>
                          <a
                            href={resolvedInvoiceHref}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-bold text-indigo-700 hover:underline truncate block"
                          >
                            {resolvedInvoiceHref}
                          </a>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyLink(resolvedInvoiceHref)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedContractLink ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" /> Đã copy
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" /> Copy link
                              </>
                            )}
                          </button>
                          <a
                            href={resolvedInvoiceHref}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs"
                          >
                            <ExternalLink className="w-3 h-3" /> Mở Hợp đồng
                          </a>
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-emerald-800 bg-white/70 border border-emerald-200/80 rounded-xl px-3 py-2">
                        Chủ trọ chưa đính kèm link/ảnh scan hợp đồng riêng — bạn có thể bấm{" "}
                        <strong>In / Tải Phiếu Xác nhận HĐ (PDF)</strong> ở trên để xem đầy đủ thông tin hợp đồng đã xác nhận.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Hóa đơn & Lịch sử Điện – Nước */}
            {activeTab === "BILLS" && (
              <div className="space-y-4">
                {bills.length === 0 ? (
                  <div className="bg-white/95 rounded-3xl p-8 text-center text-xs text-slate-500 border border-amber-200 shadow-sm">
                    <Receipt className="w-8 h-8 text-amber-400 mx-auto mb-2" />
                    Chưa có hóa đơn điện nước nào cho phòng này.
                  </div>
                ) : (
                  bills.map((b, idx) => (
                    <div
                      key={b.id}
                      className={`bg-white/95 backdrop-blur-md rounded-3xl border p-5 shadow-lg space-y-3.5 ${
                        idx === 0
                          ? "border-amber-300 ring-2 ring-amber-200/70 shadow-amber-500/10"
                          : "border-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                            {idx === 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">
                                Mới nhất
                              </span>
                            )}
                            Tháng {b.monthKey}
                          </div>
                          <div className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-indigo-700 to-orange-600 mt-0.5">
                            {formatVND(b.totalAmount)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-extrabold ${
                              b.isPaid
                                ? "bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-xs"
                                : "bg-gradient-to-r from-amber-400 to-orange-500 text-white shadow-xs"
                            }`}
                          >
                            {b.isPaid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                            {b.isPaid ? "Đã thanh toán" : "Chưa thanh toán"}
                          </span>
                          <button
                            type="button"
                            onClick={() => printUtilityBillPdf(buildPrintData(b))}
                            className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:opacity-95 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" /> In / Xuất PDF
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="bg-indigo-50/70 rounded-2xl p-3 border border-indigo-200">
                          <div className="text-indigo-700 font-semibold">Tiền phòng</div>
                          <div className="font-extrabold text-slate-900 mt-0.5">{formatVND(b.roomRent)}</div>
                        </div>
                        <div className="bg-amber-50 rounded-2xl p-3 border border-amber-200">
                          <div className="text-amber-800 font-bold flex items-center gap-1">
                            <Zap className="w-3.5 h-3.5 text-amber-500" /> Điện ({b.oldElectric}→{b.newElectric})
                          </div>
                          <div className="font-extrabold text-amber-900 mt-0.5">
                            {formatVND(b.elecCost ?? Math.max(0, b.newElectric - b.oldElectric) * b.electricRate)}
                          </div>
                        </div>
                        <div className="bg-sky-50 rounded-2xl p-3 border border-sky-200">
                          <div className="text-sky-800 font-bold flex items-center gap-1">
                            <Droplets className="w-3.5 h-3.5 text-sky-500" />{" "}
                            {b.waterBillingType === "PER_PERSON"
                              ? `Nước (${b.waterPeople ?? 1} người)`
                              : `Nước (${b.oldWater}→${b.newWater})`}
                          </div>
                          <div className="font-extrabold text-sky-900 mt-0.5">
                            {formatVND(
                              b.waterCost ??
                                (b.waterBillingType === "PER_PERSON"
                                  ? (b.waterPeople ?? 1) * b.waterRate
                                  : Math.max(0, b.newWater - b.oldWater) * b.waterRate)
                            )}
                          </div>
                        </div>
                        <div className="bg-violet-50/70 rounded-2xl p-3 border border-violet-200">
                          <div className="text-violet-700 font-semibold">Phí DV</div>
                          <div className="font-extrabold text-slate-900 mt-0.5">{formatVND(b.serviceFee)}</div>
                        </div>
                      </div>

                      {((b.parkingFee ?? 0) > 0 || (b.extraFee ?? 0) > 0) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                          {(b.parkingFee ?? 0) > 0 && (
                            <div className="bg-emerald-50/80 rounded-2xl p-3 border border-emerald-200 flex items-center justify-between">
                              <span className="text-emerald-800 font-bold inline-flex items-center gap-1">
                                <Car className="w-3.5 h-3.5" /> Tiền giữ xe ({b.vehicleCount ?? 0} xe)
                              </span>
                              <span className="font-extrabold text-emerald-900">{formatVND(b.parkingFee ?? 0)}</span>
                            </div>
                          )}
                          {(b.extraFee ?? 0) > 0 && (
                            <div className="bg-rose-50/80 rounded-2xl p-3 border border-rose-200 flex items-center justify-between">
                              <span className="text-rose-800 font-bold">Chi phí phát sinh</span>
                              <span className="font-extrabold text-rose-900">{formatVND(b.extraFee ?? 0)}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {b.note && (
                        <div className="rounded-2xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 flex items-start justify-between gap-2 select-none">
                          <div>
                            <span className="font-extrabold text-slate-900">Ghi chú từ Chủ trọ / Admin: </span>
                            <span>{b.note}</span>
                          </div>
                          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 text-[10px] font-bold">
                            <Lock className="w-2.5 h-2.5" /> Chỉ xem
                          </span>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 2.5: Nhân khẩu, Xe & Tạm trú / Tạm vắng */}
            {activeTab === "RESIDENTS" && contract && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 border border-emerald-200 p-4">
                    <div className="text-[11px] font-bold text-emerald-700">Tổng số người ở</div>
                    <div className="text-2xl font-black text-emerald-800 mt-0.5">{1 + residents.length} người</div>
                  </div>
                  <div className="rounded-2xl bg-gradient-to-br from-sky-50 to-indigo-50 border border-sky-200 p-4">
                    <div className="text-[11px] font-bold text-sky-700">Tổng số xe đăng ký</div>
                    <div className="text-2xl font-black text-sky-800 mt-0.5">{vehicleCount} xe</div>
                  </div>
                  <div className="col-span-2 sm:col-span-1 rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 p-4">
                    <div className="text-[11px] font-bold text-amber-800">Phí giữ xe (100k/xe)</div>
                    <div className="text-xl font-black text-amber-900 mt-0.5">{formatVND(vehicleCount * 100000)}</div>
                  </div>
                </div>

                <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-emerald-200 p-5 shadow-lg space-y-3 text-xs">
                  <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-600" /> Danh sách Nhân khẩu &amp; Phương tiện trong phòng
                  </div>

                  {/* Chủ hợp đồng chính */}
                  <div className="rounded-2xl bg-gradient-to-r from-indigo-50 to-sky-50 border border-indigo-200 p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="font-extrabold text-slate-900 flex items-center gap-2">
                        <span>{contract.customer.fullName}</span>
                        <span className="px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold">
                          Chủ hợp đồng
                        </span>
                      </div>
                      <div className="text-slate-600">
                        SĐT: <strong className="font-mono">{contract.customer.phone}</strong>
                        {contract.customer.idCard ? ` • CCCD: ${contract.customer.idCard}` : ""}
                      </div>
                    </div>
                  </div>

                  {/* Nhân khẩu ở cùng */}
                  {residents.length === 0 ? (
                    <div className="p-4 text-center text-slate-500 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
                      Chưa có nhân khẩu ở cùng hoặc xe đăng ký thêm.
                    </div>
                  ) : (
                    residents.map((res) => (
                      <div
                        key={res.id}
                        className="rounded-2xl bg-white border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="space-y-1">
                          <div className="font-extrabold text-slate-900 flex flex-wrap items-center gap-1.5">
                            <span>{res.fullName}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                res.residenceType === "TAM_VANG"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-indigo-100 text-indigo-700"
                              }`}
                            >
                              {res.residenceType === "TAM_VANG" ? "Tạm vắng" : "Tạm trú"}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                res.tempResidenceDone
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {res.tempResidenceDone ? "Đã khai báo VNeID" : "Chưa khai báo"}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2 text-slate-600">
                            {res.phone && <span>SĐT/CCCD: {res.phone}</span>}
                            {res.vehiclePlate && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 font-bold">
                                <Car className="w-3 h-3 text-amber-600" /> {res.vehiclePlate}
                              </span>
                            )}
                            {res.keyCardCode && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-bold">
                                Thẻ từ: {res.keyCardCode}
                              </span>
                            )}
                          </div>
                          {res.residenceNote && (
                            <div className="text-[11px] text-amber-700 italic">Ghi chú: {res.residenceNote}</div>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: Báo sự cố hư hỏng */}
            {activeTab === "ISSUES" && (
              <div className="bg-white/95 backdrop-blur-md rounded-3xl border border-rose-200 p-5 sm:p-6 shadow-xl shadow-rose-500/10 space-y-4">
                <div className="text-sm font-extrabold text-rose-800 flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white inline-flex items-center justify-center">
                    <Wrench className="w-4 h-4" />
                  </span>
                  Báo sự cố / Hư hỏng thiết bị
                </div>
                <form onSubmit={handleSubmitIssue} className="flex gap-2">
                  <input
                    value={issueText}
                    onChange={(e) => setIssueText(e.target.value)}
                    placeholder="VD: Vòi nước bồn rửa bị rỉ, hư bóng đèn..."
                    className="flex-1 border-2 border-rose-200 focus:border-rose-500 rounded-2xl px-3.5 py-2.5 text-xs focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingIssue || !issueText.trim()}
                    className="px-5 py-2.5 rounded-2xl bg-gradient-to-r from-rose-500 to-pink-600 hover:opacity-95 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" /> Gửi
                  </button>
                </form>
                {issues.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {issues.map((iss) => (
                      <div
                        key={iss.id}
                        className="flex items-center justify-between text-xs bg-gradient-to-r from-slate-50 to-rose-50/40 rounded-2xl px-4 py-2.5 border border-rose-100"
                      >
                        <span className="font-medium text-slate-800">{iss.title}</span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                            iss.status === "DONE" ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {iss.status === "DONE" ? "Đã sửa" : "Đang xử lý"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {roomInfo?.landlordPhone && (
              <div className="flex justify-center pt-1">
                <a
                  href={`tel:${roomInfo.landlordPhone}`}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/90 border border-indigo-200 shadow-sm text-xs text-slate-700 hover:border-indigo-400 transition"
                >
                  <Phone className="w-3.5 h-3.5 text-indigo-600" />
                  Hỗ trợ Chủ trọ: <strong className="text-indigo-800">{roomInfo.landlordName}</strong> —{" "}
                  <span className="font-mono font-bold text-indigo-700">{roomInfo.landlordPhone}</span>
                </a>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function TenantPortalPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-indigo-600 font-semibold bg-gradient-to-br from-indigo-50 via-sky-50 to-emerald-50">
          Đang tải Cổng Khách thuê...
        </div>
      }
    >
      <TenantPortalInner />
    </Suspense>
  );
}
