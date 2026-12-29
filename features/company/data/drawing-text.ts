import { reportLimits, type DrawingPage } from "./report-schema"
import { convertWith, detectVietnameseEncoding, type VietnameseEncoding } from "./vietnamese-encoding"

/** Một đoạn chữ pdf.js trích từ trang (chưa chuyển mã). */
export type RawTextItem = { str: string; font: string; height: number; x: number; y: number }

const sampleLimit = 20_000
/** Tỷ lệ tối thiểu chữ cái/chữ số trên tổng ký tự để coi lớp chữ của trang là đọc được. */
export const readableRatio = 0.5
/** Chữ có cỡ từ 70% cỡ lớn nhất trở lên được coi là chữ tiêu đề của trang. */
export const titleHeightRatio = 0.7
/**
 * Chuỗi xuất hiện trên từ 15% số trang (tối thiểu 5 trang) là khung tên/chữ ký lặp lại, không mô tả nội dung trang.
 * Ví dụ bộ bản vẽ mẫu: tên dự án ở khung tên có trên 140/200 trang, kể cả các trang mà phần bản vẽ chỉ là nét vẽ.
 */
export function boilerplateThreshold(pageCount: number) {
  return Math.max(5, Math.ceil(pageCount * 0.15))
}

const normalize = (text: string) => text.replace(/\s+/g, " ").trim()

/** Nhận diện bảng mã theo từng font trên toàn bộ tài liệu (một bản vẽ có thể trộn font Unicode, TCVN3, VNI). */
export function detectFontEncodings(pages: readonly (readonly RawTextItem[])[]) {
  const samples = new Map<string, string>()
  for (const items of pages) {
    for (const { font, str } of items) {
      const sample = samples.get(font) ?? ""
      if (sample.length < sampleLimit) samples.set(font, `${sample} ${str}`)
    }
  }
  return new Map<string, VietnameseEncoding>([...samples].map(([font, sample]) => [font, detectVietnameseEncoding(sample)]))
}

/** Các chuỗi lặp lại trên nhiều trang (khung tên, tên dự án, người ký). */
export function findBoilerplate(pages: readonly (readonly RawTextItem[])[]) {
  const counts = new Map<string, number>()
  for (const items of pages) {
    for (const text of new Set(items.map(({ str }) => normalize(str)))) counts.set(text, (counts.get(text) ?? 0) + 1)
  }
  const threshold = boilerplateThreshold(pages.length)
  return new Set([...counts].filter(([, count]) => count >= threshold).map(([text]) => text))
}

export function summarizePage(
  page: number,
  items: readonly RawTextItem[],
  encodings: ReadonlyMap<string, VietnameseEncoding>,
  boilerplate: ReadonlySet<string> = new Set(),
): DrawingPage {
  const converted = items
    .filter(({ str }) => !boilerplate.has(normalize(str)))
    .map((item) => {
      const encoding = encodings.get(item.font) ?? "ascii"
      return { ...item, encoding, text: normalize(convertWith(item.str, encoding)) }
    })
    .filter(({ text }) => text.length > 0)

  const compact = converted.map(({ text }) => text).join("").replace(/\s/g, "")
  const meaningful = (compact.match(/[\p{L}\p{N}]/gu) ?? []).length
  const readable = compact.length >= 3 && meaningful / compact.length >= readableRatio

  const lettered = converted.filter(({ text }) => /\p{L}/u.test(text))
  const maxHeight = Math.max(0, ...lettered.map(({ height }) => height))
  const titleText = lettered
    .filter(({ height }) => maxHeight > 0 && height >= maxHeight * titleHeightRatio)
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .map(({ text }) => text)
    .filter((text, index, all) => all.indexOf(text) === index)
    .join(" | ")
    .slice(0, reportLimits.titleText)

  const encodingSet = new Set(converted.map(({ encoding }) => encoding))
  if (encodingSet.size > 1) encodingSet.delete("ascii")
  return {
    page,
    itemCount: converted.length,
    rawItemCount: items.length,
    chars: compact.length,
    readable,
    encodings: [...encodingSet].sort(),
    titleText: readable ? titleText : "",
    titleHeight: readable ? Math.round(maxHeight * 10) / 10 : 0,
  }
}

/** Tóm tắt toàn bộ trang của một bản vẽ. */
export function summarizeDrawing(pages: readonly (readonly RawTextItem[])[]) {
  const encodings = detectFontEncodings(pages)
  const boilerplate = findBoilerplate(pages)
  return pages.map((items, index) => summarizePage(index + 1, items, encodings, boilerplate))
}
