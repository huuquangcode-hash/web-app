import { z } from "zod"

import { legalLabel, projectFieldKeys, projectFields, type LegalDoc, type ProjectInfo } from "./project-info"
import type { ReportSection } from "./report-schema"
import {
  compatible, numberSignature, parseDrawingNumber, parseVietnameseNumber, sameNumber, tokenChar, valueCores,
  type ReviewFact, type SignedNumber,
} from "./section-review"

/**
 * Agent tổng hợp (giai đoạn 3): soạn nội dung từng mục cho DỰ ÁN ĐANG LÀM. Thuyết minh Word mẫu thuộc dự án khác nên chỉ
 * dùng làm khuôn (bố cục ý, văn phong); mọi số, ký hiệu, tên riêng phải lấy từ bản vẽ (KT), Excel (SL), văn bản pháp lý (PL)
 * hoặc thông tin dự án đã xác nhận. Máy chủ kiểm tra lại từng số: số không có trong nguồn bị tô đỏ nghiêng (✏️), không bỏ.
 */

export const draftRun = z.object({
  text: z.string().min(1).max(20_000),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  /** Cần bổ sung/kiểm tra: hiển thị và xuất Word màu đỏ FF0000, nghiêng. */
  flag: z.boolean().optional(),
  note: z.string().max(300).optional(),
})
export const draftParagraph = z.object({ runs: z.array(draftRun).max(400) })
export const draftLimits = { paragraphs: 800, chars: 60_000 } as const
export const draftParagraphs = z.array(draftParagraph).max(draftLimits.paragraphs, `Mỗi mục tối đa ${draftLimits.paragraphs} đoạn.`)
  .refine((paragraphs) => paragraphs.reduce((total, { runs }) => total + runs.reduce((sum, { text }) => sum + text.length, 0), 0) <= draftLimits.chars,
    `Nội dung mỗi mục tối đa ${draftLimits.chars.toLocaleString("vi-VN")} ký tự.`)

export type DraftRun = z.infer<typeof draftRun>
export type DraftParagraph = z.infer<typeof draftParagraph>

/**
 * ai = agent tổng hợp viết; template = giữ nguyên văn mẫu (CH); template-flagged = giữ văn mẫu, tô đỏ toàn bộ (DD, PL chưa có
 * văn bản, mục không gắn nguồn); missing-drawing / missing-quantities = 🔴 chưa có bản vẽ / Excel của hạng mục; empty = mục chỉ có tiêu đề.
 */
export type DraftMode = "ai" | "template" | "template-flagged" | "missing-drawing" | "missing-quantities" | "empty"

export type SectionDraft = {
  sectionId: string
  mode: DraftMode
  paragraphs: DraftParagraph[]
  /** Số nguồn đã gửi cho agent (số liệu bản vẽ, Excel, văn bản pháp lý). */
  sourceCount: number
  model?: string
  generatedAt: string
  editedAt?: string
}

export const draftModeLabels: Record<DraftMode, string> = {
  ai: "Agent soạn từ nguồn",
  template: "Giữ nguyên văn mẫu (CH)",
  "template-flagged": "Văn mẫu, tô đỏ để thay",
  "missing-drawing": "🔴 Chưa có trong bản vẽ",
  "missing-quantities": "🔴 Chưa có Excel khối lượng",
  empty: "Chỉ có tiêu đề",
}

export const missingDrawingLine = "Bổ sung nội dung hạng mục này - Chưa có trong bản vẽ."
export const missingQuantitiesLine = "Bổ sung nội dung hạng mục này - Chưa có Excel khối lượng."
const templateNote = "Nội dung của thuyết minh mẫu (dự án khác): cần thay bằng thông tin dự án này."

