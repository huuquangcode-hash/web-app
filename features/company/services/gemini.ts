import "server-only"

/**
 * Gọi Gemini API (Google AI Studio) qua REST `generateContent`, trả JSON theo schema.
 * Cấu hình phía máy chủ: `GEMINI_API_KEY` và `GEMINI_MODEL` (tên model lấy theo danh sách của chính key,
 * xem `npm run gemini:models`). Gói miễn phí: Google có thể dùng dữ liệu gửi lên để cải thiện sản phẩm.
 */

export class GeminiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } }
export type GeminiSchema = Record<string, unknown>

const endpoint = "https://generativelanguage.googleapis.com/v1beta/models"
const timeoutMs = 55_000

export function geminiConfig() {
  const key = process.env.GEMINI_API_KEY?.trim()
  const model = process.env.GEMINI_MODEL?.trim()
  if (!key) throw new GeminiError("Máy chủ chưa cấu hình GEMINI_API_KEY cho agent đọc bản vẽ.", 503)
  if (!model) throw new GeminiError("Máy chủ chưa cấu hình GEMINI_MODEL (chạy `npm run gemini:models` để xem model dùng được).", 503)
  if (!/^[a-zA-Z0-9._-]{1,80}$/.test(model)) throw new GeminiError("Tên GEMINI_MODEL không hợp lệ.", 503)
  return { key, model }
}

export async function generateJson<T>({ system, parts, schema }: { system: string; parts: GeminiPart[]; schema: GeminiSchema }) {
  const { key, model } = geminiConfig()
  let response: Response
  try {
    response = await fetch(`${endpoint}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts }],
        generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: schema },
      }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    })
  } catch (error) {
    const timedOut = error instanceof DOMException && error.name === "TimeoutError"
    throw new GeminiError(timedOut ? "Gemini phản hồi quá lâu. Hãy thử lại." : "Không kết nối được Gemini API.", 504)
  }

  if (!response.ok) {
    const detail = await response.json().catch(() => null) as { error?: { status?: string; message?: string } } | null
    console.error("[Gemini]", { status: response.status, reason: detail?.error?.status, model })
    if (response.status === 429) throw new GeminiError("Đã chạm hạn mức gói miễn phí của Gemini. Đợi khoảng 1 phút rồi thử lại.", 429)
    if (response.status === 503) throw new GeminiError("Model Gemini đang quá tải (lỗi tạm thời của Google). Đợi ít phút rồi thử lại.", 503)
    if (response.status === 404) throw new GeminiError(`Model “${model}” không tồn tại hoặc key không được dùng.`, 502)
    if (response.status === 400 || response.status === 403) throw new GeminiError("Gemini từ chối yêu cầu (key hoặc nội dung không hợp lệ).", 502)
    throw new GeminiError(`Gemini lỗi (${response.status}). Hãy thử lại.`, 502)
  }

  const data = await response.json() as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[]
  }
  const text = data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("") ?? ""
  try {
    return { result: JSON.parse(text) as T, model }
  } catch {
    console.error("[Gemini] JSON không hợp lệ", { finishReason: data.candidates?.[0]?.finishReason, model })
    throw new GeminiError("Gemini trả về dữ liệu không đúng định dạng. Hãy thử lại.", 502)
  }
}
