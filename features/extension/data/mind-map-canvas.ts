import { maxMindMapDepth, mindBranchesByParent, mindOutline, mindRootId, type MindBranch, type MindMapLayout } from "./mind-map"

export type BranchPlacement = "before" | "after" | "child"
export const mindCardWidth = 240
export const minMindCardHeight = 62
const rowGap = 30
const levelGap = 308
const padding = 72

export function moveMindBranch(branches: MindBranch[], id: string, targetId: string | null, placement: BranchPlacement) {
  const rows = mindOutline(branches)
  const source = rows.find(({ branch }) => branch.id === id)
  const target = rows.find(({ branch }) => branch.id === targetId)
  if (!source || (targetId !== null && !target) || target?.branch.id === id || target?.parents.includes(id)) return null
  if (!target && placement !== "child") return null
  const parentId = placement === "child" ? targetId : target?.branch.parentId ?? null
  const newDepth = target ? target.depth + Number(placement === "child") : 1
  const subtreeDepth = rows.reduce((max, row) => row.parents.includes(id) ? Math.max(max, row.depth - source.depth) : max, 0)
  if (newDepth + subtreeDepth > maxMindMapDepth) return null
  const remaining = branches.filter((item) => item.id !== id)
  const insertion = placement === "child" ? remaining.length
    : remaining.findIndex((item) => item.id === targetId) + Number(placement === "after")
  const next = [...remaining.slice(0, insertion), { ...source.branch, parentId }, ...remaining.slice(insertion)]
  const nextRows = mindOutline(next)
  return nextRows.every((row, index) => row.branch.id === rows[index]?.branch.id && row.branch.parentId === rows[index]?.branch.parentId) ? branches : next
}

export type MindCard = { id: string; x: number; y: number; height: number; side: -1 | 0 | 1; branch?: MindBranch; parentId?: string }

export function mindRootSide(layout: MindMapLayout, index: number) {
  return layout === "balanced" && index % 2 === 1 ? -1 : 1
}

export function layoutMindMap(branches: MindBranch[], collapsed: ReadonlySet<string>, layout: MindMapLayout, heights?: ReadonlyMap<string, number>) {
  const children = mindBranchesByParent(branches)
  const spans = new Map<string, number>()
  const roots = collapsed.has(mindRootId) ? [] : children.get(null) ?? []
  const left = roots.filter((_, index) => mindRootSide(layout, index) === -1)
  const right = roots.filter((_, index) => mindRootSide(layout, index) === 1)
  const cardHeight = (id: string) => heights?.get(id) ?? minMindCardHeight
  const childSpan = (list: MindBranch[]) => list.reduce((sum, child) => sum + (spans.get(child.id) ?? 0), 0) + Math.max(0, list.length - 1) * rowGap
  function measure(list: MindBranch[]) {
    for (const branch of list) {
      const descendants = collapsed.has(branch.id) ? [] : children.get(branch.id) ?? []
      measure(descendants)
      spans.set(branch.id, Math.max(cardHeight(branch.id), childSpan(descendants)))
    }
    return childSpan(list)
  }
  const depthOnSide = { "-1": 0, "1": 0 }
  const cards: MindCard[] = [{ id: mindRootId, x: 0, y: 0, height: cardHeight(mindRootId), side: 0 }]
  function place(list: MindBranch[], start: number, depth: number, side: -1 | 1) {
    let cursor = start
    for (const branch of list) {
      const span = spans.get(branch.id)!
      const y = cursor + span / 2
      depthOnSide[side] = Math.max(depthOnSide[side], depth)
      cards.push({ id: branch.id, x: depth * levelGap * side, y, height: cardHeight(branch.id), side, branch, parentId: branch.parentId ?? mindRootId })
      if (!collapsed.has(branch.id)) {
        const descendants = children.get(branch.id) ?? []
        place(descendants, y - childSpan(descendants) / 2, depth + 1, side)
      }
      cursor += span + rowGap
    }
  }
  const leftHeight = measure(left)
  const rightHeight = measure(right)
  place(left, -leftHeight / 2, 1, -1)
  place(right, -rightHeight / 2, 1, 1)
  const centerX = padding + mindCardWidth / 2 + depthOnSide[-1] * levelGap
  const height = padding * 2 + Math.max(cardHeight(mindRootId), leftHeight, rightHeight)
  const width = centerX + depthOnSide[1] * levelGap + mindCardWidth / 2 + padding
  return { cards: cards.map((card) => ({ ...card, x: card.x + centerX, y: card.y + height / 2 })), width, height }
}
