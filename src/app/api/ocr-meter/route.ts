import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

const SYSTEM_PROMPT = `Bạn là hệ thống AI OCR chuyên đọc chỉ số đồng hồ Điện và Nước tại Việt Nam.
NHIỆM VỤ: Tách riêng phần SỐ NGUYÊN (nền đen, chữ trắng) và chữ số THẬP PHÂN MÀU ĐỎ (ô viền đỏ / nền đỏ ngoài cùng bên phải, ký hiệu 1/10 hoặc x0.1).

QUY TẮC BẮT BUỘC:
1. **Trên công tơ điện cơ (như EMIC CV140, 10000 - 1000 - 100 - 10 - 1 - 1/10):**
   - Có 5 ô nền ĐEN chữ TRẮNG ở bên trái (tương ứng hàng 10000, 1000, 100, 10, 1). Đọc từng ô từ trái sang phải vào trường "blackDigits" (ví dụ: "00009", "00590", "00303", "00241").
   - Có 1 ô viền ĐỎ / nền ĐỎ ngoài cùng bên phải (hàng 1/10). Đọc chữ số trong ô đỏ này vào trường "redDecimalDigit" (ví dụ: "4", "7", "9").
   - TUYỆT ĐỐI KHÔNG đưa chữ số màu đỏ vào "blackDigits"! Nếu thấy 6 chữ số liên tiếp trên công tơ cơ thì chữ số thứ 6 là ô đỏ -> chỉ lấy 5 chữ số đầu vào "blackDigits".
   - Kể cả khi ảnh hơi nghiêng/xéo, có phản chiếu nhẹ trên nắp nhựa, hoặc tem kiểm định (VN N321) che nhẹ ô đầu tiên bên trái, vẫn đọc các ô đen nhìn thấy được (ví dụ "00241", "00009").
   - Nếu bánh răng số đang lăn dở giữa 2 số: lấy số nhỏ hơn (trừ khi hàng đơn vị bên phải đã quay qua 0 ở mức 0, 1, 2 thì lấy số lớn hơn).
2. **Đối với đồng hồ nước cơ:** "blackDigits" là các chữ số nền đen chữ trắng (bỏ qua toàn bộ số nền đỏ/chữ đỏ), "redDecimalDigit" là chữ số đỏ đầu tiên (hoặc null).
3. **Đối với đồng hồ điện tử LCD:** "blackDigits" là phần số nguyên kWh trên màn hình chính, "redDecimalDigit" là phần sau dấu chấm (nếu có).
4. **Bỏ qua mọi số khác** (số tem 350968/350881, Số SX 20430014/20429986, mã vạch, năm 2020, 220V, 10(40)A, 50Hz, 450 vòng/kWh).

CHỈ TRẢ VỀ JSON THUẦN TÚY:
{ "success": true, "blackDigits": "00303", "redDecimalDigit": "4", "confidence": "high" }
Hoặc chỉ khi hoàn toàn không thấy số nào:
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
        ? "đồng hồ nước này (bỏ qua toàn bộ số màu đỏ)"
        : "công tơ điện này (tách riêng các chữ số nền đen vào blackDigits và 1 chữ số ô viền đỏ bên phải vào redDecimalDigit)";

    const buildPayload = (includeThinkingBudget: boolean) =>
      JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT }],
        },
        contents: [
          {
            parts: [
              { text: `Đọc chỉ số trên ${typeLabel} và trả về đúng JSON theo quy tắc.` },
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
      blackDigits?: string;
      redDecimalDigit?: string | null;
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

    const blackStr = String(parsed.blackDigits ?? parsed.rawText ?? parsed.value ?? "")
      .replace(/[^\d]/g, "")
      .trim();
    const numericVal = blackStr
      ? Number(blackStr)
      : Number(String(parsed.value ?? "").replace(/[^\d.]/g, ""));
    const intValue = Number.isFinite(numericVal) ? Math.floor(numericVal) : NaN;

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
      rawText: blackStr || String(intValue),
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
