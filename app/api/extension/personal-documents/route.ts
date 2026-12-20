import type { NextRequest } from "next/server"
import { z } from "zod"

import { maxDocumentFileBytes, personalDocumentCommand } from "@/features/extension/data/personal-document"
import { extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"
import { changePersonalDocument, listPersonalDocuments, readPersonalDocument, readPersonalDocumentFile } from "@/features/extension/services/personal-document-store"

const idSchema = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)

const personalDocumentsArea = ["tien-ich/tai-lieu-cua-toi"] as const

export async function GET(request: NextRequest) {
  try {
    const { owner } = await extensionWorkspace(request, "read", { areas: personalDocumentsArea })
    const id = request.nextUrl.searchParams.get("id")
    const fileId = request.nextUrl.searchParams.get("file")
    if (fileId !== null) {
      const parsedDocument = idSchema.safeParse(id)
      const parsedFile = idSchema.safeParse(fileId)
      if (!parsedDocument.success || !parsedFile.success) return extensionJson({ error: "Mã tài liệu hoặc tệp không hợp lệ." }, 400)
      const file = await readPersonalDocumentFile(owner, parsedDocument.data, parsedFile.data)
      const filename = encodeURIComponent(file.name.toWellFormed()).replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16))
      return new Response(new Uint8Array(file.bytes), { headers: {
        "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      } })
    }
    if (id === null) return extensionJson({ documents: await listPersonalDocuments(owner) })
    const parsed = idSchema.safeParse(id)
    if (!parsed.success) return extensionJson({ error: "Mã tài liệu không hợp lệ." }, 400)
    return extensionJson({ document: await readPersonalDocument(owner, parsed.data) })
  } catch (error) {
    return extensionFailure("read personal documents", error)
  }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("x-extension-request") !== "1") return extensionJson({ error: "Yêu cầu không hợp lệ." }, 403)
  try {
    const form = await request.formData()
    let raw: unknown
    try { raw = JSON.parse(String(form.get("command") ?? "")) } catch { raw = null }
    const parsed = personalDocumentCommand.safeParse(raw)
    if (!parsed.success) return extensionJson({ error: parsed.error.issues[0].message }, 400)
    const command = parsed.data
    const file = form.get("file")
    let upload: { name: string; bytes: Uint8Array } | undefined
    if (file !== null) {
      if (!(file instanceof File) || !file.size || file.size > maxDocumentFileBytes) {
        return extensionJson({ error: "Tệp đính kèm phải có dung lượng từ 1 byte đến 3 MiB." }, 413)
      }
      upload = {
        name: file.name.replace(/[\u0000-\u001f\u007f/\\]/g, " ").trim().slice(0, 180) || "tai-lieu",
        bytes: new Uint8Array(await file.arrayBuffer()),
      }
    }
    if (command.action !== "create" && command.action !== "update" && upload) {
      return extensionJson({ error: "Không thể đính kèm tệp cho thao tác này." }, 400)
    }
    const { owner } = await extensionWorkspace(request, command.action === "remove-file" ? "update" : command.action, { areas: personalDocumentsArea })
    return extensionJson(await changePersonalDocument(owner, command, upload))
  } catch (error) {
    return extensionFailure("change personal documents", error)
  }
}
