import { formatVND } from "@/lib/finance";
import type { TierBreakdownLine } from "@/lib/utilityTiers";

export interface UtilityBillPrintData {
  monthKey: string;
  roomLabel: string;
  propertyName?: string;
  roomNumber?: string;
  district?: string;
  address?: string;
  floor?: number;
  area?: number;
  landlordName?: string;
  landlordPhone?: string;
  tenantName?: string;
  tenantPhone?: string;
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
  totalAmount: number;
  isPaid: boolean;
  note?: string;
  pricingMode?: "FIXED" | "TIERED";
  elecCost?: number;
  waterCost?: number;
  elecBreakdown?: TierBreakdownLine[];
  waterBreakdown?: TierBreakdownLine[];
  includeElectricPhotos?: boolean;
  includeWaterPhotos?: boolean;
  bankCode?: string;
  accountNo?: string;
  accountName?: string;
}

function esc(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function resolveImgSrc(url?: string | null): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) {
    return url;
  }
  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${url.startsWith("/") ? "" : "/"}${url}`;
  }
  return url;
}

export function buildUtilityBillHtml(data: UtilityBillPrintData): string {
  const elecDiff = Math.max(0, data.newElectric - data.oldElectric);
  const elecCost = data.elecCost !== undefined ? data.elecCost : elecDiff * data.electricRate;
  const waterDiff = Math.max(0, data.newWater - data.oldWater);
  const waterCost =
    data.waterCost !== undefined
      ? data.waterCost
      : data.waterBillingType === "PER_PERSON"
        ? (data.waterPeople ?? 1) * data.waterRate
        : waterDiff * data.waterRate;

  const bankCode = data.bankCode || "TCB";
  const accountNo = data.accountNo || "55366";
  const accountName = data.accountName || "CÔNG TY TNHH DỊCH VỤ NDAHOME";
  const addInfo = `TIEN PHONG ${data.monthKey} ${data.roomLabel}`.slice(0, 50);
  const qrUrl = `https://img.vietqr.io/image/${bankCode}-${accountNo}-compact2.png?amount=${Math.max(
    0,
    Math.round(data.totalAmount)
  )}&addInfo=${encodeURIComponent(addInfo)}&accountName=${encodeURIComponent(accountName)}`;

  const oldElecSrc = resolveImgSrc(data.oldElectricImg);
  const newElecSrc = resolveImgSrc(data.newElectricImg);
  const oldWaterSrc = resolveImgSrc(data.oldWaterImg);
  const newWaterSrc = resolveImgSrc(data.newWaterImg);

  const showElec = data.includeElectricPhotos !== false;
  const showWater = data.includeWaterPhotos !== false;
  const hasElecPhotos = showElec && Boolean(oldElecSrc || newElecSrc);
  const hasWaterPhotos = showWater && Boolean(oldWaterSrc || newWaterSrc);

  const addressLine = [data.address, data.district].filter(Boolean).join(", ");
  const roomSpecLine = [
    data.roomNumber ? `Phòng ${data.roomNumber}` : data.roomLabel,
    data.floor ? `Tầng ${data.floor}` : "",
    data.area ? `${data.area}m²` : "",
  ]
    .filter(Boolean)
    .join(" • ");

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Hoa_Don_Dien_Nuoc_${esc(data.monthKey)}_${esc(data.roomLabel)}</title>
  <style>
    @page { size: A4 portrait; margin: 11mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { font-family: "Segoe UI", Arial, sans-serif; color: #3b2a1a; margin: 0; padding: 0; font-size: 12.5px; line-height: 1.45; background: #fff; }
    .sheet { border: 2px solid #9a7b56; border-radius: 14px; padding: 20px 22px; background: #fcf7ee; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 2px solid #c2a37a; padding-bottom: 12px; margin-bottom: 14px; }
    .title { font-size: 18px; font-weight: 800; text-transform: uppercase; margin: 0; color: #4a331d; letter-spacing: 0.2px; }
    .sub { font-size: 12px; color: #755b40; margin-top: 3px; }
    .badge { background: ${data.isPaid ? "#dcfce7" : "#f3e3c9"}; color: ${data.isPaid ? "#166534" : "#7c4a15"}; border: 1px solid ${data.isPaid ? "#86efac" : "#d4b07f"}; padding: 5px 12px; border-radius: 999px; font-weight: 800; font-size: 11px; white-space: nowrap; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 14px; }
    .info-card { background: #f5ebd9; border: 1px solid #dcc7a8; border-radius: 10px; padding: 10px 12px; }
    .info-card-title { font-size: 11px; font-weight: 800; text-transform: uppercase; color: #7c562c; margin-bottom: 4px; letter-spacing: 0.3px; }
    .info-row { font-size: 12px; color: #4a3622; margin-top: 2px; }
    table { width: 100%; border-collapse: collapse; margin: 12px 0; }
    th, td { border: 1px solid #d9c5a7; padding: 8px 11px; text-align: left; }
    td { background: #fffdf8; }
    th { background: #e6d4b8; font-size: 11.5px; color: #3d2914; font-weight: 800; }
    .right { text-align: right; font-weight: 700; }
    .total-row td { background: #efe0c6; font-size: 14.5px; font-weight: 800; color: #4a3015; border-top: 2px solid #9a7b56; }
    .meters-section { margin-top: 14px; border: 1px solid #dcc7a8; border-radius: 12px; padding: 12px; background: #f5ebd9; }
    .meters-heading { font-size: 12px; font-weight: 800; color: #4a331d; text-transform: uppercase; margin-bottom: 8px; }
    .meter-pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 8px; }
    .meter-pair:last-child { margin-bottom: 0; }
    .meter-box { background: #fffdf8; border: 1px solid #dcc7a8; border-radius: 10px; padding: 8px; text-align: center; }
    .meter-caption { font-size: 11px; font-weight: 700; color: #4a3622; margin-bottom: 6px; }
    .meter-img-wrap { width: 100%; height: 200px; display: flex; align-items: center; justify-content: center; border-radius: 7px; border: 1px solid #e7d8c1; background: #faf3e6; }
    .meter-img { display: block; width: auto; height: auto; max-width: 100%; max-height: 196px; }
    .meter-empty { width: 100%; height: 135px; display: flex; align-items: center; justify-content: center; border-radius: 7px; border: 1px dashed #cbb38f; background: #faf3e6; color: #8c7355; font-size: 11px; }
    .qr-box { display: flex; align-items: center; gap: 16px; border: 1.5px solid #b59163; background: #f5ebd9; border-radius: 12px; padding: 12px 14px; margin-top: 14px; }
    .qr-img { width: 116px; height: 116px; background: #fff; border-radius: 8px; padding: 4px; border: 1px solid #d9c5a7; object-fit: contain; }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div>
        <h1 class="title">HÓA ĐƠN TIỀN PHÒNG &amp; ĐIỆN NƯỚC HÀNG THÁNG</h1>
        <div class="sub">Khu nhà: <strong>${esc(data.propertyName || data.roomLabel)}</strong> • Kỳ chốt: <strong>Tháng ${esc(data.monthKey)}</strong></div>
      </div>
      <div class="badge">${data.isPaid ? "ĐÃ THANH TOÁN" : "CHỜ THANH TOÁN"}</div>
    </div>

    <div class="info-grid">
      <div class="info-card">
        <div class="info-card-title">Thông tin Phòng &amp; Tòa nhà</div>
        <div class="info-row">Phòng: <strong>${esc(roomSpecLine)}</strong></div>
        ${addressLine ? `<div class="info-row">Địa chỉ: <strong>${esc(addressLine)}</strong></div>` : ""}
        ${data.tenantName ? `<div class="info-row">Khách thuê: <strong>${esc(data.tenantName)}</strong>${data.tenantPhone ? ` (${esc(data.tenantPhone)})` : ""}</div>` : ""}
      </div>
      <div class="info-card">
        <div class="info-card-title">Thông tin Chủ trọ / Quản lý</div>
        <div class="info-row">Chủ trọ: <strong>${esc(data.landlordName || "Quản lý Tòa nhà NDAHOME")}</strong></div>
        <div class="info-row">Số điện thoại: <strong>${esc(data.landlordPhone || accountNo)}</strong></div>
        <div class="info-row">TK nhận thanh toán: <strong>${esc(bankCode)} – ${esc(accountNo)}</strong></div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Khoản mục thanh toán</th>
          <th>Chỉ số Cũ → Mới &amp; Đơn giá</th>
          <th class="right">Thành tiền</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>1. Tiền thuê phòng (${esc(data.monthKey)})</td>
          <td>Theo hợp đồng thuê phòng</td>
          <td class="right">${formatVND(data.roomRent)}</td>
        </tr>
        <tr>
          <td>2. Tiền điện sinh hoạt</td>
          <td>
            Chỉ số cũ: <strong>${data.oldElectric}</strong> → Chỉ số mới: <strong>${data.newElectric}</strong> (${elecDiff} kWh${
              data.pricingMode === "TIERED" ? " • Bậc thang" : ` × ${formatVND(data.electricRate)}/kWh`
            })
            ${
              data.pricingMode === "TIERED" && data.elecBreakdown && data.elecBreakdown.length > 0
                ? `<div style="font-size:11px; color:#475569; margin-top:4px;">${data.elecBreakdown
                    .filter((b) => b.units > 0)
                    .map((b) => `Bậc ${b.tier} (${b.units} kWh × ${formatVND(b.unitPrice)}) = ${formatVND(b.amount)}`)
                    .join(" | ")}</div>`
                : ""
            }
          </td>
          <td class="right">${formatVND(elecCost)}</td>
        </tr>
        <tr>
          <td>3. Tiền nước sinh hoạt</td>
          <td>
            ${
              data.waterBillingType === "PER_PERSON"
                ? `Khoán theo người: <strong>${data.waterPeople ?? 1} người</strong> × ${formatVND(data.waterRate)}/người`
                : `Chỉ số cũ: <strong>${data.oldWater}</strong> → Chỉ số mới: <strong>${data.newWater}</strong> (${waterDiff} m³${
                    data.pricingMode === "TIERED" ? " • Bậc thang" : ` × ${formatVND(data.waterRate)}/m³`
                  })`
            }
            ${
              data.waterBillingType !== "PER_PERSON" && data.pricingMode === "TIERED" && data.waterBreakdown && data.waterBreakdown.length > 0
                ? `<div style="font-size:11px; color:#475569; margin-top:4px;">${data.waterBreakdown
                    .filter((b) => b.units > 0)
                    .map((b) => `Bậc ${b.tier} (${b.units} m³ × ${formatVND(b.unitPrice)}) = ${formatVND(b.amount)}`)
                    .join(" | ")}</div>`
                : ""
            }
          </td>
          <td class="right">${formatVND(waterCost)}</td>
        </tr>
        <tr>
          <td>4. Phí dịch vụ chung (Rác, Wifi, Vệ sinh...)</td>
          <td>Trọn gói hàng tháng</td>
          <td class="right">${formatVND(data.serviceFee)}</td>
        </tr>
        ${
          (data.parkingFee ?? 0) > 0 || (data.vehicleCount ?? 0) > 0
            ? `<tr>
          <td>5. Tiền giữ xe</td>
          <td>${data.vehicleCount ?? 0} xe × 100.000 đ/xe</td>
          <td class="right">${formatVND(data.parkingFee ?? (data.vehicleCount ?? 0) * 100000)}</td>
        </tr>`
            : ""
        }
        ${
          (data.extraFee ?? 0) > 0
            ? `<tr>
          <td>6. Chi phí phát sinh</td>
          <td>${data.note ? esc(data.note) : "Chi phí phát sinh khác"}</td>
          <td class="right">${formatVND(data.extraFee ?? 0)}</td>
        </tr>`
            : ""
        }
        <tr class="total-row">
          <td colspan="2">TỔNG CỘNG CẦN THANH TOÁN</td>
          <td class="right">${formatVND(data.totalAmount)}</td>
        </tr>
      </tbody>
    </table>

    ${data.note ? `<div style="margin:8px 0; padding:8px 12px; background:#f7eddc; border:1px solid #d9c09b; border-radius:8px; font-size:12px; color:#4a331d;"><strong>Ghi chú:</strong> ${esc(data.note)}</div>` : ""}

    ${
      hasElecPhotos || hasWaterPhotos
        ? `<div class="meters-section">
      <div class="meters-heading">Hình ảnh chụp đồng hồ đối chiếu thực tế</div>
      ${
        hasElecPhotos
          ? `<div class="meter-pair">
        <div class="meter-box">
          <div class="meter-caption">⚡ Đồng hồ Điện — Chỉ số CŨ: ${data.oldElectric} kWh</div>
          ${oldElecSrc ? `<div class="meter-img-wrap"><img src="${esc(oldElecSrc)}" alt="Đồng hồ điện cũ" class="meter-img" /></div>` : `<div class="meter-empty">Chưa đính kèm ảnh chỉ số cũ</div>`}
        </div>
        <div class="meter-box">
          <div class="meter-caption">⚡ Đồng hồ Điện — Chỉ số MỚI: ${data.newElectric} kWh</div>
          ${newElecSrc ? `<div class="meter-img-wrap"><img src="${esc(newElecSrc)}" alt="Đồng hồ điện mới" class="meter-img" /></div>` : `<div class="meter-empty">Chưa đính kèm ảnh chỉ số mới</div>`}
        </div>
      </div>`
          : ""
      }
      ${
        hasWaterPhotos
          ? `<div class="meter-pair">
        <div class="meter-box">
          <div class="meter-caption">💧 Đồng hồ Nước — Chỉ số CŨ: ${data.oldWater} m³</div>
          ${oldWaterSrc ? `<div class="meter-img-wrap"><img src="${esc(oldWaterSrc)}" alt="Đồng hồ nước cũ" class="meter-img" /></div>` : `<div class="meter-empty">Chưa đính kèm ảnh chỉ số cũ</div>`}
        </div>
        <div class="meter-box">
          <div class="meter-caption">💧 Đồng hồ Nước — Chỉ số MỚI: ${data.newWater} m³</div>
          ${newWaterSrc ? `<div class="meter-img-wrap"><img src="${esc(newWaterSrc)}" alt="Đồng hồ nước mới" class="meter-img" /></div>` : `<div class="meter-empty">Chưa đính kèm ảnh chỉ số mới</div>`}
        </div>
      </div>`
          : ""
      }
    </div>`
        : ""
    }

    <div class="qr-box">
      <img src="${qrUrl}" alt="VietQR" class="qr-img" />
      <div style="font-size:12px; line-height:1.55;">
        <div style="font-weight:800; color:#6b4621; font-size:13px; margin-bottom:3px;">QUÉT MÃ VIETQR ĐỂ CHUYỂN KHOẢN THANH TOÁN</div>
        <div>Ngân hàng: <strong>${esc(bankCode === "TCB" ? "Techcombank" : bankCode)}</strong> • Số tài khoản: <strong>${esc(accountNo)}</strong></div>
        <div>Chủ tài khoản: <strong>${esc(accountName)}</strong></div>
        <div>Số tiền: <strong style="color:#5b3a17; font-size:13.5px;">${formatVND(data.totalAmount)}</strong></div>
        <div>Nội dung chuyển khoản: <strong>${esc(addInfo)}</strong></div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function printUtilityBillPdf(data: UtilityBillPrintData) {
  const html = buildUtilityBillHtml(data);
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (document.body.contains(iframe)) document.body.removeChild(iframe);
    }, 3000);
  }, 450);
}
