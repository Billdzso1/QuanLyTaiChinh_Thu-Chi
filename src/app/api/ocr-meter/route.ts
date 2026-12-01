import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

const SYSTEM_PROMPT = `Bạn là hệ thống AI OCR chuyên đọc chỉ số đồng hồ Điện và Nước tại Việt Nam.
Chỉ tập trung đọc dãy số chỉ số tiêu thụ hiện tại (kWh đối với đồng hồ điện, m³ đối với đồng hồ nước).

QUY TẮC ĐỌC SỐ CỰC KỲ QUAN TRỌNG:
1. Đối với công tơ điện/nước cơ 5 hoặc 6 chữ số:
   - Chỉ lấy phần số nguyên màu đen (hoặc nền đen chữ trắng).
   - BỎ QUA hoàn toàn 1 chữ số thập phân cuối cùng thường nằm trong khung viền màu đỏ / nền đỏ hoặc sau dấu phẩy.
   - Đối với đồng hồ điện tử LCD có dấu chấm thập phân: giữ đúng phần nguyên kWh (hoặc làm tròn nếu là chỉ số kWh chính).
2. Loại bỏ các số 0 vô nghĩa ở đầu khi trả về trường "value" dạng số nguyên (ví dụ: đọc được "01452" ở "rawText" thì "value" là 1452).
3. Bỏ qua mọi thông số nhiễu trên mặt đồng hồ như: số seri (No., Serial, S/N), mã vạch, năm sản xuất, 220V, 5(20)A, 10(40)A, 50Hz, kWh, rev/kWh, m³, PN16, x0.1, x0.01.
4. Nếu ảnh quá mờ, bị lóa đèn flash che mất số, góc chụp quá nghiêng hoặc không thấy mặt số đồng hồ, bắt buộc trả về:
   { "success": false, "error": "Ảnh mờ hoặc không nhận diện được mặt số, vui lòng chụp lại" }

BẮT BUỘC CHỈ TRẢ VỀ JSON THUẦN TÚY (Structured Output), KHÔNG GIẢI THÍCH DÀI DÒNG:
Khi thành công:
{ "success": true, "value": 1452, "rawText": "01452", "confidence": "high" }
Khi thất bại:
{ "success": false, "error": "Ảnh mờ hoặc không nhận diện được mặt số, vui lòng chụp lại" }`;

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      success: false,
      configured: false,
      error: "Chưa cấu hình GEMINI_API_KEY trên máy chủ",
    });
  }

  try {
    let base64 = "";
    let mimeType = "image/jpeg";
    let meterType = "electricity";

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      const json = await req.json();
      const rawB64 = String(json.imageBase64 || "");
      const dataUrlMatch = rawB64.match(/^data:([^;]+);base64,(.+)$/);
      if (dataUrlMatch) {
        mimeType = dataUrlMatch[1];
        base64 = dataUrlMatch[2];
      } else {
        base64 = rawB64;
        if (json.mimeType) mimeType = String(json.mimeType);
      }
      meterType = String(json.type || "electricity").toLowerCase();
    } else {
      const formData = await req.formData();
      const file = formData.get("file");
      meterType = String(formData.get("type") || formData.get("meterType") || "electricity").toLowerCase();
      if (!(file instanceof File)) {
        return NextResponse.json(
          { success: false, configured: true, error: "Thiếu ảnh đồng hồ" },
          { status: 400 }
        );
      }
      const bytes = await file.arrayBuffer();
      base64 = Buffer.from(bytes).toString("base64");
      mimeType = file.type || "image/jpeg";
    }

    if (!base64) {
      return NextResponse.json(
        { success: false, configured: true, error: "Dữ liệu ảnh trống" },
        { status: 400 }
      );
    }

    const typeLabel =
      meterType === "water"
        ? "ĐỒNG HỒ NƯỚC (đơn vị m³, bỏ qua phần số đỏ/thập phân)"
        : "CÔNG TƠ ĐIỆN (đơn vị kWh, bỏ qua ô thập phân viền đỏ/nền đỏ)";

    const payload = JSON.stringify({
      systemInstruction: {
        parts: [{ text: SYSTEM_PROMPT }],
      },
      contents: [
        {
          parts: [
            { text: `Hãy đọc chỉ số trên ảnh ${typeLabel} và trả về đúng JSON theo quy tắc.` },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 256,
        responseMimeType: "application/json",
      },
    });

    const geminiModels = [
      "gemini-3-flash-preview",
      "gemini-flash-lite-latest",
      "gemini-3.1-flash-lite",
      "gemini-2.5-flash",
    ];

    let res: Response | null = null;
    let lastStatus = 0;
    for (const model of geminiModels) {
      const attempt = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
        }
      );
      if (attempt.ok) {
        res = attempt;
        break;
      }
      lastStatus = attempt.status;
    }

    if (!res || !res.ok) {
      return NextResponse.json({
        success: false,
        configured: true,
        error: `Không kết nối được AI OCR (HTTP ${lastStatus || "network"})`,
      });
    }

    const data = await res.json();
    const text: string = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";

    let parsed: {
      success?: boolean;
      value?: number | string;
      rawText?: string;
      confidence?: string;
      error?: string;
    } | null = null;

    try {
      parsed = JSON.parse(text);
    } catch {
      const m = text.match(/\{[\s\S]*\}/);
      if (m) {
        try {
          parsed = JSON.parse(m[0]);
        } catch {
          parsed = null;
        }
      }
    }

    if (!parsed || parsed.success === false) {
      return NextResponse.json({
        success: false,
        configured: true,
        error:
          parsed?.error ||
          "Ảnh mờ hoặc không nhận diện được mặt số, vui lòng chụp lại",
      });
    }

    const rawDigits = String(parsed.rawText ?? parsed.value ?? "").trim();
    const numericVal = Number(String(parsed.value ?? rawDigits).replace(/[^\d.]/g, ""));
    const intValue = Number.isFinite(numericVal) ? Math.round(numericVal) : NaN;

    if (!Number.isFinite(intValue) || intValue < 0) {
      return NextResponse.json({
        success: false,
        configured: true,
        error: "Ảnh mờ hoặc không nhận diện được mặt số, vui lòng chụp lại",
      });
    }

    return NextResponse.json({
      success: true,
      configured: true,
      value: intValue,
      rawText: rawDigits || String(intValue),
      confidence: parsed.confidence || "high",
    });
  } catch {
    return NextResponse.json({
      success: false,
      configured: true,
      error: "Ảnh mờ hoặc không nhận diện được mặt số, vui lòng chụp lại",
    });
  }
}
