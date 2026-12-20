import { connection, type NextRequest } from "next/server"

import { documentId } from "@/features/extension/data/extension-schema"
import { streamMindMapFile } from "@/features/extension/data/mind-map-file"
import { extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"
import { readMindMap } from "@/features/extension/services/mind-map-store"

export async function GET(request: NextRequest) {
  await connection()
  try {
    const { owner } = await extensionWorkspace(request, "export", { areas: ["tien-ich/so-do-tu-duy"] })
    const id = documentId.safeParse(request.nextUrl.searchParams.get("id"))
    if (!id.success) return extensionJson({ error: "Mã sơ đồ không hợp lệ." }, 400)
    const map = await readMindMap(owner, id.data)
    const title = map.title.replace(/[\u0000-\u001f\\/:*?"<>|]/g, " ").trim() || "So do tu duy"
    const filename = encodeURIComponent(`${title.toWellFormed()}.mindmap`).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)
    return new Response(streamMindMapFile(map), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="so-do-tu-duy.mindmap"; filename*=UTF-8''${filename}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    return extensionFailure("export mind map JSON", error)
  }
}
