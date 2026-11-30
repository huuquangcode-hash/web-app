import { connection, type NextRequest } from "next/server"

import { documentId } from "@/features/extension/data/extension-schema"
import { mindMapCommand } from "@/features/extension/data/mind-map"
import { extensionCommand, extensionFailure, extensionJson, extensionUser } from "@/features/extension/services/extension-request"
import { changeMindMap, listMindMaps, readMindMap } from "@/features/extension/services/mind-map-store"

export async function GET(request: NextRequest) {
  await connection()
  try {
    const { uid } = await extensionUser(request)
    const id = request.nextUrl.searchParams.get("id")
    if (id !== null) {
      const parsed = documentId.safeParse(id)
      if (!parsed.success) return extensionJson({ error: "Mã sơ đồ không hợp lệ." }, 400)
      return extensionJson({ map: await readMindMap(uid, parsed.data) })
    }
    return extensionJson({ maps: await listMindMaps(uid) })
  } catch (error) {
    return extensionFailure("list mind maps", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const parsed = mindMapCommand.safeParse(await extensionCommand(request))
    if (!parsed.success) return extensionJson({ error: parsed.error.issues[0].message }, 400)
    const command = parsed.data
    const { uid } = await extensionUser(request, command.action)
    return extensionJson(await changeMindMap(uid, command))
  } catch (error) {
    return extensionFailure("change mind map", error)
  }
}
