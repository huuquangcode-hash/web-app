"use client"

import { FileUpIcon, Trash2Icon, XIcon } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { formatVietnamDateTime } from "@/lib/date-format"
import { cn } from "@/lib/utils"

import { reportLimits, type DrawingInput, type Report, type ReportDrawing } from "../data/report-schema"
import { parseDrawingPdf, type ParseProgress } from "../services/drawing-pdf"
import { DrawingReview } from "./drawing-review"
import { drawingKey, DrawingVisionBar, type RouterResult, type VisionResult } from "./drawing-vision-bar"
import type { RunReportCommand } from "./report-workspace"

type Thumbnails = Map<number, string>

function withVision(drawing: DrawingInput, readings: VisionResult[]): DrawingInput {
  const byPage = new Map(readings.map(({ page, vision }) => [page, vision]))
  return { ...drawing, pages: drawing.pages.map((page) => byPage.has(page.page) ? { ...page, vision: byPage.get(page.page) } : page) }
}

function withRouter(drawing: DrawingInput, results: RouterResult[]): DrawingInput {
  const byPage = new Map(results.map(({ page, router }) => [page, router]))
  return { ...drawing, pages: drawing.pages.map((page) => byPage.has(page.page) ? { ...page, router: byPage.get(page.page) } : page) }
}

const classifiedMessage = (results: RouterResult[]) => {
  const placed = results.filter(({ router }) => router.categoryId).length
  return `Agent router xếp được ${placed}/${results.length} trang vào hạng mục; ${results.length - placed} trang không đủ căn cứ.`
}
const megabytes = (bytes: number) => `${(bytes / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`

