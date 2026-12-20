import { connection, type NextRequest } from "next/server"

import { extensionCommand, extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"
import { familyCommand } from "@/features/personal/data/family"
import { changeFamily, loadFamily } from "@/features/personal/services/family-store"
import { personalAreas } from "@/features/system/data/areas"

export async function GET(request: NextRequest) {
  await connection()
  try {
    const { owner } = await extensionWorkspace(request, "read", { shareWithViewers: true, areas: personalAreas })
    return extensionJson(await loadFamily(owner))
  } catch (error) {
    return extensionFailure("load family", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const parsed = familyCommand.safeParse(await extensionCommand(request))
    if (!parsed.success) return extensionJson({ error: parsed.error.issues[0].message }, 400)
    const command = parsed.data
    const { owner } = await extensionWorkspace(request, command.action === "removeFile" ? "update" : command.action, { areas: personalAreas })
    return extensionJson(await changeFamily(owner, command))
  } catch (error) {
    return extensionFailure("change family", error)
  }
}
