import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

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
    const meterType = String(formData.get("meterType") || "ELECTRIC");
    if (!(file instanceof File)) {
      return NextResponse.json({ configured: true, reading: null, error: "Thiếu ảnh" }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const base64 = Buffer.from(bytes).toString("base64");
    const mimeType = file.type || "image/png";

    const prompt =
      meterType === "WATER"
        ? "Read ONLY the main integer water meter reading (m3) shown in the black/white mechanical number wheel on this water meter photo (ignore red decimal digits, serial numbers, and model specs). Reply with ONLY the integer number, e.g. 125."
        : "Read ONLY the main integer electricity meter reading (kWh) shown on the LCD or mechanical display of this electricity meter photo (ignore barcodes, serial numbers like 11-12 digits, voltage 220V, frequency 50Hz, and labels). Reply with ONLY the integer number, e.g. 1428.";

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: base64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0, maxOutputTokens: 32 },
        }),
      }
    );

    if (!res.ok) {
      return NextResponse.json({ configured: true, reading: null });
    }

    const data = await res.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    const match = rawText.match(/\d{1,7}/);
    const reading = match ? Number(match[0]) : null;

    return NextResponse.json({
      configured: true,
      reading: reading !== null && Number.isFinite(reading) ? reading : null,
      rawText,
      candidates: reading !== null && Number.isFinite(reading) ? [reading] : [],
    });
  } catch {
    return NextResponse.json({ configured: true, reading: null });
  }
}
