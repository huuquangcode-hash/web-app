import { z } from "zod"

import { documentId } from "./extension-schema"

export const maxMindMapDepth = 9
export const maxMindMapBranches = 500
export const maxMindMapTitleLength = 160
export const maxMindBranchTitleLength = 1000
export const mindRootId = "mind-map-root"
export const mindMapLayout = z.enum(["balanced", "right"])
export type MindMapLayout = z.infer<typeof mindMapLayout>
export const isValidMindColor = (value: string) => /^#[0-9a-fA-F]{3,8}$/.test(value)
const canExportText = (value: string) => !/[\p{Surrogate}\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/u.test(value)
const mapTitle = z.string().trim().min(1, "Hãy nhập tiêu đề.").max(maxMindMapTitleLength, `Tiêu đề tối đa ${maxMindMapTitleLength} ký tự.`)
  .refine(canExportText, "Tiêu đề chứa ký tự không thể xuất sang Word.")
const branchTitle = z.string().trim().min(1, "Hãy nhập tiêu đề nhánh.").max(maxMindBranchTitleLength, `Tiêu đề nhánh tối đa ${maxMindBranchTitleLength} ký tự.`)
  .refine(canExportText, "Tiêu đề nhánh chứa ký tự không thể xuất sang Word.")
const branchSchema = z.object({
  id: documentId.refine((id) => id !== mindRootId, "Mã này dành cho chủ đề trung tâm."),
  parentId: documentId.nullable(),
  title: branchTitle,
  body: z.string().trim().max(1200, "Nội dung mỗi nhánh tối đa 1.200 ký tự.")
    .refine(canExportText, "Nội dung chứa ký tự không thể xuất sang Word."),
  collapsed: z.boolean().optional(),
  color: z.string().refine(isValidMindColor, "Mã màu nhánh không hợp lệ.").optional(),
})

export type MindBranch = z.infer<typeof branchSchema>
export const mindMapInput = z.object({
  title: mapTitle,
  layout: mindMapLayout.default("balanced"),
  studio: z.object({
    rootId: documentId,
    layoutMode: z.string().max(64),
    theme: z.string().max(64),
  }).optional(),
  rootCollapsed: z.boolean().optional(),
  branches: z.array(branchSchema).max(maxMindMapBranches, `Mỗi sơ đồ có tối đa ${maxMindMapBranches} nhánh.`),
}).superRefine(({ branches }, ctx) => {
  const ids = new Set(branches.map(({ id }) => id))
  if (ids.size !== branches.length || branches.some(({ parentId }) => parentId !== null && !ids.has(parentId))) {
    ctx.addIssue({ code: "custom", path: ["branches"], message: "Có nhánh trùng hoặc nhánh cha không tồn tại." })
    return
  }
  const outline = mindOutline(branches)
  if (outline.length !== branches.length || outline.some(({ depth }) => depth > maxMindMapDepth)) {
    ctx.addIssue({ code: "custom", path: ["branches"], message: `Sơ đồ phải là cây có tối đa ${maxMindMapDepth} cấp.` })
  }
})

const revision = z.number().int().positive()
export const mindMapCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), input: mindMapInput }),
  z.object({ action: z.literal("update"), id: documentId, revision, input: mindMapInput }),
  z.object({ action: z.literal("delete"), id: documentId, revision }),
])

export type MindMapInput = z.infer<typeof mindMapInput>
export type MindMapCommand = z.infer<typeof mindMapCommand>
export type MindMap = MindMapInput & { id: string; revision: number; updatedAt: string }
export type MindMapSummary = Pick<MindMap, "id" | "title" | "revision" | "updatedAt"> & { branchCount: number }
export type MindOutlineRow = {
  branch: MindBranch
  depth: number
  parents: string[]
  heading: { depth: number; number: string } | null
}

export function mindBranchesByParent(branches: MindBranch[]) {
  const children = new Map<string | null, MindBranch[]>()
  for (const branch of branches) {
    const siblings = children.get(branch.parentId) ?? []
    siblings.push(branch)
    children.set(branch.parentId, siblings)
  }
  return children
}

export function mindOutline(branches: MindBranch[]): MindOutlineRow[] {
  const children = mindBranchesByParent(branches)
  const rows: MindOutlineRow[] = []
  function visit(parentId: string | null, parents: string[], numbers: number[], nextNumber: number) {
    for (const branch of children.get(parentId) ?? []) {
      const ancestors = [...parents, branch.id]
      if (branch.title.trimStart().startsWith("- ")) {
        rows.push({ branch, depth: ancestors.length, parents, heading: null })
        nextNumber = visit(branch.id, ancestors, numbers, nextNumber)
      } else {
        const numbering = [...numbers, nextNumber++]
        rows.push({ branch, depth: ancestors.length, parents, heading: { depth: numbering.length, number: numbering.join(".") } })
        visit(branch.id, ancestors, numbering, 1)
      }
    }
    return nextNumber
  }
  visit(null, [], [], 1)
  return rows
}

export function summarizeMindMap({ id, title, revision, updatedAt, branches }: MindMap): MindMapSummary {
  return { id, title, revision, updatedAt, branchCount: branches.length }
}

export const mindMapTemplates = {
  blank: { label: "Sơ đồ trống", branches: [] },
  report: { label: "Thuyết minh", branches: ["Mục đích và phạm vi", "Cơ sở và hiện trạng", "Phương án đề xuất", "Kết luận và kiến nghị"] },
  meeting: { label: "Biên bản cuộc họp", branches: ["Thời gian và địa điểm", "Thành phần tham dự", "Nội dung cuộc họp", "Kết luận và phân công"] },
} as const
