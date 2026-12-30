"use client"

import { ArrowDownIcon, ArrowUpIcon, FileUpIcon, PlusIcon, SaveIcon, Trash2Icon, Undo2Icon } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

import { foldText } from "../data/drawing-segmentation"
import { outlineFromBlocks } from "../data/outline-import"
import { sectionStatusLabels, type SectionStatus } from "../data/section-review"
import { reportLimits, reportSourceKindKeys, reportSourceKinds, type Report, type ReportSection, type ReportSourceKind } from "../data/report-schema"
import { vietnameseEncodingLabels } from "../data/vietnamese-encoding"
import { readDocxBlocks } from "../services/outline-docx"
import type { RunReportCommand } from "./report-workspace"

const newId = () => `s-${crypto.randomUUID()}`
const emptySection = (level = 1): ReportSection => ({ id: newId(), level, number: "", title: "", sources: [], categoryId: "" })

/**
 * Nhập lại file Word: mục trùng cấp, số và tiêu đề với mục đã có giữ nguyên mã, nguồn dữ liệu và hạng mục
 * (người dùng có thể đã chỉnh), chỉ cập nhật nội dung mẫu.
 */
function mergeImported(current: readonly ReportSection[], imported: readonly ReportSection[]) {
  const key = ({ level, number, title }: ReportSection) => `${level}|${number}|${foldText(title)}`
  const pool = new Map<string, ReportSection[]>()
  for (const section of current) pool.set(key(section), [...(pool.get(key(section)) ?? []), section])
  return imported.map((section) => {
    const match = pool.get(key(section))?.shift()
    return match ? { ...section, id: match.id, sources: match.sources, categoryId: match.categoryId } : section
  })
}

const statusTone: Partial<Record<SectionStatus, string>> = {
  matched: "border-emerald-500/40 text-emerald-600 dark:text-emerald-400",
  "missing-drawing": "border-destructive/40 text-destructive",
  "missing-quantities": "border-amber-500/40 text-amber-600 dark:text-amber-400",
  "needs-input": "border-amber-500/40 text-amber-600 dark:text-amber-400",
  "no-category": "border-amber-500/40 text-amber-600 dark:text-amber-400",
  "no-body": "border-amber-500/40 text-amber-600 dark:text-amber-400",
  stale: "border-amber-500/40 text-amber-600 dark:text-amber-400",
}

