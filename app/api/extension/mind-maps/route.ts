import { connection, type NextRequest } from "next/server"

import { documentId } from "@/features/extension/data/extension-schema"
import { mindMapCommand } from "@/features/extension/data/mind-map"
import { extensionCommand, extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"
import { changeMindMap, listMindMaps, readMindMap } from "@/features/extension/services/mind-map-store"

const mindMapsArea = ["tien-ich/so-do-tu-duy"] as const

export async function GET(request: NextRequest) {
  await connection()
  try {
    const { owner } = await extensionWorkspace(request, "read", { areas: mindMapsArea })
    const id = request.nextUrl.searchParams.get("id")
    if (id !== null) {
      const parsed = documentId.safeParse(id)
      if (!parsed.success) return extensionJson({ error: "Mã sơ đồ không hợp lệ." }, 400)
      return extensionJson({ map: await readMindMap(owner, parsed.data) })
    }
    return extensionJson({ maps: await listMindMaps(owner) })
  } catch (error) {
    return extensionFailure("list mind maps", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const parsed = mindMapCommand.safeParse(await extensionCommand(request))
    if (!parsed.success) return extensionJson({ error: parsed.error.issues[0].message }, 400)
    const command = parsed.data
    const { owner } = await extensionWorkspace(request, command.action, { areas: mindMapsArea })
    return extensionJson(await changeMindMap(owner, command))
  } catch (error) {
    return extensionFailure("change mind map", error)
  }
}
