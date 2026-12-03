"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { createColumnHelper } from "@tanstack/react-table"
import { PencilIcon, PlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react"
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

import { maxDocumentContent, maxDocumentTitle, personalDocumentInput, type PersonalDocument, type PersonalDocumentCommand, type PersonalDocumentInput, type PersonalDocumentSummary } from "../data/personal-document"
import { extensionFetch } from "../services/extension-client"

const endpoint = "personal-documents"
const column = createColumnHelper<typeof workspaceTableFeatures, PersonalDocumentSummary>()
type Selection = { mode: "create" } | { mode: "read" | "edit"; document: PersonalDocument }

function DocumentForm({ document, save }: { document?: PersonalDocument; save: (input: PersonalDocumentInput) => Promise<void> }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<PersonalDocumentInput>({
    resolver: zodResolver(personalDocumentInput),
    defaultValues: { title: document?.title ?? "", content: document?.content ?? "" },
  })
  return <form className="space-y-4 px-4 pb-4" onSubmit={handleSubmit(save)}>
    <Label className="grid gap-2">Tên tài liệu
      <Input {...register("title")} maxLength={maxDocumentTitle} aria-invalid={!!errors.title} autoFocus />
    </Label>
    {errors.title && <p role="alert" className="text-sm text-destructive">{errors.title.message}</p>}
    <Label className="grid gap-2">Nội dung
      <Textarea {...register("content")} maxLength={maxDocumentContent} className="min-h-40 wrap-anywhere" aria-invalid={!!errors.content} />
    </Label>
    {errors.content && <p role="alert" className="text-sm text-destructive">{errors.content.message}</p>}
    <Button disabled={isSubmitting}>{isSubmitting ? "Đang lưu…" : "Lưu tài liệu"}</Button>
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
    try {
      await operation()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thực hiện được thao tác.")
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function open(id: string, mode: "read" | "edit") {
    return perform(async () => {
      const { document } = await extensionFetch<{ document: PersonalDocument }>(`${endpoint}?${new URLSearchParams({ id })}`)
      select({ mode, document })
    })
  }

  function change(command: PersonalDocumentCommand) {
    return perform(async () => {
      const { document, deletedId } = await extensionFetch<{ document?: PersonalDocumentSummary; deletedId?: string }>(endpoint, { body: command })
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
    column.display({ id: "content", header: "Nội dung", cell: ({ row: { original: item } }) =>
      <p className="min-w-48 max-w-4xl whitespace-normal wrap-anywhere">{item.preview}</p> }),
    ...(permissions.update ? [column.display({ id: "edit", header: "Sửa", cell: ({ row: { original: item } }) => (
      <Button size="sm" variant="outline" disabled={busy || loading} aria-label={`Sửa ${item.title}`}
        onClick={() => void open(item.id, "edit")}><PencilIcon />Sửa</Button>
    ) })] : []),
    ...(permissions.delete ? [column.display({ id: "delete", header: "Xóa", cell: ({ row: { original: item } }) => (
      <AlertDialog>
          <AlertDialogTrigger asChild><Button size="sm" variant="destructive" disabled={busy || loading} aria-label={`Xóa ${item.title}`}><Trash2Icon />Xóa</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Xóa tài liệu?</AlertDialogTitle><AlertDialogDescription>{item.title} sẽ bị xóa vĩnh viễn.</AlertDialogDescription></AlertDialogHeader>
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
            <SheetDescription>{selection.mode === "read" ? "Nội dung tài liệu" : "Nhập tên và nội dung tài liệu."}</SheetDescription>
          </SheetHeader>
          {selection.mode === "read" ? <div className="px-4 pb-4 text-sm whitespace-pre-wrap wrap-anywhere">{selection.document.content}</div>
            : <DocumentForm key={selection.mode === "edit" ? selection.document.id : "new"}
              document={selection.mode === "edit" ? selection.document : undefined}
              save={(input) => change(selection.mode === "edit"
                ? { action: "update", id: selection.document.id, revision: selection.document.revision, input }
                : { action: "create", input })} />}
        </>}
      </SheetContent>
    </Sheet>
  </div>
}
