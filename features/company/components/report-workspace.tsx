"use client"

import {
  BookTextIcon, FilePenLineIcon, FileSpreadsheetIcon, FileStackIcon, FilePlus2Icon, ListChecksIcon, ListTreeIcon, MapPinIcon, PencilIcon, ShapesIcon,
  Trash2Icon,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

import { pagesByCategory, quantitiesByCategory, sectionStatuses } from "../data/report-progress"
import type { ReportCommand, ReportDetail, ReportList, ReportLocation } from "../data/report-schema"
import { loadReport, loadReports, sendReportCommand } from "../services/report-client"
import { ReportCategoriesPanel } from "./report-categories-panel"
import { ReportDraftPanel } from "./report-draft-panel"
import { ReportDrawingsPanel } from "./report-drawings-panel"
import { emptyReportInfo, ReportInfoForm } from "./report-info-form"
import { ReportOutlinePanel } from "./report-outline-panel"
import { ReportProjectPanel } from "./report-project-panel"
import { ReportQuantitiesPanel } from "./report-quantities-panel"
import { ReportReviewPanel } from "./report-review-panel"

export type RunReportCommand = (command: ReportCommand, success?: string) => Promise<boolean>

/** Khóa nội dung ngắn: bảng chỉ khởi tạo lại bản nháp khi chính dữ liệu đã lưu của bảng thay đổi. */
function contentKey(value: unknown) {
  const text = JSON.stringify(value)
  let hash = 5381
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash, 33) ^ text.charCodeAt(index)
  return `${text.length}-${(hash >>> 0).toString(36)}`
}

const placeText = (location: ReportLocation) =>
  [location.ward, location.district, location.province].filter(Boolean).join(", ")

