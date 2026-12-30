import { z } from "zod"

import { reportLimits } from "./report-schema"

/** Agent router: đọc tiêu đề trang bản vẽ không có lớp chữ (chữ là nét vẽ) từ ảnh. */

export const visionBatchSize = 3
/** Chiều rộng ảnh gửi đi: đủ đọc chữ khung tên khổ A3, 3 ảnh JPEG vẫn dưới giới hạn request 4,5 MB của Vercel. */
export const visionImageWidth = 1600
const maxImageBase64 = 1_400_000

export const visionRequest = z.object({
  pages: z.array(z.object({
    page: z.number().int().min(1).max(reportLimits.pages),
    image: z.string().regex(/^[A-Za-z0-9+/]+=*$/, "Ảnh trang không hợp lệ.").max(maxImageBase64, "Ảnh trang quá lớn."),
  })).min(1).max(visionBatchSize),
})
export type VisionRequest = z.infer<typeof visionRequest>

export type VisionReading = { page: number; title: string; drawingCode: string; isSeparator: boolean }

export const routerSystemPrompt = [
  "Bạn là agent phân loại trang trong bộ bản vẽ thiết kế hạ tầng kỹ thuật (khu dân cư) của Việt Nam.",
  "Mỗi ảnh là một trang bản vẽ, đứng sau dòng chữ \"Trang N\". Với từng trang, trả về:",
  "- title: chép NGUYÊN VĂN tiêu đề của trang. Trang chỉ có khung viền và một dòng chữ lớn (trang phân cách hạng mục) thì chép dòng đó.",
  "  Trang bản vẽ có khung tên thì chép tên bản vẽ ghi trong khung tên (thường ở góc dưới bên phải); không thấy thì chép tiêu đề lớn nhất ở đầu bản vẽ.",
  "- drawingCode: chép nguyên văn số hiệu bản vẽ trong ô \"BẢN VẼ SỐ\" nếu có; không có thì để chuỗi rỗng.",
  "- isSeparator: true chỉ khi trang không có hình vẽ kỹ thuật, chỉ có khung và tiêu đề.",
  "Quy tắc bắt buộc: chỉ chép chữ nhìn thấy trên ảnh, giữ nguyên dấu tiếng Việt và cách viết hoa; không suy đoán, không bổ sung, không dịch, không sửa chính tả.",
  "Chữ nào không đọc rõ thì để chuỗi rỗng.",
].join("\n")

export const routerSchema = {
  type: "OBJECT",
  properties: {
    readings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          page: { type: "INTEGER" },
          title: { type: "STRING" },
          drawingCode: { type: "STRING" },
          isSeparator: { type: "BOOLEAN" },
        },
        required: ["page", "title", "drawingCode", "isSeparator"],
      },
    },
  },
  required: ["readings"],
} as const

/** Chỉ nhận kết quả cho đúng các trang đã gửi; cắt độ dài theo giới hạn lưu trữ. */
export function cleanReadings(raw: unknown, requested: readonly number[]): VisionReading[] {
  const parsed = z.object({
    readings: z.array(z.object({
      page: z.number().int(),
      title: z.string(),
      drawingCode: z.string(),
      isSeparator: z.boolean(),
    })),
  }).safeParse(raw)
  if (!parsed.success) return []
  const wanted = new Set(requested)
  const seen = new Set<number>()
  return parsed.data.readings.flatMap((reading) => {
    if (!wanted.has(reading.page) || seen.has(reading.page)) return []
    seen.add(reading.page)
    return [{
      page: reading.page,
      title: reading.title.replace(/\s+/g, " ").trim().slice(0, reportLimits.titleText),
      drawingCode: reading.drawingCode.replace(/\s+/g, " ").trim().slice(0, 60),
      isSeparator: reading.isSeparator,
    }]
  })
}