export function ReportDrawingsPanel({ report, drawings, canEdit, canDelete, busy, run }: {
  report: Report
  drawings: ReportDrawing[]
  canEdit: boolean
  canDelete: boolean
  busy: boolean
  run: RunReportCommand
}) {
  const [progress, setProgress] = useState<ParseProgress | null>(null)
  const [draft, setDraft] = useState<DrawingInput | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // Ảnh thu nhỏ chỉ tồn tại trong phiên làm việc: file PDF gốc không được lưu.
  const [thumbnails, setThumbnails] = useState<Map<string, Thumbnails>>(new Map())
  // File PDF gốc chỉ giữ trong bộ nhớ trình duyệt để agent router chụp ảnh trang.
  const [files, setFiles] = useState<Map<string, File>>(new Map())
  const rememberFile = (key: string, file: File) => setFiles((current) => new Map(current).set(key, file))
  const abort = useRef<AbortController | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const selected = drawings.find(({ id }) => id === selectedId) ?? (draft ? undefined : drawings.at(-1))
  const full = drawings.length >= reportLimits.drawings

  async function analyze(file: File) {
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      toast.error("Hãy chọn file bản vẽ PDF.")
      return
    }
    const controller = new AbortController()
    abort.current = controller
    setProgress({ stage: "text", done: 0, total: 0 })
    try {
      const parsed = await parseDrawingPdf(file, setProgress, controller.signal)
      setThumbnails((current) => new Map(current).set(drawingKey(parsed.drawing), parsed.thumbnails))
      rememberFile(drawingKey(parsed.drawing), file)
      setDraft(parsed.drawing)
      setSelectedId(null)
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") toast.info("Đã hủy phân tích bản vẽ.")
      else toast.error(error instanceof Error && error.message ? error.message : "Không đọc được file PDF.")
    } finally {
      abort.current = null
      setProgress(null)
    }
  }

  const progressPercent = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold">Bản vẽ thiết kế &amp; phân đoạn hạng mục</h3>
          <p className="text-xs text-muted-foreground">
            File PDF được phân tích ngay trên trình duyệt và không tải lên máy chủ; chỉ lưu kết quả phân đoạn.
            Chữ bảng mã TCVN3/VNI được tự nhận diện theo từng font và chuyển sang Unicode.
          </p>
        </div>
        {canEdit && (
          <>
            <input ref={fileInput} type="file" accept=".pdf,application/pdf" className="hidden" onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ""
              if (file) void analyze(file)
            }} />
            <Button size="sm" disabled={busy || Boolean(progress) || full} onClick={() => fileInput.current?.click()}
              title={full ? `Mỗi hồ sơ lưu tối đa ${reportLimits.drawings} bộ bản vẽ.` : undefined}>
              <FileUpIcon /> Tải bản vẽ PDF
            </Button>
          </>
        )}
      </div>

      {progress && (
        <div className="space-y-1.5 rounded-md border p-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span>
              {progress.stage === "text" ? "Đang trích lớp chữ" : "Đang chụp ảnh trang không có chữ"}
              {progress.total > 0 && ` — trang ${progress.done}/${progress.total}`}
            </span>
            <Button size="xs" variant="ghost" onClick={() => abort.current?.abort()}><XIcon /> Hủy</Button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      )}

      {(drawings.length > 0 || draft) && (
        <div className="flex flex-wrap gap-1.5">
          {draft && (
            <button type="button" onClick={() => setSelectedId(null)}
              className={cn("rounded-md border px-2.5 py-1.5 text-left text-xs", !selected && "border-primary bg-primary/5")}>
              <span className="font-medium">{draft.fileName}</span>
              <span className="block text-destructive">Chưa lưu · {draft.pageCount} trang</span>
            </button>
          )}
          {drawings.map((drawing) => (
            <button key={drawing.id} type="button" onClick={() => setSelectedId(drawing.id)}
              className={cn("rounded-md border px-2.5 py-1.5 text-left text-xs", selected?.id === drawing.id && "border-primary bg-primary/5")}>
              <span className="font-medium">{drawing.fileName}</span>
              <span className="block text-muted-foreground">
                {drawing.pageCount} trang · {megabytes(drawing.fileSize)} · {formatVietnamDateTime(drawing.parsedAt)}
              </span>
            </button>
          ))}
        </div>
      )}

      {!selected && draft && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{draft.fileName} — kết quả chưa lưu</p>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setDraft(null)}><XIcon /> Bỏ kết quả</Button>
          </div>
          <DrawingVisionBar drawing={draft} categories={report.categories} overrides={[]} file={files.get(drawingKey(draft))}
            onFile={(file) => rememberFile(drawingKey(draft), file)} canEdit={canEdit} busy={busy}
            onRead={(readings) => {
              setDraft((current) => current && withVision(current, readings))
              toast.success(`Đã đọc ảnh ${readings.length} trang. Kiểm tra kết quả rồi lưu.`)
            }}
            onClassified={(results) => {
              setDraft((current) => current && withRouter(current, results))
              toast.success(`${classifiedMessage(results)} Kiểm tra kết quả rồi lưu.`)
            }} />
          <DrawingReview key={drawingKey(draft)} pages={draft.pages} categories={report.categories} initialOverrides={[]}
            thumbnails={thumbnails.get(drawingKey(draft))} canEdit={canEdit} busy={busy} saveLabel="Lưu kết quả phân đoạn" alwaysSavable
            onSave={async (overrides) => {
              if (await run({ action: "save-drawing", reportId: report.id, drawing: draft, overrides }, "Đã lưu kết quả phân đoạn bản vẽ.")) {
                setDraft(null)
                setSelectedId(null)
              }
            }} />
        </div>
      )}

      {selected && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{selected.fileName}</p>
            {canDelete && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button size="sm" variant="ghost" disabled={busy}><Trash2Icon /> Xóa kết quả</Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Xóa kết quả phân đoạn?</AlertDialogTitle>
                    <AlertDialogDescription>Kết quả phân đoạn và các điều chỉnh của “{selected.fileName}” sẽ bị xóa.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Hủy</AlertDialogCancel>
                    <AlertDialogAction onClick={async () => {
                      if (await run({ action: "delete-drawing", reportId: report.id, drawingId: selected.id }, "Đã xóa kết quả phân đoạn.")) {
                        setSelectedId(null)
                      }
                    }}>Xóa</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
          <DrawingVisionBar drawing={selected} categories={report.categories} overrides={selected.overrides}
            file={files.get(drawingKey(selected))} onFile={(file) => rememberFile(drawingKey(selected), file)} canEdit={canEdit} busy={busy}
            onRead={async (readings) => {
              await run({ action: "save-page-vision", reportId: report.id, drawingId: selected.id, readings },
                `Đã đọc ảnh và lưu tiêu đề ${readings.length} trang.`)
            }}
            onClassified={async (results) => {
              await run({ action: "save-page-router", reportId: report.id, drawingId: selected.id, results }, classifiedMessage(results))
            }} />
          <DrawingReview key={`${selected.id}:${selected.updatedAt}`} pages={selected.pages} categories={report.categories}
            initialOverrides={selected.overrides} thumbnails={thumbnails.get(drawingKey(selected))} canEdit={canEdit} busy={busy}
            saveLabel="Lưu điều chỉnh"
            onSave={(overrides) => void run({
              action: "save-drawing-overrides", reportId: report.id, drawingId: selected.id, overrides,
            }, "Đã lưu điều chỉnh phân đoạn.")} />
        </div>
      )}

      {!selected && !draft && !progress && (
        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          Chưa có bản vẽ. Tải bộ bản vẽ PDF để hệ thống trích chữ, nhận diện trang phân cách và phân đoạn theo hạng mục.
        </p>
      )}
    </div>
  )
}
