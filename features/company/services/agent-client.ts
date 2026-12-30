import { factBatchSize, factImageWidth } from "../data/drawing-facts"
import type { ReportDetail } from "../data/report-schema"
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
