import { z } from "zod"

/**
 * Nguồn DD (địa danh – điều kiện tự nhiên). Gemini gói miễn phí không dùng được tìm kiếm Google, nên nguồn gồm trang Wikipedia
 * tiếng Việt (app tự lấy) và nguồn người dùng thêm (trang web, PDF có lớp chữ, văn bản dán). Agent chỉ viết từ nội dung đã lưu;
 * mỗi đoạn ghi nguồn, xuất Word thành danh mục tài liệu tham khảo [1], [2]… ở cuối thuyết minh.
 */

export const placeLimits = {
  sources: 20,
  /** Chữ lưu của một nguồn (giới hạn 1 MB của một document Firestore). */
  text: 150_000,
  /** Chữ của một nguồn gửi cho agent. */
  promptText: 40_000,
  /** Tổng chữ các nguồn gửi cho agent trong một lần soạn. */
  promptTotal: 150_000,
  /** Dung lượng tối đa tải về của một trang web. */
  webBytes: 3_000_000,
} as const

export const placeSourceKinds = { wikipedia: "Wikipedia tiếng Việt", web: "Trang web", pdf: "File PDF", text: "Văn bản dán" } as const
export type PlaceSourceKind = keyof typeof placeSourceKinds

export type PlaceSource = {
  id: string
  kind: PlaceSourceKind
  title: string
  /** Địa chỉ web (Wikipedia, trang web). */
  url?: string
  /** Mô tả nguồn do người dùng nhập (PDF, văn bản dán): tác giả/cơ quan, năm. */
  note?: string
  text: string
  /** Ngày truy cập/tải (ISO). */
  accessedAt: string
  /** Người dùng đánh dấu: nguồn ghi địa danh trước sắp xếp đơn vị hành chính 1/7/2025. */
  legacy: boolean
}
export type PlaceSourceSummary = Omit<PlaceSource, "text"> & { chars: number }

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)
const title = z.string().trim().min(1, "Hãy nhập tên nguồn.").max(300)

export const placeRequest = z.discriminatedUnion("action", [
  z.object({ action: z.literal("search-wikipedia"), reportId: id, query: z.string().trim().min(2).max(200) }),
  z.object({ action: z.literal("add-wikipedia"), reportId: id, title: z.string().trim().min(1).max(300) }),
  z.object({ action: z.literal("add-web"), reportId: id, url: z.url().max(2000) }),
  z.object({
    action: z.literal("add-text"), reportId: id, kind: z.enum(["pdf", "text"]), title,
    note: z.string().trim().max(500), text: z.string().trim().min(50, "Nội dung nguồn quá ngắn.").max(placeLimits.text, "Nội dung nguồn quá dài."),
  }),
  z.object({ action: z.literal("set-legacy"), reportId: id, sourceId: id, legacy: z.boolean() }),
  z.object({ action: z.literal("delete"), reportId: id, sourceId: id }),
])
export type PlaceRequest = z.infer<typeof placeRequest>

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…" }

export function decodeEntities(text: string) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const value = code[1] === "x" || code[1] === "X" ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1))
      return Number.isFinite(value) && value > 0 && value < 0x110000 ? String.fromCodePoint(value) : match
    }
    return entities[code.toLowerCase()] ?? match
  })
}

/** Chữ của trang web: bỏ script/style/menu/chân trang, giữ xuống dòng theo khối; tiêu đề từ og:title hoặc <title>. */
export function htmlToText(html: string): { title: string; text: string } {
  const meta = /<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']*)["']/i.exec(html)?.[1]
  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1]
  const main = /<(article|main)\b[^>]*>([\s\S]*?)<\/\1>/i.exec(html)?.[2] ?? html
  const text = decodeEntities(main
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|iframe|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article|\/blockquote)\b[^>]*>/gi, "\n")
    .replace(/<(td|th)\b[^>]*>/gi, " | ")
    .replace(/<[^>]+>/g, " "))
    .replace(/[ \t\u00a0]+/g, " ")
    .split("\n").map((line) => line.trim()).filter(Boolean).join("\n")
  return { title: decodeEntities((meta ?? titleTag ?? "").replace(/\s+/g, " ").trim()).slice(0, 300), text: text.slice(0, placeLimits.text) }
}

const dateText = (iso: string) => {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? "" : `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`
}

/** Một dòng trong danh mục tài liệu tham khảo. */
export function referenceText(source: Pick<PlaceSource, "kind" | "title" | "url" | "note" | "accessedAt">) {
  const accessed = dateText(source.accessedAt)
  if (source.kind === "wikipedia") return `Wikipedia tiếng Việt, “${source.title}”, ${source.url ?? ""}, truy cập ngày ${accessed}.`
  if (source.kind === "web") return `“${source.title}”, ${source.url ?? ""}, truy cập ngày ${accessed}.`
  return `${source.title}${source.note ? `, ${source.note}` : ""}.`
}

/** Số thứ tự tài liệu tham khảo theo lần đầu được trích trong đề cương (thứ tự mục, thứ tự đoạn). */
export function referenceNumbers(
  outline: readonly { id: string }[],
  drafts: ReadonlyMap<string, { paragraphs: readonly { refs?: readonly string[] }[] }>,
  known: ReadonlySet<string>,
) {
  const numbers = new Map<string, number>()
  for (const section of outline) {
    for (const paragraph of drafts.get(section.id)?.paragraphs ?? []) {
      for (const ref of paragraph.refs ?? []) if (known.has(ref) && !numbers.has(ref)) numbers.set(ref, numbers.size + 1)
    }
  }
  return numbers
}

/** Nhãn trích dẫn của một đoạn, vd. "[1, 3]"; nguồn đã xóa bị bỏ qua. */
export function referenceLabel(refs: readonly string[] | undefined, numbers: ReadonlyMap<string, number>) {
  const list = [...new Set((refs ?? []).map((ref) => numbers.get(ref)).filter((value): value is number => value !== undefined))].sort((a, b) => a - b)
  return list.length ? `[${list.join(", ")}]` : ""
}
