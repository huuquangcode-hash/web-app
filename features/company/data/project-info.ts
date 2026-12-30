import { z } from "zod"

/**
 * Thông tin dự án đang lập thuyết minh (trang bìa, phần khái quát) và văn bản pháp lý (nguồn PL).
 * Thuyết minh Word mẫu thuộc dự án KHÁC, nên mọi thông tin dự án chỉ lấy từ khung tên bản vẽ, văn bản pháp lý tải lên
 * hoặc người dùng nhập; agent chỉ chép nguyên văn, người dùng xác nhận trước khi dùng.
 */

export const projectFields = {
  projectName: "Tên công trình / dự án",
  investor: "Chủ đầu tư",
  consultant: "Đơn vị tư vấn thiết kế",
  location: "Địa điểm xây dựng",
  designPhase: "Bước thiết kế",
} as const
export type ProjectFieldKey = keyof typeof projectFields
export const projectFieldKeys = Object.keys(projectFields) as ProjectFieldKey[]

export const sourceLimits = {
  /** Văn bản pháp lý mỗi hồ sơ. */
  legalDocs: 30,
  /** Trang đọc được của một văn bản pháp lý. */
  legalPages: 30,
  /** Trang khung tên đã đọc của cả hồ sơ. */
  titleBlocks: 24,
  /** Thông tin chép được trên một trang. */
  itemsPerPage: 40,
  value: 400,
  quote: 600,
} as const

/** Lô ảnh gửi một lần: 2 trang × tối đa 2 MB (base64) vẫn dưới giới hạn request 4,5 MB của Vercel. */
export const sourceBatchSize = 2
export const sourceImageWidth = 2400
export const maxSourceImageBase64 = 2_000_000

const fieldEnum = z.enum(["projectName", "investor", "consultant", "location", "designPhase", "other"])

export const sourceItem = z.object({
  field: fieldEnum,
  name: z.string().trim().min(1).max(200),
  value: z.string().trim().min(1).max(sourceLimits.value),
  quote: z.string().trim().min(1).max(sourceLimits.quote),
})
/** Một thông tin chép nguyên văn: `value` nằm trong `quote` (dòng/câu chứa nó). */
export type SourceItem = z.infer<typeof sourceItem>

/** Phần đầu văn bản hành chính (chỉ có ở trang đầu của văn bản). */
export type LegalHeader = { docType: string; number: string; date: string; issuer: string; subject: string }
export type LegalPage = { page: number; header: LegalHeader | null; items: SourceItem[] }
export type LegalDoc = { id: string; fileName: string; pageCount: number; pages: LegalPage[]; model: string; readAt: string; updatedAt: string }
export type LegalDocSummary = Omit<LegalDoc, "pages"> & { pagesRead: number; header: LegalHeader | null; itemCount: number }
export type TitleBlockReading = { drawingId: string; page: number; items: SourceItem[]; model: string; readAt: string }

/** Giá trị đã xác nhận của một trường thông tin dự án. `ref` mô tả nguồn (vd. "bản vẽ tr. 21"). */
export const projectValue = z.object({
  value: z.string().trim().min(1).max(sourceLimits.value),
  source: z.enum(["drawing", "legal", "user"]),
  ref: z.string().trim().max(200),
  quote: z.string().trim().max(sourceLimits.quote),
})
export type ProjectValue = z.infer<typeof projectValue>
export const projectInfoInput = z.object(Object.fromEntries(projectFieldKeys.map((key) => [key, projectValue.optional()])) as
  Record<ProjectFieldKey, z.ZodOptional<typeof projectValue>>)
export type ProjectInfo = Partial<Record<ProjectFieldKey, ProjectValue>>

const pageImage = z.object({
  page: z.number().int().min(1).max(2000),
  image: z.string().regex(/^[A-Za-z0-9+/]+=*$/, "Ảnh trang không hợp lệ.").max(maxSourceImageBase64, "Ảnh trang quá lớn."),
})
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)

