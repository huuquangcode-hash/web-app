import "server-only"

import { randomUUID } from "node:crypto"
import { FieldValue, type DocumentReference, type Transaction } from "firebase-admin/firestore"

import { getAppFirestore } from "@/lib/firestore-admin"

import { taskBlobChunkBytes, type TaskAttachmentDocument, type TaskBlobChunkDocument, type TaskBlobDocument } from "../data/task-documents"
import type { Attachment } from "../data/task-schema"

export type TaskUpload = { name: string; bytes: Uint8Array }

export function writeAttachment(tx: Transaction, workspace: DocumentReference, taskId: string, upload: TaskUpload): Attachment {
  const id = randomUUID()
  const blob = workspace.collection("blobs").doc(id)
  const chunkCount = Math.ceil(upload.bytes.byteLength / taskBlobChunkBytes)
  tx.create(blob, { references: 1, chunkCount } satisfies TaskBlobDocument)
  for (let index = 0; index < chunkCount; index++) {
    const start = index * taskBlobChunkBytes
    tx.create(blob.collection("chunks").doc(String(index)), {
      bytes: Buffer.from(upload.bytes.subarray(start, start + taskBlobChunkBytes)),
    } satisfies TaskBlobChunkDocument)
  }
  const data = { taskId, blobId: blob.id, name: upload.name, size: upload.bytes.byteLength } satisfies TaskAttachmentDocument
  tx.create(workspace.collection("attachments").doc(id), data)
  return { id, name: data.name, size: data.size }
}

export async function readAttachmentLinks(tx: Transaction, workspace: DocumentReference, taskId: string, files: Attachment[]) {
  if (!files.length) return []
  const snapshots = await tx.getAll(...files.map((file) => workspace.collection("attachments").doc(file.id)))
  return snapshots.map((snapshot) => {
    const data = snapshot.data() as TaskAttachmentDocument | undefined
    if (!data || data.taskId !== taskId) throw new Error("Firestore TASK attachment metadata mismatch")
    return { ref: snapshot.ref, data }
  })
}

export function copyAttachmentLinks(
  tx: Transaction, workspace: DocumentReference, destination: string, links: Awaited<ReturnType<typeof readAttachmentLinks>>,
) {
  return links.map(({ data }) => {
    const id = randomUUID()
    tx.create(workspace.collection("attachments").doc(id), { ...data, taskId: destination })
    tx.update(workspace.collection("blobs").doc(data.blobId), { references: FieldValue.increment(1) })
    return { id, name: data.name, size: data.size }
  })
}

export async function removeAttachmentLinks(
  tx: Transaction, workspace: DocumentReference, links: Awaited<ReturnType<typeof readAttachmentLinks>>,
) {
  if (!links.length) return []
  const counts = new Map<string, number>()
  for (const { data } of links) counts.set(data.blobId, (counts.get(data.blobId) ?? 0) + 1)
  const snapshots = await tx.getAll(...[...counts.keys()].map((id) => workspace.collection("blobs").doc(id)))
  const expired: { ref: DocumentReference; chunkCount: number }[] = []
  for (const snapshot of snapshots) {
    const blob = snapshot.data() as TaskBlobDocument | undefined
    const count = counts.get(snapshot.id) ?? 0
    if (!blob || blob.references < count) throw new Error("Firestore TASK attachment reference mismatch")
    const references = blob.references - count
    tx.update(snapshot.ref, { references })
    if (!references) expired.push({ ref: snapshot.ref, chunkCount: blob.chunkCount })
  }
  for (const { ref } of links) tx.delete(ref)
  return expired
}

export async function cleanTaskBlobs(expired: { ref: DocumentReference; chunkCount: number }[]) {
  const db = getAppFirestore()
  for (const { ref, chunkCount } of expired) {
    const batch = db.batch()
    for (let index = 0; index < chunkCount; index++) batch.delete(ref.collection("chunks").doc(String(index)))
    batch.delete(ref)
    try {
      await batch.commit()
    } catch (error) {
      console.error("[TASK Firestore] Không thể dọn tệp đã bỏ tham chiếu.", error)
    }
  }
}

export async function readAttachment(workspace: DocumentReference, id: string, allowed: (taskId: string) => boolean) {
  const db = getAppFirestore()
  return db.runTransaction(async (tx) => {
    const attachment = (await tx.get(workspace.collection("attachments").doc(id))).data() as TaskAttachmentDocument | undefined
    if (!attachment) return
    if (!allowed(attachment.taskId)) return { denied: true as const, taskId: attachment.taskId }
    const task = await tx.get(workspace.collection("tasks").doc(attachment.taskId))
    if (!task.exists || task.get("deletedAt")) return
    const blob = workspace.collection("blobs").doc(attachment.blobId)
    const metadata = (await tx.get(blob)).data() as TaskBlobDocument | undefined
    if (!metadata?.chunkCount) throw new Error("Firestore TASK attachment chunks are missing")
    const snapshots = await tx.getAll(...Array.from({ length: metadata.chunkCount }, (_, i) => blob.collection("chunks").doc(String(i))))
    const chunks = snapshots.map((snapshot) => {
      const chunk = snapshot.data() as TaskBlobChunkDocument | undefined
      if (!chunk) throw new Error("Firestore TASK attachment chunk is missing")
      return chunk.bytes
    })
    const bytes = Buffer.concat(chunks)
    if (bytes.length !== attachment.size) throw new Error("Firestore TASK attachment size mismatch")
    return { name: attachment.name, bytes }
  }, { readOnly: true })
}
