import { z } from "zod"

import { drawingFact, reportLimits, type DrawingFact } from "./report-schema"

/**
 * Agent chuyên biệt theo hạng mục: đọc ảnh trang bản vẽ và chép các số liệu thiết kế kèm câu nguyên văn.
 * Ảnh rộng hơn ảnh đọc tiêu đề để đọc được chữ số trong bảng và ghi chú; 2 trang một lô vẫn dưới giới hạn
 * request 4,5 MB của Vercel.
 */
export const factBatchSize = 2
export const factImageWidth = 2400
const maxImageBase64 = 2_000_000
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)

export const factRequest = z.object({
  reportId: id,
  drawingId: id,
  categoryName: z.string().trim().min(1).max(80),
  pages: z.array(z.object({
    page: z.number().int().min(1).max(reportLimits.pages),
    image: z.string().regex(/^[A-Za-z0-9+/]+=*$/, "Ảnh trang không hợp lệ.").max(maxImageBase64, "Ảnh trang quá lớn."),
  })).min(1).max(factBatchSize),
})
export type FactRequest = z.infer<typeof factRequest>

export function factSystemPrompt(categoryName: string) {
  return [
    `Bạn là agent chuyên biệt hạng mục "${categoryName}" trong bộ bản vẽ thiết kế hạ tầng kỹ thuật khu dân cư của Việt Nam.`,
    "Mỗi ảnh là một trang bản vẽ, đứng sau dòng chữ \"Trang N\". Với từng trang, liệt kê các số liệu thiết kế ghi trên bản vẽ:",
    "kích thước, chiều dài, chiều rộng, bề rộng nền/mặt/vỉa hè, cao độ, độ dốc, đường kính, khẩu độ, chiều dày lớp, mác bê tông,",
    "độ chặt, diện tích, khối lượng và số lượng trong bảng thống kê, công suất, tiết diện dây, số hiệu cấu kiện có kèm số.",
    "Mỗi số liệu gồm:",
    "- name: tên đại lượng kèm đối tượng, viết theo chữ trên bản vẽ (vd. \"Chiều dài tuyến T1\", \"Bề rộng mặt đường\", \"Mác bê tông mặt đường\").",
    "- value: chép NGUYÊN VĂN giá trị như trên bản vẽ, giữ nguyên dấu chấm/phẩy và ký hiệu (vd. \"160.86\", \"M250\", \"D600\", \"2%\").",
    "- unit: đơn vị ghi trên bản vẽ (vd. \"m\", \"m2\", \"cm\"); không có thì để rỗng.",
    "- quote: chép NGUYÊN VĂN dòng chữ hoặc ô bảng chứa giá trị, có chứa đúng chuỗi value.",
    "Quy tắc bắt buộc: chỉ chép chữ số nhìn thấy rõ; không tính toán, không cộng dồn, không quy đổi đơn vị, không làm tròn,",
    "không suy đoán giá trị bị che hoặc mờ. Bỏ qua khung tên (tên công ty, người ký, ngày, số bản vẽ), lưới tọa độ và tỷ lệ bản vẽ.",
    `Mỗi trang tối đa ${reportLimits.factsPerPage} số liệu, ưu tiên số liệu tổng hợp (bảng thống kê, ghi chú, mặt cắt điển hình).`,
    "Bảng tính chi tiết theo từng cọc, từng cột lưới hoặc từng ô: chỉ lấy dòng/cột TỔNG, không chép từng ô; bỏ các ô bằng 0.",
  ].join("\n")
}

export const factSchema = {
  type: "OBJECT",
  properties: {
    pages: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          page: { type: "INTEGER" },
          facts: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                name: { type: "STRING" },
                value: { type: "STRING" },
                unit: { type: "STRING" },
                quote: { type: "STRING" },
              },
              required: ["name", "value", "unit", "quote"],
            },
          },
        },
        required: ["page", "facts"],
      },
    },
  },
  required: ["pages"],
} as const

const squash = (text: string) => text.replace(/\s+/g, " ").trim()

/**
 * Nhận số liệu cho đúng các trang đã gửi. Giá trị phải có chữ số và phải nằm nguyên văn trong câu trích
 * (để agent đối chiếu tra ngược được); trùng lặp bị bỏ. Trang được gửi mà không có số liệu vẫn có kết quả rỗng.
 */
export function cleanFacts(raw: unknown, requested: readonly number[]): { page: number; facts: DrawingFact[] }[] {
  const parsed = z.object({
    pages: z.array(z.object({
      page: z.number().int(),
      facts: z.array(z.object({ name: z.string(), value: z.string(), unit: z.string(), quote: z.string() })),
    })),
  }).safeParse(raw)
  const byPage = new Map<number, DrawingFact[]>(requested.map((page) => [page, []]))
  if (!parsed.success) return [...byPage].map(([page, facts]) => ({ page, facts }))
  for (const { page, facts } of parsed.data.pages) {
    const list = byPage.get(page)
    if (!list) continue
    const seen = new Set(list.map(({ name, value }) => `${name}|${value}`))
    for (const fact of facts) {
      const candidate = { name: squash(fact.name), value: squash(fact.value), unit: squash(fact.unit), quote: squash(fact.quote) }
      if (!/\d/.test(candidate.value) || !candidate.quote.includes(candidate.value)) continue
      const checked = drawingFact.safeParse(candidate)
      const key = `${candidate.name}|${candidate.value}`
      if (!checked.success || seen.has(key) || list.length >= reportLimits.factsPerPage) continue
      seen.add(key)
      list.push(checked.data)
    }
  }
  return [...byPage].map(([page, facts]) => ({ page, facts }))
}
