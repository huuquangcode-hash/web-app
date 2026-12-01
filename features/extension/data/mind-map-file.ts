import { z } from "zod"

import { documentId } from "./extension-schema"
import { maxMindMapBranches, maxMindMapDepth, mindBranchesByParent, mindMapInput, mindMapLayout, mindRootId, type MindBranch, type MindMapInput } from "./mind-map"
import { mindRootSide } from "./mind-map-canvas"

export const maxMindMapFileBytes = 2 * 1024 * 1024

const node = z.object({
  id: documentId,
  topic: z.string(),
  direction: z.enum(["left", "right"]).optional(),
  mindflowBody: z.string().default(""),
  children: z.array(z.unknown()).max(maxMindMapBranches).default([]),
})
const file = z.object({
  format: z.literal("node_tree"),
  meta: z.object({
    mindflowLayout: mindMapLayout.optional(),
    mindflowTopicEncoding: z.literal("html-escaped").optional(),
  }).optional(),
  data: z.unknown(),
})

type FileNode = Omit<z.output<typeof node>, "children" | "mindflowBody"> & { children?: FileNode[]; mindflowBody?: string }

// jsMind permits HTML in node topics. Escape sketch text before sharing it as a topic.
const escapeTopic = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
const unescapeTopic = (text: string) => text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&")

export function serializeMindMapFile(map: MindMapInput): string {
  const children = mindBranchesByParent(map.branches)
  const encodeBranch = (branch: MindBranch): FileNode => ({
    id: branch.id,
    topic: escapeTopic(branch.title),
    ...(branch.body && { mindflowBody: branch.body }),
    children: children.get(branch.id)?.map(encodeBranch),
  })

  const data: FileNode = {
    id: mindRootId,
    topic: escapeTopic(map.title),
    children: (children.get(null) ?? []).map((branch, index) => ({
      ...encodeBranch(branch),
      direction: mindRootSide(map.layout, index) === 1 ? "right" : "left",
    })),
  }
  return JSON.stringify({
    meta: { name: map.title, mindflowLayout: map.layout, mindflowTopicEncoding: "html-escaped" },
    format: "node_tree",
    data,
  }, null, 2) + "\n"
}

export function parseMindMapFile(text: string): MindMapInput {
  let json: unknown
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ""))
  } catch {
    throw new Error("Tệp không chứa JSON hợp lệ.")
  }
  const envelope = file.safeParse(json)
  if (!envelope.success) throw new Error("Hãy chọn tệp .mindmap hoặc .json theo định dạng jsMind node_tree.")
  const { data, meta } = envelope.data
  const root = node.safeParse(data)
  if (!root.success) throw new Error("Chủ đề trung tâm hoặc danh sách nhánh không hợp lệ.")
  const readTopic = meta?.mindflowTopicEncoding === "html-escaped" ? unescapeTopic : (topic: string) => topic
  const seen = new Set([root.data.id])
  const branches: MindBranch[] = []
  let allRight = root.data.children.length > 0

  function visit(input: unknown, parentId: string | null, depth: number) {
    if (depth > maxMindMapDepth) throw new Error(`Sơ đồ hỗ trợ tối đa ${maxMindMapDepth} cấp nhánh.`)
    if (branches.length >= maxMindMapBranches) throw new Error(`Sơ đồ hỗ trợ tối đa ${maxMindMapBranches} nhánh.`)
    const parsed = node.safeParse(input)
    if (!parsed.success) throw new Error("Có nhánh thiếu mã, tiêu đề hoặc có dữ liệu không hợp lệ.")
    const branch = parsed.data
    if (seen.has(branch.id) || branch.id === mindRootId) throw new Error("Có nhánh trùng mã hoặc dùng mã dành cho chủ đề trung tâm.")
    seen.add(branch.id)
    if (parentId === null && branch.direction !== "right") allRight = false
    branches.push({ id: branch.id, parentId, title: readTopic(branch.topic), body: branch.mindflowBody })
    for (const child of branch.children) visit(child, branch.id, depth + 1)
  }

  for (const child of root.data.children) visit(child, null, 1)
  const parsed = mindMapInput.safeParse({
    title: readTopic(root.data.topic),
    layout: meta?.mindflowLayout ?? (allRight ? "right" : "balanced"),
    branches,
  })
  if (!parsed.success) throw new Error(parsed.error.issues[0].message)
  return parsed.data
}
