import { z } from "zod"

import { taskSchema } from "./task-schema"

export const taskIdSchema = z.string().min(1).max(64).regex(/^[a-zA-Z0-9-]+$/)
const id = taskIdSchema
const date = z.iso.datetime()

export const optionNameSchema = z.object({ name: z.string().trim().min(1, "Nhập tên.").max(100) })
export const warningSchema = z.object({ days: z.number().int().min(1).max(90) })

export const taskCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), input: taskSchema, removed: z.array(id).max(4), current: z.object({ id, updatedAt: date }).optional() }),
  z.object({ action: z.literal("delete"), id, updatedAt: date }),
  z.object({ action: z.literal("restore"), id }),
  z.object({ action: z.literal("purge"), id, deletedAt: date }),
  z.object({ action: z.literal("copy"), id }),
  z.object({ action: z.literal("completion"), id, updatedAt: date, completed: z.boolean() }),
  z.object({ action: z.literal("option"), kind: z.enum(["category", "member"]), name: optionNameSchema.shape.name }),
  z.object({ action: z.literal("rename-category"), id, name: optionNameSchema.shape.name }),
  z.object({ action: z.literal("delete-category"), id }),
  z.object({ action: z.literal("settings"), days: warningSchema.shape.days }),
  z.object({ action: z.literal("read"), id: id.optional() }),
])

export type TaskCommand = z.input<typeof taskCommandSchema>
export const maxUploadBytes = 4 * 1024 * 1024
export const maxAttachmentCount = 4
export const taskUploadLimitMessage = "Mỗi lần lưu được tải tối đa 4 tệp, tổng dung lượng 4 MiB."

export function isValidTaskUpload(files: ArrayLike<{ size: number }>) {
  const selected = Array.from(files)
  return selected.length <= maxAttachmentCount &&
    selected.every((file) => file.size > 0) &&
    selected.reduce((size, file) => size + file.size, 0) <= maxUploadBytes
}
