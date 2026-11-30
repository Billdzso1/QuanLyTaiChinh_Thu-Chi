"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { formatVND, formatDate } from "@/lib/finance";
import { printUtilityBillPdf, type UtilityBillPrintData } from "@/lib/utilityBillPrint";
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
  oldWaterImg?: string | null;
  newWaterImg?: string | null;
  serviceFee: number;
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
  customer: {
    fullName: string;
    phone: string;
    idCard?: string | null;
    email?: string | null;
    address?: string | null;
  };
}

interface TenantIssue {
  id: string;
  title: string;
  status: string;
  createdAt: string;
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
  const [activeTab, setActiveTab] = useState<"CONTRACT" | "BILLS" | "ISSUES">("CONTRACT");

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
      totalAmount: b.totalAmount,
      isPaid: b.isPaid,
      elecCost: b.elecCost,
      waterCost: b.waterCost,
    };
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-cyan-50/40 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-5 text-white shadow-xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-cyan-300 uppercase mb-1">
            <ShieldCheck className="w-3.5 h-3.5" /> Cổng Thông Tin Bảo Mật Khách Thuê NDAHOME
          </div>
          <h1 className="text-xl font-extrabold">{roomLabel || "Thông tin Phòng trọ"}</h1>
          {roomInfo?.address && <p className="text-xs text-slate-300 mt-0.5">{roomInfo.address}</p>}
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl p-8 text-center text-sm text-slate-500 border border-slate-200">
            Đang kiểm tra bảo mật mã QR...
          </div>
        ) : blockedError ? (
          <div className="bg-white rounded-3xl border border-rose-200 p-6 shadow-sm text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-rose-700">Truy cập bị từ chối</h2>
            <p className="text-xs text-slate-600">{blockedError}</p>
          </div>
        ) : requiresAuth ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchPortal(phoneInput.trim());
            }}
            className="bg-white rounded-3xl border border-indigo-200 p-6 shadow-sm space-y-4 text-center"
          >
            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Xác thực Số điện thoại đăng ký thuê nhà</h2>
              <p className="text-xs text-slate-500 mt-1">
                Chỉ đúng <strong>Số điện thoại đã đăng ký hợp đồng thuê phòng này</strong> mới mở được thông tin hợp đồng &amp; hóa đơn.
              </p>
            </div>
            {authError && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
                {authError}
              </div>
            )}
            <input
              required
              type="tel"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              placeholder="Nhập đúng SĐT đăng ký (VD: 0987654310)"
              className="w-72 mx-auto block text-center text-sm font-mono font-bold border border-slate-300 rounded-xl px-4 py-2.5 focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold cursor-pointer"
            >
              Mở Hồ Sơ Phòng
            </button>
          </form>
        ) : (
          <>
            {msg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-semibold">
                ✅ {msg}
              </div>
            )}

            {/* Tabs */}
            <div className="flex flex-wrap gap-2 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setActiveTab("CONTRACT")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === "CONTRACT" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <FileText className="w-3.5 h-3.5" /> Hợp đồng &amp; Thời hạn
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("BILLS")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === "BILLS" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <History className="w-3.5 h-3.5" /> Hóa đơn &amp; Lịch sử Điện/Nước ({bills.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("ISSUES")}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  activeTab === "ISSUES" ? "bg-indigo-600 text-white" : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Wrench className="w-3.5 h-3.5" /> Báo sự cố ({issues.length})
              </button>
            </div>

            {/* TAB 1: Hợp đồng thuê & Thời hạn */}
            {activeTab === "CONTRACT" && contract && (
              <div className="space-y-4">
                <div className="bg-white rounded-3xl border border-indigo-200 p-5 shadow-sm space-y-4 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <div className="text-[11px] text-slate-500">Mã hợp đồng thuê phòng</div>
                      <div className="text-base font-extrabold text-indigo-700 font-mono">
                        {contract.contractCode}
                      </div>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 font-bold">
                      Đang hiệu lực ({contract.durationMonths} tháng)
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 space-y-1">
                      <div className="font-bold text-indigo-700 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5" /> Thông tin Khách thuê
                      </div>
                      <div>Họ tên: <strong>{contract.customer.fullName}</strong></div>
                      <div>Số điện thoại: <strong>{contract.customer.phone}</strong></div>
                      {contract.customer.idCard && <div>CCCD: <strong>{contract.customer.idCard}</strong></div>}
                      {contract.customer.email && <div>Email: {contract.customer.email}</div>}
                    </div>

                    <div className="bg-amber-50/70 rounded-2xl p-3.5 border border-amber-200 space-y-1">
                      <div className="font-bold text-amber-800 flex items-center gap-1.5">
                        <Home className="w-3.5 h-3.5" /> Thông tin Chủ trọ
                      </div>
                      <div>Chủ trọ: <strong>{roomInfo?.landlordName || "Chủ nhà NDAHOME"}</strong></div>
                      <div>SĐT liên hệ: <strong>{roomInfo?.landlordPhone || "098.48.43.052"}</strong></div>
                      <div>Địa chỉ: {roomInfo?.address}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="bg-indigo-50/60 rounded-xl p-3 border border-indigo-100">
                      <div className="text-slate-500">Ngày ký / Bắt đầu</div>
                      <div className="font-bold text-slate-900 mt-0.5">
                        {formatDate(contract.startDate || contract.signedDate)}
                      </div>
                    </div>
                    <div className="bg-indigo-50/60 rounded-xl p-3 border border-indigo-100">
                      <div className="text-slate-500">Ngày hết hạn</div>
                      <div className="font-bold text-rose-700 mt-0.5">
                        {contract.endDate ? formatDate(contract.endDate) : `${contract.durationMonths} tháng`}
                      </div>
                    </div>
                    <div className="bg-emerald-50/60 rounded-xl p-3 border border-emerald-100">
                      <div className="text-slate-500">Giá thuê/tháng</div>
                      <div className="font-bold text-emerald-700 mt-0.5">{formatVND(contract.monthlyPrice)}</div>
                    </div>
                    <div className="bg-amber-50/60 rounded-xl p-3 border border-amber-100">
                      <div className="text-slate-500">Tiền cọc đã đóng</div>
                      <div className="font-bold text-amber-700 mt-0.5">{formatVND(contract.depositAmount)}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: Hóa đơn & Lịch sử Điện – Nước */}
            {activeTab === "BILLS" && (
              <div className="space-y-4">
                {bills.length === 0 ? (
                  <div className="bg-white rounded-2xl p-6 text-center text-xs text-slate-500 border border-slate-200">
                    Chưa có hóa đơn điện nước nào cho phòng này.
                  </div>
                ) : (
                  bills.map((b, idx) => (
                    <div
                      key={b.id}
                      className={`bg-white rounded-3xl border p-5 shadow-sm space-y-3 ${
                        idx === 0 ? "border-indigo-300 ring-2 ring-indigo-100" : "border-slate-200"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                        <div>
                          <div className="text-xs text-slate-500">
                            {idx === 0 ? "Hóa đơn mới nhất • " : ""}Tháng {b.monthKey}
                          </div>
                          <div className="text-xl font-black text-indigo-700">{formatVND(b.totalAmount)}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold ${
                              b.isPaid ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {b.isPaid ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                            {b.isPaid ? "Đã thanh toán" : "Chưa thanh toán"}
                          </span>
                          <button
                            type="button"
                            onClick={() => printUtilityBillPdf(buildPrintData(b))}
                            className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" /> In / Xuất PDF
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                          <div className="text-slate-500">Tiền phòng</div>
                          <div className="font-bold text-slate-900">{formatVND(b.roomRent)}</div>
                        </div>
                        <div className="bg-amber-50 rounded-xl p-2.5 border border-amber-200">
                          <div className="text-amber-800 font-semibold flex items-center gap-1">
                            <Zap className="w-3 h-3" /> Điện ({b.oldElectric}→{b.newElectric})
                          </div>
                          <div className="font-bold text-amber-900">
                            {formatVND(b.elecCost ?? Math.max(0, b.newElectric - b.oldElectric) * b.electricRate)}
                          </div>
                        </div>
                        <div className="bg-sky-50 rounded-xl p-2.5 border border-sky-200">
                          <div className="text-sky-800 font-semibold flex items-center gap-1">
                            <Droplets className="w-3 h-3" /> Nước ({b.oldWater}→{b.newWater})
                          </div>
                          <div className="font-bold text-sky-900">
                            {formatVND(b.waterCost ?? Math.max(0, b.newWater - b.oldWater) * b.waterRate)}
                          </div>
                        </div>
                        <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-200">
                          <div className="text-slate-500">Phí DV</div>
                          <div className="font-bold text-slate-900">{formatVND(b.serviceFee)}</div>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 3: Báo sự cố hư hỏng */}
            {activeTab === "ISSUES" && (
              <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
                <div className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-rose-500" /> Báo sự cố / Hư hỏng thiết bị
                </div>
                <form onSubmit={handleSubmitIssue} className="flex gap-2">
                  <input
                    value={issueText}
                    onChange={(e) => setIssueText(e.target.value)}
                    placeholder="VD: Vòi nước bồn rửa bị rỉ, hư bóng đèn..."
                    className="flex-1 border border-slate-300 rounded-xl px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={sendingIssue || !issueText.trim()}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" /> Gửi
                  </button>
                </form>
                {issues.length > 0 && (
                  <div className="space-y-1.5 pt-2">
                    {issues.map((iss) => (
                      <div
                        key={iss.id}
                        className="flex items-center justify-between text-xs bg-slate-50 rounded-xl px-3 py-2 border border-slate-200"
                      >
                        <span className="text-slate-800">{iss.title}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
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
              <div className="text-xs text-slate-600 flex items-center justify-center gap-1.5 pt-1">
                <Phone className="w-3.5 h-3.5 text-indigo-600" />
                Hỗ trợ Chủ trọ: <strong>{roomInfo.landlordName}</strong> — {roomInfo.landlordPhone}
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
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Đang tải Cổng Khách thuê...
        </div>
      }
    >
      <TenantPortalInner />
    </Suspense>
  );
}
