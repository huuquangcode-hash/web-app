import { z } from "zod"

import { documentId } from "./extension-schema"

export const maxDocumentTitle = 160
export const maxDocumentContent = 20_000

export const personalDocumentInput = z.object({
  title: z.string().trim().min(1, "Nhập tên tài liệu.").max(maxDocumentTitle, "Tên tài liệu tối đa 160 ký tự."),
  content: z.string().trim().min(1, "Nhập nội dung tài liệu.").max(maxDocumentContent, "Nội dung tối đa 20.000 ký tự."),
})
const savedDocument = { id: documentId, revision: z.number().int().positive() }
export const personalDocumentCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), input: personalDocumentInput }),
  z.object({ action: z.literal("update"), ...savedDocument, input: personalDocumentInput }),
  z.object({ action: z.literal("delete"), ...savedDocument }),
])

export type PersonalDocumentInput = z.infer<typeof personalDocumentInput>
export type PersonalDocumentCommand = z.infer<typeof personalDocumentCommand>
export type PersonalDocumentSummary = { id: string; title: string; preview: string; updatedAt: string; revision: number }
export type PersonalDocument = PersonalDocumentSummary & { content: string }
