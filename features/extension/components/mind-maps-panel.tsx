"use client"

import { createColumnHelper } from "@tanstack/react-table"
import { FileDownIcon, PlusIcon } from "lucide-react"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { WorkspaceTable, workspaceTableFeatures } from "@/features/shared/components/workspace-table"

import { mindMapTemplates, summarizeMindMap, type MindMap, type MindMapCommand, type MindMapInput, type MindMapSummary } from "../data/mind-map"
import { extensionDate, extensionFetch } from "../services/extension-client"
import { MindMapConfirm, MindMapEditor, mindMapWordUrl } from "./mind-map-editor"

const column = createColumnHelper<typeof workspaceTableFeatures, MindMapSummary>()
const endpoint = "mind-maps"
type MindMapResult = { map?: MindMap; deletedId?: string }

export function MindMapsPanel({ permissions }: { permissions: { create: boolean; update: boolean; delete: boolean; export: boolean } }) {
  const [maps, setMaps] = useState<MindMapSummary[]>()
  const [editor, setEditor] = useState<MindMapInput | MindMap>()
  const [template, setTemplate] = useState<keyof typeof mindMapTemplates>("blank")
  const [query, setQuery] = useState("")
  const [error, setError] = useState("")
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    void extensionFetch<{ maps: MindMapSummary[] }>(endpoint, { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setMaps(result.maps) })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [reload])

  async function perform<T>(operation: () => Promise<T>) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    try {
      return await operation()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể xử lý sơ đồ.")
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  async function mutate(command: MindMapCommand) {
    return perform(async () => {
      const result = await extensionFetch<MindMapResult>(endpoint, { body: command })
      setMaps((current) => {
        const remaining = (current ?? []).filter(({ id }) => id !== (result.map?.id ?? result.deletedId))
        return result.map ? [summarizeMindMap(result.map), ...remaining] : remaining
      })
      toast.success(result.deletedId ? "Đã xóa sơ đồ." : "Đã lưu sơ đồ.")
      return result.map
    })
  }

  async function open(id: string) {
    const result = await perform(() => extensionFetch<{ map: MindMap }>(`${endpoint}?${new URLSearchParams({ id })}`))
    if (result) setEditor(result.map)
  }

  function create() {
    const preset = mindMapTemplates[template]
    setEditor({
      title: template === "blank" ? "" : preset.label,
      branches: preset.branches.map((title) => ({ id: crypto.randomUUID(), parentId: null, title, body: "" })),
    })
  }

  const saveEditor = useCallback(async (input: MindMapInput, current?: Pick<MindMap, "id" | "revision">) => {
    const command: MindMapCommand = current ? { action: "update", id: current.id, revision: current.revision, input } : { action: "create", input }
    const result = await extensionFetch<MindMapResult>(endpoint, { body: command })
    if (!result.map) throw new Error("Máy chủ chưa trả về sơ đồ đã lưu.")
    const map = result.map
    setMaps((previous) => [summarizeMindMap(map), ...(previous ?? []).filter(({ id }) => id !== map.id)])
    return map
  }, [])

  if (editor) return (
    <MindMapEditor initial={editor} editable={"id" in editor ? permissions.update : permissions.create}
      canUpdate={permissions.update} canExport={permissions.export} close={() => setEditor(undefined)} save={saveEditor} />
  )
  if (error) return <div className="space-y-2"><Alert variant="destructive">{error}</Alert>
    <Button variant="outline" onClick={() => { setError(""); setReload((value) => value + 1) }}>Thử lại</Button></div>
  if (!maps) return <p role="status" className="text-sm text-muted-foreground">Đang tải sơ đồ tư duy…</p>
  const visible = maps.filter(({ title }) => title.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")))
  const columns = [
    column.display({ id: "title", header: "Tên sơ đồ", cell: ({ row: { original: item } }) => (
      <Button variant="link" className="h-auto min-w-28 max-w-md justify-start px-0 text-left whitespace-normal" disabled={busy} onClick={() => void open(item.id)}>{item.title}</Button>
    ) }),
    column.display({ id: "count", header: "Số nhánh", cell: ({ row }) => row.original.branchCount }),
    column.display({ id: "updated", header: "Cập nhật", cell: ({ row }) => extensionDate(row.original.updatedAt) }),
    column.display({ id: "actions", header: "Tác vụ", cell: ({ row: { original: item } }) => (
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={busy} onClick={() => void open(item.id)}>{permissions.update ? "Sửa" : "Xem"}</Button>
        {permissions.export && item.branchCount > 0 && <Button variant="outline" size="sm" asChild>
          <a href={mindMapWordUrl(item.id)} download><FileDownIcon />Xuất Word</a>
        </Button>}
        {permissions.delete && <MindMapConfirm title="Xóa sơ đồ tư duy?" description={item.title}
          trigger={<Button size="sm" variant="destructive" disabled={busy}>Xóa</Button>}
          action={() => void mutate({ action: "delete", id: item.id, revision: item.revision })} />}
      </div>
    ) }),
  ]
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input aria-label="Tìm sơ đồ" className="w-full sm:max-w-60" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm sơ đồ" />
        {permissions.create && <div className="flex flex-wrap gap-2 sm:ml-auto">
          <NativeSelect aria-label="Mẫu sơ đồ" value={template} onChange={(event) => setTemplate(event.target.value as keyof typeof mindMapTemplates)}>
            {Object.entries(mindMapTemplates).map(([id, item]) => <NativeSelectOption key={id} value={id}>{item.label}</NativeSelectOption>)}
          </NativeSelect>
          <Button disabled={busy} onClick={create}><PlusIcon />Tạo sơ đồ</Button>
        </div>}
      </div>
      <WorkspaceTable key={query} label="Danh sách sơ đồ tư duy" empty="Chưa có sơ đồ tư duy phù hợp." data={visible} columns={columns} />
    </div>
  )
}
