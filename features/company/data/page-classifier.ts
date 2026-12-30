import { z } from "zod"

import { reportLimits, type ReportCategory } from "./report-schema"

/**
 * Agent router (bước phân loại): xếp các trang mà tiêu đề không khớp từ khóa hạng mục vào một hạng mục,
 * chỉ dựa trên chữ của tiêu đề trang và tiêu đề trang phân cách đứng trước. Chỉ gửi chữ, không gửi ảnh.
 */

export const classifyBatchSize = 60
const maxTitle = reportLimits.titleText

export const classifyRequest = z.object({
  categories: z.array(z.object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
    name: z.string().trim().min(1).max(80),
    keywords: z.array(z.string().trim().min(1).max(100)).max(reportLimits.keywords),
  })).min(1).max(reportLimits.categories),
  pages: z.array(z.object({
    page: z.number().int().min(1).max(reportLimits.pages),
    title: z.string().trim().min(1).max(maxTitle),
    section: z.string().trim().max(maxTitle),
  })).min(1).max(classifyBatchSize),
})
export type ClassifyRequest = z.infer<typeof classifyRequest>
export type ClassifyPage = ClassifyRequest["pages"][number]
export type PageClassification = { page: number; categoryId: string; evidence: string }

export const classifierSystemPrompt = [
  "Bạn là agent phân loại trang trong bộ bản vẽ thiết kế hạ tầng kỹ thuật khu dân cư của Việt Nam.",
  "Đầu vào là danh sách hạng mục (id, tên, từ khóa) và danh sách trang; mỗi trang có tiêu đề (các cụm chữ cách nhau bằng \" | \")",
  "và tiêu đề trang phân cách đứng trước nó (section).",
  "Với từng trang, trả về categoryId là id của đúng MỘT hạng mục mà tiêu đề trang thể hiện rõ ràng, kèm evidence là cụm chữ ngắn",
  "(không quá 80 ký tự) chép nguyên văn từ title của CHÍNH trang đó làm căn cứ. section chỉ là ngữ cảnh, không dùng làm căn cứ.",
  "Quy tắc bắt buộc:",
  "- Chỉ dựa vào chữ có trong title; không suy đoán từ số hiệu, ký hiệu, trang bên cạnh hay tiêu đề section.",
  "- Tiêu đề không đủ căn cứ, thuộc nhiều hạng mục, hoặc là đối tượng không có trong danh sách hạng mục thì trả categoryId rỗng và evidence rỗng.",
  "- Không tạo hạng mục mới, không dùng id ngoài danh sách.",
].join("\n")

export const classifierSchema = {
  type: "OBJECT",
  properties: {
    results: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          page: { type: "INTEGER" },
          categoryId: { type: "STRING" },
          evidence: { type: "STRING" },
        },
        required: ["page", "categoryId", "evidence"],
      },
    },
  },
  required: ["results"],
} as const

export function classifierPrompt(request: ClassifyRequest) {
  return JSON.stringify({
    categories: request.categories.map(({ id, name, keywords }) => ({ id, name, keywords })),
    pages: request.pages,
  })
}

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase()
  .replace(/[^a-z0-9]+/g, " ").trim()

/**
 * Nhận kết quả cho đúng các trang đã gửi, mỗi trang một lần. Hạng mục ngoài danh sách bị bỏ;
 * căn cứ không xuất hiện trong tiêu đề của chính trang đó thì coi như không phân loại (không nhận suy đoán).
 */
export function cleanClassifications(raw: unknown, request: ClassifyRequest): PageClassification[] {
  const parsed = z.object({
    results: z.array(z.object({ page: z.number().int(), categoryId: z.string(), evidence: z.string() })),
  }).safeParse(raw)
  if (!parsed.success) return []
  const pages = new Map(request.pages.map((page) => [page.page, page]))
  const known = new Set(request.categories.map(({ id }) => id))
  const seen = new Set<number>()
  return parsed.data.results.flatMap((result) => {
    const page = pages.get(result.page)
    if (!page || seen.has(result.page)) return []
    seen.add(result.page)
    const evidence = result.evidence.replace(/\s+/g, " ").trim()
    // Căn cứ phải là cụm chữ ngắn nằm trong tiêu đề của chính trang đó (không lấy tiêu đề trang phân cách).
    const grounded = evidence.length > 0 && evidence.length <= 120 && fold(evidence).length > 0 && fold(page.title).includes(fold(evidence))
    const categoryId = known.has(result.categoryId) && grounded ? result.categoryId : ""
    return [{ page: result.page, categoryId, evidence: categoryId ? evidence : "" }]
  })
}

/** Danh sách hạng mục gửi cho agent: chỉ id, tên, từ khóa. */
export const classifierCategories = (categories: readonly ReportCategory[]) =>
  categories.map(({ id, name, keywords }) => ({ id, name, keywords }))
