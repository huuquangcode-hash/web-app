import { connection, type NextRequest } from "next/server"

import { documentId } from "@/features/extension/data/extension-schema"
import { extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"
import { familyDocumentInput, familyFileLimit } from "@/features/personal/data/family"
import { readFamilyFile, uploadFamilyFile } from "@/features/personal/services/family-store"
import { can } from "@/features/system/data/access"
import { personalAreas } from "@/features/system/data/areas"

function rasterMime(bytes: Buffer) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png"
  if (bytes.length >= 3 && bytes.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg"
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp"
}

export async function GET(request: NextRequest) {
  await connection()
  try {
    const { access, owner, readOnly } = await extensionWorkspace(request, "read", { shareWithViewers: true, areas: personalAreas })
    const id = documentId.safeParse(request.nextUrl.searchParams.get("id"))
    if (!id.success) return extensionJson({ error: "Mã tệp không hợp lệ." }, 400)
    const file = await readFamilyFile(owner, id.data, !readOnly && can(access, "export", { scope: "personal" }))
    const photo = file.kind === "photo"
    const filename = encodeURIComponent(file.name.toWellFormed()).replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16))
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        "Content-Type": photo ? file.mime : "application/octet-stream",
        "Content-Disposition": photo ? "inline" : `attachment; filename*=UTF-8''${filename}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch (error) {
    return extensionFailure("download family file", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-extension-request") !== "1") return extensionJson({ error: "Yêu cầu không hợp lệ." }, 403)
    const { owner } = await extensionWorkspace(request, "update", { areas: personalAreas })
    if (Number(request.headers.get("content-length")) > familyFileLimit + 16_384) {
      return extensionJson({ error: "Tệp tối đa 3 MiB." }, 413)
    }
    const data = await request.formData().catch(() => null)
    const memberId = documentId.safeParse(data?.get("memberId"))
    const file = data?.get("file")
    if (!memberId.success || !(file instanceof File) || !file.size || file.size > familyFileLimit) {
      return extensionJson({ error: "Chọn tệp hợp lệ có dung lượng tối đa 3 MiB." }, 400)
    }
    const kind = data?.get("kind")
    if (kind !== "photo" && kind !== "document") return extensionJson({ error: "Loại tệp không hợp lệ." }, 400)
    const name = file.name.replace(/[\u0000-\u001f\u007f/\\]/g, " ").trim().slice(0, 180) || "tai-lieu"
    const bytes = Buffer.from(await file.arrayBuffer())
    const meta = familyDocumentInput.safeParse({
      title: kind === "photo" ? "Ảnh đại diện" : data?.get("title"),
      expiresOn: kind === "photo" ? "" : data?.get("expiresOn"),
    })
    if (!meta.success) return extensionJson({ error: "Tên hoặc ngày hết hạn tài liệu không hợp lệ." }, 400)
    const mime = kind === "photo" ? rasterMime(bytes) : "application/octet-stream"
    if (!mime) return extensionJson({ error: "Ảnh cần có định dạng JPG, PNG hoặc WebP." }, 400)
    await uploadFamilyFile(owner, { ...meta.data, kind, memberId: memberId.data, name, mime, bytes })
    return extensionJson({ saved: true })
  } catch (error) {
    return extensionFailure("upload family file", error)
  }
}
