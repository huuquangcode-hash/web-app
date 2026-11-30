"use client"

import { ArrowLeftIcon, CornerDownRightIcon, FileDownIcon, GitBranchIcon, ListTreeIcon, PlusIcon, SaveIcon, Trash2Icon } from "lucide-react"
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react"

import { Alert } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import { maxMindMapBranches, maxMindMapDepth, mindBranchesByParent, mindMapInput, mindOutline, type MindBranch, type MindMap, type MindMapInput } from "../data/mind-map"

export const mindMapWordUrl = (id: string) => `/api/extension/mind-maps/word?${new URLSearchParams({ id })}`

export function MindMapConfirm({ trigger, title, description, action }: {
  trigger: ReactNode; title: string; description: string; action: () => void
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Hủy</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={action}>Xác nhận</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function Diagram({ title, branches, selected, open }: { title: string; branches: MindBranch[]; selected?: string; open: (id: string) => void }) {
  const children = mindBranchesByParent(branches)

  function branchList(parentId: string | null): ReactNode {
    const list = children.get(parentId)
    if (!list?.length) return null
    return <ul className="space-y-2 border-l border-border pl-4">
      {list.map((branch) => (
        <li key={branch.id} className="relative flex items-center gap-4 before:absolute before:top-1/2 before:-left-4 before:w-4 before:border-t before:border-border">
          <Button type="button" size="sm" variant={selected === branch.id ? "secondary" : "outline"}
            className="h-auto max-w-56 justify-start whitespace-normal py-1 text-left wrap-anywhere" onClick={() => open(branch.id)}>
            {branch.title || "Nhánh chưa có tên"}
          </Button>
          {branchList(branch.id)}
        </li>
      ))}
    </ul>
  }

  return <div className="overflow-auto rounded-lg border bg-muted/25 p-4">
    <div className="flex min-h-28 w-max items-center gap-4">
      <p className="max-w-56 rounded-lg bg-primary px-3 py-2 font-semibold wrap-anywhere text-primary-foreground">{title || "Chủ đề trung tâm"}</p>
      {branchList(null)}
    </div>
  </div>
}

export function MindMapEditor({ initial, editable, canExport, busy, save, close }: {
  initial: MindMap | MindMapInput; editable: boolean; canExport: boolean; busy: boolean
  save: (input: MindMapInput, current?: Pick<MindMap, "id" | "revision">) => Promise<MindMap | undefined>; close: () => void
}) {
  const [title, setTitle] = useState(initial.title)
  const [branches, setBranches] = useState(initial.branches)
  const [saved, setSaved] = useState(initial)
  const [active, select] = useState<string | undefined>(initial.branches[0]?.id)
  const [tab, setTab] = useState("outline")
  const [error, setError] = useState("")
  const fieldRefs = useRef(new Map<string, HTMLInputElement>())
  const focusId = useRef<string | null>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const rows = mindOutline(branches)
  const selected = rows.find(({ branch }) => branch.id === active)
  const dirty = title !== saved.title || branches !== saved.branches
  const full = branches.length >= maxMindMapBranches
  const disabled = busy || !editable

  useLayoutEffect(() => {
    if (focusId.current && tab === "outline") {
      const field = fieldRefs.current.get(focusId.current)
      field?.focus()
      field?.select()
      focusId.current = null
    }
  })

  function edit(id: string, patch: Pick<Partial<MindBranch>, "title" | "body">) {
    setBranches((previous) => previous.map((branch) => branch.id === id ? { ...branch, ...patch } : branch))
  }

  function add(mode: "child" | "sibling" | "root", row = selected) {
    if (disabled || full || (mode === "child" && (!row || row.depth >= maxMindMapDepth))) return
    const id = crypto.randomUUID()
    const parentId = mode === "root" || !row ? null : mode === "child" ? row.branch.id : row.branch.parentId
    const branch = { id, parentId, title: "Nhánh mới", body: "" }
    setBranches((previous) => {
      if (mode !== "sibling" || !row) return [...previous, branch]
      const location = previous.findIndex((item) => item.id === row.branch.id) + 1
      return [...previous.slice(0, location), branch, ...previous.slice(location)]
    })
    select(id)
    setTab("outline")
    focusId.current = id
  }

  async function persist() {
    if (disabled) return
    const result = mindMapInput.safeParse({ title, branches })
    if (!result.success) {
      setError(result.error.issues[0].message)
      return
    }
    setError("")
    const map = await save(result.data, "id" in saved ? saved : undefined)
    if (map) {
      setSaved(map)
      setTitle(map.title)
      setBranches(map.branches)
    }
  }

  function shortcut(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229) return
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && editable) {
      event.preventDefault()
      void persist()
    }
  }

  return (
    <div className="space-y-4" onKeyDown={shortcut}>
      <div className="flex flex-wrap items-center gap-2">
        {dirty ? <MindMapConfirm title="Bỏ thay đổi chưa lưu?" description="Các chỉnh sửa kể từ lần lưu gần nhất sẽ bị mất." action={close}
          trigger={<Button variant="outline" ref={backRef} disabled={busy}><ArrowLeftIcon />Danh sách</Button>} />
          : <Button variant="outline" ref={backRef} disabled={busy} onClick={close}><ArrowLeftIcon />Danh sách</Button>}
        {canExport && "id" in saved && !!saved.branches.length && !dirty && <Button variant="outline" asChild>
          <a href={mindMapWordUrl(saved.id)} download><FileDownIcon />Xuất Word</a>
        </Button>}
        {editable && <Button className="ml-auto" disabled={busy || (!dirty && "id" in saved)} onClick={() => void persist()}><SaveIcon />Lưu sơ đồ</Button>}
      </div>
      {error && <Alert variant="destructive">{error}</Alert>}
      <Label className="grid gap-2">Chủ đề trung tâm
        <Input maxLength={160} placeholder="Tên sơ đồ tư duy" value={title} readOnly={!editable} disabled={busy} onChange={(event) => setTitle(event.target.value)} />
      </Label>
      {editable && <p className="text-xs text-muted-foreground">Trong ô tên nhánh, <kbd>Tab</kbd> thêm nhánh con, <kbd>Enter</kbd> thêm nhánh ngang hàng, <kbd>Esc</kbd> thoát ô. <kbd>Ctrl</kbd>+<kbd>S</kbd> lưu sơ đồ.</p>}
      <Tabs value={tab} onValueChange={setTab}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TabsList><TabsTrigger value="outline"><ListTreeIcon />Dàn ý</TabsTrigger><TabsTrigger value="diagram"><GitBranchIcon />Sơ đồ</TabsTrigger></TabsList>
          {editable && <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy || full} onClick={() => add("root")}><PlusIcon />Nhánh cấp 1</Button>
            <Button size="sm" variant="outline" disabled={busy || full || !selected || selected.depth >= maxMindMapDepth} onClick={() => add("child")}><CornerDownRightIcon />Nhánh con</Button>
            <Button size="sm" variant="outline" disabled={busy || full || !selected} onClick={() => add("sibling")}><PlusIcon />Nhánh ngang hàng</Button>
          </div>}
        </div>
        <TabsContent value="outline">
          <div className="grid gap-3 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <div className="max-h-[60vh] space-y-1 overflow-auto rounded-lg border p-2">
              {rows.length ? rows.map((row) => (
                <div key={row.branch.id} className={cn("flex items-center gap-2 rounded-md p-1", active === row.branch.id && "bg-muted")}
                  style={{ paddingInlineStart: 4 + (row.depth - 1) * 10 }}>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{row.number}</span>
                  <Input aria-label={`Tên nhánh ${row.number}`} value={row.branch.title} maxLength={160}
                    readOnly={!editable} disabled={busy} className="min-w-0"
                    ref={(node) => { if (node) fieldRefs.current.set(row.branch.id, node); else fieldRefs.current.delete(row.branch.id) }}
                    onFocus={() => select(row.branch.id)} onChange={(event) => edit(row.branch.id, { title: event.target.value })}
                    onKeyDown={(event) => {
                      if (event.nativeEvent.isComposing || event.keyCode === 229) return
                      if (event.key === "Escape") { event.preventDefault(); backRef.current?.focus() }
                      if (disabled || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
                      if (event.key === "Enter" && !full) { event.preventDefault(); add("sibling", row) }
                      if (event.key === "Tab" && !full && row.depth < maxMindMapDepth) { event.preventDefault(); add("child", row) }
                    }} />
                </div>
              )) : <p className="p-3 text-sm text-muted-foreground">Chưa có nhánh nào.</p>}
            </div>
            {selected && <div className="space-y-2 rounded-lg border p-3">
              <Label className="grid gap-2">Nội dung nhánh {selected.number}
                <Textarea value={selected.branch.body} maxLength={1200} readOnly={!editable} disabled={busy}
                  className="min-h-36" onChange={(event) => edit(selected.branch.id, { body: event.target.value })} />
              </Label>
              {editable && <MindMapConfirm title="Xóa nhánh?" description="Nhánh đang chọn và các nhánh con sẽ bị xóa khỏi sơ đồ."
                trigger={<Button size="sm" variant="outline" disabled={busy}><Trash2Icon />Xóa nhánh</Button>} action={() => {
                  const remove = new Set(rows.filter((row) => row.branch.id === selected.branch.id || row.parents.includes(selected.branch.id)).map((row) => row.branch.id))
                  setBranches((previous) => previous.filter((branch) => !remove.has(branch.id)))
                  select(selected.branch.parentId ?? rows.find((row) => !remove.has(row.branch.id))?.branch.id)
                }} />}
            </div>}
          </div>
        </TabsContent>
        <TabsContent value="diagram">
          <Diagram title={title} branches={branches} selected={active} open={(id) => { select(id); setTab("outline"); focusId.current = id }} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
