import { z } from "zod"

import { documentId } from "./extension-schema"

export const maxDocumentTitle = 160
export const maxDocumentContent = 20_000
export const maxDocumentPurpose = 1_000
export const maxDocumentFileBytes = 3 * 1024 * 1024

export const personalDocumentInput = z.object({
  title: z.string().trim().min(1, "Nhập tên tài liệu.").max(maxDocumentTitle, "Tên tài liệu tối đa 160 ký tự."),
  link: z.union([z.literal(""), z.url().max(2048).refine((value) => URL.parse(value)?.protocol === "https:", "Đường link phải bắt đầu bằng HTTPS.")]),
  content: z.string().trim().max(maxDocumentContent, "Nội dung tối đa 20.000 ký tự."),
  purpose: z.string().trim().max(maxDocumentPurpose, "Mục đích tối đa 1.000 ký tự."),
})
const savedDocument = { id: documentId, revision: z.number().int().positive() }
export const personalDocumentCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), input: personalDocumentInput }),
  z.object({ action: z.literal("update"), ...savedDocument, input: personalDocumentInput }),
  z.object({ action: z.literal("delete"), ...savedDocument }),
  z.object({ action: z.literal("remove-file"), ...savedDocument, fileId: documentId }),
])

export type PersonalDocumentInput = z.infer<typeof personalDocumentInput>
export type PersonalDocumentCommand = z.infer<typeof personalDocumentCommand>
export type PersonalDocumentSummary = { id: string; title: string; link: string; preview: string; purpose: string; attachment: PersonalDocumentAttachment | null; updatedAt: string; revision: number }
export type PersonalDocument = PersonalDocumentSummary & { content: string }
export type PersonalDocumentAttachment = { id: string; name: string; size: number }
export type PersonalDocumentUpload = { name: string; bytes: Uint8Array }
