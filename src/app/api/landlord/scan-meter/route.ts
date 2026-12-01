import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

function buildMeterOcrPrompt(meterTypeHint: string): string {
  const hintLabel =
    meterTypeHint === "WATER"
      ? "ĐỒNG HỒ NƯỚC (WATER)"
      : "ĐỒNG HỒ ĐIỆN (ELECTRIC)";

  return `Bạn là hệ thống AI chuyên trích xuất dữ liệu OCR từ hình ảnh đồng hồ đo chỉ số điện và nước (bao gồm cả đồng hồ cơ truyền thống và đồng hồ điện tử hiện đại).
Ngữ cảnh ô đang nhập trên hệ thống: ${hintLabel}.

### NHIỆM VỤ:
Phân tích hình ảnh được cung cấp, xác định loại đồng hồ và trích xuất chính xác chỉ số tiêu thụ hiện tại cùng các thông tin nhận dạng đi kèm.

### QUY TẮC ĐỌC CHỈ SỐ (RẤT QUAN TRỌNG):
1. **Phân biệt loại đồng hồ:**
   - **Đồng hồ điện (ELECTRIC):** Thường có đơn vị kWh, ký hiệu sóng sin, hoặc thông số V, A, Hz.
   - **Đồng hồ nước (WATER):** Thường có đơn vị m³ (mét khối), ký hiệu x0.1, x0.01, PN16, hoặc các bánh răng kim quay nhỏ màu đỏ.
   - Nếu ảnh rõ ràng là loại đồng hồ ngược với ngữ cảnh hoặc hoàn toàn không phải đồng hồ điện/nước, trả về status="error" và nêu rõ lý do.

2. **Xử lý dãy số (Đồng hồ cơ & điện tử):**
   - **Đối với đồng hồ nước cơ học:** Chỉ lấy phần số nguyên (thường là 4 hoặc 5 chữ số đầu tiên có **nền đen, chữ trắng**). **BỎ QUA** hoàn toàn các chữ số có **nền đỏ / chữ đỏ** hoặc nằm sau dấu phẩy (đây là phần thập phân/lít lẻ).
   - **Đối với đồng hồ điện cơ học:** Lấy toàn bộ dãy số trên thanh lăn (thường 5-6 chữ số). Nếu chữ số cuối cùng có khung viền đỏ hoặc nền đỏ khác biệt, đó là hàng thập phân (1/10 kWh) -> ngăn cách bằng dấu chấm \`.\` (ví dụ: 12345.6). Nếu cùng màu, lấy toàn bộ số nguyên.
   - **Đối với đồng hồ điện tử (LCD):** Đọc đúng giá trị hiển thị tại màn hình chính có kèm đơn vị kWh (hoặc mã OBIS 1.8.0 nếu đồng hồ nhiều biểu giá tự động nhảy màn hình). Giữ nguyên dấu thập phân nếu có.
   - **Xử lý số đang lăn dở (Đồng hồ cơ cũ):** Nếu một bánh răng số đang ở trạng thái chuyển tiếp giữa hai số (ví dụ giữa 4 và 5), hãy lấy số nhỏ hơn (số 4), trừ khi chữ số ngay bên phải nó đã vượt qua số 0 (đang ở 0, 1, 2) thì lấy số lớn hơn (số 5).

3. **Số Serial / Mã công tơ:**
   - Tìm dãy số in trên thân/mặt đồng hồ (thường có chữ No., Serial, S/N, hoặc dưới mã vạch) để đối chiếu đúng phòng/hộ gia đình. Không nhầm số Serial với chỉ số tiêu thụ.

4. **Đánh giá chất lượng ảnh:**
   - Nếu ảnh bị mờ, lóa đèn flash che mất số, góc chụp quá nghiêng không đọc được chữ số hoặc không phải đồng hồ điện/nước, trả về status: "error" và nêu rõ reason bằng tiếng Việt để người dùng chụp lại.

### ĐỊNH DẠNG JSON TRẢ VỀ (chỉ trả về JSON hợp lệ):
{
  "status": "ok" | "error",
  "detectedMeterType": "ELECTRIC" | "WATER" | "UNKNOWN",
  "displayType": "MECHANICAL" | "ELECTRONIC_LCD" | "UNKNOWN",
  "reading": number | null,
  "unit": "kWh" | "m3" | "",
  "serialNumber": string | null,
  "reason": string
}`;
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ configured: false, reading: null });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const meterType = String(formData.get("meterType") || "ELECTRIC").toUpperCase();
    if (!(file instanceof File)) {
      return NextResponse.json({ configured: true, status: "error", reading: null, error: "Thiếu ảnh" }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const base64 = Buffer.from(bytes).toString("base64");
    const mimeType = file.type || "image/png";
    const prompt = buildMeterOcrPrompt(meterType);

    const geminiModels = [
      "gemini-3-flash-preview",
      "gemini-flash-lite-latest",
      "gemini-3.1-flash-lite",
      "gemini-3.5-flash",
      "gemini-3.8-flash",
    ];
    const requestPayload = JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 512,
        responseMimeType: "application/json",
      },
    });

    let res: Response | null = null;
    let lastErrStatus = 0;
    for (const model of geminiModels) {
      const attempt = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: requestPayload,
        }
      );
      if (attempt.ok) {
        res = attempt;
        break;
      }
      lastErrStatus = attempt.status;
    }

    if (!res || !res.ok) {
      return NextResponse.json({
        configured: true,
        status: "error",
        reading: null,
        reason: `Không kết nối được AI OCR (HTTP ${lastErrStatus || "network"}).`,
      });
    }

    const data = await res.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";

    let parsed: {
      status?: string;
      detectedMeterType?: string;
      displayType?: string;
      reading?: number | string | null;
      unit?: string;
      serialNumber?: string | null;
      reason?: string;
    } | null = null;

    try {
      parsed = JSON.parse(rawText);
    } catch {
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          parsed = JSON.parse(jsonMatch[0]);
        } catch {
          parsed = null;
        }
      }
    }

    if (parsed) {
      const status = parsed.status === "error" ? "error" : "ok";
      let reading: number | null = null;
      if (parsed.reading !== null && parsed.reading !== undefined && parsed.reading !== "") {
        const num = Number(String(parsed.reading).replace(",", "."));
        if (Number.isFinite(num) && num >= 0) {
          reading = num;
        }
      }
      const serialNumber =
        parsed.serialNumber && String(parsed.serialNumber).trim()
          ? String(parsed.serialNumber).trim()
          : null;

      return NextResponse.json({
        configured: true,
        status: status === "error" || reading === null ? "error" : "ok",
        detectedMeterType: parsed.detectedMeterType || "UNKNOWN",
        displayType: parsed.displayType || "UNKNOWN",
        reading: status === "error" ? null : reading,
        unit: parsed.unit || (meterType === "WATER" ? "m3" : "kWh"),
        serialNumber,
        reason: parsed.reason ? String(parsed.reason) : "",
        rawText,
        candidates: status !== "error" && reading !== null ? [reading] : [],
      });
    }

    // Fallback nếu model trả text thường
    const match = rawText.match(/\d+(?:[.,]\d+)?/);
    const reading = match ? Number(match[0].replace(",", ".")) : null;

    return NextResponse.json({
      configured: true,
      status: reading !== null && Number.isFinite(reading) ? "ok" : "error",
      reading: reading !== null && Number.isFinite(reading) ? reading : null,
      rawText,
      candidates: reading !== null && Number.isFinite(reading) ? [reading] : [],
    });
  } catch {
    return NextResponse.json({ configured: true, status: "error", reading: null, reason: "Lỗi xử lý ảnh đồng hồ." });
  }
}
