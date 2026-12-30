import { connection, type NextRequest } from "next/server"

import {
  cleanSourcePages, legalSchema, legalSystemPrompt, sourceRequest, titleBlockSchema, titleBlockSystemPrompt,
} from "@/features/company/data/project-info"
import { generateJson, GeminiError, type GeminiPart } from "@/features/company/services/gemini"
import {
  checkLegalPages, checkTitleBlockPages, getReport, listSources, ReportError, saveLegalPages, saveTitleBlocks,
} from "@/features/company/services/report-store"
import { getAccess } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export const maxDuration = 60

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

async function session(request: NextRequest) {
  const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
  if (!user) throw new ReportError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)
  return { user, access: await getAccess(user) }
}

function failure(error: unknown) {
  if (error instanceof ReportError || error instanceof GeminiError) return json({ error: error.message }, error.status)
  console.error("[THIẾT KẾ sources]", { error: error instanceof Error ? error.name : typeof error })
  return json({ error: "Máy chủ không xử lý được khung tên hoặc văn bản pháp lý. Hãy thử lại." }, 500)
}

/** Kết quả đọc khung tên và văn bản pháp lý của hồ sơ (chọn thông tin dự án). */
export async function GET(request: NextRequest) {
  await connection()
  try {
    const reportId = request.nextUrl.searchParams.get("reportId") ?? ""
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(reportId)) return json({ error: "Mã hồ sơ không hợp lệ." }, 400)
    const { access } = await session(request)
    return json(await listSources(access, reportId))
  } catch (error) {
    return failure(error)
  }
}

/**
 * Agent đọc khung tên bản vẽ hoặc văn bản pháp lý (bản scan) từ ảnh trang chụp trên trình duyệt; chỉ chép nguyên văn.
 * Ảnh không được lưu lại trên máy chủ, chỉ lưu kết quả chép.
 */
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-company-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const { user, access } = await session(request)
    const parsed = sourceRequest.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.issues[0].message }, 400)
    const input = parsed.data
    const pageNumbers = input.pages.map(({ page }) => page)
    if (input.kind === "title-block") await checkTitleBlockPages(access, input.reportId, input.drawingId, pageNumbers)
    else await checkLegalPages(access, input.reportId, input.docId, input.pageCount, pageNumbers)

    const parts: GeminiPart[] = input.pages.flatMap(({ page, image }) => [
      { text: `Trang ${page}` },
      { inlineData: { mimeType: "image/jpeg", data: image } },
    ])
    const legal = input.kind === "legal"
    const { result, model } = await generateJson<unknown>({
      system: legal ? legalSystemPrompt : titleBlockSystemPrompt, parts, schema: legal ? legalSchema : titleBlockSchema,
    })
    const pages = cleanSourcePages(result, pageNumbers, input.kind)
    // Trang agent không trả kết quả vẫn được ghi (rỗng) để biết đã đọc.
    const byPage = new Map(pages.map((page) => [page.page, page]))
    const complete = pageNumbers.map((page) => byPage.get(page) ?? { page, header: null, items: [] })
    if (input.kind === "title-block") {
      await saveTitleBlocks(user, access, input.reportId, input.drawingId, complete, model)
      return json({ detail: await getReport(access, input.reportId) })
    }
    const docId = await saveLegalPages(user, access, input.reportId,
      { docId: input.docId, fileName: input.fileName, pageCount: input.pageCount }, complete, model)
    return json({ docId, detail: await getReport(access, input.reportId) })
  } catch (error) {
    return failure(error)
  }
}
