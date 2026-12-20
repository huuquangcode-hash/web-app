import { createHash } from "node:crypto"

import type { Attachment, NamedItem, Task, TaskNotification } from "./task-schema"

export type TaskWorkspaceDocument = { warningDays: number; lastReminderScanAt?: string }
export type TaskOptionDocument = NamedItem
export type TaskDocument = Omit<Task, "id"> & { deletedAt?: string | null }
export type TaskNotificationDocument = Omit<TaskNotification, "id"> & { sortKey: string }
export type TaskAttachmentDocument = Omit<Attachment, "id"> & { taskId: string; blobId: string }
export type TaskBlobDocument = { references: number; chunkCount: number }
export type TaskBlobChunkDocument = { bytes: Buffer }

export const taskWorkspacesCollection = "taskWorkspaces"
export const taskBlobChunkBytes = 256 * 1024

export function taskDocumentKey(...parts: string[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex")
}

export function taskNotificationSortKey(createdAt: string, readAt: string | null) {
  return `${readAt ? "0" : "1"}:${createdAt}`
}
