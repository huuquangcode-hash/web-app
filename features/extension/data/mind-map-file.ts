import { z } from "zod"

import { documentId } from "./extension-schema"
import {
  isValidMindColor,
  maxMindMapBranches,
  maxMindMapDepth,
  mindBranchesByParent,
  mindMapInput,
  mindMapLayout,
  mindRootId,
  type MindBranch,
  type MindMapInput,
  type MindMapLayout,
} from "./mind-map"

export const maxMindMapFileMiB = 64
export const maxMindMapFileBytes = maxMindMapFileMiB * 1024 * 1024

const children = z.array(z.unknown()).max(maxMindMapBranches)
const node = z.object({
  id: documentId,
  text: z.string().optional(),
  topic: z.string().optional(),
  title: z.string().optional(),
  direction: z.enum(["left", "right"]).optional(),
  isCollapsed: z.boolean().optional(),
  collapsed: z.boolean().optional(),
  color: z.string().optional(),
  // Tự động bỏ qua ảnh đính kèm trong tệp nhập (nếu có)
  image: z.unknown().optional(),
  mindflowBody: z.string().optional(),
  children: children.optional(),
  subtopics: children.optional(),
})
const studioFile = z.object({
  format: z.literal("mindmap"),
  version: z.literal("1.0"),
  layoutMode: z.string().max(64).default("mindmap"),
  theme: z.string().max(64).default("modern"),
  root: z.unknown().optional(),
  data: z.unknown().optional(),
  mindmap: z.unknown().optional(),
  mindflowBodies: z.record(documentId, z.string()).optional(),
})
const jsMindFile = z.object({
  format: z.literal("node_tree"),
  meta: z.object({
    mindflowLayout: mindMapLayout.optional(),
    mindflowTopicEncoding: z.literal("html-escaped").optional(),
  }).optional(),
  data: z.unknown(),
})

type StudioNode = {
  id: string
  text: string
  topic: string
  title: string
  isCollapsed: boolean
  collapsed: boolean
  color?: string
  children: StudioNode[]
  subtopics?: StudioNode[]
}

const layoutFromStudio = (mode: string): MindMapLayout => mode === "tree-right" || mode === "right" ? "right" : "balanced"
const unescapeTopic = (text: string) => text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")

function studioNode(
  id: string,
  text: string,
  collapsed: boolean,
  children: StudioNode[],
  duplicateChildren = true,
  color?: string,
): StudioNode {
  return {
    id,
    text,
    topic: text,
    title: text,
    isCollapsed: collapsed,
    collapsed,
    ...(color && { color }),
    children,
    ...(duplicateChildren && { subtopics: children }),
  }
}

export function streamMindMapFile(map: MindMapInput) {
  const childBranches = mindBranchesByParent(map.branches)
  const suggestedRoot = map.studio?.rootId ?? "root"
  const rootId = map.branches.some(({ id }) => id === suggestedRoot) ? mindRootId : suggestedRoot
  const originalLayout = map.studio?.layoutMode
  const layoutMode = originalLayout && layoutFromStudio(originalLayout) === map.layout ? originalLayout
    : map.layout === "right" ? "tree-right" : "mindmap"
  const bodies = map.branches.filter(({ body }) => body).map(({ id, body }) => [id, body])
  const header = JSON.stringify({
    format: "mindmap",
    version: "1.0",
    generator: "Hữu Quang's Home",
    title: map.title,
    exportedAt: new Date().toISOString(),
    layoutMode,
    theme: map.studio?.theme ?? "modern",
    ...(bodies.length && { mindflowBodies: Object.fromEntries(bodies) }),
  })

  // Encode the expanded tree once and reuse its bytes for the three aliases.
  const encoder = new TextEncoder()
  function expandedBytes(id: string, title: string, isCollapsed: boolean, parentId: string | null, color?: string): number {
    const list = childBranches.get(parentId) ?? []
    const own = encoder.encode(JSON.stringify(studioNode(id, title, isCollapsed, [], true, color))).length
    const descendants = list.reduce((sum, branch) =>
      sum + expandedBytes(branch.id, branch.title, branch.collapsed ?? false, branch.id, branch.color), 0)
    return own + 2 * (descendants + Math.max(0, list.length - 1))
  }
  // Deep trees can exceed the import cap when every descendant is duplicated.
  const prefix = encoder.encode(header.slice(0, -1) + ',"root":')
  const dataAlias = encoder.encode(',"data":')
  const mapAlias = encoder.encode(',"mindmap":')
  const suffix = encoder.encode("}\n")
  const envelopeBytes = prefix.length + dataAlias.length + mapAlias.length + suffix.length
  const duplicateChildren = expandedBytes(rootId, map.title, map.rootCollapsed ?? false, null) * 3 + envelopeBytes <= maxMindMapFileBytes
  function encode(branch: MindBranch): StudioNode {
    return studioNode(
      branch.id,
      branch.title,
      branch.collapsed ?? false,
      (childBranches.get(branch.id) ?? []).map(encode),
      duplicateChildren,
      branch.color,
    )
  }
  const root = studioNode(rootId, map.title, map.rootCollapsed ?? false, (childBranches.get(null) ?? []).map(encode), duplicateChildren)
  const tree = encoder.encode(JSON.stringify(root))
  const parts = [
    prefix, tree, dataAlias, tree, mapAlias, tree, suffix,
  ]
  const chunkSize = 64 * 1024
  let part = 0
  let offset = 0
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const bytes = parts[part]
      if (!bytes) return controller.close()
      const next = Math.min(offset + chunkSize, bytes.length)
      controller.enqueue(bytes.subarray(offset, next))
      offset = next
      if (offset === bytes.length) {
        offset = 0
        part++
      }
    },
  })
}