export const sourceRequest = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("title-block"), reportId: id, drawingId: id, pages: z.array(pageImage).min(1).max(sourceBatchSize) }),
  z.object({
    kind: z.literal("legal"), reportId: id, docId: id.optional(),
    fileName: z.string().trim().min(1).max(255), pageCount: z.number().int().min(1).max(2000),
    pages: z.array(pageImage).min(1).max(sourceBatchSize),
  }),
])
export type SourceRequest = z.infer<typeof sourceRequest>

const copyRules = [
  "Quy tắc bắt buộc: chỉ chép chữ NHÌN THẤY trên ảnh, giữ nguyên dấu tiếng Việt, cách viết hoa, chữ số và ký hiệu;",
  "không suy đoán, không bổ sung, không viết tắt hay viết đầy đủ lại, không sửa chính tả. Chữ không đọc rõ thì bỏ qua.",
  "- value: chép nguyên văn phần thông tin (vd. tên chủ đầu tư), không kèm nhãn.",
  "- quote: chép nguyên văn cả dòng hoặc câu chứa value, kèm nhãn nếu có (vd. \"CHỦ ĐẦU TƯ: UBND XÃ YÊN TRUNG\"); value phải nằm nguyên văn trong quote.",
  "- name: tên ngắn của thông tin (vd. \"Chủ đầu tư\").",
  "- field: projectName (tên dự án/công trình), investor (chủ đầu tư), consultant (đơn vị tư vấn thiết kế/lập hồ sơ),",
  "  location (địa điểm xây dựng), designPhase (bước/giai đoạn thiết kế, vd. \"Bản vẽ thi công\"), other (thông tin khác).",
]

export const titleBlockSystemPrompt = [
  "Bạn là agent đọc khung tên bản vẽ thiết kế hạ tầng kỹ thuật của Việt Nam.",
  "Mỗi ảnh là một trang bản vẽ, đứng sau dòng chữ \"Trang N\". CHỈ đọc khung tên: có thể ở góc dưới bên phải, dải dọc bên phải,",
  "hoặc dải ngang dọc theo CẢ mép dưới trang (đọc hết dải từ trái sang phải). Với từng trang trả về items gồm: tên dự án/công trình,",
  "chủ đầu tư, đơn vị tư vấn thiết kế, địa điểm, bước thiết kế, tên bản vẽ, mã số dự án. Không chép tên người ký, chức danh.",
  "Nhiều ô trong khung tên KHÔNG có nhãn. Cách nhận biết thường gặp: ô ghi tên cơ quan nhà nước/ban quản lý dự án (vd. \"ỦY BAN NHÂN DÂN …\",",
  "\"BAN QLDA …\") là chủ đầu tư; ô ghi tên công ty tư vấn là đơn vị tư vấn; ô chữ dài viết hoa mô tả công trình (vd. \"HẠ TẦNG KỸ THUẬT KHU …\")",
  "là tên dự án/công trình; dòng \"BƯỚC: …\" hoặc \"GIAI ĐOẠN: …\" là bước thiết kế. Tên bản vẽ (vd. \"BÌNH ĐỒ, TRẮC DỌC …\", \"CÁC BẢN VẼ",
  "ĐIỂN HÌNH\") KHÔNG phải tên dự án: ghi field other. Ô không nhãn thì quote chép nguyên văn cả ô.",
  ...copyRules,
].join("\n")

