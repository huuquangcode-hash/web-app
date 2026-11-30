import type { NextRequest } from "next/server"

import { noteCommand } from "@/features/extension/data/extension-schema"
import { extensionCommand, extensionFailure, extensionJson, extensionUser } from "@/features/extension/services/extension-request"
import { changeNote, listNotes } from "@/features/extension/services/note-store"

export async function GET(request: NextRequest) {
  try {
    const { uid } = await extensionUser(request)
    return extensionJson({ notes: await listNotes(uid) })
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
    const { uid } = await extensionUser(request, permission)
    const note = await changeNote(uid, command)
    return extensionJson({ note })
  } catch (error) {
    return extensionFailure("change note", error)
  }
}
