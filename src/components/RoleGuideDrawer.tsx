"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  X,
  BookOpen,
  Compass,
  CheckCircle2,
  ArrowRight,
  Lightbulb,
  Briefcase,
  ListChecks,
  Users,
} from "lucide-react";
import { ROLE_GUIDES, resolvePageGuide, type GuideRoleKey } from "@/lib/roleGuides";

interface RoleGuideDrawerProps {
  open: boolean;
  onClose: () => void;
  pathname: string;
  userRole?: string | null;
}

export function RoleGuideDrawer({ open, onClose, pathname, userRole }: RoleGuideDrawerProps) {
  const normalizedRole = (userRole && userRole in ROLE_GUIDES ? userRole : "ADMIN") as GuideRoleKey;
  const [tab, setTab] = useState<"PAGE" | "ROLE">("PAGE");
  const [selectedRole, setSelectedRole] = useState<GuideRoleKey>(normalizedRole);

  useEffect(() => {
    setSelectedRole(normalizedRole);
  }, [normalizedRole]);

  if (!open) return null;

  const pageGuide = resolvePageGuide(pathname);
  const roleGuide = ROLE_GUIDES[selectedRole] || ROLE_GUIDES.ADMIN;
  const isAdmin = normalizedRole === "ADMIN";

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className={`bg-gradient-to-r ${roleGuide.gradient} px-5 py-4 text-white flex items-center justify-between gap-3`}>
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </span>
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-white/85">
                Hướng dẫn sử dụng &amp; Quy trình vận hành
              </div>
              <h2 className="text-base sm:text-lg font-black">{roleGuide.title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex bg-white p-1 rounded-xl border border-slate-200 gap-1">
            <button
              type="button"
              onClick={() => setTab("PAGE")}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                tab === "PAGE" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Compass className="w-3.5 h-3.5" /> Hướng dẫn trang này
            </button>
            <button
              type="button"
              onClick={() => setTab("ROLE")}
              className={`px-3 py-1.5 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition ${
                tab === "ROLE" ? "bg-indigo-600 text-white shadow-xs" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" /> Quy trình chức vụ
            </button>
          </div>

          <Link
            href="/guide"
            onClick={onClose}
            className="text-xs font-bold text-indigo-600 hover:underline inline-flex items-center gap-1"
          >
            Mở trang Hướng dẫn đầy đủ <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {tab === "PAGE" ? (
            <>
              <div className="rounded-2xl bg-gradient-to-br from-indigo-50 via-sky-50 to-cyan-50 border border-indigo-200 p-4 space-y-1.5">
                <div className="text-[11px] font-bold uppercase text-indigo-600">Trang đang mở</div>
                <h3 className="text-base font-black text-slate-900">{pageGuide.title}</h3>
                <p className="text-slate-700 leading-relaxed">{pageGuide.purpose}</p>
              </div>

              <div className="space-y-2.5">
                <div className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                  <ListChecks className="w-4 h-4 text-indigo-600" /> Cách sử dụng chi tiết
                </div>
                <div className="space-y-2">
                  {pageGuide.howToUse.map((step, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs"
                    >
                      <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white font-extrabold flex items-center justify-center shrink-0">
                        {i + 1}
                      </span>
                      <p className="text-slate-700 leading-relaxed pt-0.5">{step}</p>
                    </div>
                  ))}
                </div>
              </div>

              {pageGuide.tips.length > 0 && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-2">
                  <div className="font-extrabold text-amber-900 flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4 text-amber-600" /> Lưu ý &amp; Mẹo thao tác nhanh
                  </div>
                  <ul className="space-y-1.5 text-amber-900/90 list-disc pl-4">
                    {pageGuide.tips.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <>
              {isAdmin && (
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-50 p-2 rounded-2xl border border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 px-2">Xem quy trình của:</span>
                  {(Object.keys(ROLE_GUIDES) as GuideRoleKey[]).map((rk) => (
                    <button
                      key={rk}
                      type="button"
                      onClick={() => setSelectedRole(rk)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold cursor-pointer transition ${
                        selectedRole === rk
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {ROLE_GUIDES[rk].title.split(" (")[0]}
                    </button>
                  ))}
                </div>
              )}

              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-700 font-bold text-[11px]">
                  {roleGuide.badge}
                </div>
                <p className="text-slate-700 leading-relaxed">{roleGuide.summary}</p>
              </div>

              <div className="space-y-2">
                <div className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                  <Briefcase className="w-4 h-4 text-indigo-600" /> Nhiệm vụ &amp; Trách nhiệm chính
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
                  {roleGuide.responsibilities.map((r, i) => (
                    <div key={i} className="flex items-start gap-2 text-slate-700">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{r}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="font-extrabold text-sm text-slate-900 flex items-center gap-1.5">
                  <ListChecks className="w-4 h-4 text-violet-600" /> Quy trình làm việc chuẩn (4 bước)
                </div>
                <div className="space-y-2">
                  {roleGuide.workflowSteps.map((ws) => (
                    <div
                      key={ws.step}
                      className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-indigo-50/50 to-white p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3">
                        <span className="w-7 h-7 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-black flex items-center justify-center shrink-0">
                          {ws.step}
                        </span>
                        <div>
                          <div className="font-extrabold text-slate-900">{ws.title}</div>
                          <div className="text-slate-600 mt-0.5 leading-relaxed">{ws.detail}</div>
                        </div>
                      </div>
                      {ws.route && (
                        <Link
                          href={ws.route}
                          onClick={onClose}
                          className="shrink-0 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px] inline-flex items-center gap-1"
                        >
                          Mở <ArrowRight className="w-3 h-3" />
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-2">
                  <div className="font-extrabold text-emerald-900">Checklist công việc</div>
                  <ul className="space-y-1.5 text-emerald-900/90 list-disc pl-4">
                    {roleGuide.dailyChecklist.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-2xl bg-sky-50 border border-sky-200 p-4 space-y-2">
                  <div className="font-extrabold text-sky-900 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Phối hợp liên phòng ban
                  </div>
                  <ul className="space-y-1.5 text-sky-900/90 list-disc pl-4">
                    {roleGuide.coordinationNotes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