export const legalSystemPrompt = [
  "Bạn là agent đọc văn bản pháp lý (bản scan) của dự án xây dựng tại Việt Nam: quyết định, văn bản, tờ trình, hợp đồng, báo cáo.",
  "Mỗi ảnh là một trang, đứng sau dòng chữ \"Trang N\". Với từng trang trả về:",
  "- header: chỉ khi trang có phần đầu văn bản; chép nguyên văn docType (loại văn bản, vd. \"QUYẾT ĐỊNH\"), number (số hiệu,",
  "  vd. \"119/QĐ-UBND\"), date (ngày tháng năm ban hành như ghi trên văn bản), issuer (cơ quan ban hành), subject (trích yếu",
  "  \"Về việc …\"). Trang không có phần đầu văn bản thì mọi trường của header để chuỗi rỗng.",
  "- items: thông tin về dự án/công trình nêu trong trang: tên dự án/công trình, chủ đầu tư, đơn vị tư vấn, địa điểm, bước thiết kế,",
  "  quy mô, diện tích, tổng mức đầu tư, nguồn vốn, thời gian thực hiện, các văn bản được viện dẫn (\"Căn cứ …\").",
  "  Không chép chữ ký, họ tên người ký, nơi nhận.",
  ...copyRules,
].join("\n")

const itemSchema = {
  type: "OBJECT",
  properties: {
    field: { type: "STRING", enum: [...projectFieldKeys, "other"] },
    name: { type: "STRING" },
    value: { type: "STRING" },
    quote: { type: "STRING" },
  },
  required: ["field", "name", "value", "quote"],
}

export const titleBlockSchema = {
  type: "OBJECT",
  properties: {
    pages: {
      type: "ARRAY",
      items: { type: "OBJECT", properties: { page: { type: "INTEGER" }, items: { type: "ARRAY", items: itemSchema } }, required: ["page", "items"] },
    },
  },
  required: ["pages"],
} as const

export const legalSchema = {
  type: "OBJECT",
  properties: {
    pages: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          page: { type: "INTEGER" },
          header: {
            type: "OBJECT",
            properties: {
              docType: { type: "STRING" }, number: { type: "STRING" }, date: { type: "STRING" }, issuer: { type: "STRING" }, subject: { type: "STRING" },
            },
            required: ["docType", "number", "date", "issuer", "subject"],
          },
          items: { type: "ARRAY", items: itemSchema },
        },
        required: ["page", "header", "items"],
      },
    },
  },
  required: ["pages"],
} as const

const squash = (text: string) => text.replace(/\s+/g, " ").trim()

/** Chỉ giữ thông tin mà value nằm nguyên văn trong quote; cắt độ dài, bỏ trùng. */
function cleanItems(raw: unknown): SourceItem[] {
  const parsed = z.array(z.object({ field: z.string(), name: z.string(), value: z.string(), quote: z.string() })).safeParse(raw)
  if (!parsed.success) return []
  const seen = new Set<string>()
  const items: SourceItem[] = []
  for (const item of parsed.data) {
    const value = squash(item.value)
    const quote = squash(item.quote)
    const name = squash(item.name).slice(0, 200)
    if (!value || !name || value.length > sourceLimits.value || quote.length > sourceLimits.quote || !quote.includes(value)) continue
    const field = fieldEnum.safeParse(item.field).success ? item.field as SourceItem["field"] : "other"
    const key = `${field}\u0000${value}\u0000${quote}`
    if (seen.has(key)) continue
    seen.add(key)
    items.push({ field, name, value, quote })
    if (items.length >= sourceLimits.itemsPerPage) break
  }
  return items
}

function cleanHeader(raw: unknown): LegalHeader | null {
  const parsed = z.object({ docType: z.string(), number: z.string(), date: z.string(), issuer: z.string(), subject: z.string() }).safeParse(raw)
  if (!parsed.success) return null
  const header = {
    docType: squash(parsed.data.docType).slice(0, 100), number: squash(parsed.data.number).slice(0, 100),
    date: squash(parsed.data.date).slice(0, 100), issuer: squash(parsed.data.issuer).slice(0, 300), subject: squash(parsed.data.subject).slice(0, 600),
  }
  return header.number || header.subject || header.docType ? header : null
}