export function ReportOutlinePanel({ report, statuses, canEdit, busy, run }: {
  report: Report
  statuses: ReadonlyMap<string, SectionStatus>
  canEdit: boolean
  busy: boolean
  run: RunReportCommand
}) {
  const [sections, setSections] = useState(report.outline)
  const [importing, setImporting] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const dirty = JSON.stringify(sections) !== JSON.stringify(report.outline)
  const incomplete = sections.some(({ title }) => !title.trim())

  const update = (id: string, patch: Partial<ReportSection>) =>
    setSections((current) => current.map((section) => section.id === id ? { ...section, ...patch } : section))
  const toggleSource = (section: ReportSection, source: ReportSourceKind) => update(section.id, {
    sources: section.sources.includes(source)
      ? section.sources.filter((item) => item !== source)
      : reportSourceKindKeys.filter((item) => item === source || section.sources.includes(item)),
  })
  const move = (index: number, offset: number) => setSections((current) => {
    const next = [...current]
    const [item] = next.splice(index, 1)
    next.splice(index + offset, 0, item)
    return next
  })
  const insertAfter = (index: number) => setSections((current) => {
    if (current.length >= reportLimits.sections) return current
    const next = [...current]
    next.splice(index + 1, 0, emptySection(current[index]?.level ?? 1))
    return next
  })

  async function importDocx(file: File) {
    setImporting(true)
    try {
      const { outline, encodings, usedHeadingStyles } = outlineFromBlocks(await readDocxBlocks(file), report.categories, newId)
      if (outline.length === 0) {
        toast.error("Không nhận được tiêu đề nào. File cần dùng Heading style hoặc đánh số mục (I., 1., 1.1...).")
        return
      }
      setSections(mergeImported(report.outline, outline.slice(0, reportLimits.sections)))
      toast.success(`Đã nhận ${outline.length} mục từ “${file.name}” (${usedHeadingStyles ? "theo Heading style" : "theo đánh số mục"}, ` +
        `bảng mã ${encodings.map((encoding) => vietnameseEncodingLabels[encoding]).join(", ") || "không dấu"}). Kiểm tra rồi bấm “Lưu đề cương”.`)
    } catch {
      toast.error("Không đọc được file Word. File .doc (Word 97–2003) cần mở bằng Word và lưu lại dạng .docx.")
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold">Đề cương thuyết minh</h3>
          <p className="text-xs text-muted-foreground">
            Mỗi mục gắn một hoặc nhiều nguồn dữ liệu; mục Giải pháp kỹ thuật (KT) liên kết hạng mục bản vẽ để đối chiếu ở giai đoạn 2.
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <input ref={fileInput} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden" onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (file) void importDocx(file)
              }} />
            <Button size="sm" variant="outline" disabled={busy || importing} onClick={() => fileInput.current?.click()}>
              <FileUpIcon /> {importing ? "Đang đọc file…" : "Nhập từ Word mẫu"}
            </Button>
            <Button size="sm" variant="outline" disabled={busy || sections.length >= reportLimits.sections}
              onClick={() => insertAfter(sections.length - 1)}>
              <PlusIcon /> Thêm mục
            </Button>
            <Button size="sm" variant="ghost" disabled={busy || !dirty} onClick={() => setSections(report.outline)}>
              <Undo2Icon /> Hoàn tác
            </Button>
            <Button size="sm" disabled={busy || !dirty || incomplete}
              onClick={() => void run({ action: "save-outline", reportId: report.id, outline: sections }, "Đã lưu đề cương.")}>
              <SaveIcon /> Lưu đề cương
            </Button>
          </div>
        )}
      </div>

      {incomplete && <p className="text-xs text-destructive">Có mục chưa nhập tiêu đề.</p>}

      {sections.length === 0 ? (
        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          Chưa có đề cương. Nhập từ file Word mẫu thuyết minh hoặc thêm mục thủ công.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Số</TableHead>
              <TableHead className="min-w-72">Tiêu đề mục</TableHead>
              <TableHead className="w-20">Cấp</TableHead>
              <TableHead>Nguồn dữ liệu</TableHead>
              <TableHead className="w-44">Hạng mục bản vẽ</TableHead>
              <TableHead className="w-28">Trạng thái</TableHead>
              {canEdit && <TableHead className="w-32 text-right">Thao tác</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sections.map((section, index) => (
              <TableRow key={section.id}>
                <TableCell>
                  <Input value={section.number} maxLength={20} disabled={!canEdit} className="h-7"
                    onChange={(event) => update(section.id, { number: event.target.value })} />
                </TableCell>
                <TableCell>
                  <div style={{ paddingLeft: `${(section.level - 1) * 1.25}rem` }}>
                    <Input value={section.title} maxLength={300} disabled={!canEdit}
                      className={cn("h-7", section.level === 1 && "font-semibold")}
                      aria-invalid={!section.title.trim()}
                      onChange={(event) => update(section.id, { title: event.target.value })} />
                  </div>
                </TableCell>
                <TableCell>
                  <NativeSelect size="sm" value={section.level} disabled={!canEdit}
                    onChange={(event) => update(section.id, { level: Number(event.target.value) })}>
                    {[1, 2, 3, 4].map((level) => <NativeSelectOption key={level} value={level}>{level}</NativeSelectOption>)}
                  </NativeSelect>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {reportSourceKindKeys.map((source) => {
                      const active = section.sources.includes(source)
                      return (
                        <button key={source} type="button" disabled={!canEdit} title={reportSourceKinds[source]}
                          aria-pressed={active} onClick={() => toggleSource(section, source)}
                          className={cn("rounded border px-1.5 py-0.5 text-[11px] font-semibold transition-colors disabled:cursor-default",
                            active ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted")}>
                          {source}
                        </button>
                      )
                    })}
                  </div>
                </TableCell>
                <TableCell>
                  <NativeSelect size="sm" className="w-full" value={section.categoryId} disabled={!canEdit}
                    onChange={(event) => update(section.id, { categoryId: event.target.value })}>
                    <NativeSelectOption value="">—</NativeSelectOption>
                    {report.categories.map((category) => (
                      <NativeSelectOption key={category.id} value={category.id}>{category.name}</NativeSelectOption>
                    ))}
                  </NativeSelect>
                </TableCell>
                <TableCell>
                  {(() => {
                    const status = statuses.get(section.id)
                    return status
                      ? <Badge variant="outline" className={cn("whitespace-normal", statusTone[status] ?? "text-muted-foreground")}>{sectionStatusLabels[status]}</Badge>
                      : <Badge variant="outline" className="text-muted-foreground">Chưa lưu</Badge>
                  })()}
                </TableCell>
                {canEdit && (
                  <TableCell>
                    <div className="flex justify-end gap-0.5">
                      <Button size="icon-xs" variant="ghost" title="Lên" disabled={index === 0} onClick={() => move(index, -1)}><ArrowUpIcon /></Button>
                      <Button size="icon-xs" variant="ghost" title="Xuống" disabled={index === sections.length - 1} onClick={() => move(index, 1)}><ArrowDownIcon /></Button>
                      <Button size="icon-xs" variant="ghost" title="Thêm mục bên dưới" disabled={sections.length >= reportLimits.sections}
                        onClick={() => insertAfter(index)}><PlusIcon /></Button>
                      <Button size="icon-xs" variant="ghost" title="Xóa mục"
                        onClick={() => setSections((current) => current.filter(({ id }) => id !== section.id))}><Trash2Icon /></Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <p className="text-xs text-muted-foreground">
        {reportSourceKindKeys.map((source) => `${source}: ${reportSourceKinds[source]}`).join(" · ")}
      </p>
    </div>
  )
}