export function ReportWorkspace() {
  const [list, setList] = useState<ReportList | null>(null)
  const [detail, setDetail] = useState<ReportDetail | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)

  const refreshList = useCallback(() => loadReports().then(setList, (error: Error) => setLoadError(error.message)), [])

  useEffect(() => {
    const controller = new AbortController()
    loadReports(controller.signal).then(setList, (error: Error) => {
      if (error.name !== "AbortError") setLoadError(error.message)
    })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!selectedId) return
    const controller = new AbortController()
    loadReport(selectedId, controller.signal).then(setDetail, (error: Error) => {
      if (error.name !== "AbortError") toast.error(error.message)
    })
    return () => controller.abort()
  }, [selectedId])

  const run: RunReportCommand = useCallback(async (command, success = "Đã lưu thay đổi.") => {
    setBusy(true)
    try {
      const result = await sendReportCommand<ReportDetail | ReportList>(command)
      if ("report" in result) {
        setDetail(result)
        setSelectedId(result.report.id)
        void refreshList()
      } else {
        setList(result)
        setDetail(null)
        setSelectedId(null)
      }
      toast.success(success)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thực hiện được yêu cầu.")
      return false
    } finally {
      setBusy(false)
    }
  }, [refreshList])

  const reload = useCallback(async () => {
    if (!selectedId) return
    try {
      setDetail(await loadReport(selectedId))
      void refreshList()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tải lại được hồ sơ.")
    }
  }, [selectedId, refreshList])

  const statuses = useMemo(() => detail
    ? sectionStatuses(detail.report.outline, detail.reviews, pagesByCategory(detail.drawings, detail.report.categories),
      quantitiesByCategory(detail.quantities))
    : new Map(), [detail])

  if (loadError) return <p className="rounded-lg border bg-card p-4 text-sm text-destructive">{loadError}</p>
  if (!list) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Đang tải hồ sơ thuyết minh…</p>

  const report = detail?.report.id === selectedId ? detail?.report : undefined
  const canEdit = Boolean(detail?.canUpdate)

  return (
    <div className="grid gap-4 xl:grid-cols-[18rem_minmax(0,1fr)]">
      <aside className="space-y-2 rounded-lg border bg-card p-3 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Hồ sơ thuyết minh</h2>
          {list.canCreate && <Button size="sm" variant="outline" onClick={() => setCreating(true)} disabled={busy}>
            <FilePlus2Icon /> Tạo mới
          </Button>}
        </div>
        {list.reports.length === 0 && <p className="text-xs text-muted-foreground">Chưa có hồ sơ nào.</p>}
        <ul className="space-y-1">
          {list.reports.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => { setCreating(false); setEditing(false); setSelectedId(item.id) }}
                className={cn("w-full rounded-md border px-2.5 py-2 text-left text-sm transition-colors hover:bg-muted",
                  item.id === selectedId ? "border-primary bg-primary/5" : "border-transparent")}>
                <span className="line-clamp-2 font-medium">{item.name}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {item.sectionCount} mục đề cương · {item.drawingCount} bộ bản vẽ
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="min-w-0 space-y-4">
        {creating && (
          <div className="rounded-lg border bg-card p-4 shadow-xs">
            <h2 className="mb-3 text-sm font-semibold">Tạo hồ sơ thuyết minh khu dân cư</h2>
            <ReportInfoForm initial={emptyReportInfo} submitLabel="Tạo hồ sơ" busy={busy} onCancel={() => setCreating(false)}
              onSubmit={async (info) => {
                if (await run({ action: "create-report", kind: "khu-dan-cu", info }, "Đã tạo hồ sơ thuyết minh.")) setCreating(false)
              }} />
          </div>
        )}

        {!creating && !selectedId && (
          <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
            Chọn một hồ sơ ở danh sách bên trái hoặc tạo hồ sơ mới để lập đề cương và phân đoạn bản vẽ.
          </p>
        )}

        {!creating && selectedId && !report && (
          <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Đang tải hồ sơ…</p>
        )}

        {!creating && report && detail && (
          <>
            <div className="rounded-lg border bg-card p-4 shadow-xs">
              {editing ? (
                <ReportInfoForm key={report.updatedAt} initial={{ name: report.name, location: report.location, note: report.note }}
                  submitLabel="Lưu thông tin" busy={busy} onCancel={() => setEditing(false)}
                  onSubmit={async (info) => {
                    if (await run({ action: "update-report", reportId: report.id, info })) setEditing(false)
                  }} />
              ) : (
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold">{report.name}</h2>
                      <Badge variant="secondary">Khu dân cư</Badge>
                    </div>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPinIcon className="size-3.5" />
                      {placeText(report.location) || "Chưa nhập địa chỉ dự án"}
                    </p>
                    {report.note && <p className="text-xs text-muted-foreground">{report.note}</p>}
                  </div>
                  <div className="flex gap-2">
                    {canEdit && <Button size="sm" variant="outline" onClick={() => setEditing(true)} disabled={busy}>
                      <PencilIcon /> Sửa thông tin
                    </Button>}
                    {detail.canDelete && <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="destructive" disabled={busy}><Trash2Icon /> Xóa hồ sơ</Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Xóa hồ sơ thuyết minh?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Hồ sơ “{report.name}” cùng đề cương và kết quả phân đoạn bản vẽ sẽ bị xóa vĩnh viễn.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Hủy</AlertDialogCancel>
                          <AlertDialogAction onClick={() => void run({ action: "delete-report", reportId: report.id }, "Đã xóa hồ sơ.")}>
                            Xóa hồ sơ
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>}
                  </div>
                </div>
              )}
            </div>

            <Tabs defaultValue="outline" className="gap-4">
              <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit">
                <TabsTrigger value="project" className="px-3 py-1.5"><BookTextIcon className="size-4" /> Thông tin dự án</TabsTrigger>
                <TabsTrigger value="outline" className="px-3 py-1.5"><ListTreeIcon className="size-4" /> Đề cương</TabsTrigger>
                <TabsTrigger value="categories" className="px-3 py-1.5"><ShapesIcon className="size-4" /> Hạng mục</TabsTrigger>
                <TabsTrigger value="drawings" className="px-3 py-1.5"><FileStackIcon className="size-4" /> Bản vẽ &amp; phân đoạn</TabsTrigger>
                <TabsTrigger value="quantities" className="px-3 py-1.5"><FileSpreadsheetIcon className="size-4" /> Khối lượng (Excel)</TabsTrigger>
                <TabsTrigger value="review" className="px-3 py-1.5"><ListChecksIcon className="size-4" /> Đối chiếu</TabsTrigger>
                <TabsTrigger value="draft" className="px-3 py-1.5"><FilePenLineIcon className="size-4" /> Soạn thảo &amp; xuất Word</TabsTrigger>
              </TabsList>
              <TabsContent value="project">
                <ReportProjectPanel key={`${report.id}:${contentKey(report.project ?? {})}`} detail={detail} canEdit={canEdit}
                  canDelete={detail.canDelete} busy={busy} run={run} onDetail={setDetail} />
              </TabsContent>
              <TabsContent value="outline">
                <ReportOutlinePanel key={`${report.id}:${contentKey([report.outline, report.categories])}`} report={report} statuses={statuses} canEdit={canEdit} busy={busy} run={run} />
              </TabsContent>
              <TabsContent value="categories">
                <ReportCategoriesPanel key={`${report.id}:${contentKey(report.categories)}`} report={report} canEdit={canEdit} busy={busy} run={run} />
              </TabsContent>
              <TabsContent value="drawings">
                <ReportDrawingsPanel report={report} drawings={detail.drawings} canEdit={canEdit}
                  canDelete={detail.canDelete} busy={busy} run={run} />
              </TabsContent>
              <TabsContent value="quantities">
                <ReportQuantitiesPanel key={report.id} detail={detail} canEdit={canEdit} canDelete={detail.canDelete} busy={busy} run={run} />
              </TabsContent>
              <TabsContent value="review">
                <ReportReviewPanel key={report.id} detail={detail} canEdit={canEdit} busy={busy} run={run} onDetail={setDetail} onReload={reload} />
              </TabsContent>
              <TabsContent value="draft">
                <ReportDraftPanel key={`${report.id}:${contentKey(report.outline.map(({ id }) => id))}`} detail={detail} canEdit={canEdit} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </section>
    </div>
  )
}
