import "server-only"

import { type DocumentReference, type Transaction } from "firebase-admin/firestore"

import { ExtensionError } from "@/features/extension/services/extension-request"
import { vietnamDay } from "@/features/task/data/task-dates"
import { getAppFirestore } from "@/lib/firestore-admin"

import { completeFamilyParents, familyDocumentLimit, familyLinkError, familyMemberLimit, type FamilyCommand, type FamilyDocument, type FamilyMember, type FamilyWorkspace } from "../data/family"
import { orderedFamilyGeneration, orderedFamilyGrandchildren } from "../data/family-order"

const chunkBytes = 640 * 1024
type StoredMember = Omit<FamilyMember, "id">
type StoredFile = Omit<FamilyDocument, "id"> & { kind: "photo" | "document"; mime: string; chunks: number }
export type FamilyUpload = Omit<StoredFile, "chunks" | "size"> & { bytes: Uint8Array }

function workspace(uid: string) {
  return getAppFirestore().collection("familyWorkspaces").doc(uid)
}

export async function loadFamily(uid: string): Promise<FamilyWorkspace> {
  const root = workspace(uid)
  return root.firestore.runTransaction(async (tx) => {
    const snapshot = await tx.get(root.collection("members"))
    const documents = await tx.get(root.collection("files").where("kind", "==", "document"))
    const members = snapshot.docs.map((doc) => ({ ...doc.data() as StoredMember, id: doc.id }))
    const grandparents = orderedFamilyGeneration(members.filter(({ generation }) => generation === 1))
    const parents = orderedFamilyGeneration(members.filter(({ generation }) => generation === 2))
    const grandchildren = orderedFamilyGrandchildren(members.filter(({ generation }) => generation === 3), parents)
    return {
      today: vietnamDay(),
      members: [...grandparents, ...parents, ...grandchildren],
      documents: documents.docs.map((doc) => {
        const { memberId, title, expiresOn, name, size } = doc.data() as StoredFile
        return { id: doc.id, memberId, title, expiresOn, name, size }
      }).sort((a, b) => a.title.localeCompare(b.title, "vi")),
    }
  }, { readOnly: true })
}

function deleteFile(tx: Transaction, ref: DocumentReference, chunks: number) {
  for (let index = 0; index < chunks; index++) tx.delete(ref.collection("chunks").doc(String(index)))
  tx.delete(ref)
}

function missingMember() {
  return new ExtensionError("Không tìm thấy thành viên.", 404)
}

export async function changeFamily(uid: string, command: FamilyCommand) {
  const root = workspace(uid)
  const memberCollection = root.collection("members")
  const files = root.collection("files")
  return root.firestore.runTransaction(async (tx) => {
    // Serialize workspace writes so links and file limits stay consistent.
    await tx.get(root)
    if (command.action === "removeFile") {
      const ref = files.doc(command.id)
      const file = (await tx.get(ref)).data() as StoredFile | undefined
      if (!file) throw new ExtensionError("Không tìm thấy tệp.", 404)
      const member = memberCollection.doc(file.memberId)
      const data = await tx.get(member)
      if (file.kind === "photo" && data.get("photoId") === ref.id) tx.update(member, { photoId: null })
      deleteFile(tx, ref, file.chunks)
      tx.set(root, { updatedAt: new Date() })
      return {}
    }
    const existing = await tx.get(memberCollection)
    const members = existing.docs.map((doc) => ({ ...doc.data() as StoredMember, id: doc.id }))
    const ref = command.action === "create" ? memberCollection.doc() : memberCollection.doc(command.id)
    const current = members.find(({ id }) => id === ref.id)
    const previousSpouse = members.find((member) => member.id === current?.spouseId && member.spouseId === ref.id)
    if (command.action !== "create" && !current) throw missingMember()
    if (command.action === "delete") {
      if (members.some(({ parentIds }) => parentIds.includes(ref.id))) {
        throw new ExtensionError("Hãy bỏ liên kết của các con trước khi xóa thành viên này.", 409)
      }
      const attachments = await tx.get(files.where("memberId", "==", ref.id))
      for (const file of attachments.docs) deleteFile(tx, file.ref, (file.data() as StoredFile).chunks)
      if (previousSpouse) tx.update(memberCollection.doc(previousSpouse.id), { spouseId: "" })
      tx.delete(ref)
      tx.set(root, { updatedAt: new Date() })
      return {}
    }
    if (command.action === "create" && members.length >= familyMemberLimit) throw new ExtensionError("Đã đạt giới hạn số thành viên.", 409)
    if (command.input.birthDate > vietnamDay()) throw new ExtensionError("Ngày sinh không được nằm trong tương lai.", 400)
    const input = {
      ...command.input,
      parentIds: completeFamilyParents(members, command.input.parentIds, command.input.generation),
      spouseId: command.input.spouseId ?? current?.spouseId ?? "",
      siblingOrder: command.input.siblingOrder === undefined ? current?.siblingOrder ?? null : command.input.siblingOrder,
    }
    const issue = familyLinkError(members, ref.id, input)
    if (issue) throw new ExtensionError(issue, 400)
    if (previousSpouse && previousSpouse.id !== input.spouseId) tx.update(memberCollection.doc(previousSpouse.id), { spouseId: "" })
    if (input.spouseId) tx.update(memberCollection.doc(input.spouseId), { spouseId: ref.id })
    tx.set(ref, { ...input, photoId: current?.photoId ?? null } satisfies StoredMember, { merge: true })
    tx.set(root, { updatedAt: new Date() })
    return { id: ref.id }
  })
}

