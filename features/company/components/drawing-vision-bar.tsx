"use client"

import { FileSearchIcon, ListTreeIcon, SparklesIcon, XIcon } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

import { pagesForRouter } from "../data/drawing-segmentation"
import type { DrawingInput, DrawingOverride, PageRouter, PageVision, ReportCategory } from "../data/report-schema"
import { classifyPagesWithRouter, readPagesWithVision, type VisionProgress } from "../services/vision-client"

export type VisionResult = { page: number; vision: PageVision }
export type RouterResult = { page: number; router: PageRouter }

export const drawingKey = ({ fileName, fileSize, pageCount }: Pick<DrawingInput, "fileName" | "fileSize" | "pageCount">) =>
  `${fileName}:${fileSize}:${pageCount}`

type Task = "vision" | "classify"

/**
 * Agent router (Gemini), hai bước:
 * 1. Đọc ảnh trang không có lớp chữ để lấy tiêu đề. Cần file PDF gốc trong phiên (file không lưu trên máy chủ):
 *    với kết quả đã lưu, người dùng chọn lại đúng file đã phân tích.
 * 2. Phân loại theo chữ tiêu đề các trang mà từ khóa hạng mục không xếp được (chỉ gửi chữ).
 */
export function DrawingVisionBar({ drawing, categories, overrides, file, onFile, canEdit, busy, onRead, onClassified }: {
  drawing: DrawingInput
  categories: ReportCategory[]
  overrides: DrawingOverride[]
  file?: File
  onFile: (file: File) => void
  canEdit: boolean
  busy: boolean
  /** Nhận toàn bộ kết quả đọc ảnh (kể cả khi dừng giữa chừng). */
  onRead: (readings: VisionResult[]) => void | Promise<void>
  /** Nhận toàn bộ kết quả phân loại (kể cả khi dừng giữa chừng). */
  onClassified: (results: RouterResult[]) => void | Promise<void>
}) {
  const [progress, setProgress] = useState<(VisionProgress & { task: Task }) | null>(null)
  const abort = useRef<AbortController | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  if (!canEdit) return null
  const unread = drawing.pages.filter(({ readable, vision }) => !readable && !vision)
  const separatorCandidates = unread.filter(({ rawItemCount }) => rawItemCount === 0)
  const toClassify = pagesForRouter(drawing.pages, categories, overrides)
  const toRetry = pagesForRouter(drawing.pages, categories, overrides, true).length - toClassify.length
  if (!unread.length && !toClassify.length && !toRetry) return null

  async function run<T>(task: Task, total: number, work: (collect: (items: T[]) => void, signal: AbortSignal) => Promise<void>,
    finish: (items: T[]) => void | Promise<void>) {
    const controller = new AbortController()
    abort.current = controller
    const collected: T[] = []
    setProgress({ task, done: 0, total })
    try {
      await work((items) => collected.push(...items), controller.signal)
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") toast.info("Đã dừng; giữ lại các trang đã xử lý.")
      else toast.error(error instanceof Error ? error.message : "Agent router gặp lỗi.")
    } finally {
      abort.current = null
      setProgress(null)
      if (collected.length) await finish(collected)
    }
  }

  function read(pages: number[]) {
    if (!file) return
    void run<VisionResult>("vision", pages.length,
      (collect, signal) => readPagesWithVision(file, pages, (value) => setProgress({ ...value, task: "vision" }), collect, signal), onRead)
  }

  function classify(retry: boolean) {
    const pages = pagesForRouter(drawing.pages, categories, overrides, retry)
    void run<RouterResult>("classify", pages.length,
      (collect, signal) => classifyPagesWithRouter(pages, categories, (value) => setProgress({ ...value, task: "classify" }), collect, signal),
      onClassified)
  }

  function pickFile(picked: File) {
    if (picked.name.slice(0, 255) !== drawing.fileName || picked.size !== drawing.fileSize) {
      toast.error(`Hãy chọn đúng file “${drawing.fileName}” (${drawing.fileSize.toLocaleString("vi-VN")} byte) đã phân tích.`)
      return
    }
    onFile(picked)
  }

  return (
    <div className="space-y-2 rounded-md border border-primary/30 bg-primary/5 p-3 text-xs">
      <p className="font-medium"><SparklesIcon className="mr-1 inline size-3.5 text-primary" />Agent router (Gemini)</p>

      {unread.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-2xl text-muted-foreground">
            <span className="font-medium text-foreground">Bước 1 — đọc ảnh:</span> {unread.length} trang không có lớp chữ riêng (chữ là nét vẽ),
            trong đó {separatorCandidates.length} trang không có chữ nào — thường là trang phân cách. AI chỉ chép chữ nhìn thấy, không suy đoán.
          </p>
          {!progress && (
            <div className="flex flex-wrap gap-2">
              {!file ? (
                <>
                  <input ref={fileInput} type="file" accept=".pdf,application/pdf" className="hidden" onChange={(event) => {
                    const picked = event.target.files?.[0]
                    event.target.value = ""
                    if (picked) pickFile(picked)
                  }} />
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}>
                    <FileSearchIcon /> Chọn lại file PDF để đọc ảnh
                  </Button>
                </>
              ) : (
                <>
                  {separatorCandidates.length > 0 && (
                    <Button size="sm" disabled={busy} onClick={() => read(separatorCandidates.map(({ page }) => page))}>
                      <SparklesIcon /> Đọc trang phân cách ({separatorCandidates.length})
                    </Button>
                  )}
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => read(unread.map(({ page }) => page))}>
                    Đọc tất cả ({unread.length})
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {(toClassify.length > 0 || toRetry > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="max-w-2xl text-muted-foreground">
            <span className="font-medium text-foreground">Bước 2 — phân loại:</span> {toClassify.length} trang có tiêu đề nhưng không khớp
            từ khóa hạng mục nào. AI xếp theo chữ của tiêu đề (chỉ gửi chữ, không gửi ảnh), kèm cụm chữ làm căn cứ; không đủ căn cứ thì để trống.
            {unread.length > 0 && " Nên đọc ảnh trước để các trang nét vẽ cũng có tiêu đề."}
          </p>
          {!progress && (
            <div className="flex flex-wrap gap-2">
              {toClassify.length > 0 && (
                <Button size="sm" disabled={busy} onClick={() => classify(false)}>
                  <ListTreeIcon /> Phân loại trang ({toClassify.length})
                </Button>
              )}
              {toRetry > 0 && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => classify(true)}
                  title="Dùng sau khi thêm hoặc sửa hạng mục ở tab Hạng mục">
                  Phân loại lại trang chưa xếp được ({toRetry})
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {progress && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span>
              {progress.task === "vision" ? "Đang đọc ảnh" : "Đang phân loại"} — {progress.done}/{progress.total} trang
              {progress.waiting && ` · Gemini hết lượt gọi hoặc quá tải, chờ ${progress.waiting} giây rồi thử lại`}
            </span>
            <Button size="xs" variant="ghost" onClick={() => abort.current?.abort()}><XIcon /> Dừng</Button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
          </div>
        </div>
      )}
    </div>
  )
}