export function parseMindMapFile(text: string): MindMapInput {
  let json: unknown
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ""))
  } catch {
    throw new Error("Tệp không chứa JSON hợp lệ.")
  }
  const studio = studioFile.safeParse(json)
  const legacy = jsMindFile.safeParse(json)
  if (!studio.success && !legacy.success) throw new Error("Hãy chọn tệp theo định dạng MindFlow .mindmap 1.0 hoặc jsMind node_tree.")
  const document = studio.success ? studio.data.root ?? studio.data.data ?? studio.data.mindmap : legacy.data?.data
  const root = node.safeParse(document)
  if (!root.success) throw new Error("Chủ đề trung tâm hoặc danh sách nhánh không hợp lệ.")
  const legacyMeta = legacy.data?.meta
  const studioBody = studio.data?.mindflowBodies
  const readTopic = ({ text, topic, title }: z.infer<typeof node>) => {
    const value = text ?? topic ?? title
    if (value === undefined) throw new Error("Có nhánh thiếu tiêu đề.")
    return legacyMeta?.mindflowTopicEncoding === "html-escaped" ? unescapeTopic(value) : value
  }
  const seen = new Set([root.data.id])
  const branches: MindBranch[] = []
  const roots = root.data.children ?? root.data.subtopics ?? []
  let allRight = roots.length > 0

  function visit(input: unknown, parentId: string | null, depth: number) {
    if (depth > maxMindMapDepth) throw new Error(`Sơ đồ hỗ trợ tối đa ${maxMindMapDepth} cấp nhánh.`)
    if (branches.length >= maxMindMapBranches) throw new Error(`Sơ đồ hỗ trợ tối đa ${maxMindMapBranches} nhánh.`)
    const parsed = node.safeParse(input)
    if (!parsed.success) throw new Error("Có nhánh thiếu mã, tiêu đề hoặc có dữ liệu không hợp lệ.")
    const branch = parsed.data
    if (seen.has(branch.id) || branch.id === mindRootId) throw new Error("Có nhánh trùng mã hoặc dùng mã dành cho chủ đề trung tâm.")
    seen.add(branch.id)
    if (parentId === null && branch.direction !== "right") allRight = false
    const validColor = branch.color && isValidMindColor(branch.color) ? branch.color : undefined
    branches.push({
      id: branch.id,
      parentId,
      title: readTopic(branch),
      body: branch.mindflowBody ?? (studioBody && Object.hasOwn(studioBody, branch.id) ? studioBody[branch.id] : ""),
      ...((branch.isCollapsed ?? branch.collapsed) && { collapsed: true }),
      ...(validColor && { color: validColor }),
    })
    for (const child of branch.children ?? branch.subtopics ?? []) visit(child, branch.id, depth + 1)
  }

  for (const child of roots) visit(child, null, 1)
  const parsed = mindMapInput.safeParse({
    title: readTopic(root.data),
    layout: studio.success ? layoutFromStudio(studio.data.layoutMode) : legacyMeta?.mindflowLayout ?? (allRight ? "right" : "balanced"),
    ...((root.data.isCollapsed ?? root.data.collapsed) && { rootCollapsed: true }),
    ...(studio.success && { studio: { rootId: root.data.id, layoutMode: studio.data.layoutMode, theme: studio.data.theme } }),
    branches,
  })
  if (!parsed.success) throw new Error(parsed.error.issues[0].message)
  return parsed.data
}
