"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { createColumnHelper } from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { Alert } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"

import { noteInput, type Note, type NoteCommand, type NoteInput } from "../data/extension-schema"
import { extensionDate, extensionFetch } from "../services/extension-client"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"
import { WorkspaceTable as ExtensionTable, workspaceTableFeatures as extensionTableFeatures } from "@/features/shared/components/workspace-table"

const column = createColumnHelper<typeof extensionTableFeatures, Note>()

function NoteForm({ note, save }: { note: Note | null; save: (input: NoteInput) => Promise<void> }) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<NoteInput>({
    resolver: zodResolver(noteInput),
    defaultValues: { title: note?.title ?? "", detail: note?.detail ?? "" },
  })

  return (
    <form className="space-y-4 px-4 pb-4" onSubmit={handleSubmit(save)}>
      <Label className="grid gap-2">Nội dung
        <Input {...register("title")} maxLength={160} aria-invalid={!!errors.title} autoFocus />
      </Label>
      {errors.title && <p role="alert" className="text-sm text-destructive">{errors.title.message}</p>}
      <Label className="grid gap-2">Chi tiết
        <Textarea {...register("detail")} maxLength={2000} rows={5} aria-invalid={!!errors.detail} />
      </Label>
      {errors.detail && <p role="alert" className="text-sm text-destructive">{errors.detail.message}</p>}
      <Button disabled={isSubmitting}>{isSubmitting ? "Đang lưu…" : "Lưu ghi chú"}</Button>
    </form>
  )
}

export function NotesPanel({ permissions }: { permissions: { create: boolean; update: boolean; delete: boolean } }) {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [error, setError] = useState("")
  const [revision, reload] = useState(0)
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("all")
  const [editor, setEditor] = useState<Note | null>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void extensionFetch<{ notes: Note[] }>("notes", { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setNotes(result.notes) })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [revision])

  async function change(command: NoteCommand) {
    setBusy(true)
    try {
      const { note } = await extensionFetch<{ note: Note | null }>("notes", { body: command })
      setNotes((old) => {
        const updated = (old ?? []).filter((entry) => entry.id !== (note?.id ?? command.id))
        if (note) updated.push(note)
        return updated.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
      })
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không lưu được ghi chú.")
      return false
    } finally {
      setBusy(false)
    }
  }

  const visible = useMemo(() => {
    const term = query.trim().toLocaleLowerCase("vi")
    return (notes ?? []).filter((note) => (status === "all" || note.completed === (status === "done")) &&
      `${note.title} ${note.detail}`.toLocaleLowerCase("vi").includes(term))
  }, [notes, query, status])
  const columns = [
    column.display({ id: "note", header: "Ghi chú", cell: ({ row: { original: note } }) => (
      <div className="min-w-40 max-w-lg whitespace-normal">
        <p className="font-medium break-words">{note.title}</p>
        {note.detail && <p className="whitespace-pre-wrap text-sm break-words text-muted-foreground">{note.detail}</p>}
      </div>
    ) }),
    column.display({ id: "updated", header: "Cập nhật", cell: ({ row }) => extensionDate(row.original.updatedAt) }),
    column.display({ id: "completed", header: "Đã xong", cell: ({ row: { original: note } }) => (
      <div className="flex justify-center">
        <Checkbox aria-label={`Đã xong: ${note.title}`} checked={note.completed} disabled={busy || !permissions.update}
          onCheckedChange={(value) => void change({ action: "complete", id: note.id, completed: value === true })} />
      </div>
    ) }),
    ...(permissions.update || permissions.delete ? [column.display({ id: "actions", header: "Tác vụ", cell: ({ row: { original: note } }) => (
      <div className="flex gap-2">
        {permissions.update && <Button size="sm" variant="outline" disabled={busy} onClick={() => setEditor(note)}>Sửa</Button>}
        {permissions.delete && (
          <AlertDialog>
            <AlertDialogTrigger asChild><Button size="sm" variant="destructive" disabled={busy}>Xóa</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>Xóa ghi chú?</AlertDialogTitle><AlertDialogDescription>{note.title}</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Hủy</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => void change({ action: "delete", id: note.id })}>Xóa ghi chú</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    ) })] : []),
  ]

  if (error) return <div className="space-y-2"><Alert variant="destructive">{error}</Alert>
    <Button variant="outline" onClick={() => { setError(""); reload((value) => value + 1) }}>Thử lại</Button></div>
  if (!notes) return <p role="status" className="text-sm text-muted-foreground">Đang tải ghi chú…</p>

  return (
    <div className="space-y-3">
      {permissions.create && <DashboardPageActions>
        <Button size="sm" disabled={busy} onClick={() => setEditor(null)}><PlusIcon />Thêm ghi chú</Button>
      </DashboardPageActions>}
      <div className="flex flex-wrap items-center gap-2">
        <Input className="w-full sm:max-w-60" placeholder="Tìm ghi chú" aria-label="Tìm ghi chú" value={query} onChange={(e) => setQuery(e.target.value)} />
        <NativeSelect aria-label="Lọc ghi chú" value={status} onChange={(e) => setStatus(e.target.value)}>
          <NativeSelectOption value="all">Mọi trạng thái</NativeSelectOption>
          <NativeSelectOption value="open">Chưa xong</NativeSelectOption>
          <NativeSelectOption value="done">Đã xong</NativeSelectOption>
        </NativeSelect>
      </div>
      <ExtensionTable key={`${query}:${status}`} label="Danh sách ghi chú" data={visible} columns={columns} empty="Chưa có ghi chú phù hợp." />
      <p className="text-sm text-muted-foreground">{visible.length} ghi chú</p>
      <Sheet open={editor !== undefined} onOpenChange={(open) => { if (!open && !busy) setEditor(undefined) }}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader><SheetTitle>{editor ? "Sửa ghi chú" : "Thêm ghi chú"}</SheetTitle>
            <SheetDescription>Ghi lại việc nhỏ hoặc nội dung cần nhớ.</SheetDescription></SheetHeader>
          {editor !== undefined && <NoteForm key={editor?.id ?? "new"} note={editor} save={async (input) => {
            if (await change({ action: "save", id: editor?.id, input })) setEditor(undefined)
          }} />}
        </SheetContent>
      </Sheet>
    </div>
  )
}
