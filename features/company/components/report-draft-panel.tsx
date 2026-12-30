"use client"

import { FileDownIcon, PenLineIcon, SaveIcon, SparklesIcon, Undo2Icon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { referenceLabel, referenceNumbers } from "../data/place-sources"
import type { ReportDetail, ReportSection } from "../data/report-schema"
import { draftModeLabels, flagCount, type DraftParagraph, type SectionDraft } from "../data/section-draft"
import { draftSection } from "../services/agent-client"
import { loadDrafts, saveDraftContent } from "../services/report-client"
import { AgentProgress, useAgentTask } from "./agent-progress"
import { DraftEditor } from "./draft-editor"

const indent = ["pl-0", "pl-3", "pl-6", "pl-9"]

/**
 * Tab "Soạn thảo & xuất Word": agent tổng hợp soạn từng mục cho dự án đang làm (thuyết minh mẫu chỉ là khuôn), người dùng sửa
 * trong editor, phần cần bổ sung tô đỏ; xuất Word bất kỳ lúc nào (mục chưa soạn được xuất bằng văn mẫu tô đỏ).
 */
export function ReportDraftPanel({ detail, canEdit }: { detail: ReportDetail; canEdit: boolean }) {
  const { report } = detail
  const { progress, runTask, stop } = useAgentTask()
  const [drafts, setDrafts] = useState<Map<string, SectionDraft> | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(report.outline[0]?.id ?? null)
  const [edited, setEdited] = useState<DraftParagraph[] | null>(null)
  const [reset, setReset] = useState(0)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState(false)
  const working = Boolean(progress) || saving

  useEffect(() => {
    const controller = new AbortController()
    loadDrafts(report.id, controller.signal).then((list) => setDrafts(new Map(list.map((draft) => [draft.sectionId, draft]))),
      (error: Error) => { if (error.name !== "AbortError") toast.error(error.message) })
    return () => controller.abort()
  }, [report.id])

  const selected = report.outline.find(({ id }) => id === selectedId) ?? null
  const draft = selected ? drafts?.get(selected.id) : undefined
  const undrafted = useMemo(() => report.outline.filter((section) => section.body?.trim() && !drafts?.has(section.id)), [report.outline, drafts])
  const flags = (edited ?? draft?.paragraphs ?? []).flatMap(({ runs }) => runs.filter(({ flag }) => flag))
  const placeIds = useMemo(() => new Set(detail.placeSources.map(({ id }) => id)), [detail.placeSources])
  const numbers = useMemo(() => referenceNumbers(report.outline, drafts ?? new Map(), placeIds), [report.outline, drafts, placeIds])

  function select(section: ReportSection) {
    if (edited) return toast.warning("Hãy lưu hoặc bỏ thay đổi của mục đang sửa trước.")
    setSelectedId(section.id)
  }

  function store(next: SectionDraft) {
    setDrafts((current) => new Map(current ?? []).set(next.sectionId, next))
  }

  async function compose(sections: readonly ReportSection[]) {
    await runTask("Agent tổng hợp soạn mục", sections.length, async (signal, report) => {
      for (const [index, section] of sections.entries()) {
        try {
          const { draft: next } = await draftSection(detail.report.id, section.id,
            (waiting) => report({ done: index, total: sections.length, waiting }), signal)
          store(next)
          if (section.id === selectedId) {
            setEdited(null)
            setReset((value) => value + 1)
          }
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") throw error
          toast.error(`${[section.number, section.title].filter(Boolean).join(" ")}: ${error instanceof Error ? error.message : "không soạn được."}`)
        }
        report({ done: index + 1, total: sections.length })
      }
    })
  }

  async function save() {
    if (!selected || !edited) return
    setSaving(true)
    try {
      store(await saveDraftContent(report.id, selected.id, edited))
      setEdited(null)
      toast.success("Đã lưu nội dung mục.")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được nội dung mục.")
    } finally {
      setSaving(false)
    }
  }

  async function exportWord() {
    if (edited) return toast.warning("Hãy lưu hoặc bỏ thay đổi của mục đang sửa trước khi xuất Word.")
    setExporting(true)
    try {
      const { downloadReportDocx } = await import("../services/report-docx")
      await downloadReportDocx(report, drafts ?? new Map(), detail.placeSources)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tạo được file Word.")
    } finally {
      setExporting(false)
    }
  }

  if (!drafts) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Đang tải bản soạn…</p>
  if (!report.outline.length) {
    return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Chưa có đề cương. Hãy nhập Word mẫu ở tab Đề cương.</p>
  }

  return (
    <div className="space-y-4">
      <AgentProgress progress={progress} onStop={stop} />

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card p-3 shadow-xs">
        <p className="max-w-3xl text-xs text-muted-foreground">
          Thuyết minh mẫu chỉ là khuôn câu chữ; agent chỉ lấy số liệu từ bản vẽ, Excel, văn bản pháp lý và thông tin dự án đã xác nhận.
          Số, tên không có nguồn được tô <span className="italic text-[#FF0000]">đỏ nghiêng</span> (rê chuột để xem lý do).
          Mục CH giữ nguyên văn mẫu; mục PL chưa có văn bản, mục DD chưa có nguồn địa danh giữ văn mẫu tô đỏ. Đoạn DD ghi số [n] của danh mục tài liệu tham khảo cuối file Word.
        </p>
        <div className="flex flex-wrap gap-2">
          {canEdit && undrafted.length > 0 && (
            <Button size="sm" variant="outline" disabled={working} onClick={() => void compose(undrafted)}>
              <SparklesIcon /> Soạn {undrafted.length} mục chưa soạn
            </Button>
          )}
          <Button size="sm" disabled={working || exporting} onClick={() => void exportWord()}>
            <FileDownIcon /> {exporting ? "Đang tạo file…" : "Xuất Word"}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <ul className="max-h-[75vh] space-y-0.5 overflow-y-auto rounded-lg border bg-card p-2 shadow-xs">
          {report.outline.map((section) => {
            const item = drafts.get(section.id)
            const count = item ? flagCount(item.paragraphs) : 0
            return (
              <li key={section.id} className={indent[Math.min(section.level, 4) - 1]}>
                <button type="button" onClick={() => select(section)}
                  className={cn("w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted", section.id === selectedId && "bg-primary/10")}>
                  <span className={cn("line-clamp-2", section.level <= 2 && "font-medium",
                    (item?.mode === "missing-drawing" || item?.mode === "missing-quantities") && "font-semibold text-[#FF0000]")}>
                    {[section.number, section.title].filter(Boolean).join(" ")}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {!section.body?.trim() && !item ? "Chỉ có tiêu đề"
                      : !item ? "Chưa soạn"
                        : `${draftModeLabels[item.mode]}${count ? ` · ✏️ ${count} chỗ` : item.mode === "empty" ? "" : " · ✅"}${item.editedAt ? " · đã sửa" : ""}`}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>

        {selected && (
          <div className="min-w-0 space-y-3 rounded-lg border bg-card p-4 shadow-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 space-y-1">
                <h3 className="text-sm font-semibold">{[selected.number, selected.title].filter(Boolean).join(" ")}</h3>
                <div className="flex flex-wrap gap-1">
                  {selected.sources.map((source) => <Badge key={source} variant="outline">{source}</Badge>)}
                  {draft && <Badge variant="secondary">{draftModeLabels[draft.mode]}</Badge>}
                  {draft?.model && <Badge variant="secondary">{draft.model}</Badge>}
                </div>
              </div>
              {canEdit && (
                <div className="flex flex-wrap gap-2">
                  {edited && (
                    <>
                      <Button size="sm" variant="ghost" disabled={working} onClick={() => { setEdited(null); setReset((value) => value + 1) }}>
                        <Undo2Icon /> Bỏ thay đổi
                      </Button>
                      <Button size="sm" disabled={working} onClick={() => void save()}><SaveIcon /> Lưu</Button>
                    </>
                  )}
                  {(selected.body?.trim() || draft) && (draft?.editedAt || edited ? (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="sm" variant="outline" disabled={working}><SparklesIcon /> Soạn lại</Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Soạn lại mục này?</AlertDialogTitle>
                          <AlertDialogDescription>Nội dung đã sửa của mục sẽ bị thay bằng bản agent soạn mới.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Hủy</AlertDialogCancel>
                          <AlertDialogAction onClick={() => void compose([selected])}>Soạn lại</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  ) : (
                    <Button size="sm" variant="outline" disabled={working} onClick={() => void compose([selected])}>
                      <SparklesIcon /> {draft ? "Soạn lại" : "Soạn mục này"}
                    </Button>
                  ))}
                </div>
              )}
            </div>

            {!draft && !edited ? (
              <div className="space-y-2 rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                <p className="flex items-center gap-1.5"><PenLineIcon className="size-4" /> Mục chưa soạn.</p>
                {selected.body?.trim() && (
                  <details>
                    <summary className="cursor-pointer text-xs">Xem văn mẫu (dự án khác)</summary>
                    <p className="mt-2 whitespace-pre-line text-xs">{selected.body}</p>
                  </details>
                )}
              </div>
            ) : (
              <DraftEditor key={`${selected.id}:${draft?.generatedAt}:${draft?.editedAt}:${reset}`} initial={draft?.paragraphs ?? []}
                editable={canEdit && !working} onChange={setEdited} refLabel={(refs) => referenceLabel(refs, numbers)} />
            )}

            {flags.length > 0 && (
              <details className="rounded-md border p-2 text-xs">
                <summary className="cursor-pointer font-medium">✏️ {flags.length} chỗ cần bổ sung/kiểm tra</summary>
                <ul className="mt-2 space-y-1">
                  {flags.map((run, index) => (
                    <li key={index}><span className="italic text-[#FF0000]">{run.text.slice(0, 160)}</span>{run.note ? ` — ${run.note}` : ""}</li>
                  ))}
                </ul>
              </details>
            )}
            {selected.body?.trim() && (draft || edited) && (
              <details className="rounded-md border p-2 text-xs text-muted-foreground">
                <summary className="cursor-pointer">Văn mẫu (dự án khác, chỉ để tham khảo câu chữ)</summary>
                <p className="mt-2 whitespace-pre-line">{selected.body}</p>
              </details>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
