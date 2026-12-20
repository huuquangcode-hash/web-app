import { connection, type NextRequest } from "next/server"

import { countExtensionItems } from "@/features/extension/services/count-store"
import { extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"
import { canOpenArea } from "@/features/system/data/access"
import { extensionAreas } from "@/features/system/data/areas"

export async function GET(request: NextRequest) {
  // A GET-only route would otherwise be prerendered at build time, where there is no session.
  await connection()
  try {
    const { access, owner } = await extensionWorkspace(request, "read", { areas: extensionAreas })
    return extensionJson({ counts: await countExtensionItems(owner, (item) => canOpenArea(access, "tien-ich", item)) })
  } catch (error) {
    return extensionFailure("count items", error)
  }
}
