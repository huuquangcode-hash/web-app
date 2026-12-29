import { z } from "zod"

import type { DrawingFact, ReviewFinding, SectionReview } from "./report-schema"

/**
 * Agent đối chiếu (QA): so số liệu trong đoạn văn của thuyết minh mẫu với số liệu agent chuyên biệt trích từ bản vẽ.
 * Agent chỉ ghép cặp "số trong văn ↔ số trên bản vẽ"; máy chủ tự định vị, tự so giá trị và tự quyết định sửa,
 * nên không có số nào được đưa vào văn bản nếu không chép được từ số liệu bản vẽ đã trích.
 */

/** Một số trong chuỗi: bắt đầu và kết thúc bằng chữ số, có thể có dấu "." hoặc "," ở giữa. */
const numberPattern = /\d(?:[\d.,]*\d)?/g

export function numberCores(text: string) {
  return [...text.matchAll(numberPattern)].map((match) => ({ core: match[0], index: match.index }))
}

type ParsedNumber = { int: string; frac: string }

const stripZeros = (digits: string) => digits.replace(/^0+(?=\d)/, "")

/** Số viết kiểu Việt Nam trong thuyết minh: "," là dấu thập phân, "." ngăn cách hàng nghìn ("1.176,50"). */
export function parseVietnameseNumber(core: string): ParsedNumber {
  if (core.includes(",")) {
    const [int, ...rest] = core.split(",")
    return { int: stripZeros(int.replace(/\./g, "")), frac: rest.join("") }
  }
  const groups = core.split(".")
  if (groups.length > 1 && groups.slice(1).every((group) => group.length === 3)) return { int: stripZeros(groups.join("")), frac: "" }
  return { int: stripZeros(groups[0]), frac: groups.slice(1).join("") }
}

/**
 * Số chép từ bản vẽ: có cả "." và "," thì dấu xuất hiện sau cùng là dấu thập phân; chỉ có một loại dấu thì đó là
 * dấu thập phân, trừ khi xuất hiện nhiều lần và mọi nhóm sau đều đủ 3 chữ số (ngăn cách hàng nghìn).
 */
export function parseDrawingNumber(core: string): ParsedNumber {
  const lastDot = core.lastIndexOf(".")
  const lastComma = core.lastIndexOf(",")
  if (lastDot >= 0 && lastComma >= 0) {
    const decimal = lastDot > lastComma ? "." : ","
    const [int, frac] = [core.slice(0, Math.max(lastDot, lastComma)), core.slice(Math.max(lastDot, lastComma) + 1)]
    return { int: stripZeros(int.replace(decimal === "." ? /,/g : /\./g, "")), frac }
  }
  const separator = lastDot >= 0 ? "." : lastComma >= 0 ? "," : ""
  if (!separator) return { int: stripZeros(core), frac: "" }
  const groups = core.split(separator)
  if (groups.length > 2 && groups.slice(1).every((group) => group.length === 3)) return { int: stripZeros(groups.join("")), frac: "" }
  return { int: stripZeros(groups[0]), frac: groups.slice(1).join("") }
}

/** Hai số bằng nhau về giá trị (không làm tròn: chỉ bỏ số 0 vô nghĩa ở cuối phần thập phân). */
export function sameNumber(a: ParsedNumber, b: ParsedNumber) {
  return a.int === b.int && a.frac.replace(/0+$/, "") === b.frac.replace(/0+$/, "")
}

/** Viết lại số bản vẽ theo kiểu Việt Nam, giữ nguyên mọi chữ số (kể cả số 0 cuối): "1176.50" → "1.176,50". */
export function formatVietnameseNumber({ int, frac }: ParsedNumber) {
  const grouped = int.length >= 4 ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : int
  return frac ? `${grouped},${frac}` : grouped
}

/** Mã băm ngắn của đoạn văn mẫu: kết quả đối chiếu cũ không còn hiệu lực khi đoạn văn đã đổi. */
export function textHash(text: string) {
  let hash = 5381
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash, 33) ^ text.charCodeAt(index)
  return `${text.length}-${(hash >>> 0).toString(36)}`
}