/** Cách soạn một mục theo nguồn đã gắn và dữ liệu đang có. Thứ tự ưu tiên nguồn: KT, SL, PL, CH. */
export function draftMode(
  section: Pick<ReportSection, "sources" | "body">,
  available: { drawingPages: number; quantities: number; legalDocs: number },
): DraftMode {
  if (!section.body?.trim()) return "empty"
  const sources = section.sources
  if (sources.includes("KT")) return available.drawingPages ? "ai" : "missing-drawing"
  if (sources.includes("SL")) return available.quantities ? "ai" : "missing-quantities"
  if (sources.includes("PL")) return available.legalDocs ? "ai" : "template-flagged"
  if (sources.includes("CH") && !sources.includes("DD")) return "template"
  return "template-flagged"
}

const lines = (body: string) => body.split("\n").map((line) => line.trim()).filter(Boolean)

/** Bản soạn không cần agent: chép văn mẫu (có hoặc không tô đỏ), kèm dòng 🔴 khi thiếu bản vẽ/Excel. */
export function templateDraft(mode: Exclude<DraftMode, "ai">, body: string): DraftParagraph[] {
  if (mode === "empty") return []
  if (mode === "template") return lines(body).map((text) => ({ runs: [{ text }] }))
  const flagged = lines(body).map((text) => ({ runs: [{ text, flag: true, note: templateNote }] }))
  if (mode === "missing-drawing") return [{ runs: [{ text: missingDrawingLine, flag: true }] }, ...flagged]
  if (mode === "missing-quantities") return [{ runs: [{ text: missingQuantitiesLine, flag: true }] }, ...flagged]
  return flagged
}

export const draftSystemPrompt = [
  "Bạn là agent tổng hợp, soạn MỘT mục của thuyết minh thiết kế hạ tầng kỹ thuật khu dân cư tại Việt Nam cho dự án đang làm.",
  "Đầu vào (JSON):",
  "- section: số và tiêu đề mục.",
  "- template: nội dung cùng mục của một thuyết minh MẪU thuộc DỰ ÁN KHÁC. Chỉ dùng làm khuôn: bố cục ý, thứ tự trình bày, văn phong,",
  "  thuật ngữ. MỌI số liệu, tên dự án, tên tuyến/đường, địa danh, tên cơ quan, số hiệu văn bản trong template đều KHÔNG thuộc dự án này.",
  "- project: thông tin dự án đã được người dùng xác nhận.",
  "- facts: số liệu chép từ bản vẽ của dự án này (id, page, sheet = tiêu đề trang cho biết đối tượng, name, value, unit, quote).",
  "- quantities: số liệu khối lượng từ Excel của dự án này (id, sheet, cell, name, value, unit, quote = cả dòng Excel).",
  "- legal: văn bản pháp lý của dự án này (label, header: loại, số hiệu, ngày, cơ quan ban hành, trích yếu; items chép nguyên văn).",
  "Nhiệm vụ: viết lại mục cho dự án này theo khuôn của template. Trả về paragraphs: mỗi phần tử là một đoạn văn, không có tiêu đề mục,",
  "không dùng Markdown; giữ gạch đầu dòng \"- \" nếu template có.",
  "Quy tắc bắt buộc:",
  "1. Mọi số, ký hiệu (tên tuyến, mác, cấp, đường kính…), tên riêng, số hiệu văn bản chỉ được lấy từ project, facts, quantities, legal.",
  "2. Chép đúng mọi chữ số của nguồn, chỉ đổi dấu thập phân sang kiểu Việt Nam (\"160.84\" → \"160,84\"; \"1176.50\" → \"1.176,50\").",
  "   Không tính toán, không cộng dồn, không quy đổi đơn vị, không làm tròn, không suy đoán.",
  "3. Ý nào của template cần số liệu hoặc tên mà nguồn không có: vẫn viết câu đó nhưng đặt phần thiếu trong [[ ]] mô tả ngắn điều cần",
  "   bổ sung, vd. \"Tổng chiều dài các tuyến L = [[chưa có số liệu]] m.\" hoặc \"[[tên tuyến]] có chiều dài L = 120,50 m\".",
  "4. Đối tượng nhiều hơn hoặc ít hơn template (vd. template có 7 tuyến, bản vẽ có 5 tuyến) thì viết theo đúng nguồn của dự án này.",
  "5. Không thêm ý mà template không có, trừ khi nguồn có số liệu rõ ràng cho đúng nội dung của mục.",
].join("\n")

