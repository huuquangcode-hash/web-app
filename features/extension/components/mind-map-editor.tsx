"use client"

import { ArrowDownIcon, ArrowLeftIcon, ArrowUpIcon, CornerDownRightIcon, FileDownIcon, GitBranchIcon, ListTreeIcon, PencilIcon, PlusIcon, Redo2Icon, SaveIcon, Trash2Icon, Undo2Icon } from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react"

import { Alert } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

import { maxMindBranchTitleLength, maxMindMapBranches, maxMindMapDepth, maxMindMapTitleLength, mindBranchesByParent, mindMapInput, mindOutline, mindRootId, type MindMap, type MindMapInput } from "../data/mind-map"
import { mindRootSide, moveMindBranch, type BranchPlacement } from "../data/mind-map-canvas"
import { MindMapCanvas } from "./mind-map-canvas"

export const mindMapWordUrl = (id: string) => `/api/extension/mind-maps/word?${new URLSearchParams({ id })}`
export const mindMapFileUrl = (id: string) => `/api/extension/mind-maps/file?${new URLSearchParams({ id })}`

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

type MindMapSave = (input: MindMapInput, current?: Pick<MindMap, "id" | "revision">) => Promise<MindMap>
type History = { present: MindMapInput; past: MindMapInput[]; future: MindMapInput[] }

