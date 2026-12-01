"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { PAGE_GUIDES, ROLE_GUIDES, type GuideRoleKey } from "@/lib/roleGuides";
import {
  BookOpen,
  Briefcase,
  CheckCircle2,
  ListChecks,
  ArrowRight,
  Lightbulb,
  Users,
  Compass,
} from "lucide-react";

export default function RoleGuidePage() {
  const [userRole, setUserRole] = useState<GuideRoleKey>("ADMIN");
  const [selectedRole, setSelectedRole] = useState<GuideRoleKey>("ADMIN");

  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        const rk = d?.user?.role;
        if (rk && rk in ROLE_GUIDES) {
          setUserRole(rk as GuideRoleKey);
          setSelectedRole(rk as GuideRoleKey);
        }
      })
      .catch(() => undefined);
  }, []);

  const roleGuide = ROLE_GUIDES[selectedRole] || ROLE_GUIDES.ADMIN;
  const rolePages = PAGE_GUIDES.filter((pg) => pg.roleTags.includes(selectedRole));

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Hero */}
        <div className={`rounded-3xl bg-gradient-to-r ${roleGuide.gradient} p-6 text-white shadow-xl`}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 text-[11px] font-bold uppercase tracking-wider">
                <BookOpen className="w-3.5 h-3.5" /> Cẩm nang vận hành NDAHOME
              </div>
              <h1 className="text-2xl font-black">Hướng dẫn sử dụng &amp; Quy trình {roleGuide.title}</h1>
              <p className="text-xs text-white/90 max-w-2xl leading-relaxed">{roleGuide.summary}</p>
            </div>
            <span className="px-4 py-2 rounded-2xl bg-white/20 backdrop-blur-xs text-xs font-extrabold border border-white/25">
              {roleGuide.badge}
            </span>
          </div>
        </div>

        {/* Role switcher for Admin/Director (and reference) */}
        {userRole === "ADMIN" && (
          <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center gap-2 shadow-2xs">
            <span className="text-xs font-extrabold text-slate-700 px-2">Chọn phòng ban / chức vụ xem quy trình:</span>
            {(Object.keys(ROLE_GUIDES) as GuideRoleKey[]).map((rk) => (
              <button
                key={rk}
                type="button"
                onClick={() => setSelectedRole(rk)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  selectedRole === rk
                    ? "bg-indigo-600 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {ROLE_GUIDES[rk].title}
              </button>
            ))}
          </div>
        )}

        {/* Responsibilities + Workflow */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-indigo-600" /> Nhiệm vụ &amp; Trách nhiệm chính
            </div>
            <div className="space-y-2.5 text-xs">
              {roleGuide.responsibilities.map((r, i) => (
                <div key={i} className="flex items-start gap-2 text-slate-700 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{r}</span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div className="font-extrabold text-emerald-800">Checklist công việc hàng ngày</div>
              <ul className="space-y-1.5 text-slate-700 list-disc pl-4">
                {roleGuide.dailyChecklist.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
              <div className="font-extrabold text-sky-800 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" /> Phối hợp liên phòng ban
              </div>
              <ul className="space-y-1.5 text-slate-700 list-disc pl-4">
                {roleGuide.coordinationNotes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3">
              <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-violet-600" /> Quy trình vận hành từng bước
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {roleGuide.workflowSteps.map((ws) => (
                  <div
                    key={ws.step}
                    className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50/60 to-white p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-indigo-600 text-white font-black flex items-center justify-center">
                          {ws.step}
                        </span>
                        <span className="font-extrabold text-slate-900">{ws.title}</span>
                      </div>
                      <p className="text-slate-600 leading-relaxed">{ws.detail}</p>
                    </div>
                    {ws.route && (
                      <Link
                        href={ws.route}
                        className="self-start px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px] inline-flex items-center gap-1"
                      >
                        Đi tới trang <ArrowRight className="w-3 h-3" />
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Page-by-page guide for this role */}
            <div className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-4">
              <div className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                <Compass className="w-4 h-4 text-cyan-600" /> Hướng dẫn chi tiết từng trang thuộc chức vụ này ({rolePages.length} trang)
              </div>
              <div className="space-y-3 text-xs">
                {rolePages.map((pg) => (
                  <div key={pg.pathPrefix} className="rounded-2xl border border-slate-200 p-4 space-y-2.5 bg-slate-50/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-sm text-slate-900">{pg.title}</h3>
                        <p className="text-slate-600">{pg.purpose}</p>
                      </div>
                      <Link
                        href={pg.pathPrefix}
                        className="px-3 py-1.5 rounded-xl bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700 font-bold inline-flex items-center gap-1"
                      >
                        Mở trang <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                    <ol className="list-decimal pl-4 space-y-1 text-slate-700">
                      {pg.howToUse.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ol>
                    {pg.tips.length > 0 && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-amber-900 flex items-start gap-2">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{pg.tips.join(" • ")}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
