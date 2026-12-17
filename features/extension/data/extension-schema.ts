import { z } from "zod"

export const documentId = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
export const noteInput = z.object({
  title: z.string().trim().min(1, "Hãy nhập nội dung ghi chú.").max(160, "Nội dung tối đa 160 ký tự."),
  detail: z.string().trim().max(2000, "Chi tiết tối đa 2.000 ký tự."),
})

export const noteCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("save"), id: documentId.optional(), input: noteInput }),
  z.object({ action: z.literal("complete"), id: documentId, completed: z.boolean() }),
  z.object({ action: z.literal("delete"), id: documentId }),
])

export type NoteInput = z.infer<typeof noteInput>
export type NoteCommand = z.infer<typeof noteCommand>
export type Note = NoteInput & {
  id: string
  completed: boolean
  createdAt: string
  updatedAt: string
  completedAt: string | null
}

/** Number of records per Tiện ích item id; items without a counter are absent. */
export type ExtensionCounts = Partial<Record<string, number>>

/** What is still missing on the server before Google Drive can be connected. */
export type DriveSetup = { missing: string[]; redirectUri: string }

export type DriveAccount = {
  id: string
  name: string
  email: string
  used: string | null
  driveUsed: string | null
  limit: string | null
  checkedAt: string
}

export const driveFolderType = "application/vnd.google-apps.folder"

export type DriveFile = {
  id: string
  name: string
  mimeType: string
  webViewLink?: string
  modifiedTime?: string
  size?: string
  resourceKey?: string
}

export type DrivePage = { files: DriveFile[]; nextPageToken?: string }
