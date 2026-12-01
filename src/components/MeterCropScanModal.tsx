"use client";

import React, { useRef, useState } from "react";
import { X, ScanLine, Crop, CheckCircle2, Loader2 } from "lucide-react";
import { scanMeterReadingFromImage, type MeterCropRect, type MeterScanResult } from "@/lib/smartScan";

interface MeterCropScanModalProps {
  open: boolean;
  imgUrl: string;
  sourceFile?: File | null;
  meterType: "ELECTRIC" | "WATER";
  label: string;
  onClose: () => void;
  onScanned: (result: MeterScanResult) => void;
}

export function MeterCropScanModal({
  open,
  imgUrl,
  sourceFile,
  meterType,
  label,
  onClose,
  onScanned,
}: MeterCropScanModalProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [rect, setRect] = useState<MeterCropRect>({ x: 0.28, y: 0.36, width: 0.44, height: 0.18 });
  const [scanning, setScanning] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [errorText, setErrorText] = useState("");

  if (!open || !imgUrl) return null;

  function getNormalizedPoint(clientX: number, clientY: number) {
    const el = imgRef.current;
    if (!el) return { x: 0, y: 0 };
    const box = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (clientX - box.left) / Math.max(1, box.width)));
    const y = Math.max(0, Math.min(1, (clientY - box.top) / Math.max(1, box.height)));
    return { x, y };
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    setDragStart(pt);
    setRect({ x: pt.x, y: pt.y, width: 0.02, height: 0.02 });
    setErrorText("");
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragStart) return;
    const pt = getNormalizedPoint(e.clientX, e.clientY);
    const x = Math.min(dragStart.x, pt.x);
    const y = Math.min(dragStart.y, pt.y);
    const width = Math.max(0.03, Math.abs(pt.x - dragStart.x));
    const height = Math.max(0.03, Math.abs(pt.y - dragStart.y));
    setRect({ x, y, width, height });
  }

  function handlePointerUp() {
    setDragStart(null);
  }

  async function handleRunCropScan() {
    setScanning(true);
    setErrorText("");
    setStatusText("Đang chuẩn bị vùng ảnh...");
    try {
      let fileToScan = sourceFile || null;
      if (!fileToScan) {
        const res = await fetch(imgUrl);
        const blob = await res.blob();
        fileToScan = new File([blob], "meter-crop.png", { type: blob.type || "image/png" });
      }
      const result = await scanMeterReadingFromImage(
        fileToScan,
        meterType,
        (pct, msg) => setStatusText(`${msg} (${pct}%)`),
        rect
      );
      onScanned(result);
      if (result.reading !== null && result.status !== "error") {
        onClose();
      } else {
        setErrorText(
          result.errorReason ||
            "Chưa nhận diện rõ dãy số trong khung vừa chọn. Hãy kéo khung sát hơn vào đúng hàng chữ số rồi thử lại."
        );
      }
    } catch {
      setErrorText("Không thể quét vùng ảnh này, vui lòng thử lại hoặc nhập tay.");
    } finally {
      setScanning(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <Crop className="w-4 h-4 text-indigo-600" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Khoanh vùng số để quét chuẩn — {label}</h3>
              <p className="text-[11px] text-slate-500">
                Kéo chuột khoanh sát vào đúng dãy số trên mặt đồng hồ (bỏ qua mã vạch &amp; chữ nhãn)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 bg-slate-900/5">
          <div
            className="relative mx-auto w-fit max-h-[58vh] select-none touch-none overflow-hidden rounded-xl border border-slate-300 bg-slate-950 cursor-crosshair"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              ref={imgRef}
              src={imgUrl}
              alt={label}
              draggable={false}
              className="max-h-[56vh] w-auto object-contain block pointer-events-none"
            />
            <div
              className="absolute border-2 border-cyan-400 bg-cyan-400/20 shadow-[0_0_0_9999px_rgba(15,23,42,0.45)] pointer-events-none"
              style={{
                left: `${rect.x * 100}%`,
                top: `${rect.y * 100}%`,
                width: `${rect.width * 100}%`,
                height: `${rect.height * 100}%`,
              }}
            >
              <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-cyan-500 text-white text-[10px] font-bold whitespace-nowrap">
                Vùng quét số
              </span>
            </div>
          </div>

          {statusText && scanning && (
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{statusText}</span>
            </div>
          )}

          {errorText && (
            <div className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              {errorText}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500">
              Mẹo: Khoanh vừa khít hàng số (VD: <code className="font-mono font-bold text-slate-700">01428</code>), không dính viền đen dày.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={scanning}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleRunCropScan}
                disabled={scanning}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 text-white text-xs font-extrabold shadow-sm hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ScanLine className="w-3.5 h-3.5" />}
                Quét vùng đã chọn
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