export const reviewSystemPrompt = [
  "Bạn là agent đối chiếu (QA) thuyết minh thiết kế hạ tầng kỹ thuật khu dân cư của Việt Nam.",
  "Đầu vào: một mục thuyết minh (title, body) và danh sách số liệu đã trích từ bản vẽ của hạng mục (facts: id, page, name, value, unit, quote).",
  "Nhiệm vụ: liệt kê MỌI số liệu thiết kế trong body (chiều dài, chiều rộng, cao độ, độ dốc, đường kính, khẩu độ, chiều dày, mác bê tông,",
  "độ chặt, diện tích, khối lượng, số lượng, công suất...), và với mỗi số tìm fact cùng đại lượng, cùng đối tượng, cùng đơn vị.",
  "Mỗi kết quả gồm:",
  "- context: đoạn chữ chép NGUYÊN VĂN từ body (không quá 120 ký tự) có chứa số đó, đủ để xác định duy nhất vị trí.",
  "- figure: phần chữ chép NGUYÊN VĂN từ context, chứa đúng MỘT số (vd. \"160,86\", \"M300\", \"D600\", \"20cm\"). Kích thước nhiều số như 30x15x100cm thì tách thành từng số.",
  "- factId: id của fact tương ứng; không có fact cùng đại lượng và cùng đối tượng thì để chuỗi rỗng.",
  "- drawingValue: chép NGUYÊN VĂN từ value hoặc quote của fact đó phần chứa đúng một số tương ứng (vd. \"160.86\", \"M250\"); không có fact thì để rỗng.",
  "- description: tên đại lượng ngắn gọn (vd. \"Chiều dài tuyến T1\").",
  "Quy tắc bắt buộc: không tính toán, không quy đổi đơn vị, không làm tròn, không suy đoán; chỉ ghép cặp khi chắc chắn cùng đại lượng.",
  "Bỏ qua số hiệu văn bản, số hiệu tiêu chuẩn/quy chuẩn (vd. TCVN 4054-2005), năm, số thứ tự mục.",
].join("\n")

export const reviewSchema = {
  type: "OBJECT",
  properties: {
    findings: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          context: { type: "STRING" },
          figure: { type: "STRING" },
          factId: { type: "STRING" },
          drawingValue: { type: "STRING" },
          description: { type: "STRING" },
        },
        required: ["context", "figure", "factId", "drawingValue", "description"],
      },
    },
  },
  required: ["findings"],
} as const

/** Số liệu bản vẽ gửi cho agent đối chiếu, kèm nguồn để máy chủ tra lại. */
export type ReviewFact = DrawingFact & { id: string; drawingId: string; page: number }

export function reviewPrompt(section: { title: string; body: string }, facts: readonly ReviewFact[]) {
  return JSON.stringify({
    section,
    facts: facts.map(({ id, page, name, value, unit, quote }) => ({ id, page, name, value, unit, quote })),
  })
}

const rawFinding = z.object({
  context: z.string(),
  figure: z.string(),
  factId: z.string(),
  drawingValue: z.string(),
  description: z.string(),
})

/** Chữ cái đi kèm số (ký hiệu, đơn vị), bỏ dấu và ký tự khác: "L=160,86m" → "lm". */
const letters = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d")
  .replace(/[^a-zA-Z]/g, "").toLowerCase()

/** Vị trí đầu tiên của `figure` nằm trong một lần xuất hiện của `context`, không trùng vùng đã dùng. */
function locate(body: string, context: string, figure: string, used: readonly [number, number][]) {
  if (!context || !figure) return null
  for (let at = body.indexOf(context); at >= 0; at = body.indexOf(context, at + 1)) {
    for (let inner = context.indexOf(figure); inner >= 0; inner = context.indexOf(figure, inner + 1)) {
      const start = at + inner
      const end = start + figure.length
      if (!used.some(([from, to]) => start < to && end > from)) return [start, end] as [number, number]
    }
  }
  return null
}

/**
 * Chuyển kết quả của agent thành phát hiện đã kiểm chứng:
 * - figure phải nằm đúng trong body và chứa đúng một số;
 * - drawingValue phải chép từ value/quote của fact được dẫn và chứa đúng một số;
 * - khớp/lệch do máy chủ so; lệch thì tự sửa bằng số bản vẽ viết theo kiểu Việt Nam (giữ nguyên tiền tố, đơn vị).
 */
export function resolveFindings(raw: unknown, body: string, facts: readonly ReviewFact[]): ReviewFinding[] {
  const parsed = z.object({ findings: z.array(rawFinding) }).safeParse(raw)
  if (!parsed.success) return []
  const byId = new Map(facts.map((fact) => [fact.id, fact]))
  const used: [number, number][] = []
  const findings: ReviewFinding[] = []
  for (const item of parsed.data.findings) {
    const figure = item.figure.trim()
    const figureCores = numberCores(figure)
    if (figureCores.length !== 1) continue
    const range = locate(body, item.context, figure, used)
    if (!range) continue
    used.push(range)
    const description = item.description.replace(/\s+/g, " ").trim().slice(0, 160)
    const base = { id: `r${findings.length + 1}`, start: range[0], end: range[1], before: figure, description }
    const fact = byId.get(item.factId)
    const drawingValue = item.drawingValue.trim()
    const valueCores = numberCores(drawingValue)
    const copied = fact && drawingValue && (fact.value.includes(drawingValue) || fact.quote.includes(drawingValue))
    if (!fact || !copied || valueCores.length !== 1) {
      findings.push({ ...base, status: "no-source" })
      continue
    }
    const source = { drawingId: fact.drawingId, page: fact.page, name: fact.name, value: fact.value, unit: fact.unit, quote: fact.quote }
    const drawn = parseDrawingNumber(valueCores[0].core)
    const same = sameNumber(parseVietnameseNumber(figureCores[0].core), drawn)
    // Ký hiệu/đơn vị đi kèm số phải tương thích, nếu không sẽ ghép nhầm (vd. "20cm" với "200mm", "M300" với "B22.5").
    const figureLetters = letters(figure)
    const valueLetters = letters(drawingValue)
    const unitLetters = letters(fact.unit)
    const conflict = (figureLetters && valueLetters && figureLetters !== valueLetters) ||
      (figureLetters && unitLetters && !figureLetters.includes(unitLetters))
    if (conflict) {
      findings.push({ ...base, status: same ? "match" : "conflict", source })
      continue
    }
    if (same) {
      findings.push({ ...base, status: "match", source })
      continue
    }
    const core = figureCores[0]
    const after = figure.slice(0, core.index) + formatVietnameseNumber(drawn) + figure.slice(core.index + core.core.length)
    findings.push({ ...base, status: "fixed", after, applied: true, source })
  }
  return findings.sort((a, b) => a.start - b.start)
}

