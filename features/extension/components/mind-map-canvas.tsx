"use client"

import { DndContext, DragOverlay, PointerSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core"
import { GripVerticalIcon, MaximizeIcon, MinusIcon, PlusIcon } from "lucide-react"
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { cn } from "@/lib/utils"

import { maxMindBranchTitleLength, maxMindMapTitleLength, mindRootId, type MindMapInput } from "../data/mind-map"
import { layoutMindMap, mindCardWidth, minMindCardHeight, type BranchPlacement, type MindCard } from "../data/mind-map-canvas"

type View = { x: number; y: number; zoom: number }
type CanvasProps = {
  draft: MindMapInput; active: string; editing?: string; editable: boolean; collapsed: ReadonlySet<string>
  select: (id: string) => void; beginEdit: (id: string) => void; finishEdit: (text?: string) => void
  keyOnCard: (event: KeyboardEvent<HTMLButtonElement>, id: string) => void
  move: (id: string, target: string | null, placement: BranchPlacement) => void
}

const minZoom = 0.12
const maxZoom = 3
const clampZoom = (zoom: number) => Math.max(minZoom, Math.min(maxZoom, zoom))

function DropZone({ id, placement, root, dragging }: { id: string; placement: BranchPlacement; root: boolean; dragging: boolean }) {
  const { setNodeRef, isOver } = useDroppable({
    id: `${id}:${placement}`, data: { id, placement }, disabled: !dragging,
  })
  const position = root ? "inset-0" : { before: "inset-x-0 top-0 h-1/4", child: "inset-x-0 top-1/4 h-1/2", after: "inset-x-0 bottom-0 h-1/4" }[placement]
  return <div ref={setNodeRef} aria-hidden="true" className={cn("pointer-events-none absolute z-10 rounded-md", position,
    isOver && "bg-primary/15 ring-2 ring-primary")} />
}

function InlineTitle({ title, maxLength, finish }: { title: string; maxLength: number; finish: (value?: string) => void }) {
  const [value, setValue] = useState(title)
  const committed = useRef(false)
  function done(text?: string) {
    if (committed.current) return
    committed.current = true
    finish(text)
  }
  return <Textarea className="min-h-10 w-full resize-none border-primary bg-background wrap-anywhere text-foreground" autoFocus aria-label="Sửa tên nhánh" maxLength={maxLength}
    value={value} onFocus={(event) => { event.currentTarget.setSelectionRange(value.length, value.length) }}
    onChange={(event) => setValue(event.target.value)} onBlur={() => done(value)}
    onKeyDown={(event) => {
      if (event.nativeEvent.isComposing || event.keyCode === 229) return
      if ((event.key === "Enter" && !event.shiftKey) || event.key === "Escape") {
        event.preventDefault()
        event.stopPropagation()
        done(event.key === "Enter" ? value : undefined)
      }
    }} />
}

function CanvasCard({ card, root, title, active, editing, editable, dragging, collapsed, select, beginEdit, finishEdit, keyOnCard, register, registerCard }: {
  card: MindCard; root: MindCard; title: string; active: boolean; editing: boolean; editable: boolean; dragging: boolean; collapsed: boolean
  select: () => void; beginEdit: () => void; finishEdit: CanvasProps["finishEdit"]; keyOnCard: (event: KeyboardEvent<HTMLButtonElement>) => void
  register: (node: HTMLButtonElement | null) => void
  registerCard: (id: string, node: HTMLDivElement | null) => void
}) {
  const isRoot = !card.branch
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({ id: card.id, disabled: !editable || isRoot || editing })
  const setCardRef = useCallback((node: HTMLDivElement | null) => {
    setNodeRef(node)
    registerCard(card.id, node)
  }, [card.id, registerCard, setNodeRef])
  const body = card.branch?.body
  const branchColor = card.branch?.color
  const content = body && <span className="mt-1 block text-xs leading-relaxed font-normal whitespace-pre-wrap wrap-anywhere">{body}</span>
  return (
    <div
      ref={setCardRef}
      data-card-id={card.id}
      style={{
        left: card.x - root.x - mindCardWidth / 2,
        top: card.y - root.y - card.height / 2,
        width: mindCardWidth,
        minHeight: minMindCardHeight,
        ...(branchColor && !isRoot ? { borderLeftWidth: 4, borderLeftColor: branchColor } : {}),
      }}
      className={cn("absolute flex items-stretch rounded-xl border bg-card shadow-sm", isRoot && "border-primary bg-primary text-primary-foreground",
        !isRoot && active && "border-primary ring-2 ring-primary/30", isDragging && "opacity-35")}>
      {editing ? <div className="w-full p-2"><InlineTitle key={card.id} title={title} maxLength={isRoot ? maxMindMapTitleLength : maxMindBranchTitleLength} finish={finishEdit} />{content}</div> : <>
        {!isRoot && editable && <Button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners}
          variant="ghost" size="icon-sm" tabIndex={-1} title="Kéo nhánh" aria-label={`Kéo nhánh ${title}`}
          className="m-1 mt-2 self-start touch-none cursor-grab text-muted-foreground active:cursor-grabbing"><GripVerticalIcon /></Button>}
        <button data-map-node={card.id} ref={register} type="button" tabIndex={active ? 0 : -1} aria-pressed={active}
          className="min-w-0 flex-1 rounded-lg px-2 py-2.5 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
          title={title} onClick={select} onDoubleClick={beginEdit} onKeyDown={keyOnCard}>
          <span className="block whitespace-pre-wrap wrap-anywhere">{title || "Chủ đề trung tâm"}</span>
          {content}
          {collapsed && <span className="mt-1 block text-xs opacity-70">Đã thu gọn</span>}
        </button>
      </>}
      {dragging && <>
        {!isRoot && <DropZone id={card.id} placement="before" dragging root={false} />}
        <DropZone id={card.id} placement="child" dragging root={isRoot} />
        {!isRoot && <DropZone id={card.id} placement="after" dragging root={false} />}
      </>}
    </div>
  )
}

