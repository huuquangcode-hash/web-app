import { factBatchSize, factImageWidth } from "../data/drawing-facts"
import { maxSourceImageBase64, sourceBatchSize, sourceImageWidth } from "../data/project-info"
import type { SectionDraft } from "../data/section-draft"
import type { ReportDetail } from "../data/report-schema"
import { toUnicode } from "../data/vietnamese-encoding"
import { checkAbort, openDrawing } from "./drawing-pdf"
import { postJson, withRetry, type VisionProgress } from "./vision-client"

/** Giới hạn ảnh của route số liệu (base64); vượt thì chụp lại với chất lượng/kích thước thấp hơn. */
const maxImageBase64 = 2_000_000
const renderSteps: [number, number][] = [[factImageWidth, 0.8], [factImageWidth, 0.6], [1800, 0.6]]

/**
 * Agent chuyên biệt theo hạng mục: chụp ảnh các trang trên trình duyệt (file PDF không tải lên máy chủ),
 * gửi từng lô nhỏ; máy chủ đọc bằng Gemini và lưu số liệu. Trả về số trang đã xử lý kể cả khi dừng giữa chừng.
 */
export async function extractFacts(
  file: File,
  target: { reportId: string; drawingId: string; categoryName: string },
  pageNumbers: readonly number[],
  onProgress: (progress: VisionProgress) => void,
  signal?: AbortSignal,
) {
  const drawing = await openDrawing(file)
  let done = 0
  try {
    for (let start = 0; start < pageNumbers.length; start += factBatchSize) {
      checkAbort(signal)
      const batch = pageNumbers.slice(start, start + factBatchSize)
      const pages: { page: number; image: string }[] = []
      for (const page of batch) {
        let image = ""
        for (const [width, quality] of renderSteps) {
          const dataUrl = await drawing.render(page, width, quality)
          image = dataUrl.slice(dataUrl.indexOf(",") + 1)
          if (image.length <= maxImageBase64) break
        }
        pages.push({ page, image })
      }
      await withRetry(
        () => postJson("/api/company/reports/facts", { ...target, pages }, "Không trích được số liệu bản vẽ.", signal),
        (waiting) => onProgress({ done, total: pageNumbers.length, waiting }), signal)
      done += batch.length
      onProgress({ done, total: pageNumbers.length })
    }
  } finally {
    await drawing.close()
  }
  return done
}

/** Agent đối chiếu một mục; trả về chi tiết hồ sơ sau khi lưu kết quả. */
export function reviewSection(reportId: string, sectionId: string, onWait: (seconds: number) => void, signal?: AbortSignal) {
  return withRetry(
    () => postJson<{ detail: ReportDetail; truncated: boolean; unreadPages: number }>(
      "/api/company/reports/review", { reportId, sectionId }, "Không đối chiếu được mục này.", signal),
    onWait, signal)
}

export type FactPage = { drawingId: string; page: number; facts: { name: string; value: string; unit: string; quote: string }[]; model: string; readAt: string }

export async function loadFacts(reportId: string, signal?: AbortSignal) {
  const response = await fetch(`/api/company/reports/facts?reportId=${encodeURIComponent(reportId)}`, { cache: "no-store", signal })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error ?? "Không tải được số liệu bản vẽ.")
  return (result as { pages: FactPage[] }).pages
}

/** Chụp ảnh trang trên trình duyệt, giảm chất lượng/kích thước khi ảnh vượt giới hạn của route. */
async function renderBatch(drawing: Awaited<ReturnType<typeof openDrawing>>, pages: readonly number[]) {
  const steps: [number, number][] = [[sourceImageWidth, 0.8], [sourceImageWidth, 0.6], [1800, 0.6]]
  const result: { page: number; image: string }[] = []
  for (const page of pages) {
    let image = ""
    for (const [width, quality] of steps) {
      const dataUrl = await drawing.render(page, width, quality)
      image = dataUrl.slice(dataUrl.indexOf(",") + 1)
      if (image.length <= maxSourceImageBase64) break
    }
    result.push({ page, image })
  }
  return result
}

