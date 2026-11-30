"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Phone,
  MessageCircle,
  ShieldCheck,
  AlertTriangle,
  Clock,
  Star,
  Plus,
  Wrench,
  CheckCircle2,
  X,
  Upload,
  MapPin,
  Receipt,
  Wallet,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { formatVND, formatDate } from "@/lib/finance";
import {
  HCM_DISTRICT_COORDS,
  SOS_CATEGORY_META,
  SosCategory,
  SosTicketItem,
  SosVendorItem,
} from "@/lib/floodSafety";
import { AttachmentPreviewModal } from "./AttachmentPreviewModal";

interface PropertyWithRooms {
  id: string;
  name: string;
  district: string;
  rooms: { id: string; roomNumber: string }[];
}

export function SosVendorDirectoryPanel({
  mode = "LANDLORD_OPS",
  canManageVendors = false,
  onDispatched,
}: {
  mode?: "LANDLORD_OPS" | "APPROVALS";
  canManageVendors?: boolean;
  onDispatched?: () => void;
}) {
  const [vendors, setVendors] = useState<SosVendorItem[]>([]);
  const [tickets, setTickets] = useState<SosTicketItem[]>([]);
  const [properties, setProperties] = useState<PropertyWithRooms[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterDistrict, setFilterDistrict] = useState("ALL");
  const [filterCategory, setFilterCategory] = useState<"ALL" | SosCategory>("ALL");

  const [activeVendor, setActiveVendor] = useState<SosVendorItem | null>(null);
  const [ticketForm, setTicketForm] = useState({
    serviceName: "",
    ceilingPrice: 0,
    quotedAmount: "",
    propertyId: "",
    customLocation: "",
    district: "Bình Thạnh",
    roomId: "",
    overReason: "",
    note: "",
    attachmentUrl: "",
    dispatchTarget: (mode === "APPROVALS" ? "APPROVAL" : "OPERATING_EXPENSE") as
      | "OPERATING_EXPENSE"
      | "APPROVAL"
      | "BOTH",
  });
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingTicket, setSubmittingTicket] = useState(false);
  const [ticketErr, setTicketErr] = useState("");
  const [successBanner, setSuccessBanner] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // Modal thêm đối tác mới
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [vendorForm, setVendorForm] = useState({
    name: "",
    category: "FLOOD_PUMP" as SosCategory,
    districts: "Bình Thạnh, Quận 7, TP. Thủ Đức",
    hotline: "",
    responseMins: "20",
    serviceName: "",
    ceilingPrice: "450000",
    unit: "lần",
    slaNote: "",
  });

  async function loadSosData() {
    setLoading(true);
    try {
      const res = await fetch("/api/sos-vendors", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setVendors(d.vendors || []);
        setTickets(d.tickets || []);
        setProperties(d.properties || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadSosData();
  }, []);

  function openCallTicketModal(v: SosVendorItem, presetServiceIdx = 0) {
    const firstItem = v.priceList[presetServiceIdx] || v.priceList[0];
    const defaultProp = properties[0];
    setActiveVendor(v);
    setTicketErr("");
    setTicketForm({
      serviceName: firstItem?.serviceName || "Xử lý sự cố khẩn cấp 24/7",
      ceilingPrice: firstItem?.ceilingPrice || 500000,
      quotedAmount: String(firstItem?.minPrice || firstItem?.ceilingPrice || 300000),
      propertyId: v.category === "BIKE_RESCUE" ? "__CUSTOM__" : defaultProp?.id || "__CUSTOM__",
      customLocation: v.category === "BIKE_RESCUE" ? "Trên tuyến đường dẫn khách xem phòng" : "",
      district: defaultProp?.district || v.districts[0] || "Bình Thạnh",
      roomId: "",
      overReason: "",
      note: "",
      attachmentUrl: "",
      dispatchTarget: mode === "APPROVALS" ? "APPROVAL" : "OPERATING_EXPENSE",
    });
  }

  async function handleUploadProof(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const d = await res.json().catch(() => ({}));
      if (res.ok && d.url) {
        setTicketForm((f) => ({ ...f, attachmentUrl: d.url }));
      }
    } finally {
      setUploadingProof(false);
    }
  }

  async function handleSubmitTicket(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVendor) return;
    setSubmittingTicket(true);
    setTicketErr("");
    setSuccessBanner("");

    try {
      const isCustomProp = ticketForm.propertyId === "__CUSTOM__";
      const selectedProp = properties.find((p) => p.id === ticketForm.propertyId);
      const selectedRoom = selectedProp?.rooms.find((r) => r.id === ticketForm.roomId);

      const res = await fetch("/api/sos-vendors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_TICKET",
          vendorId: activeVendor.id,
          serviceName: ticketForm.serviceName,
          ceilingPrice: ticketForm.ceilingPrice,
          quotedAmount: Number(ticketForm.quotedAmount || 0),
          propertyId: isCustomProp ? "" : ticketForm.propertyId,
          propertyName: isCustomProp ? ticketForm.customLocation : selectedProp?.name,
          district: isCustomProp ? ticketForm.district : selectedProp?.district,
          roomId: selectedRoom?.id || "",
          roomLabel: selectedRoom ? `${selectedProp?.name} — ${selectedRoom.roomNumber}` : "",
          overReason: ticketForm.overReason,
          note: ticketForm.note,
          attachmentUrl: ticketForm.attachmentUrl || null,
          dispatchTarget: ticketForm.dispatchTarget,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTicketErr(d.error || "Không thể tạo phiếu gọi thợ SOS");
        return;
      }

      const targetDesc =
        ticketForm.dispatchTarget === "BOTH"
          ? `Chi phí vận hành khu trọ & Đề xuất duyệt chi (${d.linkedApprovalCode})`
          : ticketForm.dispatchTarget === "APPROVAL"
            ? `Đề xuất duyệt chi Kế toán/Giám đốc (${d.linkedApprovalCode})`
            : "Chi phí vận hành khu trọ (/landlord/operations)";

      setSuccessBanner(`Đã tạo phiếu SOS ${d.ticket?.code} và đẩy thẳng sang ${targetDesc}!`);
      setActiveVendor(null);
      await loadSosData();
      onDispatched?.();
    } finally {
      setSubmittingTicket(false);
    }
  }

  async function handleCreateVendor(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/sos-vendors", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_VENDOR",
        ...vendorForm,
      }),
    });
    if (res.ok) {
      setShowAddVendor(false);
      setVendorForm({
        name: "",
        category: "FLOOD_PUMP",
        districts: "Bình Thạnh, Quận 7, TP. Thủ Đức",
        hotline: "",
        responseMins: "20",
        serviceName: "",
        ceilingPrice: "450000",
        unit: "lần",
        slaNote: "",
      });
      await loadSosData();
    }
  }

  async function handleToggleTicketDone(t: SosTicketItem) {
    const next = t.status === "COMPLETED" ? "OPEN" : "COMPLETED";
    await fetch("/api/sos-vendors", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: t.id, status: next }),
    });
    loadSosData();
  }

  const allDistricts = Array.from(
    new Set([
      ...HCM_DISTRICT_COORDS.map((c) => c.district),
      ...properties.map((p) => p.district),
    ])
  ).sort();

  const filteredVendors = vendors.filter((v) => {
    if (filterCategory !== "ALL" && v.category !== filterCategory) return false;
    if (filterDistrict !== "ALL") {
      const ok =
        v.districts.some((d) => d.toLowerCase() === "toàn tp.hcm") ||
        v.districts.some(
          (d) =>
            d.toLowerCase().includes(filterDistrict.toLowerCase()) ||
            filterDistrict.toLowerCase().includes(d.toLowerCase())
        );
      if (!ok) return false;
    }
    return true;
  });

  const quotedNum = Math.max(0, Number(ticketForm.quotedAmount || 0));
  const ceilingNum = Math.max(0, Number(ticketForm.ceilingPrice || 0));
  const isOver = ceilingNum > 0 && quotedNum > ceilingNum;
  const diffAmount = Math.abs(ceilingNum - quotedNum);
  const overPct = ceilingNum > 0 && isOver ? Math.round(((quotedNum - ceilingNum) / ceilingNum) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-indigo-300/40 bg-gradient-to-br from-slate-900 via-indigo-950 to-sky-950 p-5 sm:p-6 text-white shadow-lg">
        <div
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "radial-gradient(circle at 85% 20%, rgba(34,211,238,0.4), transparent 45%), radial-gradient(circle at 15% 85%, rgba(99,102,241,0.35), transparent 45%)",
          }}
        />
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-cyan-400/15 border border-cyan-400/35 text-[11px] font-bold uppercase tracking-wider text-cyan-200">
              <Sparkles className="w-3.5 h-3.5" /> Minh bạch chi phí • Chống nâng giá mùa mưa ngập
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white">
              Danh bạ Thợ Bảo trì &amp; Cứu hộ Tòa nhà &ldquo;SOS 24/7 Niêm yết giá&rdquo;
            </h2>
            <p className="text-xs text-slate-300 max-w-2xl">
              Tra cứu thợ trực chiến 24/7 theo Quận (máy bơm chống ngập, điện nước, thông cống, khóa từ, cứu hộ xe ngập nước cho Sales). Hệ thống tự động đối chiếu báo giá thực tế với khung giá trần niêm yết trước khi hạch toán hoặc trình duyệt chi.
            </p>
          </div>

          {canManageVendors && (
            <button
              type="button"
              onClick={() => setShowAddVendor(true)}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 via-sky-500 to-indigo-600 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md cursor-pointer shrink-0"
            >
              <Plus className="w-4 h-4" /> + Thêm Đối tác SOS Niêm yết
            </button>
          )}
        </div>
      </div>

      {successBanner && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex flex-wrap items-center justify-between gap-2">
          <span>✅ {successBanner}</span>
          {mode === "LANDLORD_OPS" && (
            <Link href="/approvals" className="inline-flex items-center gap-1 text-indigo-700 underline">
              Mở trang Phê duyệt (/approvals) <ExternalLink className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setFilterCategory("ALL")}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                filterCategory === "ALL"
                  ? "bg-gradient-to-r from-indigo-600 to-blue-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-700 hover:bg-indigo-50"
              }`}
            >
              Tất cả hạng mục ({vendors.length})
            </button>
            {(Object.keys(SOS_CATEGORY_META) as SosCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                  filterCategory === cat
                    ? "bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white shadow-sm"
                    : "bg-slate-100 text-slate-700 hover:bg-indigo-50"
                }`}
              >
                {SOS_CATEGORY_META[cat].shortLabel}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-indigo-600" />
            <select
              value={filterDistrict}
              onChange={(e) => setFilterDistrict(e.target.value)}
              className="border border-slate-300 rounded-xl px-3 py-1.5 text-xs bg-white font-semibold text-slate-800"
            >
              <option value="ALL">Tất cả Quận TP.HCM</option>
              {allDistricts.map((d) => (
                <option key={d} value={d}>
                  Phục vụ {d}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Partner Directory Cards */}
      {loading ? (
        <div className="p-10 text-center text-xs text-slate-500 bg-white rounded-3xl border border-slate-200">
          Đang tải danh bạ đối tác SOS 24/7...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredVendors.map((v) => {
            const catMeta = SOS_CATEGORY_META[v.category];
            return (
              <div
                key={v.id}
                className="bg-white rounded-3xl border border-slate-200/90 p-5 shadow-xs flex flex-col justify-between gap-4 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-indigo-300"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-extrabold ${catMeta.badgeCls}`}>
                      {catMeta.label}
                    </span>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> Có mặt ~{v.responseMins}p (24/7)
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 inline-flex items-center gap-0.5">
                        <Star className="w-3 h-3 fill-amber-400 text-amber-500" /> {v.rating}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-extrabold text-sm sm:text-base text-slate-900">{v.name}</h3>
                    <p className="text-[11px] text-slate-500 mt-0.5">{v.slaNote}</p>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {v.districts.map((d) => (
                      <span
                        key={d}
                        className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold"
                      >
                        {d}
                      </span>
                    ))}
                  </div>

                  {/* Khung giá trần niêm yết */}
                  <div className="rounded-2xl bg-gradient-to-br from-slate-50 to-indigo-50/40 border border-indigo-100 p-3 space-y-2">
                    <div className="text-[11px] font-extrabold text-indigo-950 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" /> Bảng Khung Giá Trần Niêm Yết Cam Kết
                      </span>
                      <span className="text-[10px] text-cyan-700 font-bold">Bấm chọn để lập phiếu</span>
                    </div>
                    <div className="divide-y divide-indigo-100/80">
                      {v.priceList.map((item, idx) => (
                        <div
                          key={item.serviceName}
                          onClick={() => openCallTicketModal(v, idx)}
                          className="py-1.5 flex items-center justify-between gap-2 text-xs hover:bg-white/80 rounded-lg px-1.5 cursor-pointer transition"
                        >
                          <span className="text-slate-700 font-medium">{item.serviceName}</span>
                          <span className="shrink-0 font-mono font-extrabold text-indigo-700">
                            {formatVND(item.minPrice)} – Trần {formatVND(item.ceilingPrice)}/{item.unit}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <a
                      href={`tel:${v.hotline}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold"
                    >
                      <Phone className="w-3.5 h-3.5" /> {v.hotline}
                    </a>
                    <a
                      href={`https://zalo.me/${v.zaloPhone.replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-bold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Zalo
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={() => openCallTicketModal(v, 0)}
                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 hover:brightness-110 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm shadow-indigo-500/25 cursor-pointer"
                  >
                    <Wrench className="w-3.5 h-3.5" /> Lập phiếu gọi &amp; Đối chiếu giá
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bảng lịch sử Phiếu gọi xử lý sự cố SOS */}
      {tickets.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <div className="font-extrabold text-sm text-slate-900">
              Nhật ký Phiếu Gọi Thợ SOS &amp; Đối Soát Giá Trần ({tickets.length})
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 text-cyan-200">
                <tr>
                  <th className="px-4 py-3 text-left">Mã Phiếu / Ngày</th>
                  <th className="px-4 py-3 text-left">Đối tác &amp; Hạng mục</th>
                  <th className="px-4 py-3 text-left">Địa điểm</th>
                  <th className="px-4 py-3 text-right">Giá trần niêm yết</th>
                  <th className="px-4 py-3 text-right">Thực tế &amp; Đối soát</th>
                  <th className="px-4 py-3 text-left">Liên thông Hạch toán</th>
                  <th className="px-4 py-3 text-right">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tickets.slice(0, 15).map((tk) => (
                  <tr key={tk.id} className="hover:bg-indigo-50/30">
                    <td className="px-4 py-3">
                      <div className="font-mono font-extrabold text-indigo-700">{tk.code}</div>
                      <div className="text-[10px] text-slate-400">{formatDate(tk.createdAt)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{tk.serviceName}</div>
                      <div className="text-[11px] text-slate-500">
                        {tk.vendorName} ({tk.vendorPhone})
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-800">{tk.propertyName}</div>
                      <div className="text-[11px] text-slate-500">{tk.roomLabel || tk.district}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-slate-600">
                      {formatVND(tk.ceilingPrice)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-mono font-extrabold text-slate-900">{formatVND(tk.quotedAmount)}</div>
                      {tk.isOverCeiling ? (
                        <span
                          className="inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold"
                          title={tk.overReason}
                        >
                          Vượt trần +{formatVND(tk.overAmount)}
                        </span>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                          ✓ Đạt chuẩn giá trần
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 space-y-1">
                      {(tk.dispatchTarget === "OPERATING_EXPENSE" || tk.dispatchTarget === "BOTH") && (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-bold mr-1">
                          <Wallet className="w-3 h-3" /> Chi phí vận hành
                        </div>
                      )}
                      {tk.linkedApprovalCode && (
                        <Link
                          href="/approvals"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold hover:underline"
                        >
                          <Receipt className="w-3 h-3" /> Đề xuất {tk.linkedApprovalCode}
                        </Link>
                      )}
                      {tk.attachmentUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewUrl(tk.attachmentUrl || null)}
                          className="block text-[10px] text-cyan-700 font-bold underline cursor-pointer"
                        >
                          Xem ảnh báo giá
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleToggleTicketDone(tk)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                          tk.status === "COMPLETED"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-indigo-100 text-indigo-800"
                        }`}
                      >
                        {tk.status === "COMPLETED" ? "Đã nghiệm thu" : "Đang xử lý"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Tạo Phiếu Gọi Xử Lý Sự Cố & Đối Chiếu Giá Trần */}
      {activeVendor && (() => {
        const selectedProp = properties.find((p) => p.id === ticketForm.propertyId);
        const isCustomLoc = ticketForm.propertyId === "__CUSTOM__";

        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
            onClick={() => setActiveVendor(null)}
          >
            <div
              className="bg-white rounded-3xl max-w-xl w-full overflow-hidden shadow-2xl border border-indigo-200 my-6"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-sky-950 p-5 text-white flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-cyan-400/20 border border-cyan-400/40 text-[10px] font-bold uppercase text-cyan-200">
                    Đối chiếu tự động Khung giá niêm yết
                  </div>
                  <h3 className="text-base font-extrabold">{activeVendor.name}</h3>
                  <p className="text-xs text-slate-300">
                    Hotline trực 24/7: <strong className="text-cyan-300">{activeVendor.hotline}</strong> • Cam kết phản hồi ~{activeVendor.responseMins} phút
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveVendor(null)}
                  className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitTicket} className="p-5 space-y-4 text-xs">
                {ticketErr && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold">
                    {ticketErr}
                  </div>
                )}

                <div>
                  <label className="block font-extrabold text-slate-900 mb-1">
                    1. Chọn hạng mục sửa chữa / cứu hộ niêm yết *
                  </label>
                  <select
                    value={ticketForm.serviceName}
                    onChange={(e) => {
                      const val = e.target.value;
                      const matched = activeVendor.priceList.find((p) => p.serviceName === val);
                      setTicketForm((f) => ({
                        ...f,
                        serviceName: val,
                        ceilingPrice: matched ? matched.ceilingPrice : f.ceilingPrice,
                        quotedAmount: matched ? String(matched.minPrice) : f.quotedAmount,
                      }));
                    }}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2.5 bg-white font-semibold"
                  >
                    {activeVendor.priceList.map((p) => (
                      <option key={p.serviceName} value={p.serviceName}>
                        {p.serviceName} (Trần: {formatVND(p.ceilingPrice)}/{p.unit})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">2. Khu nhà / Vị trí sự cố *</label>
                    <select
                      value={ticketForm.propertyId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        const p = properties.find((x) => x.id === pid);
                        setTicketForm((f) => ({
                          ...f,
                          propertyId: pid,
                          district: p ? p.district : f.district,
                          roomId: "",
                        }));
                      }}
                      className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
                    >
                      {properties.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.district})
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Sự cố dọc đường dẫn khách / Khác...</option>
                    </select>
                  </div>

                  {!isCustomLoc ? (
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Phòng cụ thể (nếu có)</label>
                      <select
                        value={ticketForm.roomId}
                        onChange={(e) => setTicketForm((f) => ({ ...f, roomId: e.target.value }))}
                        className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
                      >
                        <option value="">-- Hạ tầng chung toàn Khu nhà / Hầm xe --</option>
                        {(selectedProp?.rooms || []).map((r) => (
                          <option key={r.id} value={r.id}>
                            Phòng {r.roomNumber}
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block font-bold text-slate-800 mb-1">Địa điểm hiện trường *</label>
                      <input
                        required
                        value={ticketForm.customLocation}
                        onChange={(e) => setTicketForm((f) => ({ ...f, customLocation: e.target.value }))}
                        placeholder="VD: Đường Trần Xuân Soạn, Q.7"
                        className="w-full border border-slate-300 rounded-xl px-3 py-2"
                      />
                    </div>
                  )}
                </div>

                {/* Khối đối chiếu tự động Giá báo thực tế vs Giá trần niêm yết */}
                <div className="p-4 rounded-2xl border border-indigo-200 bg-gradient-to-br from-slate-50 to-indigo-50/50 space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-500 font-bold mb-1">
                        Khung giá trần niêm yết (VNĐ)
                      </label>
                      <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 font-mono font-extrabold text-sm text-indigo-700">
                        {formatVND(ceilingNum)}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-900 font-extrabold mb-1">
                        3. Chi phí thợ báo thực tế (VNĐ) *
                      </label>
                      <input
                        type="number"
                        required
                        min={10000}
                        value={ticketForm.quotedAmount}
                        onChange={(e) => setTicketForm((f) => ({ ...f, quotedAmount: e.target.value }))}
                        className="w-full border border-indigo-400 rounded-xl px-3 py-2 bg-white font-mono font-black text-sm text-slate-900"
                      />
                    </div>
                  </div>

                  {quotedNum > 0 && (
                    <div
                      className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                        isOver
                          ? "bg-amber-50 border-amber-300 text-amber-950"
                          : "bg-emerald-50 border-emerald-200 text-emerald-900"
                      }`}
                    >
                      {isOver ? (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      )}
                      <div className="space-y-1 flex-1">
                        {isOver ? (
                          <>
                            <div className="font-extrabold">
                              Cảnh báo: Báo giá vượt khung trần niêm yết +{formatVND(diffAmount)} (+{overPct}%)
                            </div>
                            <div className="text-[11px]">
                              Bắt buộc ghi rõ lý do phát sinh vật tư/linh kiện bên dưới để Kế toán &amp; Giám đốc kiểm duyệt.
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="font-extrabold">
                              Đạt chuẩn Khung giá niêm yết! (Thấp hơn/bằng giá trần {formatVND(diffAmount)})
                            </div>
                            <div className="text-[11px]">
                              Đủ điều kiện hạch toán nhanh vào chi phí vận hành hoặc trình duyệt chi ưu tiên.
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {isOver && (
                    <div>
                      <label className="block font-extrabold text-amber-900 mb-1">
                        Giải trình lý do vượt khung giá trần *
                      </label>
                      <input
                        required
                        value={ticketForm.overReason}
                        onChange={(e) => setTicketForm((f) => ({ ...f, overReason: e.target.value }))}
                        placeholder="VD: Thay thêm tụ đề chính hãng + 5m dây cáp chống nước..."
                        className="w-full border border-amber-400 rounded-xl px-3 py-2 bg-white"
                      />
                    </div>
                  )}
                </div>

                {/* Lựa chọn luồng liên thông hạch toán */}
                <div className="space-y-2">
                  <label className="block font-extrabold text-slate-900">
                    4. Chọn nơi đẩy phiếu chi phí xử lý sự cố *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {[
                      {
                        id: "OPERATING_EXPENSE" as const,
                        title: "Chi phí Vận hành Khu trọ",
                        sub: "Ghi thẳng vào /landlord/operations",
                      },
                      {
                        id: "APPROVAL" as const,
                        title: "Tạo Đề xuất Duyệt chi",
                        sub: "Trình Kế toán & Sếp (/approvals)",
                      },
                      {
                        id: "BOTH" as const,
                        title: "Đồng bộ cả 2 nơi",
                        sub: "Vận hành trọ + Đề xuất duyệt chi",
                      },
                    ].map((opt) => {
                      const active = ticketForm.dispatchTarget === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTicketForm((f) => ({ ...f, dispatchTarget: opt.id }))}
                          className={`text-left p-2.5 rounded-xl border transition cursor-pointer ${
                            active
                              ? "border-indigo-600 bg-indigo-50/90 ring-1 ring-indigo-600"
                              : "border-slate-200 bg-white hover:border-indigo-300"
                          }`}
                        >
                          <div className="font-extrabold text-slate-900">{opt.title}</div>
                          <div className="text-[10px] text-slate-500 mt-0.5">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <input
                    value={ticketForm.note}
                    onChange={(e) => setTicketForm((f) => ({ ...f, note: e.target.value }))}
                    placeholder="Ghi chú thêm (biển số xe, tình trạng hư hỏng...)"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2"
                  />
                  <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-indigo-300 bg-indigo-50/40 hover:bg-indigo-50 text-indigo-800 font-bold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>
                      {uploadingProof
                        ? "Đang tải ảnh..."
                        : ticketForm.attachmentUrl
                          ? "Đã đính kèm ảnh báo giá ✓"
                          : "Đính kèm ảnh hiện trường/hóa đơn"}
                    </span>
                    <input type="file" accept="image/*,.pdf" onChange={handleUploadProof} className="hidden" />
                  </label>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setActiveVendor(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 font-semibold text-slate-700 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submittingTicket || uploadingProof}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 text-white font-extrabold shadow-md shadow-indigo-500/25 hover:brightness-110 transition cursor-pointer disabled:opacity-60"
                  >
                    {submittingTicket ? "Đang xử lý..." : "Xác nhận Tạo Phiếu & Đẩy Dữ Liệu"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Modal Thêm Đối Tác SOS 24/7 Mới */}
      {showAddVendor && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowAddVendor(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-indigo-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900">Thêm Đối tác Bảo trì SOS 24/7</h3>
              <button
                type="button"
                onClick={() => setShowAddVendor(false)}
                className="p-1.5 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateVendor} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Tên đội thợ / Đơn vị đối tác *</label>
                <input
                  required
                  value={vendorForm.name}
                  onChange={(e) => setVendorForm({ ...vendorForm, name: e.target.value })}
                  placeholder="VD: Điện Nước & Bơm Chìm Tuấn Anh 24/7"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Nhóm chuyên môn</label>
                  <select
                    value={vendorForm.category}
                    onChange={(e) => setVendorForm({ ...vendorForm, category: e.target.value as SosCategory })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 bg-white"
                  >
                    {(Object.keys(SOS_CATEGORY_META) as SosCategory[]).map((c) => (
                      <option key={c} value={c}>
                        {SOS_CATEGORY_META[c].shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold mb-1">SĐT Hotline 24/7 *</label>
                  <input
                    required
                    value={vendorForm.hotline}
                    onChange={(e) => setVendorForm({ ...vendorForm, hotline: e.target.value })}
                    placeholder="090xxxxxxx"
                    className="w-full border border-slate-300 rounded-xl px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold mb-1">Các Quận phục vụ (phân cách dấu phẩy)</label>
                <input
                  value={vendorForm.districts}
                  onChange={(e) => setVendorForm({ ...vendorForm, districts: e.target.value })}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Hạng mục dịch vụ chính *</label>
                <input
                  required
                  value={vendorForm.serviceName}
                  onChange={(e) => setVendorForm({ ...vendorForm, serviceName: e.target.value })}
                  placeholder="VD: Sửa bơm chìm hầm xe khẩn cấp"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">Giá trần niêm yết (VNĐ) *</label>
                  <input
                    type="number"
                    required
                    value={vendorForm.ceilingPrice}
                    onChange={(e) => setVendorForm({ ...vendorForm, ceilingPrice: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 font-bold text-indigo-700"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">Thời gian có mặt (phút)</label>
                  <input
                    type="number"
                    value={vendorForm.responseMins}
                    onChange={(e) => setVendorForm({ ...vendorForm, responseMins: e.target.value })}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddVendor(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 font-semibold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white font-bold cursor-pointer"
                >
                  Lưu đối tác
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <AttachmentPreviewModal
        url={previewUrl}
        title="Chứng từ / Ảnh hiện trường sự cố SOS"
        onClose={() => setPreviewUrl(null)}
      />
    </div>
  );
}