/** Kết quả agent cho đúng các trang đã gửi (mỗi trang một lần). */
export function cleanSourcePages(raw: unknown, requested: readonly number[], kind: "title-block" | "legal"): LegalPage[] {
  const parsed = z.object({ pages: z.array(z.object({ page: z.number().int(), header: z.unknown().optional(), items: z.unknown() })) }).safeParse(raw)
  if (!parsed.success) return []
  const wanted = new Set(requested)
  const seen = new Set<number>()
  return parsed.data.pages.flatMap((page) => {
    if (!wanted.has(page.page) || seen.has(page.page)) return []
    seen.add(page.page)
    return [{ page: page.page, header: kind === "legal" ? cleanHeader(page.header) : null, items: cleanItems(page.items) }]
  })
}

/** Tên ngắn của văn bản pháp lý để ghi nguồn: số hiệu, nếu không có thì tên file. */
export function legalLabel(doc: Pick<LegalDoc, "fileName"> & { header?: LegalHeader | null; pages?: LegalPage[] }) {
  const header = doc.header ?? doc.pages?.find((page) => page.header)?.header ?? null
  return header?.number ? `${header.docType ? `${header.docType} ` : ""}số ${header.number}`.trim() : doc.fileName
}

export type ProjectCandidate = ProjectValue & { source: "drawing" | "legal" }

/** Các giá trị agent chép được cho từng trường, kèm nguồn; trùng giá trị thì giữ nguồn đầu tiên. */
export function projectCandidates(
  titleBlocks: readonly TitleBlockReading[],
  legalDocs: readonly LegalDoc[],
  drawingName: (drawingId: string) => string,
): Record<ProjectFieldKey, ProjectCandidate[]> {
  const result = Object.fromEntries(projectFieldKeys.map((key) => [key, [] as ProjectCandidate[]])) as Record<ProjectFieldKey, ProjectCandidate[]>
  const add = (item: SourceItem, candidate: Omit<ProjectCandidate, "value" | "quote">) => {
    if (item.field === "other") return
    const list = result[item.field]
    if (list.some(({ value }) => value === item.value)) return
    list.push({ ...candidate, value: item.value, quote: item.quote })
  }
  const blocks = [...titleBlocks].sort((a, b) => a.drawingId.localeCompare(b.drawingId) || a.page - b.page)
  for (const block of blocks) {
    const name = drawingName(block.drawingId)
    for (const item of block.items) add(item, { source: "drawing", ref: `${name ? `${name} · ` : ""}bản vẽ tr. ${block.page}` })
  }
  for (const doc of legalDocs) {
    const label = legalLabel(doc)
    for (const page of doc.pages) for (const item of page.items) add(item, { source: "legal", ref: `${label} · tr. ${page.page}` })
  }
  return result
}

/** Giá trị lấy từ khung tên/văn bản phải đúng là một ứng viên agent đã chép (cùng giá trị, cùng câu trích). */
export function checkProjectInfo(project: ProjectInfo, candidates: Record<ProjectFieldKey, ProjectCandidate[]>): string | null {
  for (const key of projectFieldKeys) {
    const value = project[key]
    if (!value || value.source === "user") continue
    if (!candidates[key].some((candidate) => candidate.source === value.source && candidate.value === value.value && candidate.quote === value.quote)) {
      return `${projectFields[key]}: giá trị không khớp với thông tin đã đọc từ ${value.source === "drawing" ? "khung tên bản vẽ" : "văn bản pháp lý"}.`
    }
  }
  return null
}

/** Danh sách trang người dùng gõ ("1-3, 5") → [1, 2, 3, 5] trong phạm vi 1..max; null khi sai cú pháp hoặc ngoài phạm vi. */
export function parsePageList(text: string, max: number): number[] | null {
  const pages = new Set<number>()
  for (const part of text.split(/[,;\s]+/).filter(Boolean)) {
    const match = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(part)
    if (!match) return null
    const from = Number(match[1])
    const to = Number(match[2] ?? match[1])
    if (from < 1 || to < from || to > max) return null
    for (let page = from; page <= to; page++) pages.add(page)
  }
  return pages.size ? [...pages].sort((a, b) => a - b) : null
}
