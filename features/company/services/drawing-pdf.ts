import type { PDFDocumentProxy } from "pdfjs-dist"

import { summarizeDrawing, type RawTextItem } from "../data/drawing-text"
import { reportLimits, type DrawingInput } from "../data/report-schema"

/**
 * Phân tích bản vẽ PDF ngay trên trình duyệt: file gốc không gửi lên máy chủ.
 * Bước 1 trích lớp chữ từng trang, bước 2 nhận diện bảng mã theo font, loại khung tên lặp lại và tóm tắt trang,
 * bước 3 chụp ảnh thu nhỏ các trang không có chữ riêng để người dùng kiểm tra.
 */

export type ParseProgress = { stage: "text" | "image"; done: number; total: number }
export type ParsedDrawing = { drawing: DrawingInput; thumbnails: Map<number, string> }

const thumbnailWidth = 520

let workerPort: Worker | null = null

export type OpenDrawing = {
  pdf: PDFDocumentProxy
  pageCount: number
  /** Ảnh JPEG của trang (data URL), chiều rộng tính bằng pixel. */
  render: (page: number, width: number, quality?: number) => Promise<string>
  close: () => Promise<void>
}

export async function openDrawing(file: File): Promise<OpenDrawing> {
  const pdfjs = await import("pdfjs-dist")
  if (!workerPort) {
    workerPort = new Worker(new URL("./pdf-worker.ts", import.meta.url), { type: "module" })
    pdfjs.GlobalWorkerOptions.workerPort = workerPort
  }
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  return {
    pdf,
    pageCount: pdf.numPages,
    async render(pageNumber, width, quality = 0.72) {
      const page = await pdf.getPage(pageNumber)
      try {
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: width / base.width })
        const canvas = document.createElement("canvas")
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        await page.render({ canvas, viewport }).promise
        return canvas.toDataURL("image/jpeg", quality)
      } finally {
        page.cleanup()
      }
    },
    close: () => pdf.loadingTask.destroy(),
  }
}

async function pageItems(pdf: PDFDocumentProxy, pageNumber: number): Promise<RawTextItem[]> {
  const page = await pdf.getPage(pageNumber)
  try {
    // Giữ nguyên mã ký tự gốc: chuẩn hóa Unicode của pdf.js làm hỏng chữ TCVN3 (µ, ¸, ¹...).
    const content = await page.getTextContent({ disableNormalization: true })
    return content.items.flatMap((item) => "str" in item && item.str.trim()
      ? [{
        str: item.str,
        font: item.fontName,
        height: Math.hypot(item.transform[2], item.transform[3]),
        x: item.transform[4],
        y: item.transform[5],
      }]
      : [])
  } finally {
    page.cleanup()
  }
}

export function checkAbort(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException("Đã hủy thao tác.", "AbortError")
}

export async function parseDrawingPdf(
  file: File,
  onProgress: (progress: ParseProgress) => void,
  signal?: AbortSignal,
): Promise<ParsedDrawing> {
  const drawing = await openDrawing(file)
  try {
    const total = drawing.pageCount
    if (total > reportLimits.pages) throw new Error(`Bản vẽ có ${total} trang, vượt giới hạn ${reportLimits.pages} trang.`)

    const raw: RawTextItem[][] = []
    for (let pageNumber = 1; pageNumber <= total; pageNumber++) {
      checkAbort(signal)
      raw.push(await pageItems(drawing.pdf, pageNumber))
      onProgress({ stage: "text", done: pageNumber, total })
    }
    const pages = summarizeDrawing(raw)

    const unreadable = pages.filter(({ readable }) => !readable)
    const thumbnails = new Map<number, string>()
    for (const [index, { page }] of unreadable.entries()) {
      checkAbort(signal)
      thumbnails.set(page, await drawing.render(page, thumbnailWidth))
      onProgress({ stage: "image", done: index + 1, total: unreadable.length })
    }

    return {
      drawing: { fileName: file.name.slice(0, 255), fileSize: file.size, pageCount: total, pages },
      thumbnails,
    }
  } finally {
    await drawing.close()
  }
}
