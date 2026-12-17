"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { createColumnHelper } from "@tanstack/react-table"
import { ExternalLinkIcon, FileIcon, PencilIcon, PlusIcon, RefreshCwIcon, Trash2Icon, XIcon } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { Alert } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"
import { WorkspaceTable, workspaceTableFeatures } from "@/features/shared/components/workspace-table"

import { maxDocumentContent, maxDocumentPurpose, maxDocumentTitle, personalDocumentInput, type PersonalDocument, type PersonalDocumentCommand, type PersonalDocumentInput, type PersonalDocumentSummary } from "../data/personal-document"
import { extensionFetch, notifyCountsChanged } from "../services/extension-client"

const endpoint = "personal-documents"
const column = createColumnHelper<typeof workspaceTableFeatures, PersonalDocumentSummary>()
type Selection = { mode: "create" } | { mode: "read" | "edit"; document: PersonalDocument }
type SavePayload = { input: PersonalDocumentInput; file?: File }

function DocumentForm({ document, busy, save }: { document?: PersonalDocument; busy: boolean; save: (payload: SavePayload) => Promise<void> }) {
  const [file, setFile] = useState<File>()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<PersonalDocumentInput>({
    resolver: zodResolver(personalDocumentInput),
    defaultValues: { title: document?.title ?? "", link: document?.link ?? "", content: document?.content ?? "", purpose: document?.purpose ?? "" },
  })
  return <form className="space-y-4 px-4 pb-4" onSubmit={handleSubmit((input) => save({ input, file }))}>
    <Label className="grid gap-2">Tên tài liệu
      <Input {...register("title")} maxLength={maxDocumentTitle} aria-invalid={!!errors.title} autoFocus />
    </Label>
    {errors.title && <p role="alert" className="text-sm text-destructive">{errors.title.message}</p>}
    <Label className="grid gap-2">Link tài liệu (HTTPS, không bắt buộc)
      <Input {...register("link")} type="url" placeholder="https://…" inputMode="url" aria-invalid={!!errors.link} />
    </Label>
    {errors.link && <p role="alert" className="text-sm text-destructive">{errors.link.message}</p>}
    <Label className="grid gap-2">Nội dung
      <Textarea {...register("content")} maxLength={maxDocumentContent} className="min-h-32 wrap-anywhere" aria-invalid={!!errors.content} />
    </Label>
    {errors.content && <p role="alert" className="text-sm text-destructive">{errors.content.message}</p>}
    <Label className="grid gap-2">Mục đích
      <Textarea {...register("purpose")} maxLength={maxDocumentPurpose} className="min-h-24 wrap-anywhere" aria-invalid={!!errors.purpose} />
    </Label>
    {errors.purpose && <p role="alert" className="text-sm text-destructive">{errors.purpose.message}</p>}
    {document?.attachment && !file && <div className="flex flex-wrap items-center gap-2 text-sm">
      <FileIcon className="size-4" /><span className="min-w-0 flex-1 wrap-anywhere">Tệp hiện tại: {document.attachment.name}</span>
      <a className="underline" href={`/api/extension/${endpoint}?${new URLSearchParams({ id: document.id, file: document.attachment.id })}`}>Tải xuống</a>
      <Button type="button" size="icon-sm" variant="ghost" aria-label="Gỡ tệp hiện tại" onClick={() => setFile(undefined)}><XIcon /></Button>
    </div>}
    <Label className="grid gap-2">Đính kèm tệp (tối đa 3 MiB){document?.attachment && " · chọn tệp mới để thay thế"}
      <Input type="file" disabled={busy} onChange={(event) => setFile(event.currentTarget.files?.[0])} />
    </Label>
    {file && <p className="text-sm text-muted-foreground">Tệp mới: {file.name} · {(file.size / 1024 / 1024).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} MiB</p>}
    <Button disabled={isSubmitting || busy}>{isSubmitting || busy ? "Đang lưu…" : "Lưu tài liệu"}</Button>
  </form>
}