export const legalDraftRules = [
  "Mục này là căn cứ pháp lý: mỗi căn cứ là một đoạn. Văn bản có trong legal thì viết đúng loại, số hiệu, ngày, cơ quan ban hành,",
  "trích yếu như đã chép. Căn cứ có trong template nhưng legal không có văn bản tương ứng: giữ nguyên câu của template và đặt TOÀN BỘ câu",
  "trong [[ ]] để người dùng kiểm tra.",
].join("\n")

export const draftSchema = {
  type: "OBJECT",
  properties: { paragraphs: { type: "ARRAY", items: { type: "STRING" } } },
  required: ["paragraphs"],
} as const

export type DraftSources = {
  project: ProjectInfo
  facts: readonly ReviewFact[]
  quantities: readonly ReviewFact[]
  legal: readonly LegalDoc[]
}

const legalForPrompt = (legal: readonly LegalDoc[]) => legal.map((doc) => ({
  label: legalLabel(doc),
  header: doc.pages.find((page) => page.header)?.header ?? null,
  items: doc.pages.flatMap((page) => page.items.map(({ name, value, quote }) => ({ page: page.page, name, value, quote }))),
}))

export function draftPrompt(section: Pick<ReportSection, "number" | "title" | "body">, sources: DraftSources, legalSection: boolean) {
  const project = Object.fromEntries(projectFieldKeys.flatMap((key) => sources.project[key] ? [[projectFields[key], sources.project[key]!.value]] : []))
  return [
    legalSection ? legalDraftRules : "",
    JSON.stringify({
      section: { number: section.number, title: section.title },
      template: section.body ?? "",
      project,
      facts: sources.facts.map(({ id, page, sheet, name, value, unit, quote }) => ({ id, page, sheet, name, value, unit, quote })),
      quantities: sources.quantities.map(({ id, sheet, cell, name, value, unit, quote }) => ({ id, sheet, cell, name, value, unit, quote })),
      legal: legalForPrompt(sources.legal),
    }),
  ].filter(Boolean).join("\n")
}

type Range = { start: number; end: number; note: string }

/** Kho số và chữ của nguồn để kiểm tra bản soạn. Bản vẽ/Excel dùng dấu "." thập phân; văn bản và thông tin dự án viết kiểu Việt Nam. */
export function draftChecker(sources: DraftSources) {
  const numbers: SignedNumber[] = []
  const texts: string[] = []
  const collect = (text: string | undefined, convention: "drawing" | "vn") => {
    if (!text) return
    texts.push(text)
    for (const { core, index } of valueCores(text)) {
      numbers.push({
        number: convention === "drawing" ? parseDrawingNumber(core) : parseVietnameseNumber(core),
        ...numberSignature(text, index, index + core.length),
      })
    }
  }
  for (const fact of [...sources.facts, ...sources.quantities]) {
    collect(`${fact.value}${fact.unit && !fact.value.endsWith(fact.unit) ? fact.unit : ""}`, "drawing")
    collect(fact.quote, "drawing")
    collect(fact.sheet, "drawing")
    texts.push(fact.name)
  }
  for (const doc of sources.legal) {
    for (const page of doc.pages) {
      const header = page.header
      if (header) for (const part of [header.docType, header.number, header.date, header.issuer, header.subject]) collect(part, "vn")
      for (const item of page.items) collect(item.quote, "vn")
    }
  }
  for (const key of projectFieldKeys) collect(sources.project[key]?.value, "vn")
  const haystack = normalize(texts.join("\n"))
  return {
    /** Số có trong nguồn với cùng ký hiệu; đơn vị trùng hoặc chỉ một bên ghi. */
    supports: (signed: SignedNumber) => numbers.some((item) => sameNumber(item.number, signed.number) && compatible(item, signed) !== "different"),
    mentions: (phrase: string) => haystack.includes(normalize(phrase)),
  }
}

const normalize = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").toLowerCase()

/** Cụm từ hai chữ viết hoa trở lên (tên riêng: địa danh, tên cơ quan…). */
const namePattern = /\p{Lu}[\p{L}]*(?:[ \t]+\p{Lu}[\p{L}]*)+/gu

