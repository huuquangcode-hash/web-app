"use client"

import { FileScanIcon, FileTextIcon, SaveIcon, ScanTextIcon, Trash2Icon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

import {
  legalLabel, parsePageList, projectCandidates, projectFieldKeys, projectFields, sourceLimits,
  type LegalDoc, type ProjectFieldKey, type ProjectInfo, type ProjectValue,
} from "../data/project-info"
import type { ReportDetail, ReportDrawing } from "../data/report-schema"
import { pdfPageCount, readLegalDocument, readTitleBlocks } from "../services/agent-client"
import { loadSources } from "../services/report-client"
import { AgentProgress, useAgentTask } from "./agent-progress"
import { ReportPlacePanel } from "./report-place-panel"
import type { RunReportCommand } from "./report-workspace"

type PendingLegal = { key: string; file: File; pageCount: number; pages: string }
const fileKey = (file: File) => `${file.name}:${file.size}:${file.lastModified}`

/** Trang mặc định để đọc khung tên: 2 trang đầu không phải trang phân cách. */
function defaultTitlePages(drawing: ReportDrawing) {
  const separators = new Set(drawing.overrides.filter(({ mode }) => mode === "separator").map(({ page }) => page))
  return drawing.pages
    .filter((page) => !separators.has(page.page) && !page.vision?.isSeparator && (page.titleText || page.vision?.title))
    .slice(0, 2).map(({ page }) => page).join(", ")
}

/**
 * Tab "Thông tin dự án": agent đọc văn bản pháp lý (PDF scan) và khung tên bản vẽ, chỉ chép nguyên văn; người dùng chọn hoặc
 * nhập rồi xác nhận thông tin dự án cho trang bìa và phần khái quát. Thuyết minh mẫu không dùng làm nguồn thông tin dự án.
 */
export function ReportProjectPanel({ detail, canEdit, canDelete, busy, run, onDetail }: {
  detail: ReportDetail
  canEdit: boolean
  canDelete: boolean
  busy: boolean
  run: RunReportCommand
  onDetail: (detail: ReportDetail) => void
}) {
  const { report, drawings, titleBlocks } = detail
  const { progress, runTask, stop } = useAgentTask()
  const [legal, setLegal] = useState<LegalDoc[] | null>(null)
  const [pendingLegal, setPendingLegal] = useState<PendingLegal[]>([])
  const [drawingFiles, setDrawingFiles] = useState<Map<string, File>>(new Map())
  const [titlePages, setTitlePages] = useState<Map<string, string>>(new Map())
  const [project, setProject] = useState<ProjectInfo>(report.project ?? {})
  const legalPicker = useRef<HTMLInputElement>(null)
  const drawingPicker = useRef<HTMLInputElement>(null)
  const pickFor = useRef<ReportDrawing | null>(null)
  const working = Boolean(progress) || busy

  const refreshSources = useCallback(async () => {
    try {
      setLegal((await loadSources(report.id)).legalDocs)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tải được văn bản pháp lý.")
    }
  }, [report.id])

  const legalKey = detail.legalDocs.map(({ id, updatedAt }) => `${id}:${updatedAt}`).join("|")
  useEffect(() => {
    const controller = new AbortController()
    loadSources(report.id, controller.signal).then(({ legalDocs }) => setLegal(legalDocs), (error: Error) => {
      if (error.name !== "AbortError") toast.error(error.message)
    })
    return () => controller.abort()
  }, [report.id, legalKey])

  const drawingById = useMemo(() => new Map(drawings.map((drawing) => [drawing.id, drawing])), [drawings])
  const candidates = useMemo(() => projectCandidates(titleBlocks, legal ?? [], (id) => drawingById.get(id)?.fileName ?? ""),
    [titleBlocks, legal, drawingById])
  const saved = report.project ?? {}
  const dirty = JSON.stringify(project) !== JSON.stringify(saved)

  async function addLegalFiles(files: readonly File[]) {
    const room = sourceLimits.legalDocs - detail.legalDocs.length - pendingLegal.length
    const fresh = files.filter((file) => !pendingLegal.some((item) => item.key === fileKey(file)))
    if (fresh.length > room) toast.warning(`Mỗi hồ sơ lưu tối đa ${sourceLimits.legalDocs} văn bản: chỉ thêm ${Math.max(room, 0)} file đầu.`)
    const added: PendingLegal[] = []
    for (const file of fresh.slice(0, Math.max(room, 0))) {
      try {
        const pageCount = await pdfPageCount(file)
        added.push({ key: fileKey(file), file, pageCount, pages: `1-${Math.min(pageCount, sourceLimits.legalPages)}` })
      } catch {
        toast.error(`Không mở được file PDF “${file.name}”.`)
      }
    }
    if (added.length) setPendingLegal((current) => [...current, ...added])
  }

  /** Đọc lần lượt các văn bản đã chọn; văn bản đọc xong được bỏ khỏi danh sách chờ, văn bản lỗi giữ lại để đọc lại. */
  async function readLegal() {
    const jobs: { item: PendingLegal; pages: number[] }[] = []
    for (const item of pendingLegal) {
      const pages = parsePageList(item.pages, item.pageCount)
      if (!pages) return toast.error(`“${item.file.name}”: danh sách trang không hợp lệ (1–${item.pageCount}, vd. "1-3, 5").`)
      if (pages.length > sourceLimits.legalPages) return toast.error(`“${item.file.name}”: mỗi văn bản đọc tối đa ${sourceLimits.legalPages} trang.`)
      jobs.push({ item, pages })
    }
    const total = jobs.reduce((sum, { pages }) => sum + pages.length, 0)
    const finished = new Set<string>()
    await runTask(`Đọc ${jobs.length} văn bản pháp lý`, total, async (signal, report) => {
      let offset = 0
      for (const { item, pages } of jobs) {
        try {
          const result = await readLegalDocument(item.file, detail.report.id, pages,
            ({ done, waiting }) => report({ done: offset + done, total, waiting }), signal)
          if (result) onDetail(result)
          finished.add(item.key)
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") throw error
          toast.error(`“${item.file.name}”: ${error instanceof Error ? error.message : "không đọc được."}`)
        }
        offset += pages.length
        report({ done: offset, total })
      }
    })
    if (finished.size) setPendingLegal((current) => current.filter(({ key }) => !finished.has(key)))
    await refreshSources()
  }

  async function readTitles(drawing: ReportDrawing) {
    const file = drawingFiles.get(drawing.id)
    if (!file) return toast.error(`Hãy chọn lại file “${drawing.fileName}”.`)
    const pages = parsePageList(titlePages.get(drawing.id) ?? defaultTitlePages(drawing), drawing.pageCount)
    if (!pages) return toast.error(`Danh sách trang không hợp lệ (1–${drawing.pageCount}).`)
    await runTask(`Đọc khung tên “${drawing.fileName}”`, pages.length, async (signal, report) => {
      const result = await readTitleBlocks(file, { reportId: detail.report.id, drawingId: drawing.id }, pages, report, signal)
      if (result) onDetail(result)
    })
  }

  function choose(key: ProjectFieldKey, value: ProjectValue | undefined) {
    setProject((current) => {
      const next = { ...current }
      if (value) next[key] = value
      else delete next[key]
      return next
    })
  }

  return (
    <div className="space-y-4">
      <input ref={legalPicker} type="file" accept=".pdf,application/pdf" multiple className="hidden" onChange={(event) => {
        const files = [...(event.target.files ?? [])]
        event.target.value = ""
        if (files.length) void addLegalFiles(files)
      }} />
      <input ref={drawingPicker} type="file" accept=".pdf,application/pdf" className="hidden" onChange={(event) => {
        const file = event.target.files?.[0]
        const drawing = pickFor.current
        event.target.value = ""
        if (!file || !drawing) return
        if (file.name.slice(0, 255) !== drawing.fileName || file.size !== drawing.fileSize) {
          toast.error(`Hãy chọn đúng file “${drawing.fileName}” đã phân tích.`)
          return
        }
        setDrawingFiles((current) => new Map(current).set(drawing.id, file))
      }} />

      <AgentProgress progress={progress} onStop={stop} />

      <section className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold">1. Văn bản pháp lý (nguồn PL)</h3>
            <p className="text-xs text-muted-foreground">
              Quyết định, văn bản giao nhiệm vụ, hợp đồng… dạng PDF scan. Ảnh từng trang được chụp trên trình duyệt và gửi lên Gemini gói
              miễn phí để chép nguyên văn số hiệu, ngày, cơ quan ban hành, trích yếu và thông tin dự án; file gốc không được lưu.
            </p>
          </div>
          {canEdit && (
            <Button size="sm" variant="outline" disabled={working} onClick={() => legalPicker.current?.click()}>
              <FileScanIcon /> Chọn văn bản (PDF, chọn được nhiều file)
            </Button>
          )}
        </div>
        {pendingLegal.length > 0 && (
          <div className="space-y-2 rounded-md border border-dashed p-2 text-sm">
            <ul className="space-y-1.5">
              {pendingLegal.map((item) => (
                <li key={item.key} className="flex flex-wrap items-center gap-2">
                  <FileTextIcon className="size-4 text-muted-foreground" />
                  <span className="min-w-0 max-w-md truncate font-medium" title={item.file.name}>{item.file.name}</span>
                  <span className="text-xs text-muted-foreground">{item.pageCount} trang · đọc trang</span>
                  <Input className="h-7 w-32" value={item.pages} aria-label={`Trang cần đọc của ${item.file.name}`} disabled={working}
                    onChange={(event) => setPendingLegal((current) => current.map((entry) => entry.key === item.key ? { ...entry, pages: event.target.value } : entry))} />
                  <Button size="xs" variant="ghost" disabled={working} aria-label={`Bỏ ${item.file.name}`}
                    onClick={() => setPendingLegal((current) => current.filter(({ key }) => key !== item.key))}>
                    <Trash2Icon />
                  </Button>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" disabled={working} onClick={() => void readLegal()}>
                <ScanTextIcon /> Đọc {pendingLegal.length} văn bản
              </Button>
              <Button size="sm" variant="ghost" disabled={working} onClick={() => setPendingLegal([])}>Bỏ tất cả</Button>
              <span className="text-xs text-muted-foreground">
                Đọc lần lượt từng văn bản; văn bản lỗi được giữ lại để đọc lại. Gemini gói miễn phí giới hạn lượt gọi mỗi phút, nhiều văn bản có thể phải chờ.
              </span>
            </div>
          </div>
        )}
        {detail.legalDocs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có văn bản pháp lý. Mục nguồn PL sẽ giữ văn mẫu và tô đỏ toàn bộ.</p>
        ) : (
          <ul className="divide-y rounded-md border text-sm">
            {detail.legalDocs.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-start justify-between gap-2 p-2.5">
                <div className="min-w-0 space-y-0.5">
                  <p className="font-medium">{legalLabel(doc)}{doc.header?.date ? ` — ${doc.header.date}` : ""}</p>
                  {doc.header?.issuer && <p className="text-xs">{doc.header.issuer}</p>}
                  {doc.header?.subject && <p className="text-xs text-muted-foreground">{doc.header.subject}</p>}
                  <p className="text-xs text-muted-foreground">
                    {doc.fileName} · đã đọc {doc.pagesRead}/{doc.pageCount} trang · {doc.itemCount} thông tin
                    {!doc.header && " · không thấy phần đầu văn bản (số hiệu, ngày)"}
                  </p>
                </div>
                {canDelete && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="xs" variant="ghost" disabled={working}><Trash2Icon /> Xóa</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Xóa văn bản pháp lý?</AlertDialogTitle>
                        <AlertDialogDescription>
                          Kết quả đọc “{legalLabel(doc)}” sẽ bị xóa. Thông tin dự án đã xác nhận từ văn bản này vẫn giữ nguyên.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Hủy</AlertDialogCancel>
                        <AlertDialogAction onClick={() => void run({ action: "delete-legal-doc", reportId: report.id, docId: doc.id }, "Đã xóa văn bản.")}>
                          Xóa
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold">2. Khung tên bản vẽ</h3>
          <p className="text-xs text-muted-foreground">
            Agent đọc khung tên của vài trang (chủ đầu tư, đơn vị tư vấn, tên công trình, bước thiết kế). Chọn lại file PDF đã phân tích;
            tối đa {sourceLimits.titleBlocks} trang cho cả hồ sơ.
          </p>
        </div>
        {drawings.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có bộ bản vẽ. Tải bản vẽ ở tab “Bản vẽ &amp; phân đoạn”.</p>
        ) : (
          <ul className="divide-y rounded-md border text-sm">
            {drawings.map((drawing) => {
              const read = titleBlocks.filter(({ drawingId }) => drawingId === drawing.id)
              const file = drawingFiles.get(drawing.id)
              return (
                <li key={drawing.id} className="flex flex-wrap items-center gap-2 p-2.5">
                  <span className="min-w-0 flex-1 truncate font-medium">{drawing.fileName}</span>
                  <span className="text-xs text-muted-foreground">
                    {read.length ? `đã đọc tr. ${read.map(({ page }) => page).join(", ")}` : "chưa đọc khung tên"}
                  </span>
                  {canEdit && (
                    <>
                      <Button size="xs" variant="outline" disabled={working} onClick={() => { pickFor.current = drawing; drawingPicker.current?.click() }}>
                        {file ? "Đã chọn file" : "Chọn file PDF"}
                      </Button>
                      <Input className="h-6 w-24 text-xs" aria-label="Trang đọc khung tên"
                        value={titlePages.get(drawing.id) ?? defaultTitlePages(drawing)}
                        onChange={(event) => setTitlePages((current) => new Map(current).set(drawing.id, event.target.value))} />
                      <Button size="xs" disabled={working || !file} onClick={() => void readTitles(drawing)}><ScanTextIcon /> Đọc khung tên</Button>
                    </>
                  )}
                  {canDelete && read.length > 0 && (
                    <Button size="xs" variant="ghost" disabled={working}
                      onClick={() => void run({ action: "delete-title-blocks", reportId: report.id, drawingId: drawing.id }, "Đã xóa kết quả đọc khung tên.")}>
                      <Trash2Icon />
                    </Button>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold">3. Thông tin dự án (xác nhận)</h3>
            <p className="text-xs text-muted-foreground">
              Chọn giá trị agent đã chép (kèm nguồn) hoặc tự nhập. Chỉ thông tin đã lưu ở đây mới được dùng cho trang bìa và agent soạn mục;
              trường để trống được ghi “[Bổ sung …]” màu đỏ khi xuất Word.
            </p>
          </div>
          {canEdit && (
            <Button size="sm" disabled={working || !dirty}
              onClick={() => void run({
                action: "save-project", reportId: report.id,
                project: Object.fromEntries(Object.entries(project).filter(([, item]) => item?.value.trim())),
              }, "Đã lưu thông tin dự án.")}>
              <SaveIcon /> Lưu thông tin dự án
            </Button>
          )}
        </div>
        <div className="space-y-3">
          {projectFieldKeys.map((key) => (
            <ProjectFieldEditor key={key} label={projectFields[key]} value={project[key]} saved={saved[key]}
              candidates={candidates[key]} disabled={!canEdit || working} onChange={(value) => choose(key, value)} />
          ))}
        </div>
      </section>

      <ReportPlacePanel detail={detail} canEdit={canEdit} canDelete={canDelete} busy={working} onDetail={onDetail} />
    </div>
  )
}

function ProjectFieldEditor({ label, value, saved, candidates, disabled, onChange }: {
  label: string
  value: ProjectValue | undefined
  saved: ProjectValue | undefined
  candidates: readonly ProjectValue[]
  disabled: boolean
  onChange: (value: ProjectValue | undefined) => void
}) {
  const manual = value?.source === "user" ? value.value : ""
  const same = (a: ProjectValue | undefined, b: ProjectValue) => a?.source === b.source && a.value === b.value && a.quote === b.quote
  // Giá trị đã lưu từ nguồn mà kết quả đọc đã bị xóa vẫn hiển thị để người dùng thấy.
  const options = saved && saved.source !== "user" && !candidates.some((candidate) => same(saved, candidate)) ? [saved, ...candidates] : candidates
  return (
    <fieldset className="space-y-1.5 rounded-md border p-2.5" disabled={disabled}>
      <legend className="px-1 text-sm font-medium">{label}</legend>
      {options.length === 0 && <p className="text-xs text-muted-foreground">Agent chưa chép được giá trị nào cho trường này.</p>}
      {options.map((candidate) => (
        <label key={`${candidate.source}:${candidate.ref}:${candidate.value}`}
          className={cn("flex cursor-pointer items-start gap-2 rounded-md p-1.5 text-sm hover:bg-muted", same(value, candidate) && "bg-primary/5")}>
          <input type="radio" className="mt-1" checked={same(value, candidate)} onChange={() => onChange(candidate)} />
          <span className="min-w-0 space-y-0.5">
            <span className="block">{candidate.value}</span>
            <span className="block text-xs text-muted-foreground" title={candidate.quote}>
              <Badge variant="outline" className="mr-1 px-1 py-0 text-[10px]">{candidate.source === "drawing" ? "Khung tên" : "Văn bản"}</Badge>
              {candidate.ref}{candidate.quote !== candidate.value ? ` — “${candidate.quote}”` : ""}
            </span>
          </span>
        </label>
      ))}
      <label className={cn("flex items-center gap-2 rounded-md p-1.5 text-sm", value?.source === "user" && "bg-primary/5")}>
        <input type="radio" checked={value?.source === "user"}
          onChange={() => onChange({ value: manual || "", source: "user", ref: "Người dùng nhập", quote: "" })} />
        <span className="shrink-0">Tự nhập:</span>
        <Input className="h-7" value={manual} placeholder="Nhập theo hồ sơ của dự án"
          onChange={(event) => onChange(event.target.value.trim()
            ? { value: event.target.value, source: "user", ref: "Người dùng nhập", quote: "" }
            : undefined)} />
      </label>
      {value && (
        <Button size="xs" variant="ghost" onClick={() => onChange(undefined)}>Bỏ chọn (để trống)</Button>
      )}
    </fieldset>
  )
}
