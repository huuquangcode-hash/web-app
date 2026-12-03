import { maxMindMapDepth, mindBranchesByParent, mindOutline, mindRootId, type MindBranch, type MindMapLayout } from "./mind-map"

export type BranchPlacement = "before" | "after" | "child"
export const mindCardWidth = 184
export const mindCardHeight = 62
const rowGap = 92
const levelGap = 252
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

export type MindCard = { id: string; x: number; y: number; side: -1 | 0 | 1; branch?: MindBranch; parentId?: string }

export function mindRootSide(layout: MindMapLayout, index: number) {
  return layout === "balanced" && index % 2 === 1 ? -1 : 1
}

export function layoutMindMap(branches: MindBranch[], collapsed: ReadonlySet<string>, layout: MindMapLayout) {
  const children = mindBranchesByParent(branches)
  const spans = new Map<string, number>()
  const roots = collapsed.has(mindRootId) ? [] : children.get(null) ?? []
  const left = roots.filter((_, index) => mindRootSide(layout, index) === -1)
  const right = roots.filter((_, index) => mindRootSide(layout, index) === 1)
  function measure(branch: MindBranch): number {
    const size = collapsed.has(branch.id) ? 1 : Math.max(1, (children.get(branch.id) ?? []).reduce((sum, child) => sum + measure(child), 0))
    spans.set(branch.id, size)
    return size
  }
  const depthOnSide = { "-1": 0, "1": 0 }
  const cards: MindCard[] = [{ id: mindRootId, x: 0, y: 0, side: 0 }]
  function place(list: MindBranch[], start: number, depth: number, side: -1 | 1) {
    let cursor = start
    for (const branch of list) {
      const height = spans.get(branch.id)! * rowGap
      const y = cursor + height / 2
      depthOnSide[side] = Math.max(depthOnSide[side], depth)
      cards.push({ id: branch.id, x: depth * levelGap * side, y, side, branch, parentId: branch.parentId ?? mindRootId })
      if (!collapsed.has(branch.id)) place(children.get(branch.id) ?? [], cursor, depth + 1, side)
      cursor += height
    }
  }
  const heightFor = (list: MindBranch[]) => list.reduce((sum, branch) => sum + measure(branch) * rowGap, 0)
  const leftHeight = heightFor(left)
  const rightHeight = heightFor(right)
  place(left, -leftHeight / 2, 1, -1)
  place(right, -rightHeight / 2, 1, 1)
  const centerX = padding + mindCardWidth / 2 + depthOnSide[-1] * levelGap
  const height = padding * 2 + Math.max(rowGap, leftHeight, rightHeight)
  const width = centerX + depthOnSide[1] * levelGap + mindCardWidth / 2 + padding
  return { cards: cards.map((card) => ({ ...card, x: card.x + centerX, y: card.y + height / 2 })), width, height }
}
