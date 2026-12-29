import { bestCategory, foldText } from "./drawing-segmentation"
import { reportLimits, type ReportCategory, type ReportSection, type ReportSourceKind } from "./report-schema"
import { convertWith, detectVietnameseEncoding, type VietnameseEncoding } from "./vietnamese-encoding"

/** Đoạn văn đọc từ file Word mẫu: tiêu đề có Heading style (cấp 1–6) hoặc đoạn thường. */
export type DocBlock = { headingLevel: number | null; text: string }

type Heading = { level: number; number: string; title: string }

const minHeadingStyles = 3
const maxTitleLength = 300
const romanValues: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 }

function romanToNumber(roman: string) {
  let total = 0
  for (let index = 0; index < roman.length; index++) {
    const value = romanValues[roman[index]]
    const next = romanValues[roman[index + 1]] ?? 0
    total += value < next ? -value : value
  }
  return total
}

/** Tiêu đề là phần trước dấu ":" ("5.1 San nền: Thiết kế san nền…" → "San nền"); đoạn dài không có ":" là nội dung. */
function titleOf(rest: string) {
  const colon = rest.indexOf(":")
  if (colon > 0 && colon <= 100) return rest.slice(0, colon).trim()
  const trimmed = rest.replace(/:\s*$/, "").trim()
  return trimmed.length <= 100 && !/[.;,]$/.test(trimmed) ? trimmed : null
}

/** Gợi ý nguồn dữ liệu theo định nghĩa 5 loại nguồn của thuyết minh (người dùng sửa lại được). */
const sourceHints: [ReportSourceKind, string[]][] = [
  ["PL", ["can cu phap ly", "phap ly", "can cu lap"]],
  ["DD", ["vi tri dia ly", "dia hinh", "khi hau", "thuy van", "dieu kien tu nhien", "tong quan vung", "kinh te xa hoi", "dia chat"]],
  ["SL", ["khoi luong", "tong muc", "du toan"]],
  ["CH", ["phong chay", "phong chong chay", "chay no", "pccc", "moi truong", "duy tu", "bao duong", "bao tri", "chi dan ky thuat", "an toan lao dong", "ve sinh moi truong"]],
]

function suggestSources(title: string): ReportSourceKind[] {
  const folded = foldText(title)
  return sourceHints.filter(([, hints]) => hints.some((hint) => folded.includes(` ${hint} `))).map(([kind]) => kind)
}

type NumberingContext = {
  /** Giá trị mục La Mã hiện hành (V = 5). */
  roman: number | null
  lastDecimalLevel: number
  /** Cấp của mục "5.x.y" gần nhất thuộc mục La Mã hiện hành; đánh số tự do sau nó là mục con. */
  anchorLevel: number | null
}

/**
 * Nhận tiêu đề theo đánh số (hiệu chỉnh theo thuyết minh mẫu KDC: "I." → "1." → "5.1" → "5.2.1" → "a)").
 * - "5.1" dưới "V." là cấp 2; "1." dưới "III." là cấp 2.
 * - Mục La Mã phải lớn hơn mục hiện hành; "III. 2.2. …" nằm trong chương V là mục con, không phải chương mới.
 * - Đánh số lại từ "1." bên trong mục "5.6.1" (phần cấp điện có đánh số riêng) là mục con của "5.6.1".
 */
function numberedHeading(text: string, context: NumberingContext): Heading | null {
  if (text.length > 400) return null
  const part = text.match(/^(?:PHẦN|CHƯƠNG)\s+([IVXLC]+|\d+)\b[.:\s-]*(.*)$/iu)
  if (part) {
    const title = titleOf(part[2]) ?? ""
    return { level: 1, number: "", title: title ? `${text.slice(0, text.length - part[2].length).trim()} ${title}` : text }
  }
  const roman = text.match(/^([IVXLC]+)[.)]\s*(.+)$/)
  if (roman) {
    const title = titleOf(roman[2])
    const value = romanToNumber(roman[1])
    if (context.roman !== null && value <= context.roman) {
      return title ? { level: Math.min(context.lastDecimalLevel + 1, 4), number: `${roman[1]}.`, title } : null
    }
    context.roman = value
    context.lastDecimalLevel = 1
    context.anchorLevel = null
    return title ? { level: 1, number: `${roman[1]}.`, title } : null
  }
  const decimal = text.match(/^(\d+(?:\.\d+){0,3})\.?\s+(.+)$/)
  if (decimal) {
    const parts = decimal[1].split(".").map(Number)
    const title = titleOf(decimal[2])
    if (!title) return null
    const ownChapter = context.roman !== null && parts.length >= 2 && parts[0] === context.roman
    const level = context.roman === null ? parts.length
      : ownChapter ? parts.length
        : context.anchorLevel !== null ? context.anchorLevel + parts.length : parts.length + 1
    if (ownChapter) context.anchorLevel = level
    context.lastDecimalLevel = Math.min(level, 4)
    return { level: context.lastDecimalLevel, number: decimal[1], title }
  }
  const letter = text.match(/^([a-zđ])[.)]\s+(.+)$/u)
  if (letter) {
    const title = titleOf(letter[2])
    return title ? { level: Math.min(context.lastDecimalLevel + 1, 4), number: `${letter[1]})`, title } : null
  }
  return null
}

