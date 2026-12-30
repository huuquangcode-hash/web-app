import type { NextRequest } from "next/server"

import { cleanFacts, factRequest, factSchema, factSystemPrompt } from "@/features/company/data/drawing-facts"
import { generateJson, GeminiError, type GeminiPart } from "@/features/company/services/gemini"
import { checkFactPages, listFacts, ReportError, saveFacts } from "@/features/company/services/report-store"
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
  console.error("[THIẾT KẾ facts]", { error: error instanceof Error ? error.name : typeof error })
  return json({ error: "Máy chủ không xử lý được số liệu bản vẽ. Hãy thử lại." }, 500)
}

/** Số liệu đã trích của cả hồ sơ, để xem lại. */
export async function GET(request: NextRequest) {
  try {
    const reportId = request.nextUrl.searchParams.get("reportId") ?? ""
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(reportId)) return json({ error: "Mã hồ sơ không hợp lệ." }, 400)
    const { access } = await session(request)
    return json({ pages: await listFacts(access, reportId) })
  } catch (error) {
    return failure(error)
  }
}

/** Agent chuyên biệt theo hạng mục: đọc ảnh trang và lưu số liệu thiết kế. Ảnh không được lưu lại trên máy chủ. */
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-company-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const { user, access } = await session(request)
    const parsed = factRequest.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.issues[0].message }, 400)
    const { reportId, drawingId, categoryName, pages } = parsed.data
    const numbers = pages.map(({ page }) => page)
    await checkFactPages(access, reportId, drawingId, numbers)

    const parts: GeminiPart[] = pages.flatMap(({ page, image }) => [
      { text: `Trang ${page}` },
      { inlineData: { mimeType: "image/jpeg", data: image } },
    ])
    const { result, model } = await generateJson<unknown>({ system: factSystemPrompt(categoryName), parts, schema: factSchema })
    const results = cleanFacts(result, numbers)
    await saveFacts(user, access, reportId, drawingId, results, model)
    return json({ results: results.map(({ page, facts }) => ({ page, count: facts.length })), model })
  } catch (error) {
    return failure(error)
  }
}
