import { visionBatchSize, visionImageWidth, type VisionReading } from "../data/drawing-vision"
import { classifierCategories, classifyBatchSize, type ClassifyPage, type PageClassification } from "../data/page-classifier"
import type { PageRouter, PageVision, ReportCategory } from "../data/report-schema"
import { checkAbort, openDrawing } from "./drawing-pdf"

export type VisionProgress = { done: number; total: number; waiting?: number }

const maxRetries = 3
const rateLimitWaitMs = 30_000

class VisionRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export async function postJson<T>(url: string, body: unknown, fallback: string, signal?: AbortSignal) {
  const response = await fetch(url, {
    method: "POST",
    cache: "no-store",
    signal,
    headers: { "Content-Type": "application/json", "x-company-request": "1" },
    body: JSON.stringify(body),
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new VisionRequestError(result.error ?? fallback, response.status)
  return result as T
}

/** Gửi lại khi Gemini báo hết lượt gọi (429) hoặc quá tải (503), tối đa {@link maxRetries} lần. */
export async function withRetry<T>(send: () => Promise<T>, onWait: (seconds: number) => void, signal?: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await send()
    } catch (error) {
      if (!(error instanceof VisionRequestError) || (error.status !== 429 && error.status !== 503) || attempt >= maxRetries) throw error
      onWait(rateLimitWaitMs / 1000)
      await sleep(rateLimitWaitMs, signal)
    }
  }
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener("abort", () => {
      clearTimeout(timer)
      reject(new DOMException("Đã hủy thao tác.", "AbortError"))
    }, { once: true })
  })
}

/**
 * Agent router: chụp ảnh các trang (trên trình duyệt) rồi gửi từng lô nhỏ cho máy chủ đọc bằng Gemini.
 * Gặp giới hạn tốc độ của gói miễn phí thì chờ rồi thử lại. Trả về kết quả đã đọc được kể cả khi dừng giữa chừng.
 */
export async function readPagesWithVision(
  file: File,
  pageNumbers: readonly number[],
  onProgress: (progress: VisionProgress) => void,
  onBatch: (readings: { page: number; vision: PageVision }[]) => void,
  signal?: AbortSignal,
) {
  const drawing = await openDrawing(file)
  let done = 0
  try {
    for (let start = 0; start < pageNumbers.length; start += visionBatchSize) {
      checkAbort(signal)
      const batch = pageNumbers.slice(start, start + visionBatchSize)
      const pages: { page: number; image: string }[] = []
      for (const page of batch) {
        const dataUrl = await drawing.render(page, visionImageWidth, 0.8)
        pages.push({ page, image: dataUrl.slice(dataUrl.indexOf(",") + 1) })
      }
      const { readings, model } = await withRetry(
        () => postJson<{ readings: VisionReading[]; model: string }>("/api/company/reports/vision", { pages }, "Không đọc được ảnh bản vẽ.", signal),
        (waiting) => onProgress({ done, total: pageNumbers.length, waiting }), signal)
      const readAt = new Date().toISOString()
      onBatch(readings.map(({ page, ...vision }) => ({ page, vision: { ...vision, model, readAt } })))
      done += batch.length
      onProgress({ done, total: pageNumbers.length })
    }
  } finally {
    await drawing.close()
  }
}

/** Agent router: phân loại trang theo tiêu đề (chỉ gửi chữ), từng lô {@link classifyBatchSize} trang. */
export async function classifyPagesWithRouter(
  pages: readonly ClassifyPage[],
  categories: readonly ReportCategory[],
  onProgress: (progress: VisionProgress) => void,
  onBatch: (results: { page: number; router: PageRouter }[]) => void,
  signal?: AbortSignal,
) {
  let done = 0
  for (let start = 0; start < pages.length; start += classifyBatchSize) {
    checkAbort(signal)
    const batch = pages.slice(start, start + classifyBatchSize)
    const { results, model } = await withRetry(
      () => postJson<{ results: PageClassification[]; model: string }>("/api/company/reports/classify",
        { categories: classifierCategories(categories), pages: batch }, "Không phân loại được trang bản vẽ.", signal),
      (waiting) => onProgress({ done, total: pages.length, waiting }), signal)
    const readAt = new Date().toISOString()
    onBatch(results.map(({ page, categoryId, evidence }) => ({ page, router: { categoryId, evidence, model, readAt } })))
    done += batch.length
    onProgress({ done, total: pages.length })
  }
}
