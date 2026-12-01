import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

const SYSTEM_PROMPT = `Bạn là hệ thống AI OCR chuyên đọc chỉ số đồng hồ Điện và Nước tại Việt Nam.
Chỉ tập trung đọc dãy số chỉ số tiêu thụ hiện tại (kWh đối với đồng hồ điện, m³ đối với đồng hồ nước).

QUY TẮC ĐỌC SỐ CỰC KỲ QUAN TRỌNG:
1. **LUÔN ƯU TIÊN ĐỌC CHỈ SỐ — KHÔNG TỪ CHỐI NHẦM:**
   - Kể cả khi ảnh chụp hơi nghiêng/xéo, có ánh sáng phản chiếu nhẹ trên nắp nhựa trong suốt, hoặc tem kiểm định (VD: tem VN N321) che mất chữ số 0 ngoài cùng bên trái, bạn VẪN PHẢI đọc chính xác các chữ số nhìn thấy trên thanh lăn.
   - CHỈ trả về "success": false khi toàn bộ dãy số bị che khuất hoàn toàn, tối đen không thấy gì, hoặc ảnh hoàn toàn không phải đồng hồ điện/nước.
2. **Đối với công tơ điện/nước cơ 5 hoặc 6 chữ số (như EMIC CV140...):**
   - Thanh lăn có các ô nền đen chữ trắng (hàng chục nghìn, nghìn, trăm, chục, đơn vị) và 1 ô cuối cùng bên phải có viền đỏ / nền đỏ (hàng 1/10).
   - CHỈ lấy phần số nguyên trên các ô nền đen chữ trắng. BỎ QUA hoàn toàn ô cuối cùng có viền đỏ / nền đỏ hoặc sau dấu phẩy.
   - Nếu bánh răng số đang lăn dở giữa 2 số: lấy số nhỏ hơn (trừ khi hàng đơn vị bên phải đã quay qua 0 ở mức 0, 1, 2 thì lấy số lớn hơn).
   - Đối với đồng hồ điện tử LCD có dấu chấm thập phân: giữ đúng phần nguyên kWh.
3. **Loại bỏ số 0 vô nghĩa ở đầu** khi trả về trường "value" dạng số nguyên (ví dụ: đọc được "00241" hoặc "0241" -> "rawText": "00241", "value": 241).
4. **Bỏ qua mọi thông số nhiễu** trên mặt đồng hồ như: số tem (350793, 350881), Số SX / Serial (20430197, 20429986), mã vạch, năm sản xuất (2020), 220V, 10(40)A, 5(20)A, 50Hz, kWh, 450 vòng/kWh, m³, PN16.

BẮT BUỘC CHỈ TRẢ VỀ JSON THUẦN TÚY (Structured Output), KHÔNG GIẢI THÍCH DÀI DÒNG:
Khi đọc được (kể cả khi ảnh hơi nghiêng/xéo):
{ "success": true, "value": 241, "rawText": "00241", "confidence": "high" }
Chỉ khi hoàn toàn không thấy số nào:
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

    const buildPayload = (includeThinkingBudget: boolean) =>
      JSON.stringify({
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
          maxOutputTokens: 1024,
          responseMimeType: "application/json",
          ...(includeThinkingBudget ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
        },
      });

    const geminiModels = [
      { model: "gemini-3-flash-preview", thinkingBudgetZero: true },
      { model: "gemini-flash-lite-latest", thinkingBudgetZero: false },
      { model: "gemini-3.1-flash-lite", thinkingBudgetZero: false },
      { model: "gemini-2.5-flash", thinkingBudgetZero: false },
    ];

    let res: Response | null = null;
    let lastStatus = 0;
    for (const item of geminiModels) {
      const attempt = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${item.model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: buildPayload(item.thinkingBudgetZero),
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
