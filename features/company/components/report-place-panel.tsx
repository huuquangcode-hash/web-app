"use client"

import { ExternalLinkIcon, FileTextIcon, GlobeIcon, LinkIcon, PlusIcon, SearchIcon, Trash2Icon } from "lucide-react"
import { useRef, useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

import { placeLimits, placeSourceKinds, referenceText, type PlaceRequest } from "../data/place-sources"
import type { ReportDetail } from "../data/report-schema"
import { pdfPlainText } from "../services/agent-client"
import { searchPlaceWikipedia, sendPlaceCommand, type WikipediaHit } from "../services/report-client"

type PlaceCommand = Exclude<PlaceRequest, { action: "search-wikipedia" }>
type PendingText = { kind: "pdf" | "text"; title: string; note: string; text: string }

/**
 * Mục 4 của tab "Thông tin dự án": nguồn DD (địa danh – điều kiện tự nhiên). Wikipedia tiếng Việt và trang web được máy chủ tải về;
 * PDF đọc lớp chữ trên trình duyệt (file không gửi lên); văn bản dán. Agent chỉ viết mục DD từ nội dung đã lưu ở đây, mỗi đoạn ghi nguồn.
 */
export function ReportPlacePanel({ detail, canEdit, canDelete, busy, onDetail }: {
  detail: ReportDetail
  canEdit: boolean
  canDelete: boolean
  busy: boolean
  onDetail: (detail: ReportDetail) => void
}) {
  const { report, placeSources } = detail
  const [query, setQuery] = useState(report.project?.location?.value ?? "")
  const [hits, setHits] = useState<WikipediaHit[] | null>(null)
  const [url, setUrl] = useState("")
  const [pending, setPending] = useState<PendingText | null>(null)
  const [working, setWorking] = useState<string | null>(null)
  const pdfPicker = useRef<HTMLInputElement>(null)
  const disabled = busy || Boolean(working)
  const full = placeSources.length >= placeLimits.sources

  async function act(label: string, task: () => Promise<void>) {
    setWorking(label)
    try {
      await task()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thực hiện được yêu cầu.")
    } finally {
      setWorking(null)
    }
  }

  const send = (label: string, command: PlaceCommand, success: string) => act(label, async () => {
    onDetail(await sendPlaceCommand(command))
    toast.success(success)
  })

  const search = () => act("Đang tìm trên Wikipedia…", async () => {
    setHits(await searchPlaceWikipedia(report.id, query))
  })

  const readPdf = (file: File) => act("Đang đọc chữ trong PDF…", async () => {
    const text = await pdfPlainText(file)
    if (text.length < 50) throw new Error("File PDF không có lớp chữ (bản scan). Hãy dùng bản có chữ hoặc dán nội dung vào ô văn bản.")
    setPending({ kind: "pdf", title: file.name.replace(/\.pdf$/i, ""), note: "", text: text.slice(0, placeLimits.text) })
  })

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
      <input ref={pdfPicker} type="file" accept="application/pdf,.pdf" className="hidden" onChange={(event) => {
        const file = event.target.files?.[0]
        event.target.value = ""
        if (file) void readPdf(file)
      }} />
      <div className="space-y-0.5">
        <h3 className="text-sm font-semibold">4. Nguồn địa danh – điều kiện tự nhiên (nguồn DD)</h3>
        <p className="text-xs text-muted-foreground">
          Agent chỉ viết mục DD từ nội dung các nguồn dưới đây; mỗi đoạn ghi số [n] của danh mục tài liệu tham khảo cuối file Word. Nguồn mô
          tả theo đơn vị hành chính trước ngày 01/7/2025 (còn cấp huyện, tên xã cũ) hãy đánh dấu “Địa danh cũ”: đoạn dùng nguồn đó được tô đỏ
          kèm ghi chú để kiểm tra lại. Tối đa {placeLimits.sources} nguồn.
        </p>
      </div>

      {canEdit && (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-2 rounded-md border p-2.5">
            <p className="text-xs font-medium">Wikipedia tiếng Việt</p>
            <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); if (query.trim().length >= 2) void search() }}>
              <Input className="h-8" value={query} placeholder="Tên xã, tỉnh…" aria-label="Từ khóa Wikipedia"
                onChange={(event) => setQuery(event.target.value)} />
              <Button size="sm" variant="outline" type="submit" disabled={disabled || query.trim().length < 2}><SearchIcon /> Tìm</Button>
            </form>
            {hits && (hits.length === 0 ? (
              <p className="text-xs text-muted-foreground">Không tìm thấy trang phù hợp.</p>
            ) : (
              <ul className="max-h-60 divide-y overflow-auto rounded-md border text-sm">
                {hits.map((hit) => {
                  const added = placeSources.some((source) => source.url === hit.url)
                  return (
                    <li key={hit.url} className="flex items-start justify-between gap-2 p-2">
                      <div className="min-w-0">
                        <a href={hit.url} target="_blank" rel="noreferrer" className="font-medium hover:underline">{hit.title}</a>
                        <p className="line-clamp-2 text-xs text-muted-foreground">{hit.snippet}</p>
                      </div>
                      <Button size="xs" variant="outline" disabled={disabled || added || full}
                        onClick={() => void send("Đang tải trang Wikipedia…", { action: "add-wikipedia", reportId: report.id, title: hit.title }, `Đã thêm “${hit.title}”.`)}>
                        {added ? "Đã thêm" : <><PlusIcon /> Thêm</>}
                      </Button>
                    </li>
                  )
                })}
              </ul>
            ))}
          </div>

          <div className="space-y-2 rounded-md border p-2.5">
            <p className="text-xs font-medium">Trang web, file PDF, văn bản</p>
            <form className="flex gap-2" onSubmit={(event) => {
              event.preventDefault()
              if (url.trim()) void send("Đang tải trang web…", { action: "add-web", reportId: report.id, url: url.trim() }, "Đã thêm trang web.").then(() => setUrl(""))
            }}>
              <Input className="h-8" value={url} placeholder="https://… (cổng thông tin tỉnh, xã…)" aria-label="Địa chỉ trang web"
                onChange={(event) => setUrl(event.target.value)} />
              <Button size="sm" variant="outline" type="submit" disabled={disabled || full || !url.trim()}><LinkIcon /> Thêm</Button>
            </form>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={disabled || full || Boolean(pending)} onClick={() => pdfPicker.current?.click()}>
                <FileTextIcon /> File PDF (có lớp chữ)
              </Button>
              <Button size="sm" variant="outline" disabled={disabled || full || Boolean(pending)}
                onClick={() => setPending({ kind: "text", title: "", note: "", text: "" })}>
                <PlusIcon /> Dán văn bản
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Trang web chỉ tải được trang công khai, không cần đăng nhập; nội dung tạo bằng JavaScript có thể không đọc được.</p>
          </div>
        </div>
      )}

      {pending && (
        <div className="space-y-2 rounded-md border border-dashed p-2.5">
          <p className="text-xs font-medium">{pending.kind === "pdf" ? "Nội dung đọc từ file PDF (kiểm tra trước khi lưu)" : "Văn bản dán"}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <Input className="h-8" value={pending.title} placeholder="Tên tài liệu (ghi vào danh mục tài liệu tham khảo)" aria-label="Tên tài liệu"
              onChange={(event) => setPending({ ...pending, title: event.target.value })} />
            <Input className="h-8" value={pending.note} placeholder="Cơ quan, năm, trang… (không bắt buộc)" aria-label="Ghi chú nguồn"
              onChange={(event) => setPending({ ...pending, note: event.target.value })} />
          </div>
          <Textarea className="min-h-40 text-xs" value={pending.text} aria-label="Nội dung nguồn" maxLength={placeLimits.text}
            onChange={(event) => setPending({ ...pending, text: event.target.value })} />
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">{pending.text.length.toLocaleString("vi-VN")} ký tự</span>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" disabled={disabled} onClick={() => setPending(null)}>Hủy</Button>
              <Button size="sm" disabled={disabled || !pending.title.trim() || pending.text.trim().length < 50}
                onClick={() => void send("Đang lưu nguồn…", { action: "add-text", reportId: report.id, ...pending }, "Đã thêm nguồn.").then(() => setPending(null))}>
                Lưu nguồn
              </Button>
            </div>
          </div>
        </div>
      )}

      {working && <p className="text-xs text-muted-foreground">{working}</p>}

      {placeSources.length === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có nguồn. Mục nguồn DD sẽ giữ văn mẫu và tô đỏ toàn bộ.</p>
      ) : (
        <ul className="divide-y rounded-md border text-sm">
          {placeSources.map((source) => (
            <li key={source.id} className="flex flex-wrap items-start justify-between gap-2 p-2.5">
              <div className="min-w-0 space-y-0.5">
                <p className="flex flex-wrap items-center gap-1.5 font-medium">
                  {source.kind === "wikipedia" || source.kind === "web" ? <GlobeIcon className="size-3.5" /> : <FileTextIcon className="size-3.5" />}
                  {source.title}
                  <Badge variant="outline">{placeSourceKinds[source.kind]}</Badge>
                  {source.legacy && <Badge variant="destructive">Địa danh cũ</Badge>}
                  {source.url && (
                    <a href={source.url} target="_blank" rel="noreferrer" aria-label="Mở nguồn" className="text-muted-foreground hover:text-foreground">
                      <ExternalLinkIcon className="size-3.5" />
                    </a>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">{referenceText(source)} · {source.chars.toLocaleString("vi-VN")} ký tự</p>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs">
                  <Checkbox checked={source.legacy} disabled={!canEdit || disabled}
                    onCheckedChange={(checked) => void send("Đang lưu…", { action: "set-legacy", reportId: report.id, sourceId: source.id, legacy: checked === true },
                      checked === true ? "Đã đánh dấu địa danh cũ." : "Đã bỏ đánh dấu.")} />
                  Địa danh cũ
                </label>
                {canDelete && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button size="xs" variant="ghost" disabled={disabled}><Trash2Icon /> Xóa</Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Xóa nguồn địa danh?</AlertDialogTitle>
                        <AlertDialogDescription>
                          “{source.title}” sẽ bị xóa. Đoạn đã soạn từ nguồn này không còn số trích dẫn tới nó; hãy soạn lại mục DD liên quan.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Hủy</AlertDialogCancel>
                        <AlertDialogAction onClick={() => void send("Đang xóa…", { action: "delete", reportId: report.id, sourceId: source.id }, "Đã xóa nguồn.")}>
                          Xóa
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
