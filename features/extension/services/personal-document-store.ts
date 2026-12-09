import "server-only"

import { randomUUID } from "node:crypto"
import { type DocumentReference, type Transaction } from "firebase-admin/firestore"

import { getAppFirestore } from "@/lib/firestore-admin"

import type { PersonalDocument, PersonalDocumentAttachment, PersonalDocumentCommand, PersonalDocumentInput, PersonalDocumentSummary, PersonalDocumentUpload } from "../data/personal-document"
import { ExtensionError } from "./extension-request"

const chunkBytes = 640 * 1024
const documents = (uid: string) => getAppFirestore().collection("extensionWorkspaces").doc(uid).collection("personalDocuments")
const attachmentRef = (uid: string, id: string) => getAppFirestore().collection("extensionWorkspaces").doc(uid).collection("personalDocumentFiles").doc(id)
type StoredFile = { name?: string; size?: number; chunks?: number; documentId?: string }

function readFile(id: string, data: StoredFile | undefined): PersonalDocumentAttachment & { chunks: number } | null {
  if (!data) return null
  return { id, name: String(data.name ?? "tai-lieu"), size: Number(data.size ?? 0), chunks: Number(data.chunks ?? 0) }
}

function summarizeData(id: string, data: Record<string, unknown>, file: PersonalDocumentAttachment | null): PersonalDocumentSummary {
  return {
    id, title: String(data.title ?? ""), link: String(data.link ?? ""), preview: String(data.preview ?? ""),
    purpose: String(data.purpose ?? ""), attachment: file, updatedAt: String(data.updatedAt ?? ""), revision: Number(data.revision ?? 1),
  }
}

function documentFields({ title, link, content, purpose }: PersonalDocumentInput) {
  const snippet = content.replace(/\s+/gu, " ")
  const preview = snippet.length > 180 ? `${snippet.slice(0, 180).toWellFormed()}…` : snippet
  return { title, link, content, preview, purpose, updatedAt: new Date().toISOString() }
}

function cleanupAttachment(tx: Transaction, ref: DocumentReference, chunks: number) {
  for (let index = 0; index < chunks; index++) tx.delete(ref.collection("chunks").doc(String(index)))
  tx.delete(ref)
}

function writeAttachment(tx: Transaction, uid: string, documentId: string, file: PersonalDocumentAttachment & { chunks: number }, bytes: Uint8Array) {
  const ref = attachmentRef(uid, file.id)
  tx.create(ref, { name: file.name, size: file.size, chunks: file.chunks, documentId })
  for (let index = 0; index < file.chunks; index++) {
    const start = index * chunkBytes
    tx.create(ref.collection("chunks").doc(String(index)), { bytes: Buffer.from(bytes.subarray(start, start + chunkBytes)) })
  }
  return { id: file.id, name: file.name, size: file.size }
}

export async function listPersonalDocuments(uid: string): Promise<PersonalDocumentSummary[]> {
  const result = await documents(uid).orderBy("updatedAt", "desc").get()
  return Promise.all(result.docs.map(async (doc) => {
    const data = doc.data()
    const fileId = data.attachmentId as string | undefined
    const file = fileId ? readFile(fileId, (await attachmentRef(uid, fileId).get()).data() as StoredFile | undefined) : null
    return summarizeData(doc.id, data, file && { id: file.id, name: file.name, size: file.size })
  }))
}

export async function readPersonalDocument(uid: string, id: string): Promise<PersonalDocument> {
  const doc = await documents(uid).doc(id).get()
  if (!doc.exists) throw new ExtensionError("Không tìm thấy tài liệu.", 404)
  const data = doc.data()!
  const fileId = data.attachmentId as string | undefined
  const file = fileId ? readFile(fileId, (await attachmentRef(uid, fileId).get()).data() as StoredFile | undefined) : null
  const { content } = data
  return { ...summarizeData(doc.id, data, file && { id: file.id, name: file.name, size: file.size }), content: String(content ?? "") }
}

