"use client"

import { ChevronDownIcon, ChevronRightIcon, FileSearchIcon, ListChecksIcon, ScanTextIcon, XIcon } from "lucide-react"
import { Fragment, useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

import { pagesByCategory, quantitiesByCategory, sectionStatuses } from "../data/report-progress"
import type { FindingSource, ReportDetail, ReportDrawing, ReviewFinding, SectionReview } from "../data/report-schema"
import { reviewPieces, reviewSource, sectionStatusLabels, type SectionStatus } from "../data/section-review"
import { extractFacts, loadFacts, reviewSection, type FactPage } from "../services/agent-client"
import type { VisionProgress } from "../services/vision-client"
import type { RunReportCommand } from "./report-workspace"

type Progress = VisionProgress & { label: string }

const findingLabels: Record<ReviewFinding["status"], string> = {
  match: "Khớp nguồn",
  fixed: "Đã sửa theo nguồn",
  conflict: "Lệch, không tự sửa — cần xem",
  "no-source": "Chưa có nguồn đối chiếu",
}

const findingTone: Record<ReviewFinding["status"], string> = {
  match: "underline decoration-emerald-500 decoration-dotted underline-offset-4",
  fixed: "rounded bg-emerald-500/15 px-0.5 font-medium text-emerald-700 dark:text-emerald-300",
  conflict: "rounded bg-amber-500/20 px-0.5 text-amber-700 dark:text-amber-300",
  "no-source": "font-semibold italic text-red-600",
}

const statusTone: Partial<Record<SectionStatus, string>> = {
  matched: "border-emerald-500/40 text-emerald-600 dark:text-emerald-400",
  "missing-drawing": "border-destructive/40 text-destructive",
  "missing-quantities": "border-amber-500/40 text-amber-600 dark:text-amber-400",
}

function countFindings(review: SectionReview | undefined) {
  const counts = { match: 0, fixed: 0, conflict: 0, "no-source": 0 }
  for (const { status } of review?.findings ?? []) counts[status]++
  return counts
}

/** Tab "Đối chiếu": agent chuyên biệt trích số liệu bản vẽ theo hạng mục, agent QA đối chiếu nội dung mẫu. */
export function ReportReviewPanel({ detail, canEdit, busy, run, onDetail, onReload }: {
  detail: ReportDetail
  canEdit: boolean
  busy: boolean
  run: RunReportCommand
  onDetail: (detail: ReportDetail) => void
  onReload: () => Promise<void>
}) {
  const { report, drawings, factPages, reviews } = detail
  const [files, setFiles] = useState<Map<string, File>>(new Map())
  const [progress, setProgress] = useState<Progress | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [facts, setFacts] = useState<FactPage[] | null>(null)
  const [factCategory, setFactCategory] = useState<string | null>(null)
  const abort = useRef<AbortController | null>(null)
  const filePicker = useRef<HTMLInputElement>(null)
  const pickFor = useRef<ReportDrawing | null>(null)

  const categoryPages = useMemo(() => pagesByCategory(drawings, report.categories), [drawings, report.categories])
  const categoryQuantities = useMemo(() => quantitiesByCategory(detail.quantities), [detail.quantities])
  const statuses = useMemo(() => sectionStatuses(report.outline, reviews, categoryPages, categoryQuantities),
    [report.outline, reviews, categoryPages, categoryQuantities])
  const readPages = useMemo(() => new Map(factPages.map((item) => [`${item.drawingId}_${item.page}`, item.count])), [factPages])
  const reviewById = useMemo(() => new Map(reviews.map((review) => [review.sectionId, review])), [reviews])
  const drawingById = useMemo(() => new Map(drawings.map((drawing) => [drawing.id, drawing])), [drawings])
  const ktSections = report.outline.filter(({ sources }) => sources.includes("KT"))
  const reviewSections = report.outline.filter((section) => reviewSource(section))
  const usedCategories = new Set(ktSections.map(({ categoryId }) => categoryId).filter(Boolean))
  const categories = report.categories.filter(({ id }) => usedCategories.has(id) || (categoryPages.get(id)?.length ?? 0) > 0)
  const working = Boolean(progress) || busy

  function pickFile(drawing: ReportDrawing) {
    pickFor.current = drawing
    filePicker.current?.click()
  }

  async function runTask(label: string, total: number, work: (signal: AbortSignal, report: (value: VisionProgress) => void) => Promise<void>) {
    const controller = new AbortController()
    abort.current = controller
    setProgress({ label, done: 0, total })
    try {
      await work(controller.signal, (value) => setProgress({ ...value, label }))
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") toast.info("Đã dừng; giữ lại phần đã xử lý.")
      else toast.error(error instanceof Error ? error.message : "Agent gặp lỗi.")
    } finally {
      abort.current = null
      setProgress(null)
    }
  }

  async function extract(categoryId: string, rereadAll: boolean) {
    const category = report.categories.find(({ id }) => id === categoryId)
    const pages = (categoryPages.get(categoryId) ?? []).filter(({ drawingId, page }) => rereadAll || !readPages.has(`${drawingId}_${page}`))
    if (!category || !pages.length) return
    const missing = [...new Set(pages.map(({ drawingId }) => drawingId))].filter((id) => !files.has(id))
    if (missing.length) {
      toast.error(`Hãy chọn lại file PDF: ${missing.map((id) => drawingById.get(id)?.fileName).join(", ")}.`)
      return
    }
    await runTask(`Trích số liệu “${category.name}”`, pages.length, async (signal, report) => {
      let done = 0
      for (const drawingId of new Set(pages.map(({ drawingId }) => drawingId))) {
        const numbers = pages.filter((item) => item.drawingId === drawingId).map(({ page }) => page)
        await extractFacts(files.get(drawingId)!, { reportId: detail.report.id, drawingId, categoryName: category.name }, numbers,
          (value) => report({ ...value, done: done + value.done, total: pages.length }), signal)
        done += numbers.length
      }
    })
    setFacts(null)
    await onReload()
  }

  async function review(sectionIds: string[]) {
    await runTask("Đối chiếu nội dung mẫu với bản vẽ và Excel", sectionIds.length, async (signal, report) => {
      for (const [index, sectionId] of sectionIds.entries()) {
        const result = await reviewSection(detail.report.id, sectionId, (waiting) => report({ done: index, total: sectionIds.length, waiting }), signal)
        onDetail(result.detail)
        if (result.unreadPages) toast.warning(`Còn ${result.unreadPages} trang của hạng mục chưa trích số liệu; kết quả đối chiếu có thể thiếu nguồn.`)
        report({ done: index + 1, total: sectionIds.length })
      }
    })
  }

  async function showFacts(categoryId: string) {
    setFactCategory(factCategory === categoryId ? null : categoryId)
    if (!facts) {
      try {
        setFacts(await loadFacts(report.id))
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Không tải được số liệu.")
      }
    }
  }

  const readyToReview = reviewSections.filter((section) => {
    const status = statuses.get(section.id)
    if (status !== "not-reviewed" && status !== "stale") return false
    if (reviewSource(section) === "SL") return true
    const pages = categoryPages.get(section.categoryId) ?? []
    return pages.some(({ drawingId, page }) => readPages.has(`${drawingId}_${page}`))
  })

  return (
    <div className="space-y-4">
      <input ref={filePicker} type="file" accept=".pdf,application/pdf" className="hidden" onChange={(event) => {
        const picked = event.target.files?.[0]
        const drawing = pickFor.current
        event.target.value = ""
        if (!picked || !drawing) return
        if (picked.name.slice(0, 255) !== drawing.fileName || picked.size !== drawing.fileSize) {
          toast.error(`Hãy chọn đúng file “${drawing.fileName}” đã phân tích.`)
          return
        }
        setFiles((current) => new Map(current).set(drawing.id, picked))
      }} />

      {progress && (
        <div className="space-y-1.5 rounded-md border border-primary/30 bg-primary/5 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span>
              {progress.label} — {progress.done}/{progress.total}
              {progress.waiting && ` · Gemini hết lượt gọi hoặc quá tải, chờ ${progress.waiting} giây rồi thử lại`}
            </span>
            <Button size="xs" variant="ghost" onClick={() => abort.current?.abort()}><XIcon /> Dừng</Button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
          </div>
        </div>
      )}

      <div className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold">1. Agent chuyên biệt — trích số liệu bản vẽ theo hạng mục</h3>
          <p className="text-xs text-muted-foreground">
            Ảnh trang được chụp trên trình duyệt và gửi Gemini đọc; chỉ lưu số liệu kèm câu chép nguyên văn và trang nguồn.
            Kết quả đã lưu không cần đọc lại.
          </p>
        </div>
        {drawings.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có bộ bản vẽ. Tải bản vẽ ở tab “Bản vẽ &amp; phân đoạn”.</p>
        ) : (
          <>
            <div className="flex flex-wrap gap-2 text-xs">
              {drawings.map((drawing) => (
                <Button key={drawing.id} size="sm" variant={files.has(drawing.id) ? "secondary" : "outline"} disabled={working}
                  onClick={() => pickFile(drawing)}>
                  <FileSearchIcon /> {files.has(drawing.id) ? "Đã chọn" : "Chọn file PDF"}: {drawing.fileName}
                </Button>
              ))}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Hạng mục</TableHead>
                  <TableHead className="w-24">Số trang</TableHead>
                  <TableHead className="w-28">Đã trích</TableHead>
                  <TableHead className="w-24">Số liệu</TableHead>
                  <TableHead className="w-80 text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {categories.map((category) => {
                  const pages = categoryPages.get(category.id) ?? []
                  const read = pages.filter(({ drawingId, page }) => readPages.has(`${drawingId}_${page}`))
                  const count = read.reduce((total, { drawingId, page }) => total + (readPages.get(`${drawingId}_${page}`) ?? 0), 0)
                  const open = factCategory === category.id
                  return (
                    <Fragment key={category.id}>
                      <TableRow>
                        <TableCell className="font-medium">{category.name}</TableCell>
                        <TableCell className={cn(!pages.length && "text-destructive")}>{pages.length || "Không có"}</TableCell>
                        <TableCell>{read.length}/{pages.length}</TableCell>
                        <TableCell>{count}</TableCell>
                        <TableCell className="space-x-2 text-right">
                          {count > 0 && <Button size="xs" variant="ghost" onClick={() => void showFacts(category.id)}>
                            {open ? <ChevronDownIcon /> : <ChevronRightIcon />} Xem số liệu
                          </Button>}
                          {canEdit && pages.length > read.length && (
                            <Button size="xs" disabled={working} onClick={() => void extract(category.id, false)}>
                              <ScanTextIcon /> Trích số liệu ({pages.length - read.length} trang)
                            </Button>
                          )}
                          {canEdit && read.length > 0 && (
                            <Button size="xs" variant="outline" disabled={working} onClick={() => void extract(category.id, true)}>Đọc lại</Button>
                          )}
                        </TableCell>
                      </TableRow>
                      {open && (
                        <TableRow>
                          <TableCell colSpan={5} className="bg-muted/30">
                            <FactList facts={facts} pages={pages} drawings={drawingById} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
          </>
        )}
      </div>

      <div className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold">2. Agent đối chiếu (QA) — nội dung mẫu với số liệu bản vẽ và Excel</h3>
            <p className="text-xs text-muted-foreground">
              Nguồn chính: bản vẽ với mục KT, Excel khối lượng với mục SL. Số lệch được tự sửa theo nguồn chính (giữ nguyên chữ số, đổi dấu
              thập phân sang kiểu Việt Nam) và ghi nhật ký; hoàn tác được từng thay đổi. Bản vẽ và Excel lệch nhau thì không tự sửa.
              Số không có ở nguồn chính giữ nguyên, tô <span className="font-semibold italic text-red-600">đỏ nghiêng</span>.
            </p>
          </div>
          {canEdit && readyToReview.length > 0 && (
            <Button size="sm" disabled={working} onClick={() => void review(readyToReview.map(({ id }) => id))}>
              <ListChecksIcon /> Đối chiếu các mục sẵn sàng ({readyToReview.length})
            </Button>
          )}
        </div>
        {reviewSections.length === 0 ? (
          <p className="text-sm text-muted-foreground">Đề cương chưa có mục nào gắn nguồn KT hoặc SL.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-64">Mục</TableHead>
                <TableHead className="w-36">Hạng mục</TableHead>
                <TableHead className="w-40">Trạng thái</TableHead>
                <TableHead className="w-56">Kết quả</TableHead>
                <TableHead className="w-28 text-right">Thao tác</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reviewSections.map((section) => {
                const status = statuses.get(section.id) ?? "not-reviewed"
                const sectionReview = reviewById.get(section.id)
                const counts = countFindings(sectionReview)
                const open = expanded === section.id
                const canReview = canEdit && Boolean(section.body?.trim()) && Boolean(section.categoryId) &&
                  status !== "missing-drawing" && status !== "missing-quantities"
                return (
                  <Fragment key={section.id}>
                    <TableRow>
                      <TableCell>
                        <button type="button" className="flex items-start gap-1 text-left" onClick={() => setExpanded(open ? null : section.id)}>
                          {open ? <ChevronDownIcon className="mt-0.5 size-4 shrink-0" /> : <ChevronRightIcon className="mt-0.5 size-4 shrink-0" />}
                          <span className="whitespace-normal">{section.number} {section.title}</span>
                        </button>
                      </TableCell>
                      <TableCell className="text-xs">{report.categories.find(({ id }) => id === section.categoryId)?.name ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={cn("whitespace-normal", statusTone[status] ?? "border-amber-500/40 text-amber-600 dark:text-amber-400")}>
                          {sectionStatusLabels[status]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {sectionReview ? (
                          <span>{counts.match} khớp · {counts.fixed} đã sửa · <span className={cn(counts["no-source"] && "text-red-600")}>
                            {counts["no-source"]} chưa có nguồn</span>{counts.conflict > 0 && ` · ${counts.conflict} lệch cần xem`}</span>
                        ) : "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {canReview && (
                          <Button size="xs" variant="outline" disabled={working} onClick={() => void review([section.id])}>
                            {sectionReview ? "Đối chiếu lại" : "Đối chiếu"}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                    {open && (
                      <TableRow>
                        <TableCell colSpan={5} className="bg-muted/20 whitespace-normal">
                          <SectionReviewView body={section.body ?? ""} review={status === "stale" ? undefined : sectionReview}
                            drawings={drawingById} canEdit={canEdit} busy={working}
                            onToggle={(finding) => void run({
                              action: "set-review-finding", reportId: report.id, sectionId: section.id, findingId: finding.id, applied: !finding.applied,
                            }, finding.applied ? `Đã hoàn tác: giữ “${finding.before}” theo mẫu.` : `Đã áp dụng lại “${finding.after}” theo nguồn.`)} />
                        </TableCell>
                      </TableRow>
                    )}
                  </Fragment>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  )
}

const pageLabel = (drawings: ReadonlyMap<string, ReportDrawing>, drawingId: string, page: number) =>
  `${drawings.size > 1 ? `${drawings.get(drawingId)?.fileName ?? ""} · ` : ""}tr. ${page}`

/** Nơi lấy số liệu: trang bản vẽ, hoặc ô Excel. */
const sourceLabel = (drawings: ReadonlyMap<string, ReportDrawing>, source: FindingSource) =>
  source.origin === "SL" ? `Excel ${source.sheet ?? ""}!${source.cell ?? ""}` : pageLabel(drawings, source.drawingId, source.page)

function SectionReviewView({ body, review, drawings, canEdit, busy, onToggle }: {
  body: string
  review: SectionReview | undefined
  drawings: ReadonlyMap<string, ReportDrawing>
  canEdit: boolean
  busy: boolean
  onToggle: (finding: ReviewFinding) => void
}) {
  if (!body.trim()) return <p className="text-sm text-muted-foreground">Mục chưa có nội dung mẫu. Nhập lại đề cương từ file Word mẫu.</p>
  const pieces = reviewPieces(body, review?.findings ?? [])
  const changes = (review?.findings ?? []).filter(({ status }) => status !== "match")
  return (
    <div className="space-y-3">
      <div className="whitespace-pre-wrap rounded-md border bg-background p-3 text-sm leading-relaxed">
        {pieces.map(({ text, finding }, index) => finding ? (
          <span key={index} className={cn(findingTone[finding.status], finding.status === "fixed" && !finding.applied && "bg-amber-500/15 text-foreground")}
            title={[
              findingLabels[finding.status],
              finding.description,
              finding.note ?? "",
              finding.status === "fixed" ? `Mẫu: ${finding.before} → Bản vẽ: ${finding.after}` : "",
              finding.source ? `Nguồn: ${sourceLabel(drawings, finding.source)} — “${finding.source.quote}”` : "",
              finding.other ? `Nguồn phụ: ${sourceLabel(drawings, finding.other)} — “${finding.other.quote}”` : "",
            ].filter(Boolean).join("\n")}>
            {text}
          </span>
        ) : <span key={index}>{text}</span>)}
      </div>
      {review && (
        <p className="text-xs text-muted-foreground">
          Đối chiếu {new Date(review.reviewedAt).toLocaleString("vi-VN")} · {review.factCount} số liệu nguồn · model {review.model}.
          Rê chuột lên số được đánh dấu để xem nguồn.
        </p>
      )}
      {changes.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-48">Đại lượng</TableHead>
              <TableHead className="w-28">Theo mẫu</TableHead>
              <TableHead className="w-28">Theo nguồn</TableHead>
              <TableHead>Nguồn (chép nguyên văn)</TableHead>
              <TableHead className="w-40">Kết quả</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {changes.map((finding) => (
              <TableRow key={finding.id}>
                <TableCell className="whitespace-normal text-xs">{finding.description || "—"}</TableCell>
                <TableCell className="text-xs">{finding.before}</TableCell>
                <TableCell className="text-xs font-medium">{finding.after ?? finding.source?.value ?? "—"}</TableCell>
                <TableCell className="whitespace-normal text-xs text-muted-foreground">
                  {finding.source ? `${sourceLabel(drawings, finding.source)}: “${finding.source.quote}”` : "Không tìm thấy ở nguồn chính"}
                  {finding.other && <div className="mt-0.5">Nguồn phụ — {sourceLabel(drawings, finding.other)}: “{finding.other.quote}”</div>}
                </TableCell>
                <TableCell className="text-xs">
                  <div>{finding.status === "fixed" ? (finding.applied ? "Đã sửa theo nguồn" : "Đã hoàn tác, giữ theo mẫu") : findingLabels[finding.status]}</div>
                  {finding.note && <div className="mt-0.5 text-muted-foreground">{finding.note}</div>}
                  {finding.status === "fixed" && canEdit && (
                    <Button size="xs" variant="ghost" className="mt-1 h-6 px-1.5" disabled={busy} onClick={() => onToggle(finding)}>
                      {finding.applied ? "Hoàn tác" : "Áp dụng lại"}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}

function FactList({ facts, pages, drawings }: {
  facts: FactPage[] | null
  pages: readonly { drawingId: string; page: number }[]
  drawings: ReadonlyMap<string, ReportDrawing>
}) {
  if (!facts) return <p className="text-xs text-muted-foreground">Đang tải số liệu…</p>
  const wanted = new Set(pages.map(({ drawingId, page }) => `${drawingId}_${page}`))
  const rows = facts.filter(({ drawingId, page }) => wanted.has(`${drawingId}_${page}`))
    .sort((a, b) => a.drawingId.localeCompare(b.drawingId) || a.page - b.page)
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full text-xs">
        <thead className="text-left text-muted-foreground">
          <tr><th className="w-20 py-1">Trang</th><th>Đại lượng</th><th className="w-24">Giá trị</th><th className="w-16">Đơn vị</th><th>Câu trích</th></tr>
        </thead>
        <tbody>
          {rows.flatMap(({ drawingId, page, facts: list }) => list.map((fact, index) => (
            <tr key={`${drawingId}-${page}-${index}`} className="border-t align-top">
              <td className="py-1">{pageLabel(drawings, drawingId, page)}</td>
              <td>{fact.name}</td>
              <td className="font-medium">{fact.value}</td>
              <td>{fact.unit}</td>
              <td className="text-muted-foreground">{fact.quote}</td>
            </tr>
          )))}
        </tbody>
      </table>
    </div>
  )
}