/**
 * Đoạn văn agent viết → các run. Phần trong [[ ]] tô đỏ; số không có trong nguồn tô đỏ (cả cụm ký hiệu/đơn vị);
 * tên riêng chép từ template mà nguồn không nhắc tới cũng tô đỏ.
 */
export function buildDraftParagraphs(raw: unknown, template: string, check: ReturnType<typeof draftChecker>): DraftParagraph[] {
  const parsed = z.object({ paragraphs: z.array(z.string()) }).safeParse(raw)
  if (!parsed.success) return []
  const templateNames = new Set([...template.matchAll(namePattern)].map(([name]) => normalize(name)))
  const paragraphs: DraftParagraph[] = []
  for (const source of parsed.data.paragraphs.slice(0, draftLimits.paragraphs)) {
    // Chuẩn hóa khoảng trắng trước khi tính vị trí; dấu [[ hoặc ]] lẻ bị bỏ.
    const normalized = source.replace(/\s+/g, " ").trim()
    const plainPart = (part: string) => part.replace(/\[\[|\]\]/g, "")
    let text = ""
    const ranges: Range[] = []
    let last = 0
    for (const match of normalized.matchAll(/\[\[([\s\S]*?)\]\]/g)) {
      text += plainPart(normalized.slice(last, match.index))
      const inner = plainPart(match[1]).trim() || "…"
      ranges.push({ start: text.length, end: text.length + inner.length, note: "Cần bổ sung: nguồn không có thông tin này." })
      text += inner
      last = match.index + match[0].length
    }
    text += plainPart(normalized.slice(last))
    if (!text.trim()) continue
    const flagged = (start: number, end: number) => ranges.some((range) => start < range.end && end > range.start)
    for (const { core, index } of valueCores(text)) {
      if (flagged(index, index + core.length)) continue
      const signed = { number: parseVietnameseNumber(core), ...numberSignature(text, index, index + core.length) }
      if (check.supports(signed)) continue
      let start = index
      let end = index + core.length
      while (start > 0 && tokenChar.test(text[start - 1])) start--
      while (end < text.length && tokenChar.test(text[end])) end++
      while (end > index + core.length && /[.,/]/.test(text[end - 1])) end--
      ranges.push({ start, end, note: "Số không có trong nguồn (bản vẽ, Excel, văn bản pháp lý, thông tin dự án)." })
    }
    for (const match of text.matchAll(namePattern)) {
      const start = match.index
      const end = start + match[0].length
      if (flagged(start, end) || !templateNames.has(normalize(match[0])) || check.mentions(match[0])) continue
      ranges.push({ start, end, note: "Tên lấy từ thuyết minh mẫu (dự án khác), nguồn không có." })
    }
    paragraphs.push({ runs: runsOf(text, ranges) })
  }
  return paragraphs
}

/** Gộp các vùng tô đỏ chồng nhau rồi cắt đoạn văn thành run. */
function runsOf(text: string, ranges: Range[]): DraftRun[] {
  const merged: Range[] = []
  for (const range of [...ranges].sort((a, b) => a.start - b.start)) {
    const previous = merged.at(-1)
    if (previous && range.start <= previous.end) {
      previous.end = Math.max(previous.end, range.end)
      if (!previous.note.includes(range.note)) previous.note = `${previous.note} ${range.note}`.slice(0, 300)
    } else merged.push({ ...range })
  }
  const runs: DraftRun[] = []
  let at = 0
  for (const range of merged) {
    if (range.start > at) runs.push({ text: text.slice(at, range.start) })
    runs.push({ text: text.slice(range.start, range.end), flag: true, note: range.note })
    at = range.end
  }
  if (at < text.length) runs.push({ text: text.slice(at) })
  return runs
}

/** Số chỗ tô đỏ còn lại của một bản soạn. */
export const flagCount = (paragraphs: readonly DraftParagraph[]) =>
  paragraphs.reduce((total, { runs }) => total + runs.filter(({ flag }) => flag).length, 0)