export function PersonalDocumentsPanel({ permissions }: { permissions: { create: boolean; update: boolean; delete: boolean } }) {
  const [items, setItems] = useState<PersonalDocumentSummary[]>()
  const [selection, select] = useState<Selection>()
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    void extensionFetch<{ documents: PersonalDocumentSummary[] }>(endpoint, { signal: controller.signal })
      .then(({ documents }) => { if (!controller.signal.aborted) setItems(documents) })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [reload])

  function refresh() {
    setLoading(true)
    setError("")
    setReload((value) => value + 1)
  }

  async function perform(operation: () => Promise<void>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    try { await operation() }
    catch (err) { toast.error(err instanceof Error ? err.message : "Không thực hiện được thao tác.") }
    finally { pending.current = false; setBusy(false) }
  }

  function open(id: string, mode: "read" | "edit") {
    return perform(async () => {
      const { document } = await extensionFetch<{ document: PersonalDocument }>(`${endpoint}?${new URLSearchParams({ id })}`)
      select({ mode, document })
    })
  }

  function change(command: PersonalDocumentCommand, file?: File) {
    return perform(async () => {
      const form = new FormData()
      form.set("command", JSON.stringify(command))
      if (file) form.set("file", file)
      const response = await fetch(`/api/extension/${endpoint}`, { method: "POST", headers: { "x-extension-request": "1" }, body: form, cache: "no-store" })
      const result = await response.json().catch(() => null)
      if (!response.ok || !result) throw new Error(result?.error ?? "Không lưu được tài liệu.")
      notifyCountsChanged(command)
      const { document, deletedId } = result as { document?: PersonalDocumentSummary; deletedId?: string }
      setItems((current) => {
        const remaining = (current ?? []).filter(({ id }) => id !== (document?.id ?? deletedId))
        return document ? [document, ...remaining] : remaining
      })
      select(undefined)
      toast.success(deletedId ? "Đã xóa tài liệu." : "Đã lưu tài liệu.")
    })
  }

  const columns = [
    column.display({ id: "title", header: "Tên tài liệu", cell: ({ row: { original: item } }) => (
      <Button variant="link" className="h-auto min-w-24 max-w-xs justify-start px-0 text-left whitespace-normal wrap-anywhere" disabled={busy || loading}
        onClick={() => void open(item.id, "read")}>{item.title}</Button>
    ) }),
    column.display({ id: "link", header: "Link tài liệu", cell: ({ row: { original: item } }) => item.link ? (
      <a href={item.link} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-64 items-center gap-1 text-primary underline wrap-anywhere"><span className="truncate">{item.link}</span><ExternalLinkIcon className="size-3.5 shrink-0" /></a>
    ) : <span className="text-muted-foreground">—</span> }),
    column.display({ id: "content", header: "Nội dung", cell: ({ row: { original: item } }) =>
      <p className="min-w-40 max-w-3xl whitespace-normal wrap-anywhere">{item.preview || "—"}</p> }),
    column.display({ id: "purpose", header: "Mục đích", cell: ({ row: { original: item } }) =>
      <p className="min-w-32 max-w-xl whitespace-normal wrap-anywhere">{item.purpose || "—"}</p> }),
    column.display({ id: "attachment", header: "Tệp đính kèm", cell: ({ row: { original: item } }) => item.attachment ? (
      <a href={`/api/extension/${endpoint}?${new URLSearchParams({ id: item.id, file: item.attachment.id })}`} className="inline-flex max-w-52 items-center gap-1 underline"><FileIcon className="size-4 shrink-0" /><span className="truncate">{item.attachment.name}</span></a>
    ) : <span className="text-muted-foreground">—</span> }),
    ...(permissions.update ? [column.display({ id: "edit", header: "Sửa", cell: ({ row: { original: item } }) => (
      <Button size="sm" variant="outline" disabled={busy || loading} aria-label={`Sửa ${item.title}`} onClick={() => void open(item.id, "edit")}><PencilIcon />Sửa</Button>
    ) })] : []),
    ...(permissions.delete ? [column.display({ id: "delete", header: "Xóa", cell: ({ row: { original: item } }) => (
      <AlertDialog>
        <AlertDialogTrigger asChild><Button size="sm" variant="destructive" disabled={busy || loading} aria-label={`Xóa ${item.title}`}><Trash2Icon />Xóa</Button></AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Xóa tài liệu?</AlertDialogTitle><AlertDialogDescription>{item.title} và tệp đính kèm (nếu có) sẽ bị xóa vĩnh viễn.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Hủy</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void change({ action: "delete", id: item.id, revision: item.revision })}>Xóa tài liệu</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    ) })] : []),
  ]

  return <div className="space-y-3">
    <DashboardPageActions>
      <Button size="sm" variant="outline" disabled={busy || loading} onClick={refresh}><RefreshCwIcon />Tải lại</Button>
      {permissions.create && <Button size="sm" disabled={busy || loading || !items} onClick={() => select({ mode: "create" })}><PlusIcon />Thêm tài liệu</Button>}
    </DashboardPageActions>
    {error && <Alert variant="destructive">{error}</Alert>}
    {loading && !items && <p role="status">Đang tải tài liệu…</p>}
    {items && <WorkspaceTable label="Danh sách tài liệu của tôi" data={items} columns={columns} empty="Chưa có tài liệu." />}
    <Sheet open={!!selection} onOpenChange={(open) => { if (!open && !busy) select(undefined) }}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-2xl">
        {selection && <>
          <SheetHeader>
            <SheetTitle className="wrap-anywhere">{selection.mode === "create" ? "Thêm tài liệu" : selection.mode === "edit" ? "Sửa tài liệu" : selection.document.title}</SheetTitle>
            <SheetDescription>{selection.mode === "read" ? "Thông tin tài liệu" : "Nhập tên, link, nội dung, mục đích và tệp tùy chọn."}</SheetDescription>
          </SheetHeader>
          {selection.mode === "read" ? <div className="space-y-4 px-4 pb-4 text-sm">
            {selection.document.link && <a href={selection.document.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline">Mở link tài liệu <ExternalLinkIcon className="size-4" /></a>}
            {selection.document.attachment && <a href={`/api/extension/${endpoint}?${new URLSearchParams({ id: selection.document.id, file: selection.document.attachment.id })}`} className="block underline">Tải tệp: {selection.document.attachment.name}</a>}
            <section><h3 className="font-medium">Nội dung</h3><p className="whitespace-pre-wrap wrap-anywhere">{selection.document.content || "—"}</p></section>
            <section><h3 className="font-medium">Mục đích</h3><p className="whitespace-pre-wrap wrap-anywhere">{selection.document.purpose || "—"}</p></section>
          </div> : <DocumentForm key={selection.mode === "edit" ? selection.document.id : "new"}
            document={selection.mode === "edit" ? selection.document : undefined} busy={busy}
            save={({ input, file }) => change(selection.mode === "edit"
              ? { action: "update", id: selection.document.id, revision: selection.document.revision, input }
              : { action: "create", input }, file)} />}
        </>}
      </SheetContent>
    </Sheet>
  </div>
}
