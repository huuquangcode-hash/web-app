import type { NextRequest } from "next/server"

import { noteCommand } from "@/features/extension/data/extension-schema"
import { extensionCommand, extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"
import { changeNote, listNotes } from "@/features/extension/services/note-store"

const notesArea = ["tien-ich/ghi-chu"] as const

export async function GET(request: NextRequest) {
  try {
    const { owner } = await extensionWorkspace(request, "read", { areas: notesArea })
    return extensionJson({ notes: await listNotes(owner) })
  } catch (error) {
    return extensionFailure("load notes", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const parsed = noteCommand.safeParse(await extensionCommand(request))
    if (!parsed.success) return extensionJson({ error: parsed.error.issues[0].message }, 400)
    const command = parsed.data
    const permission = command.action === "delete" ? "delete"
      : command.action === "save" && !command.id ? "create" : "update"
    const { owner } = await extensionWorkspace(request, permission, { areas: notesArea })
    const note = await changeNote(owner, command)
    return extensionJson({ note })
  } catch (error) {
    return extensionFailure("change note", error)
  }
}
