import { z } from "zod"

import { taskSchema } from "./task-schema"

const id = z.string().min(1).max(64)
const date = z.iso.datetime()

export const optionNameSchema = z.object({ name: z.string().trim().min(1, "Nhập tên.").max(100) })
export const warningSchema = z.object({ days: z.number().int().min(1).max(90) })

export const taskCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), input: taskSchema, removed: z.array(id).max(4), current: z.object({ id, updatedAt: date }).optional() }),
  z.object({ action: z.literal("delete"), id, updatedAt: date }),
  z.object({ action: z.literal("copy"), id }),
  z.object({ action: z.literal("option"), kind: z.enum(["category", "member"]), name: optionNameSchema.shape.name }),
  z.object({ action: z.literal("settings"), days: warningSchema.shape.days }),
  z.object({ action: z.literal("read"), id: id.optional() }),
])

export type TaskCommand = z.input<typeof taskCommandSchema>
export const maxAttachmentBytes = 5 * 1024 * 1024
export const maxAttachmentCount = 4