export function MindMapEditor({ initial, editable: initialEditable, canUpdate, canExport, save, close }: {
  initial: MindMap | MindMapInput; editable: boolean; canUpdate: boolean; canExport: boolean; save: MindMapSave; close: () => void
}) {
  const [history, setHistory] = useState<History>({ present: initial, past: [], future: [] })
  const draft = history.present
  const [synced, setSynced] = useState<{ snapshot: MindMapInput; map?: MindMap }>({ snapshot: initial, map: "id" in initial ? initial : undefined })
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<{ snapshot: MindMapInput; message: string }>()
  const [activeId, select] = useState(mindRootId)
  const [editing, setEditing] = useState<string | undefined>(initialEditable && !initial.title ? mindRootId : undefined)
  const [tab, setTab] = useState("diagram")
  const [notes, setNotes] = useState(false)
  const [collapseOverrides, setCollapseOverrides] = useState<ReadonlyMap<string, boolean>>(() => new Map())
  const writing = useRef(false)
  const deleteTrigger = useRef<HTMLButtonElement>(null)
  const [showValidation, setShowValidation] = useState(false)
  const rows = useMemo(() => mindOutline(draft.branches), [draft.branches])
  const children = useMemo(() => mindBranchesByParent(draft.branches), [draft.branches])
  const collapsed = useMemo(() => {
    const closed = new Set(draft.branches.filter((branch) => branch.collapsed).map(({ id }) => id))
    if (draft.rootCollapsed) closed.add(mindRootId)
    for (const [id, value] of collapseOverrides) {
      if (value) closed.add(id)
      else closed.delete(id)
    }
    return closed
  }, [draft.branches, draft.rootCollapsed, collapseOverrides])
  const selected = rows.find(({ branch }) => branch.id === activeId)
  const active = selected?.branch.id ?? mindRootId
  const dirty = draft !== synced.snapshot
  const needsSave = dirty || !synced.map
  const editable = synced.map ? canUpdate : initialEditable && (!saving || canUpdate)
  const parsed = useMemo(() => mindMapInput.safeParse(draft), [draft])
  const validation = !parsed.success && (showValidation || dirty || !!draft.title.trim()) ? parsed.error.issues[0].message : ""
  const full = draft.branches.length >= maxMindMapBranches
  const canAddChild = editable && !full && (selected?.depth ?? 0) < maxMindMapDepth
  const siblings = selected ? children.get(selected.branch.parentId) ?? [] : []
  const siblingIndex = selected ? siblings.findIndex(({ id }) => id === active) : -1

  const persist = useCallback(async () => {
    if (!editable || !needsSave || writing.current) return
    if (!parsed.success) { setShowValidation(true); return }
    writing.current = true
    setSaving(true)
    setFailure(undefined)
    try {
      const map = await save(parsed.data, synced.map)
      setSynced({ snapshot: draft, map })
    } catch (error) {
      setFailure({ snapshot: draft, message: error instanceof Error ? error.message : "Chưa lưu được sơ đồ." })
    } finally {
      writing.current = false
      setSaving(false)
    }
  }, [draft, editable, needsSave, parsed, save, synced.map])

  useEffect(() => {
    if (!editable || !needsSave || !parsed.success || saving || failure?.snapshot === draft) return
    const timer = window.setTimeout(() => void persist(), 650)
    return () => window.clearTimeout(timer)
  }, [draft, editable, failure, needsSave, parsed.success, persist, saving])

  useEffect(() => {
    if (!dirty && !saving) return
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = "" }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty, saving])

  function change(apply: (before: MindMapInput) => MindMapInput) {
    if (!editable) return
    setHistory((state) => {
      const present = apply(state.present)
      return present === state.present ? state : { present, past: [...state.past.slice(-49), state.present], future: [] }
    })
  }

  function historyStep(redo: boolean) {
    if (!editable) return
    setHistory((state) => {
      const next = redo ? state.future[0] : state.past.at(-1)
      if (!next) return state
      return redo ? { present: next, past: [...state.past, state.present], future: state.future.slice(1) }
        : { present: next, past: state.past.slice(0, -1), future: [state.present, ...state.future] }
    })
  }

  function expand(id: string) {
    if (collapsed.has(id)) setCollapseOverrides((previous) => new Map(previous).set(id, false))
  }

  function toggleCollapse() {
    const nextValue = !collapsed.has(active)
    if (!editable) {
      setCollapseOverrides((previous) => new Map(previous).set(active, nextValue))
      return
    }
    setCollapseOverrides((previous) => {
      if (!previous.has(active)) return previous
      const next = new Map(previous)
      next.delete(active)
      return next
    })
    change((before) => active === mindRootId ? { ...before, rootCollapsed: nextValue } : {
      ...before,
      branches: before.branches.map((branch) => branch.id === active ? { ...branch, collapsed: nextValue } : branch),
    })
  }

  function focusBranch(id: string) {
    const row = rows.find(({ branch }) => branch.id === id)
    if (row) expand(mindRootId)
    for (const parent of row?.parents ?? []) expand(parent)
    select(id)
  }

  function add(mode: "child" | "sibling", id = active) {
    const row = rows.find(({ branch }) => branch.id === id)
    if (!editable || full || (mode === "child" && (row?.depth ?? 0) >= maxMindMapDepth) || (mode === "sibling" && !row)) return
    const branch = { id: crypto.randomUUID(), parentId: mode === "child" ? row?.branch.id ?? null : row?.branch.parentId ?? null, title: "Nhánh mới", body: "" }
    change((before) => {
      const position = mode === "child" ? before.branches.length : before.branches.findIndex((item) => item.id === id) + 1
      return { ...before, branches: [...before.branches.slice(0, position), branch, ...before.branches.slice(position)] }
    })
    expand(id)
    select(branch.id)
    setTab("diagram")
    setEditing(branch.id)
  }

  function move(id: string, target: string | null, placement: BranchPlacement) {
    const branches = moveMindBranch(draft.branches, id, target, placement)
    if (!branches || branches === draft.branches) return
    change((before) => ({ ...before, branches }))
    if (placement === "child" && target) expand(target)
    select(id)
  }

  function remove(id: string) {
    const row = rows.find(({ branch }) => branch.id === id)
    if (!row) return
    const removed = new Set(rows.filter(({ branch, parents }) => branch.id === id || parents.includes(id)).map(({ branch }) => branch.id))
    change((before) => ({ ...before, branches: before.branches.filter(({ id }) => !removed.has(id)) }))
    select(row.branch.parentId ?? mindRootId)
  }

  function updateTitle(id: string, value: string) {
    if (id === mindRootId) change((before) => before.title === value ? before : { ...before, title: value })
    else change((before) => before.branches.find((item) => item.id === id)?.title === value ? before : {
      ...before, branches: before.branches.map((branch) => branch.id === id ? { ...branch, title: value } : branch),
    })
  }

  function shortcut(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.keyCode === 229 || !(event.ctrlKey || event.metaKey)) return
    const key = event.key.toLowerCase()
    if (!editable) return
    if (key === "s") { event.preventDefault(); void persist() }
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return
    if (key === "z" || key === "y") { event.preventDefault(); historyStep(key === "y" || event.shiftKey) }
  }

  function keyOnCard(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
    const row = rows.find(({ branch }) => branch.id === id)
    const roots = children.get(null) ?? []
    const parent = row?.branch.parentId ?? mindRootId
    const sideIndex = row ? roots.findIndex(({ id }) => id === (row.parents[0] ?? row.branch.id)) : 0
    const left = mindRootSide(draft.layout, sideIndex) === -1
    const neighbours = row ? children.get(row.branch.parentId) ?? [] : []
    const index = neighbours.findIndex((branch) => branch.id === id)
    let destination: string | undefined
    switch (event.key) {
      case "Tab":
        if (!editable || full || (row?.depth ?? 0) >= maxMindMapDepth) return
        event.preventDefault(); add("child", id); return
      case "Enter":
        if (!editable || full || !row) return
        event.preventDefault(); add("sibling", id); return
      case "Delete":
        if (!editable || !row || id !== active || event.repeat) return
        event.preventDefault()
        deleteTrigger.current?.click()
        return
      case " ":
      case "F2":
        if (!editable) return
        event.preventDefault(); setEditing(id); return
      case "ArrowUp": destination = neighbours[index - 1]?.id; break
      case "ArrowDown": destination = neighbours[index + 1]?.id; break
      case "ArrowLeft": destination = row ? left ? children.get(id)?.[0]?.id : parent : roots.find((_, index) => mindRootSide(draft.layout, index) === -1)?.id; break
      case "ArrowRight": destination = row ? left ? parent : children.get(id)?.[0]?.id : roots[0]?.id; break
      default: return
    }
    event.preventDefault()
    if (destination) focusBranch(destination)
  }

  const exportable = canExport && !editing && !dirty && !saving ? synced.map : undefined
  const back = <Button variant="outline" size="sm" disabled={saving}><ArrowLeftIcon />Danh sách</Button>
  const canCollapse = !!children.get(selected?.branch.id ?? null)?.length

  return (
    <Sheet open>
      <SheetContent showCloseButton={false} onEscapeKeyDown={(event) => event.preventDefault()}
        className="gap-0 border-0 bg-background data-[side=right]:w-full data-[side=right]:sm:max-w-none">
        <SheetTitle className="sr-only">Trình chỉnh sửa Sơ đồ tư duy</SheetTitle>
        <SheetDescription className="sr-only">Chỉnh sửa ngay trên khung vẽ hoặc trong dàn ý.</SheetDescription>
        <div className="flex min-h-0 flex-1 flex-col" onKeyDown={shortcut}>
          <Tabs value={tab} onValueChange={(value) => { setEditing(undefined); setTab(value) }} className="min-h-0 flex-1 gap-0">
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b p-2">
              {dirty ? <MindMapConfirm trigger={back} title="Bỏ thay đổi chưa lưu?" description="Các thay đổi sau lần tự lưu gần nhất sẽ bị mất." action={close} />
                : <Button variant="outline" size="sm" disabled={saving} onClick={close}><ArrowLeftIcon />Danh sách</Button>}
              <TabsList><TabsTrigger value="diagram"><GitBranchIcon />Sơ đồ</TabsTrigger><TabsTrigger value="outline"><ListTreeIcon />Dàn ý</TabsTrigger></TabsList>
              {tab === "diagram" && <ToggleGroup type="single" aria-label="Bố cục sơ đồ" value={draft.layout} disabled={!editable} variant="outline" size="sm" spacing={0}
                onValueChange={(layout) => {
                  if (layout === "balanced" || layout === "right") change((before) => ({ ...before, layout }))
                }}>
                <ToggleGroupItem value="balanced">Hai bên</ToggleGroupItem>
                <ToggleGroupItem value="right">Sang phải</ToggleGroupItem>
              </ToggleGroup>}
              <span className="min-w-0 max-w-44 truncate px-1 font-medium sm:max-w-64" title={draft.title}>{draft.title || "Sơ đồ mới"}</span>
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {editable && <span role="status" className="text-xs text-muted-foreground">{saving ? "Đang lưu…" : failure ? "Lưu chưa thành công" : needsSave ? "Chưa lưu" : "Đã lưu"}</span>}
                {editable && <Button variant="outline" size="sm" disabled={saving || !needsSave} onClick={() => void persist()}><SaveIcon />{failure ? "Thử lưu lại" : "Lưu"}</Button>}
                {exportable && <Button variant="outline" size="sm" asChild><a href={mindMapFileUrl(exportable.id)} download><FileDownIcon />Xuất .mindmap</a></Button>}
                {!!exportable?.branches.length && <Button variant="outline" size="sm" asChild><a href={mindMapWordUrl(exportable.id)} download><FileDownIcon />Xuất Word</a></Button>}
              </div>
            </div>
            {editable && <div className="flex shrink-0 flex-wrap items-center gap-1 border-b px-2 py-1.5">
              <Button size="sm" variant="ghost" disabled={!canAddChild} onClick={() => add("child")}><CornerDownRightIcon />Nhánh con</Button>
              <Button size="sm" variant="ghost" disabled={!selected || full} onClick={() => add("sibling")}><PlusIcon />Cùng cấp</Button>
              <Button size="icon-sm" variant="ghost" title="Sửa tên" aria-label="Sửa tên đã chọn" onClick={() => { setTab("diagram"); setEditing(active) }}><PencilIcon /></Button>
              <Button size="icon-sm" variant="ghost" disabled={!history.past.length} title="Hoàn tác" aria-label="Hoàn tác" onClick={() => historyStep(false)}><Undo2Icon /></Button>
              <Button size="icon-sm" variant="ghost" disabled={!history.future.length} title="Làm lại" aria-label="Làm lại" onClick={() => historyStep(true)}><Redo2Icon /></Button>
              <Button size="icon-sm" variant="ghost" disabled={siblingIndex <= 0} title="Đưa nhánh lên" aria-label="Đưa nhánh lên" onClick={() => move(active, siblings[siblingIndex - 1].id, "before")}><ArrowUpIcon /></Button>
              <Button size="icon-sm" variant="ghost" disabled={siblingIndex < 0 || siblingIndex >= siblings.length - 1} title="Đưa nhánh xuống" aria-label="Đưa nhánh xuống" onClick={() => move(active, siblings[siblingIndex + 1].id, "after")}><ArrowDownIcon /></Button>
              {selected && <MindMapConfirm title="Xóa nhánh?" description="Nhánh đang chọn và các nhánh con sẽ bị xóa khỏi sơ đồ."
                trigger={<Button ref={deleteTrigger} size="icon-sm" variant="ghost" title="Xóa nhánh (Delete)" aria-label="Xóa nhánh" aria-keyshortcuts="Delete"><Trash2Icon /></Button>}
                action={() => remove(active)} />}
            </div>}
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-2 py-1 text-xs text-muted-foreground">
              {tab === "diagram" && <span className="mr-auto">
                Cuộn chuột để thu phóng · Giữ con lăn để di chuyển
                {editable && <> · Tab thêm nhánh con · Enter thêm cùng cấp · Delete xóa nhánh · Nhấp đúp để sửa · Kéo thả để sắp xếp · Đặt <code>- </code>đầu tên để xuất thành nội dung Word</>}
              </span>}
              {canCollapse && <Button size="sm" variant="ghost" onClick={toggleCollapse}>{collapsed.has(active) ? "Mở nhánh" : "Thu gọn nhánh"}</Button>}
              {selected && tab === "diagram" && <Button size="sm" variant="outline" aria-pressed={notes} onClick={() => setNotes(!notes)}>Nội dung nhánh</Button>}
            </div>
            {(failure || validation) && <Alert className="shrink-0 rounded-none" variant="destructive">{validation || failure?.message}</Alert>}
            <TabsContent value="diagram" className="relative min-h-0 data-[state=active]:flex">
              <MindMapCanvas draft={draft} active={active} editing={editing} editable={editable} collapsed={collapsed}
                select={focusBranch} beginEdit={(id) => { if (editable) { select(id); setEditing(id) } }}
                finishEdit={(value) => { if (editing && value !== undefined) updateTitle(editing, value); setEditing(undefined) }}
                keyOnCard={keyOnCard} move={move} />
              {notes && selected && <div className="absolute top-3 right-3 z-10 max-h-[calc(100%-1.5rem)] w-[min(24rem,90%)] space-y-2 overflow-y-auto rounded-lg border bg-background p-3 shadow-sm">
                <p className="font-semibold whitespace-pre-wrap wrap-anywhere">{selected.branch.title}</p>
                <Label className="grid gap-2">Nội dung nhánh {selected.heading?.number}
                  <Textarea value={selected.branch.body} maxLength={1200} readOnly={!editable} className="min-h-32 resize-none wrap-anywhere"
                    onChange={(event) => change((before) => ({ ...before, branches: before.branches.map((branch) => branch.id === active ? { ...branch, body: event.target.value } : branch) }))} />
                </Label>
              </div>}
            </TabsContent>
            <TabsContent value="outline" className="min-h-0 overflow-auto p-3">
              <div className="mx-auto max-w-5xl space-y-3">
                <Label className="grid gap-2">Chủ đề trung tâm
                  <Textarea className="min-h-9 resize-none wrap-anywhere" value={draft.title} maxLength={maxMindMapTitleLength} readOnly={!editable} onChange={(event) => updateTitle(mindRootId, event.target.value)} />
                </Label>
                {rows.map((row, index) => <section key={row.branch.id} className={cn("space-y-2 border-l p-2", active === row.branch.id && "border-primary")}
                  style={{ marginInlineStart: (row.depth - 1) * 12, ...(row.branch.color ? { borderLeftWidth: 3, borderLeftColor: row.branch.color } : {}) }}>
                  <Label className="flex items-start gap-2"><span className="max-w-1/3 wrap-anywhere text-xs text-muted-foreground">{row.heading?.number ?? "Nội dung"}</span>
                    <Textarea className="min-h-9 min-w-0 resize-none wrap-anywhere" aria-label={`Tên nhánh, dòng ${index + 1}`} value={row.branch.title} maxLength={maxMindBranchTitleLength}
                      readOnly={!editable} onFocus={() => select(row.branch.id)} onChange={(event) => updateTitle(row.branch.id, event.target.value)} />
                  </Label>
                  <Textarea className="resize-none wrap-anywhere" aria-label={`Nội dung nhánh, dòng ${index + 1}`} placeholder="Nội dung nhánh" value={row.branch.body} maxLength={1200} readOnly={!editable}
                    onFocus={() => select(row.branch.id)} onChange={(event) => change((before) => ({
                      ...before, branches: before.branches.map((branch) => branch.id === row.branch.id ? { ...branch, body: event.target.value } : branch),
                    }))} />
                </section>)}
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </SheetContent>
    </Sheet>
  )
}