export type ReviewPiece = { text: string; finding?: ReviewFinding }

/** Ghép đoạn văn sau đối chiếu: thay các số đã sửa (đang áp dụng), giữ nguyên phần còn lại. */
export function reviewPieces(body: string, findings: readonly ReviewFinding[]): ReviewPiece[] {
  const pieces: ReviewPiece[] = []
  let cursor = 0
  for (const finding of [...findings].sort((a, b) => a.start - b.start)) {
    if (finding.start < cursor) continue
    if (finding.start > cursor) pieces.push({ text: body.slice(cursor, finding.start) })
    pieces.push({ text: finding.status === "fixed" && finding.applied ? finding.after ?? finding.before : finding.before, finding })
    cursor = finding.end
  }
  if (cursor < body.length) pieces.push({ text: body.slice(cursor) })
  return pieces
}

export const reviewedText = (body: string, findings: readonly ReviewFinding[]) =>
  reviewPieces(body, findings).map(({ text }) => text).join("")

export type SectionStatus = "not-applicable" | "no-category" | "missing-drawing" | "no-body" | "not-reviewed" | "stale" | "needs-input" | "matched"

export const sectionStatusLabels: Record<SectionStatus, string> = {
  "not-applicable": "Không đối chiếu bản vẽ",
  "no-category": "✏️ Chưa gắn hạng mục",
  "missing-drawing": "🔴 Thiếu bản vẽ",
  "no-body": "✏️ Chưa có nội dung mẫu",
  "not-reviewed": "Chưa đối chiếu",
  stale: "Cần đối chiếu lại",
  "needs-input": "✏️ Cần bổ sung",
  matched: "✅ Khớp bản vẽ",
}

/**
 * Trạng thái một mục thuyết minh có nguồn KT: thiếu bản vẽ (🔴), cần người dùng bổ sung (✏️) hoặc đã đối chiếu khớp
 * bản vẽ (✅, kể cả các số đã tự sửa theo bản vẽ và ghi nhật ký).
 */
export function sectionStatus(
  section: { sources: readonly string[]; categoryId: string; body?: string },
  review: Pick<SectionReview, "bodyHash" | "findings"> | undefined,
  categoryPageCount: number,
): SectionStatus {
  if (!section.sources.includes("KT")) return "not-applicable"
  if (!section.categoryId) return "no-category"
  if (categoryPageCount === 0) return "missing-drawing"
  const body = section.body?.trim() ?? ""
  if (!body) return "no-body"
  if (!review) return "not-reviewed"
  if (review.bodyHash !== textHash(section.body ?? "")) return "stale"
  return review.findings.some(({ status }) => status === "no-source" || status === "conflict") ? "needs-input" : "matched"
}

const words = (text: string) => new Set(text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase()
  .split(/[^a-z0-9]+/).filter((word) => word.length >= 2 && !/^\d+$/.test(word)))

/**
 * Chọn số liệu bản vẽ gửi cho agent khi hạng mục có quá nhiều: ưu tiên số liệu có cùng giá trị với một số trong
 * nội dung mẫu, rồi số liệu có tên trùng nhiều từ với tiêu đề và nội dung mục. Giữ thứ tự trang.
 */
export function rankFacts(section: { title: string; body: string }, facts: readonly ReviewFact[], limit: number): ReviewFact[] {
  if (facts.length <= limit) return [...facts]
  const bodyNumbers = numberCores(section.body).map(({ core }) => parseVietnameseNumber(core))
  const sectionWords = words(`${section.title} ${section.body}`)
  const scored = facts.map((fact, index) => {
    const cores = numberCores(fact.value)
    const valueHit = cores.length === 1 && bodyNumbers.some((number) => sameNumber(number, parseDrawingNumber(cores[0].core)))
    let overlap = 0
    for (const word of words(fact.name)) if (sectionWords.has(word)) overlap++
    return { fact, index, score: (valueHit ? 100 : 0) + overlap }
  })
  return scored.sort((a, b) => b.score - a.score || a.index - b.index).slice(0, limit)
    .sort((a, b) => a.index - b.index).map(({ fact }) => fact)
}