function Connector({ from, to, root }: { from: MindCard; to: MindCard; root: MindCard }) {
  const y1 = from.y - root.y
  const y2 = to.y - root.y
  const x1 = from.x - root.x + to.side * mindCardWidth / 2
  const x2 = to.x - root.x - to.side * mindCardWidth / 2
  const middle = (x1 + x2) / 2
  return <div aria-hidden="true" className="pointer-events-none">
    <span className="absolute h-px bg-primary/30" style={{ top: y1, left: Math.min(x1, middle), width: Math.abs(middle - x1) + 1 }} />
    <span className="absolute w-px bg-primary/30" style={{ top: Math.min(y1, y2), left: middle, height: Math.abs(y1 - y2) + 1 }} />
    <span className="absolute h-px bg-primary/30" style={{ top: y2, left: Math.min(middle, x2), width: Math.abs(x2 - middle) + 1 }} />
  </div>
}

export function MindMapCanvas(props: CanvasProps) {
  const viewport = useRef<HTMLDivElement>(null)
  const nodes = useRef(new Map<string, HTMLButtonElement>())
  const cardNodes = useRef(new Map<string, HTMLDivElement>())
  const observer = useRef<ResizeObserver>(null)
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(() => new Map())
  const pan = useRef<{ pointer: number; x: number; y: number; origin: View } | null>(null)
  const [panning, setPanning] = useState(false)
  const [view, setView] = useState<View>()
  const [dragged, setDragged] = useState<string>()
  const dndId = useId()
  const direction = props.draft.layout
  const previousDirection = useRef(direction)
  const layout = useMemo(() => layoutMindMap(props.draft.branches, props.collapsed, direction, heights), [props.draft.branches, props.collapsed, direction, heights])
  const root = layout.cards[0]
  const cards = new Map(layout.cards.map((card) => [card.id, card]))
  const activeCard = layout.cards.find((card) => card.id === props.active)
  const activeX = activeCard ? activeCard.x - root.x : 0
  const activeY = activeCard ? activeCard.y - root.y : 0
  const activeHeight = activeCard?.height ?? root.height
  const ready = view !== undefined
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const registerCard = useCallback((id: string, node: HTMLDivElement | null) => {
    const previous = cardNodes.current.get(id)
    if (previous) observer.current?.unobserve(previous)
    if (node) {
      cardNodes.current.set(id, node)
      observer.current?.observe(node)
    } else cardNodes.current.delete(id)
  }, [])

  useLayoutEffect(() => {
    const resize = new ResizeObserver((entries) => {
      const changes = entries.map(({ target }) => {
        const element = target as HTMLDivElement
        return [element.dataset.cardId!, Math.max(minMindCardHeight, element.offsetHeight)] as const
      })
      setHeights((previous) => changes.every(([id, height]) => previous.get(id) === height) ? previous : new Map([...previous, ...changes]))
    })
    observer.current = resize
    for (const node of cardNodes.current.values()) resize.observe(node)
    return () => { resize.disconnect(); observer.current = null }
  }, [])

  function fit() {
    const el = viewport.current
    if (!el) return
    const zoom = clampZoom(Math.min(1, el.clientWidth / layout.width, el.clientHeight / layout.height))
    setView({ x: el.clientWidth / 2 + (root.x - layout.width / 2) * zoom, y: el.clientHeight / 2, zoom })
  }

  useLayoutEffect(() => {
    const el = viewport.current
    if (!el) return
    const zoom = clampZoom(Math.min(1, el.clientWidth / layout.width, el.clientHeight / layout.height))
    const switched = previousDirection.current !== direction
    previousDirection.current = direction
    setView((current) => current && !switched ? current : { x: el.clientWidth / 2 + (root.x - layout.width / 2) * zoom, y: el.clientHeight / 2, zoom })
  }, [direction, layout.width, layout.height, root.x])

  useLayoutEffect(() => {
    const el = viewport.current
    if (!el || !ready) return
    if (!props.editing) nodes.current.get(props.active)?.focus({ preventScroll: true })
    setView((current) => {
      if (!current) return current
      const screenX = current.x + activeX * current.zoom
      const screenY = current.y + activeY * current.zoom
      const guardX = Math.min(el.clientWidth / 2, mindCardWidth * current.zoom / 2 + 12)
      const guardY = Math.min(el.clientHeight / 2, activeHeight * current.zoom / 2 + 12)
      const targetX = Math.max(guardX, Math.min(el.clientWidth - guardX, screenX))
      const targetY = Math.max(guardY, Math.min(el.clientHeight - guardY, screenY))
      return targetX === screenX && targetY === screenY ? current : { ...current, x: current.x + targetX - screenX, y: current.y + targetY - screenY }
    })
  }, [activeX, activeY, activeHeight, props.active, props.editing, ready])

  const zoomAt = useCallback((zoom: number, x: number, y: number) => {
    setView((previous) => {
      if (!previous) return previous
      const next = clampZoom(previous.zoom * zoom)
      const scale = next / previous.zoom
      return { zoom: next, x: x - (x - previous.x) * scale, y: y - (y - previous.y) * scale }
    })
  }, [])

  useEffect(() => {
    const el = viewport.current
    if (!el) return
    function wheel(event: WheelEvent) {
      if (!el) return
      if (event.target instanceof HTMLTextAreaElement && event.target.scrollHeight > event.target.clientHeight) return
      event.preventDefault()
      const rawDelta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaMode === 2 ? event.deltaY * 100 : event.deltaY
      if (!rawDelta) return
      const delta = Math.max(-240, Math.min(240, rawDelta))
      const rect = el.getBoundingClientRect()
      zoomAt(Math.exp(-delta * 0.0012), event.clientX - rect.left, event.clientY - rect.top)
    }
    el.addEventListener("wheel", wheel, { passive: false })
    return () => el.removeEventListener("wheel", wheel)
  }, [zoomAt])

  function startPan(event: PointerEvent<HTMLDivElement>) {
    if (!view) return
    const isMiddleButton = event.button === 1
    const isBackgroundLeftClick = event.button === 0 && event.target === event.currentTarget
    if (!isMiddleButton && !isBackgroundLeftClick) return
    if (isMiddleButton) event.preventDefault()
    pan.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, origin: view }
    setPanning(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function stopPan(event?: PointerEvent<HTMLDivElement>) {
    if (event && pan.current && pan.current.pointer !== event.pointerId) return
    if (event && pan.current && event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    pan.current = null
    setPanning(false)
  }

  function zoomCenter(scale: number) {
    const el = viewport.current
    if (el) zoomAt(scale, el.clientWidth / 2, el.clientHeight / 2)
  }

  return (
    <DndContext id={dndId} sensors={sensors} collisionDetection={pointerWithin} autoScroll={false}
      onDragStart={({ active }) => { setDragged(String(active.id)); props.select(String(active.id)) }}
      onDragCancel={() => setDragged(undefined)}
      onDragEnd={({ active, over }) => {
        setDragged(undefined)
        const target = over?.data.current as { id: string; placement: BranchPlacement } | undefined
        if (target) props.move(String(active.id), target.id === mindRootId ? null : target.id, target.placement)
      }}>
      <div className="relative min-h-0 flex-1">
        <div ref={viewport} aria-label="Khung vẽ sơ đồ tư duy" role="region"
          className={cn(
            "absolute inset-0 touch-none overflow-hidden bg-muted/30 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:20px_20px]",
            panning && "cursor-grabbing select-none",
          )}
          onMouseDown={(event) => { if (event.button === 1) event.preventDefault() }}
          onAuxClick={(event) => { if (event.button === 1) event.preventDefault() }}
          onPointerDown={startPan}
          onPointerMove={(event) => {
            const drag = pan.current
            if (drag?.pointer === event.pointerId) setView({ ...drag.origin, x: drag.origin.x + event.clientX - drag.x, y: drag.origin.y + event.clientY - drag.y })
          }}
          onPointerUp={stopPan}
          onPointerCancel={stopPan}
          onLostPointerCapture={() => { pan.current = null; setPanning(false) }}>
          {view && <div className="pointer-events-none absolute top-0 left-0 origin-top-left"
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}>
            {layout.cards.map((card) => card.parentId ? <Connector key={card.id} from={cards.get(card.parentId)!} to={card} root={root} /> : null)}
            <div className={cn("pointer-events-auto", panning && "pointer-events-none")}>
              {layout.cards.map((card) => <CanvasCard key={card.id} card={card} root={root}
                title={card.branch?.title ?? props.draft.title} active={card.id === props.active} editing={card.id === props.editing}
                editable={props.editable} dragging={!!dragged} collapsed={props.collapsed.has(card.id)} select={() => props.select(card.id)}
                beginEdit={() => props.beginEdit(card.id)} finishEdit={props.finishEdit} keyOnCard={(event) => props.keyOnCard(event, card.id)}
                register={(node) => { if (node) nodes.current.set(card.id, node); else nodes.current.delete(card.id) }}
                registerCard={registerCard} />)}
            </div>
          </div>}
        </div>
        <div className="absolute right-3 bottom-3 flex items-center gap-1 rounded-lg border bg-background p-1 shadow-sm">
          <Button size="icon-sm" variant="ghost" aria-label="Thu nhỏ" onClick={() => zoomCenter(0.8)}><MinusIcon /></Button>
          <span className="min-w-10 text-center text-xs tabular-nums">{Math.round((view?.zoom ?? 1) * 100)}%</span>
          <Button size="icon-sm" variant="ghost" aria-label="Phóng to" onClick={() => zoomCenter(1.25)}><PlusIcon /></Button>
          <Button size="icon-sm" variant="ghost" aria-label="Vừa khít khung vẽ" title="Vừa khít" onClick={fit}><MaximizeIcon /></Button>
        </div>
        <DragOverlay dropAnimation={null}>{dragged && <div className="max-w-60 rounded-lg border bg-card p-2 text-sm whitespace-pre-wrap wrap-anywhere shadow-md">
          {cards.get(dragged)?.branch?.title}
        </div>}</DragOverlay>
      </div>
    </DndContext>
  )
}
