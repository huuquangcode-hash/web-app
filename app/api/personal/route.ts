import { connection, type NextRequest } from "next/server"

import { extensionCommand, extensionFailure, extensionJson, extensionUser } from "@/features/extension/services/extension-request"
import { familyCommand } from "@/features/personal/data/family"
import { changeFamily, loadFamily } from "@/features/personal/services/family-store"

export async function GET(request: NextRequest) {
  await connection()
  try {
    const { uid } = await extensionUser(request)
    return extensionJson(await loadFamily(uid))
  } catch (error) {
    return extensionFailure("load family", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const parsed = familyCommand.safeParse(await extensionCommand(request))
    if (!parsed.success) return extensionJson({ error: parsed.error.issues[0].message }, 400)
    const command = parsed.data
    const { uid } = await extensionUser(request, command.action === "removeFile" ? "update" : command.action)
    return extensionJson(await changeFamily(uid, command))
  } catch (error) {
    return extensionFailure("change family", error)
  }
}
