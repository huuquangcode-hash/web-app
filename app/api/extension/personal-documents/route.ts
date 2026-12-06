import type { NextRequest } from "next/server"

import { documentId } from "@/features/extension/data/extension-schema"
import { personalDocumentCommand } from "@/features/extension/data/personal-document"
import { extensionCommand, extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"
import { changePersonalDocument, listPersonalDocuments, readPersonalDocument } from "@/features/extension/services/personal-document-store"

export async function GET(request: NextRequest) {
  try {
    const { owner } = await extensionWorkspace(request)
    const id = request.nextUrl.searchParams.get("id")
    if (id === null) return extensionJson({ documents: await listPersonalDocuments(owner) })
    const parsed = documentId.safeParse(id)
    if (!parsed.success) return extensionJson({ error: "Mã tài liệu không hợp lệ." }, 400)
    return extensionJson({ document: await readPersonalDocument(owner, parsed.data) })
  } catch (error) {
    return extensionFailure("read personal documents", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const parsed = personalDocumentCommand.safeParse(await extensionCommand(request))
    if (!parsed.success) return extensionJson({ error: parsed.error.issues[0].message }, 400)
    const { owner } = await extensionWorkspace(request, parsed.data.action)
    return extensionJson(await changePersonalDocument(owner, parsed.data))
  } catch (error) {
    return extensionFailure("change personal document", error)
  }
}
