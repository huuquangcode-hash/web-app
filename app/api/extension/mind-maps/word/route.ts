import { connection, type NextRequest } from "next/server"

import { documentId } from "@/features/extension/data/extension-schema"
import { extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"
import { readMindMap } from "@/features/extension/services/mind-map-store"
import { createMindMapWord } from "@/features/extension/services/mind-map-word"

export async function GET(request: NextRequest) {
  await connection()
  try {
    const { owner } = await extensionWorkspace(request, "export", { areas: ["tien-ich/so-do-tu-duy"] })
    const parsed = documentId.safeParse(request.nextUrl.searchParams.get("id"))
    if (!parsed.success) return extensionJson({ error: "Mã sơ đồ không hợp lệ." }, 400)
    const map = await readMindMap(owner, parsed.data)
    if (!map.branches.length) return extensionJson({ error: "Hãy thêm nhánh trước khi xuất Word." }, 422)
    const safeTitle = map.title.replace(/[\u0000-\u001f\\/:*?"<>|]/g, " ").trim() || "So do tu duy"
    const filename = encodeURIComponent(`${safeTitle}.docx`).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)
    return new Response(await createMindMapWord(map), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="so-do-tu-duy.docx"; filename*=UTF-8''${filename}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    return extensionFailure("export mind map", error)
  }
}