export async function uploadFamilyFile(uid: string, upload: FamilyUpload) {
  const root = workspace(uid)
  const files = root.collection("files")
  const member = root.collection("members").doc(upload.memberId)
  const ref = files.doc()
  const { bytes, ...metadata } = upload
  const chunks = Math.ceil(bytes.byteLength / chunkBytes)
  await root.firestore.runTransaction(async (tx) => {
    await tx.get(root)
    const current = await tx.get(member)
    if (!current.exists) throw missingMember()
    const previousId = current.get("photoId") as string | null
    if (upload.kind === "photo") {
      const previous = previousId ? await tx.get(files.doc(previousId)) : null
      if (previous?.exists) deleteFile(tx, previous.ref, (previous.data() as StoredFile).chunks)
      tx.update(member, { photoId: ref.id })
    } else {
      const attachments = await tx.get(files.where("memberId", "==", upload.memberId))
      if (attachments.docs.filter((doc) => doc.get("kind") === "document").length >= familyDocumentLimit) {
        throw new ExtensionError(`Mỗi thành viên có tối đa ${familyDocumentLimit} tài liệu.`, 409)
      }
    }
    tx.create(ref, { ...metadata, chunks, size: bytes.byteLength } satisfies StoredFile)
    for (let index = 0; index < chunks; index++) {
      tx.create(ref.collection("chunks").doc(String(index)), { bytes: Buffer.from(bytes.subarray(index * chunkBytes, (index + 1) * chunkBytes)) })
    }
    tx.set(root, { updatedAt: new Date() })
  })
}

export async function readFamilyFile(uid: string, id: string, canDownload: boolean) {
  const root = workspace(uid)
  const ref = root.collection("files").doc(id)
  return root.firestore.runTransaction(async (tx) => {
    const metadata = (await tx.get(ref)).data() as StoredFile | undefined
    if (!metadata) throw new ExtensionError("Không tìm thấy tệp.", 404)
    if (metadata.kind !== "photo" && !canDownload) throw new ExtensionError("Bạn chưa có quyền tải tài liệu.", 403)
    const chunks = await tx.getAll(...Array.from({ length: metadata.chunks }, (_, index) => ref.collection("chunks").doc(String(index))))
    const bytes = Buffer.concat(chunks.map((doc) => doc.get("bytes") as Buffer))
    if (bytes.length !== metadata.size) throw new Error("Firestore family attachment size mismatch")
    return { ...metadata, bytes }
  }, { readOnly: true })
}
