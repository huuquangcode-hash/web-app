"use client"

import { CheckCheckIcon, ImageIcon, SaveIcon, SparklesIcon, Undo2Icon } from "lucide-react"
import { useMemo, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOptGroup, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

import {
  assignPages, buildSegments, separatorHeightFactor, separatorMaxItems,
  type CategorySource, type PageAssignment, type PageRole,
} from "../data/drawing-segmentation"
import type { DrawingOverride, DrawingPage, ReportCategory } from "../data/report-schema"
import { vietnameseEncodingLabels } from "../data/vietnamese-encoding"

const roleLabels: Record<PageRole, string> = {
  separator: "Trang phân cách",
  inherited: "Theo trang phân cách",
  title: "Theo tiêu đề trang",
  router: "AI phân loại theo tiêu đề",
  manual: "Gán thủ công",
  none: "Chưa phân loại",
}

const sourceLabels: Record<CategorySource, string> = {
  title: "hạng mục theo tiêu đề",
  "following-pages": "hạng mục suy từ tiêu đề các trang sau — kiểm tra",
  mixed: "các trang sau thuộc nhiều hạng mục — xếp theo tiêu đề từng trang",
  previous: "không khớp hạng mục, giữ hạng mục trước — kiểm tra",
  router: "AI phân loại theo tiêu đề — kiểm tra",
  manual: "điều chỉnh thủ công",
}

const filters = {
  all: "Tất cả trang",
  separator: "Trang phân cách",
  check: "Cần kiểm tra",
  image: "Chưa đọc ảnh",
  vision: "Đã đọc ảnh (AI)",
  router: "AI đề xuất (chưa xác nhận)",
  none: "Chưa phân loại",
  manual: "Đã điều chỉnh",
} as const
type Filter = keyof typeof filters

function overrideValue(override: DrawingOverride | undefined) {
  if (!override) return "auto"
  return override.mode === "not-separator" ? "not-separator" : `${override.mode}:${override.categoryId}`
}

function parseOverride(page: number, value: string): DrawingOverride | null {
  if (value === "auto") return null
  if (value === "not-separator") return { page, mode: "not-separator" }
  const [mode, categoryId = ""] = value.split(":")
  return mode === "separator" || mode === "assign" ? { page, mode, categoryId } : null
}

/** Hạng mục do agent router đề xuất, chưa được người dùng xác nhận. */
const aiSuggested = (assignment: PageAssignment) => assignment.role === "router" || assignment.categoryFrom === "router"

/**
 * Trang đáng ngờ: trang phân cách nhận hạng mục bằng suy luận (theo các trang sau hoặc giữ hạng mục trước),
 * hoặc tiêu đề khớp nhiều hạng mục. Đề xuất của AI được đếm riêng (xem {@link aiSuggested}).
 */
const needsCheck = (assignment: PageAssignment) =>
  assignment.categoryFrom === "following-pages" || assignment.categoryFrom === "previous" || assignment.matches.length > 1

function matchesFilter(filter: Filter, assignment: PageAssignment, overridden: boolean) {
  switch (filter) {
    case "all": return true
    case "separator": return assignment.role === "separator"
    case "check": return needsCheck(assignment)
    case "image": return assignment.needsImage
    case "vision": return assignment.titleSource === "vision"
    case "router": return aiSuggested(assignment)
    case "none": return assignment.categoryId === null
    case "manual": return overridden
  }
}

/** Xem và điều chỉnh kết quả phân đoạn hạng mục của một bộ bản vẽ. */
export function DrawingReview({ pages, categories, initialOverrides, thumbnails, canEdit, busy, saveLabel, alwaysSavable, onSave }: {
  pages: DrawingPage[]
  categories: ReportCategory[]
  initialOverrides: DrawingOverride[]
  thumbnails?: ReadonlyMap<number, string>
  canEdit: boolean
  busy: boolean
  saveLabel: string
  /** Kết quả chưa lưu lần nào thì luôn cho lưu, kể cả khi chưa điều chỉnh. */
  alwaysSavable?: boolean
  onSave: (overrides: DrawingOverride[]) => void
}) {
  const [overrides, setOverrides] = useState(initialOverrides)
  const [filter, setFilter] = useState<Filter>("all")
  const [expanded, setExpanded] = useState<number | null>(null)
  const byPage = useMemo(() => new Map(overrides.map((override) => [override.page, override])), [overrides])
  const assignments = useMemo(() => assignPages(pages, categories, overrides), [pages, categories, overrides])
  const segments = useMemo(() => buildSegments(assignments), [assignments])
  const pageInfo = useMemo(() => new Map(pages.map((page) => [page.page, page])), [pages])
  const names = new Map(categories.map(({ id, name }) => [id, name]))
  const dirty = JSON.stringify(overrides) !== JSON.stringify(initialOverrides)
  const counts = {
    separator: assignments.filter(({ role }) => role === "separator").length,
    check: assignments.filter(needsCheck).length,
    ai: assignments.filter(aiSuggested).length,
    image: assignments.filter(({ needsImage }) => needsImage).length,
    vision: assignments.filter(({ titleSource }) => titleSource === "vision").length,
    none: assignments.filter(({ categoryId }) => categoryId === null).length,
  }

  function setOverride(page: number, value: string) {
    const next = parseOverride(page, value)
    setOverrides((current) => {
      const rest = current.filter((override) => override.page !== page)
      return (next ? [...rest, next] : rest).sort((a, b) => a.page - b.page)
    })
  }

  /** Chuyển đề xuất AI thành điều chỉnh thủ công (người dùng đã duyệt); cần bấm lưu để ghi lại. */
  function confirmSuggestions() {
    setOverrides((current) => {
      const taken = new Set(current.map(({ page }) => page))
      const accepted = assignments.filter((assignment) => aiSuggested(assignment) && !taken.has(assignment.page))
        .map((assignment): DrawingOverride => ({
          page: assignment.page, mode: assignment.role === "separator" ? "separator" : "assign", categoryId: assignment.categoryId ?? "",
        }))
      return [...current, ...accepted].sort((a, b) => a.page - b.page)
    })
  }

  const visible = assignments.filter((assignment) => matchesFilter(filter, assignment, byPage.has(assignment.page)))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 text-xs">
        <Badge variant="secondary">{pages.length} trang</Badge>
        <Badge variant="secondary">{counts.separator} trang phân cách</Badge>
        <Badge variant={counts.check ? "destructive" : "secondary"}>{counts.check} trang cần kiểm tra</Badge>
        {counts.ai > 0 && <Badge variant="outline">{counts.ai} trang AI đề xuất, chưa xác nhận</Badge>}
        <Badge variant="secondary">{counts.vision} trang đã đọc ảnh</Badge>
        <Badge variant={counts.image ? "outline" : "secondary"}>{counts.image} trang chưa đọc ảnh</Badge>
        <Badge variant={counts.none ? "destructive" : "secondary"}>{counts.none} trang chưa phân loại</Badge>
      </div>

      <div className="rounded-md border p-3">
        <h4 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Đoạn hạng mục</h4>
        <ul className="flex flex-wrap gap-1.5">
          {segments.map((segment) => (
            <li key={`${segment.fromPage}-${segment.categoryId}`}
              className={cn("rounded-md border px-2 py-1 text-xs", segment.categoryId ? "bg-muted/40" : "border-dashed text-muted-foreground")}>
              <span className="font-medium">{segment.categoryId ? names.get(segment.categoryId) : "Chưa phân loại"}</span>
              {" · "}tr. {segment.fromPage === segment.toPage ? segment.fromPage : `${segment.fromPage}–${segment.toPage}`}
              {" "}({segment.pageCount} trang)
            </li>
          ))}
        </ul>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Lọc:</span>
          <NativeSelect size="sm" value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
            {Object.entries(filters).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
          <span className="text-xs text-muted-foreground">{visible.length} trang</span>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            {counts.ai > 0 && (
              <Button size="sm" variant="outline" disabled={busy} onClick={confirmSuggestions}
                title="Sửa trước các trang AI xếp sai ở cột Điều chỉnh, rồi xác nhận phần còn lại và bấm lưu">
                <CheckCheckIcon /> Xác nhận đề xuất AI ({counts.ai})
              </Button>
            )}
            <Button size="sm" variant="ghost" disabled={busy || !dirty} onClick={() => setOverrides(initialOverrides)}>
              <Undo2Icon /> Hoàn tác
            </Button>
            <Button size="sm" disabled={busy || (!dirty && !alwaysSavable)} onClick={() => onSave(overrides)}>
              <SaveIcon /> {saveLabel}
            </Button>
          </div>
        )}
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-14">Trang</TableHead>
            <TableHead className="w-40">Nguồn chữ</TableHead>
            <TableHead className="min-w-64">Tiêu đề trang</TableHead>
            <TableHead className="w-52">Hạng mục</TableHead>
            <TableHead className="w-64">Điều chỉnh</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((assignment) => {
            const info = pageInfo.get(assignment.page)
            const thumbnail = thumbnails?.get(assignment.page)
            return (
              <TableRow key={assignment.page} className={cn(assignment.role === "separator" && "bg-primary/5")}>
                <TableCell className="font-medium tabular-nums">{assignment.page}</TableCell>
                <TableCell className="text-xs">
                  {assignment.titleSource === "text" && (
                    <div className="space-y-0.5">
                      <div>{info?.itemCount} đoạn chữ riêng</div>
                      <div className="text-muted-foreground">{info?.encodings.map((encoding) => vietnameseEncodingLabels[encoding]).join(", ")}</div>
                    </div>
                  )}
                  {assignment.titleSource === "vision" && (
                    <span className="flex items-center gap-1 text-primary" title={`Model ${info?.vision?.model}`}>
                      <SparklesIcon className="size-3.5" /> AI đọc ảnh
                    </span>
                  )}
                  {assignment.titleSource === "none" && (
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <ImageIcon className="size-3.5" /> {info?.rawItemCount === 0 ? "Không có lớp chữ" : "Chỉ có khung tên"}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  {assignment.title && <span className="line-clamp-3 whitespace-normal">{assignment.title}</span>}
                  {info?.vision?.drawingCode && <span className="text-muted-foreground"> · Bản vẽ số: {info.vision.drawingCode}</span>}
                  {!assignment.title && !thumbnail && <span className="text-muted-foreground">—</span>}
                  {thumbnail && assignment.titleSource !== "text" && (
                    <button type="button" className="mt-1 block" onClick={() => setExpanded(expanded === assignment.page ? null : assignment.page)}
                      title="Bấm để phóng to/thu nhỏ">
                      {/* eslint-disable-next-line @next/next/no-img-element -- ảnh data URL dựng tại trình duyệt, không qua tối ưu ảnh của Next */}
                      <img src={thumbnail} alt={`Ảnh trang ${assignment.page}`}
                        className={cn("rounded border bg-white", expanded === assignment.page ? "w-[520px]" : "w-36")} />
                    </button>
                  )}
                </TableCell>
                <TableCell className="text-xs">
                  <div className="font-medium">{assignment.categoryId ? names.get(assignment.categoryId) : "—"}</div>
                  <div className="text-muted-foreground">{roleLabels[assignment.role]}</div>
                  {assignment.categoryFrom && assignment.categoryFrom !== "title" && (
                    <div className={cn(assignment.categoryFrom === "manual" ? "text-muted-foreground" : "text-destructive")}>
                      {sourceLabels[assignment.categoryFrom]}
                    </div>
                  )}
                  {(assignment.role === "router" || assignment.categoryFrom === "router") && info?.router?.evidence && (
                    <div className="text-muted-foreground" title={`Model ${info.router.model}`}>Căn cứ: “{info.router.evidence}”</div>
                  )}
                  {!assignment.categoryId && info?.router && !info.router.categoryId && (
                    <div className="text-muted-foreground">AI: tiêu đề không đủ căn cứ để xếp hạng mục</div>
                  )}
                  {assignment.matches.length > 1 && (
                    <div className="text-destructive">Khớp nhiều hạng mục: {assignment.matches.map((id) => names.get(id)).join(", ")}</div>
                  )}
                </TableCell>
                <TableCell>
                  <NativeSelect size="sm" className="w-full" disabled={!canEdit} value={overrideValue(byPage.get(assignment.page))}
                    onChange={(event) => setOverride(assignment.page, event.target.value)}>
                    <NativeSelectOption value="auto">Tự động</NativeSelectOption>
                    {assignment.autoSeparator && <NativeSelectOption value="not-separator">Không phải trang phân cách</NativeSelectOption>}
                    <NativeSelectOptGroup label="Trang phân cách, bắt đầu hạng mục">
                      {categories.map(({ id, name }) => <NativeSelectOption key={id} value={`separator:${id}`}>{name}</NativeSelectOption>)}
                      <NativeSelectOption value="separator:">Kết thúc hạng mục (phần chung)</NativeSelectOption>
                    </NativeSelectOptGroup>
                    <NativeSelectOptGroup label="Chỉ gán riêng trang này">
                      {categories.map(({ id, name }) => <NativeSelectOption key={id} value={`assign:${id}`}>{name}</NativeSelectOption>)}
                      <NativeSelectOption value="assign:">Không thuộc hạng mục nào</NativeSelectOption>
                    </NativeSelectOptGroup>
                  </NativeSelect>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <p className="text-xs text-muted-foreground">
        Trang phân cách tự động: không quá {separatorMaxItems} đoạn chữ riêng và chữ tiêu đề lớn gấp {separatorHeightFactor} lần cỡ chữ
        tiêu đề thông thường của bộ bản vẽ, hoặc AI đọc ảnh xác nhận trang chỉ có khung và tiêu đề. Các trang sau thuộc hạng mục đó đến trang
        phân cách kế tiếp, trừ khi tiêu đề riêng của trang khớp hạng mục khác hoặc agent router đã phân loại trang theo tiêu đề.
        Trang chưa đọc ảnh không được tự đoán nội dung.
      </p>
    </div>
  )
}