/** Agent đọc khung tên các trang bản vẽ đã chọn (file PDF không tải lên máy chủ). Trả về chi tiết hồ sơ mới nhất. */
export async function readTitleBlocks(
  file: File, target: { reportId: string; drawingId: string }, pageNumbers: readonly number[],
  onProgress: (progress: VisionProgress) => void, signal?: AbortSignal,
) {
  const drawing = await openDrawing(file)
  let detail: ReportDetail | null = null
  let done = 0
  try {
    for (let start = 0; start < pageNumbers.length; start += sourceBatchSize) {
      checkAbort(signal)
      const batch = pageNumbers.slice(start, start + sourceBatchSize)
      const pages = await renderBatch(drawing, batch)
      detail = (await withRetry(
        () => postJson<{ detail: ReportDetail }>("/api/company/reports/sources", { kind: "title-block", ...target, pages },
          "Không đọc được khung tên bản vẽ.", signal),
        (waiting) => onProgress({ done, total: pageNumbers.length, waiting }), signal)).detail
      done += batch.length
      onProgress({ done, total: pageNumbers.length })
    }
  } finally {
    await drawing.close()
  }
  return detail
}

/**
 * Agent đọc văn bản pháp lý (PDF scan): chụp ảnh từng trang trên trình duyệt, gửi từng lô; lô đầu tạo văn bản mới.
 * File gốc không tải lên máy chủ. Trả về chi tiết hồ sơ mới nhất (null khi chưa đọc được lô nào).
 */
export async function readLegalDocument(
  file: File, reportId: string, pageNumbers: readonly number[],
  onProgress: (progress: VisionProgress) => void, signal?: AbortSignal,
) {
  const document = await openDrawing(file)
  let docId: string | undefined
  let detail: ReportDetail | null = null
  let done = 0
  try {
    for (let start = 0; start < pageNumbers.length; start += sourceBatchSize) {
      checkAbort(signal)
      const batch = pageNumbers.slice(start, start + sourceBatchSize)
      const pages = await renderBatch(document, batch)
      const result = await withRetry(
        () => postJson<{ docId: string; detail: ReportDetail }>("/api/company/reports/sources", {
          kind: "legal", reportId, ...(docId && { docId }), fileName: file.name.slice(0, 255), pageCount: document.pageCount, pages,
        }, "Không đọc được văn bản pháp lý.", signal),
        (waiting) => onProgress({ done, total: pageNumbers.length, waiting }), signal)
      docId = result.docId
      detail = result.detail
      done += batch.length
      onProgress({ done, total: pageNumbers.length })
    }
  } finally {
    await document.close()
  }
  return detail
}

/** Số trang của một file PDF (chọn trang cần đọc trước khi gửi). */
export async function pdfPageCount(file: File) {
  const document = await openDrawing(file)
  try {
    return document.pageCount
  } finally {
    await document.close()
  }
}

/** Agent tổng hợp soạn một mục (hoặc soạn không cần agent với mục CH/DD/thiếu bản vẽ). */
export function draftSection(reportId: string, sectionId: string, onWait: (seconds: number) => void, signal?: AbortSignal) {
  return withRetry(
    () => postJson<{ draft: SectionDraft }>("/api/company/reports/draft", { reportId, sectionId }, "Không soạn được mục này.", signal),
    onWait, signal)
}

/** Lớp chữ của file PDF (nguồn địa danh) đọc trên trình duyệt, chuyển bảng mã cũ sang Unicode. Bản scan không có chữ thì trả về chuỗi rỗng. */
export async function pdfPlainText(file: File, maxPages = 80) {
  const document = await openDrawing(file)
  try {
    const pages: string[] = []
    for (let number = 1; number <= Math.min(document.pageCount, maxPages); number++) {
      const page = await document.pdf.getPage(number)
      const content = await page.getTextContent()
      let text = ""
      for (const item of content.items) {
        if (!("str" in item)) continue
        text += item.str + (item.hasEOL ? "\n" : "")
      }
      page.cleanup()
      pages.push(text)
    }
    return toUnicode(pages.join("\n\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim()).text
  } finally {
    await document.close()
  }
}
