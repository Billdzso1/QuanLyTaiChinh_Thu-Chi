import XLSX from "xlsx-js-style";

const HEADER_LABELS: Record<string, string> = {
  Thang: "Tháng",
  Phong: "Phòng / Tòa nhà",
  Quan: "Quận",
  KhachThue: "Khách thuê",
  SDTKhach: "SĐT Khách",
  ChuTro: "Chủ trọ",
  TienPhong: "Tiền phòng (đ)",
  DienTieuThu_kWh: "Điện tiêu thụ (kWh)",
  TienDien: "Tiền điện (đ)",
  NuocTieuThu_m3: "Nước tiêu thụ (m³)",
  TienNuoc: "Tiền nước (đ)",
  PhiDV: "Phí DV (đ)",
  TongCong: "Tổng cộng (đ)",
  TrangThai: "Trạng thái",
  DoanhThu: "Doanh thu (đ)",
  ChiPhi: "Chi phí (đ)",
  LoiNhuan: "Lợi nhuận (đ)",
};

function isMoneyColumn(key: string): boolean {
  return /tien|phi|tong|gia|luong|doanhthu|chiphi|loinhuan|coc|thu|chi|amount|total|price|rent|cost|fee/i.test(
    key
  );
}

function getStatusCellStyle(val: string) {
  const v = val.toLowerCase();
  if (v.includes("đã thu") || v.includes("đã thanh toán") || v.includes("hoàn thành") || v.includes("đã duyệt") || v.includes("đã sửa")) {
    return {
      fill: { fgColor: { rgb: "DCFCE7" } },
      font: { bold: true, color: { rgb: "166534" }, sz: 10 },
      alignment: { horizontal: "center", vertical: "center" },
    };
  }
  if (v.includes("quá hạn") || v.includes("từ chối") || v.includes("hủy") || v.includes("bảo trì")) {
    return {
      fill: { fgColor: { rgb: "FEE2E2" } },
      font: { bold: true, color: { rgb: "991B1B" }, sz: 10 },
      alignment: { horizontal: "center", vertical: "center" },
    };
  }
  if (v.includes("chưa thu") || v.includes("chờ") || v.includes("đang xử lý") || v.includes("cọc")) {
    return {
      fill: { fgColor: { rgb: "FEF3C7" } },
      font: { bold: true, color: { rgb: "92400E" }, sz: 10 },
      alignment: { horizontal: "center", vertical: "center" },
    };
  }
  return null;
}