export async function changePersonalDocument(uid: string, command: PersonalDocumentCommand, upload?: PersonalDocumentUpload) {
  const collection = documents(uid)
  const file = upload ? { id: randomUUID(), name: upload.name, size: upload.bytes.byteLength, chunks: Math.ceil(upload.bytes.byteLength / chunkBytes) } : undefined

  if (command.action === "create") {
    const ref = collection.doc()
    const data = { ...documentFields(command.input), attachmentId: file?.id ?? null, revision: 1 }
    await ref.firestore.runTransaction(async (tx) => {
      const saved = file ? writeAttachment(tx, uid, ref.id, file, upload!.bytes) : null
      tx.create(ref, data)
      return saved
    })
    return { document: summarizeData(ref.id, data, file ? { id: file.id, name: file.name, size: file.size } : null) }
  }

  const ref = collection.doc(command.id)
  return collection.firestore.runTransaction(async (tx) => {
    const existing = await tx.get(ref)
    if (!existing.exists) throw new ExtensionError("Không tìm thấy tài liệu.", 404)
    const oldData = existing.data()!
    if (Number(oldData.revision ?? 1) !== command.revision) {
      throw new ExtensionError("Tài liệu đã thay đổi. Hãy tải lại danh sách để mở bản mới nhất.", 409)
    }
    const oldFileId = oldData.attachmentId as string | undefined

    if (command.action === "delete") {
      if (oldFileId) {
        const oldRef = attachmentRef(uid, oldFileId)
        const oldFile = readFile(oldFileId, (await tx.get(oldRef)).data() as StoredFile | undefined)
        if (oldFile) cleanupAttachment(tx, oldRef, oldFile.chunks)
      }
      tx.delete(ref)
      return { deletedId: ref.id }
    }

    if (command.action === "remove-file") {
      if (!oldFileId || oldFileId !== command.fileId) throw new ExtensionError("Tệp đính kèm đã thay đổi. Hãy tải lại tài liệu.", 409)
      const oldRef = attachmentRef(uid, oldFileId)
      const oldFile = readFile(oldFileId, (await tx.get(oldRef)).data() as StoredFile | undefined)
      if (oldFile) cleanupAttachment(tx, oldRef, oldFile.chunks)
      const data = { ...documentFields({ title: String(oldData.title ?? ""), link: String(oldData.link ?? ""), content: String(oldData.content ?? ""), purpose: String(oldData.purpose ?? "") }), attachmentId: null, revision: command.revision + 1 }
      tx.set(ref, data)
      return { document: summarizeData(ref.id, data, null) }
    }

    if (oldFileId) {
      const oldRef = attachmentRef(uid, oldFileId)
      const oldFile = readFile(oldFileId, (await tx.get(oldRef)).data() as StoredFile | undefined)
      if (oldFile) cleanupAttachment(tx, oldRef, oldFile.chunks)
    }
    const saved = file ? writeAttachment(tx, uid, ref.id, file, upload!.bytes) : null
    const data = { ...documentFields(command.input), attachmentId: file?.id ?? null, revision: command.revision + 1 }
    tx.set(ref, data)
    return { document: summarizeData(ref.id, data, saved) }
  })
}

export async function readPersonalDocumentFile(uid: string, documentId: string, id: string) {
  const fileRef = attachmentRef(uid, id)
  return getAppFirestore().runTransaction(async (tx) => {
    const file = readFile(id, (await tx.get(fileRef)).data() as StoredFile | undefined)
    if (!file || (await tx.get(documents(uid).doc(documentId))).get("attachmentId") !== id) throw new ExtensionError("Không tìm thấy tệp đính kèm.", 404)
    const snapshots = await tx.getAll(...Array.from({ length: file.chunks }, (_, index) => fileRef.collection("chunks").doc(String(index))))
    const chunks = snapshots.map((snapshot) => snapshot.get("bytes") as Buffer | undefined)
    if (chunks.some((chunk) => !chunk)) throw new Error("Firestore personal document attachment chunks are missing")
    const bytes = Buffer.concat(chunks as Buffer[])
    if (bytes.length !== file.size) throw new Error("Firestore personal document attachment size mismatch")
    return { name: file.name, bytes }
  }, { readOnly: true })
}