/**
 * Lập đề cương từ các đoạn của file Word mẫu.
 * Ưu tiên Heading style khi file dùng đủ nhiều; nếu không thì nhận theo đánh số.
 * Bảng mã được nhận diện theo từng đoạn vì một file có thể trộn Unicode và TCVN3.
 */
export function outlineFromBlocks(
  blocks: readonly DocBlock[],
  categories: readonly ReportCategory[],
  makeId: () => string,
): { outline: ReportSection[]; encodings: VietnameseEncoding[]; usedHeadingStyles: boolean } {
  const encodings = new Set<VietnameseEncoding>()
  const clean = blocks.map(({ headingLevel, text }) => {
    const encoding = detectVietnameseEncoding(text)
    if (encoding !== "ascii") encodings.add(encoding)
    return { headingLevel, text: convertWith(text, encoding).replace(/\s+/g, " ").trim() }
  }).filter(({ text }) => text.length > 0)
  const usedHeadingStyles = clean.filter(({ headingLevel }) => headingLevel !== null).length >= minHeadingStyles

  const context: NumberingContext = { roman: null, lastDecimalLevel: 1, anchorLevel: null }
  const headings: (Heading & { body: string[] })[] = []
  for (const { headingLevel, text } of clean) {
    let heading: Heading | null = null
    if (usedHeadingStyles) {
      if (headingLevel !== null && text.length <= maxTitleLength) {
        const numbered = numberedHeading(text, context)
        heading = { level: Math.min(headingLevel, 4), number: numbered?.number ?? "", title: numbered?.title ?? text }
      }
    } else {
      heading = numberedHeading(text, context)
    }
    if (heading) {
      // Phần sau tiêu đề trên cùng dòng ("5.1 San nền: Thiết kế san nền…") là nội dung của mục.
      const at = text.indexOf(heading.title)
      const rest = at >= 0 ? text.slice(at + heading.title.length).replace(/^\s*[:.\-–]\s*/, "").trim() : ""
      headings.push({ ...heading, body: rest ? [rest] : [] })
    } else {
      // Đoạn thường thuộc mục đứng trước nó; đoạn trước mục đầu tiên (trang bìa) bị bỏ.
      headings.at(-1)?.body.push(text)
    }
  }

  // Chỉ tự gán hạng mục bản vẽ trong phần "Giải pháp thiết kế/kỹ thuật" nếu file có phần này.
  const solutionIndex = headings.findIndex(({ level, title }) => level === 1 && foldText(title).includes(" giai phap "))
  const stack: { level: number; categoryId: string; sources: ReportSourceKind[] }[] = []
  let inSolution = solutionIndex < 0

  const outline = headings.map((heading, index): ReportSection => {
    if (heading.level === 1 && solutionIndex >= 0) inSolution = index === solutionIndex
    while (stack.length && stack.at(-1)!.level >= heading.level) stack.pop()
    const parent = stack.at(-1)
    const own = inSolution ? bestCategory(heading.title, categories) : null
    const categoryId = own ?? parent?.categoryId ?? ""
    const hinted = suggestSources(heading.title)
    const sources: ReportSourceKind[] = hinted.length ? hinted : categoryId ? ["KT"] : parent?.sources ?? []
    stack.push({ level: heading.level, categoryId, sources })
    return {
      id: makeId(),
      level: heading.level,
      number: heading.number.slice(0, 20),
      title: heading.title.slice(0, maxTitleLength),
      sources,
      categoryId,
      body: heading.body.join("\n").slice(0, reportLimits.sectionBody),
    }
  })
  return { outline, encodings: [...encodings], usedHeadingStyles }
}