export function exportToExcel<T extends Record<string, unknown>>(
  rows: T[],
  fileName: string,
  sheetName = "BaoCao"
) {
  const workbook = XLSX.utils.book_new();
  if (!rows || rows.length === 0) {
    const emptyWs = XLSX.utils.aoa_to_sheet([["Không có dữ liệu để xuất"]]);
    XLSX.utils.book_append_sheet(workbook, emptyWs, sheetName);
    XLSX.writeFile(workbook, `${fileName}.xlsx`);
    return;
  }

  const keys = Object.keys(rows[0]);
  const colCount = keys.length;
  const nowStr = new Date().toLocaleDateString("vi-VN");

  const thinBorder = {
    top: { style: "thin", color: { rgb: "CBD5E1" } },
    bottom: { style: "thin", color: { rgb: "CBD5E1" } },
    left: { style: "thin", color: { rgb: "CBD5E1" } },
    right: { style: "thin", color: { rgb: "CBD5E1" } },
  };

  // Row 0: Title Banner
  const titleRow = keys.map((_, idx) => ({
    v: idx === 0 ? `NDAHOME — BÁO CÁO CHI TIẾT (${sheetName.toUpperCase()})` : "",
    t: "s",
    s: {
      fill: { fgColor: { rgb: "1E1B4B" } },
      font: { bold: true, color: { rgb: "FFFFFF" }, sz: 13 },
      alignment: { horizontal: "center", vertical: "center" },
    },
  }));

  // Row 1: Subtitle
  const subRow = keys.map((_, idx) => ({
    v: idx === 0 ? `Ngày xuất: ${nowStr} • Tổng số bản ghi: ${rows.length}` : "",
    t: "s",
    s: {
      fill: { fgColor: { rgb: "E0F2FE" } },
      font: { italic: true, color: { rgb: "0369A1" }, sz: 10 },
      alignment: { horizontal: "center", vertical: "center" },
    },
  }));

  // Row 2: Column Headers
  const headerRow = keys.map((k) => ({
    v: HEADER_LABELS[k] || k,
    t: "s",
    s: {
      fill: { fgColor: { rgb: "3730A3" } },
      font: { bold: true, color: { rgb: "FFFFFF" }, sz: 11 },
      alignment: { horizontal: "center", vertical: "center", wrapText: true },
      border: {
        top: { style: "medium", color: { rgb: "1E1B4B" } },
        bottom: { style: "medium", color: { rgb: "1E1B4B" } },
        left: { style: "thin", color: { rgb: "6366F1" } },
        right: { style: "thin", color: { rgb: "6366F1" } },
      },
    },
  }));

  const colSums = new Array<number>(colCount).fill(0);
  const colIsNumeric = keys.map((k) =>
    rows.some((r) => typeof r[k] === "number" && Number.isFinite(r[k] as number)) && isMoneyColumn(k)
  );

  // Data rows
  const dataRows = rows.map((row, rIdx) => {
    const zebraFill = rIdx % 2 === 0 ? "FFFFFF" : "F1F5F9";
    return keys.map((k, cIdx) => {
      const rawVal = row[k];
      const isNum = typeof rawVal === "number" && Number.isFinite(rawVal);
      if (isNum && colIsNumeric[cIdx]) {
        colSums[cIdx] += rawVal as number;
      }

      const strVal = rawVal === null || rawVal === undefined ? "" : String(rawVal);
      const statusStyle = !isNum ? getStatusCellStyle(strVal) : null;
      const isTotalCol = /tongcong|loinhuan|total/i.test(k);

      return {
        v: isNum ? rawVal : strVal,
        t: isNum ? "n" : "s",
        s: statusStyle
          ? { ...statusStyle, border: thinBorder }
          : {
              fill: { fgColor: { rgb: isTotalCol ? "ECFDF5" : zebraFill } },
              font: {
                bold: isTotalCol,
                color: { rgb: isTotalCol ? "047857" : "0F172A" },
                sz: 10,
              },
              alignment: {
                horizontal: isNum ? "right" : "left",
                vertical: "center",
              },
              border: thinBorder,
              ...(isNum ? { numFmt: "#,##0" } : {}),
            },
      };
    });
  });

  // Summary total row
  const hasAnySum = colIsNumeric.some(Boolean);
  const totalRow = hasAnySum
    ? keys.map((k, cIdx) => {
        if (cIdx === 0) {
          return {
            v: "TỔNG CỘNG",
            t: "s",
            s: {
              fill: { fgColor: { rgb: "EEF2FF" } },
              font: { bold: true, color: { rgb: "1E1B4B" }, sz: 11 },
              alignment: { horizontal: "center", vertical: "center" },
              border: thinBorder,
            },
          };
        }
        if (colIsNumeric[cIdx]) {
          return {
            v: colSums[cIdx],
            t: "n",
            s: {
              fill: { fgColor: { rgb: "EEF2FF" } },
              font: { bold: true, color: { rgb: /tongcong|loinhuan|total/i.test(k) ? "047857" : "1E1B4B" }, sz: 11 },
              alignment: { horizontal: "right", vertical: "center" },
              border: thinBorder,
              numFmt: "#,##0",
            },
          };
        }
        return {
          v: "",
          t: "s",
          s: {
            fill: { fgColor: { rgb: "EEF2FF" } },
            border: thinBorder,
          },
        };
      })
    : null;

  const aoa = [titleRow, subRow, headerRow, ...dataRows, ...(totalRow ? [totalRow] : [])];
  const worksheet = XLSX.utils.aoa_to_sheet(aoa);

  // Merge banner rows across all columns
  worksheet["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: colCount - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: colCount - 1 } },
  ];

  // Auto-fit column widths
  worksheet["!cols"] = keys.map((k, cIdx) => {
    const headerText = HEADER_LABELS[k] || k;
    let maxLen = headerText.length;
    for (const r of rows) {
      const val = r[k];
      const len =
        typeof val === "number"
          ? val.toLocaleString("en-US").length
          : String(val ?? "").length;
      if (len > maxLen) maxLen = len;
    }
    if (colIsNumeric[cIdx]) {
      const sumLen = colSums[cIdx].toLocaleString("en-US").length;
      if (sumLen > maxLen) maxLen = sumLen;
    }
    return { wch: Math.min(44, Math.max(13, maxLen + 5)) };
  });

  worksheet["!rows"] = [
    { hpt: 28 },
    { hpt: 20 },
    { hpt: 26 },
    ...rows.map(() => ({ hpt: 22 })),
    ...(totalRow ? [{ hpt: 25 }] : []),
  ];

  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, `${fileName}.xlsx`);
}
