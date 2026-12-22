import "server-only"

import { getAppFirestore } from "@/lib/firestore-admin"

import { summarizeMindMap, type MindMap, type MindMapCommand, type MindMapSummary } from "../data/mind-map"
import { ExtensionError } from "./extension-request"

const maps = (uid: string) => getAppFirestore().collection("extensionWorkspaces").doc(uid).collection("mindMaps")

export async function listMindMaps(uid: string) {
  const result = await maps(uid).orderBy("updatedAt", "desc").select("title", "revision", "updatedAt", "branchCount").get()
  return result.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as MindMapSummary)
}

export async function readMindMap(uid: string, id: string) {
  const item = await maps(uid).doc(id).get()
  if (!item.exists) throw new ExtensionError("Không tìm thấy sơ đồ tư duy.", 404)
  const { title, layout = "balanced", branches, revision, updatedAt, studio, rootCollapsed } = item.data() as Partial<Pick<MindMap, "layout">> & Omit<MindMap, "layout">
  // Tự động loại bỏ ảnh đính kèm cũ (nếu có) khỏi các nhánh đã lưu trước đó
  const cleanBranches = branches.map((branch) => {
    const clean = { ...branch } as Record<string, unknown>
    delete clean.image
    return clean as MindMap["branches"][number]
  })
  return {
    id: item.id, title, layout, branches: cleanBranches, revision, updatedAt,
    ...(studio && { studio }),
    ...(rootCollapsed && { rootCollapsed }),
  }
}

export async function changeMindMap(uid: string, command: MindMapCommand) {
  const collection = maps(uid)
  const updatedAt = new Date().toISOString()
  if (command.action === "create") {
    const ref = collection.doc()
    const map: MindMap = { ...command.input, id: ref.id, updatedAt, revision: 1 }
    await ref.create({ ...map, branchCount: summarizeMindMap(map).branchCount })
    return { map }
  }

  const ref = collection.doc(command.id)
  return collection.firestore.runTransaction(async (transaction) => {
    const doc = await transaction.get(ref)
    if (!doc.exists) throw new ExtensionError("Không tìm thấy sơ đồ tư duy.", 404)
    if (doc.get("revision") !== command.revision) {
      throw new ExtensionError("Sơ đồ đã thay đổi ở nơi khác. Hãy mở lại bản mới nhất.", 409)
    }
    if (command.action === "delete") {
      transaction.delete(ref)
      return { deletedId: ref.id }
    }
    const map: MindMap = { ...command.input, id: ref.id, updatedAt, revision: command.revision + 1 }
    transaction.set(ref, { ...map, branchCount: summarizeMindMap(map).branchCount })
    return { map }
  })
}
