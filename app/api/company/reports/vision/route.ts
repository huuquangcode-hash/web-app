import type { NextRequest } from "next/server"

import { canUseReports } from "@/features/company/data/report-access"
import { cleanReadings, routerSchema, routerSystemPrompt, visionRequest } from "@/features/company/data/drawing-vision"
import { generateJson, GeminiError, type GeminiPart } from "@/features/company/services/gemini"
import { getAccess } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export const maxDuration = 60

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

/** Agent router: đọc tiêu đề các trang bản vẽ chỉ có nét vẽ. Ảnh không được lưu lại trên máy chủ. */
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-company-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
    if (!user) return json({ error: "Phiên đã hết hạn. Hãy đăng nhập lại." }, 401)
    const access = await getAccess(user)
    if (!canUseReports(access, "update")) return json({ error: "Bạn chưa được cấp quyền cho thao tác này." }, 403)
    const parsed = visionRequest.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.issues[0].message }, 400)

    const parts: GeminiPart[] = parsed.data.pages.flatMap(({ page, image }) => [
      { text: `Trang ${page}` },
      { inlineData: { mimeType: "image/jpeg", data: image } },
    ])
    const { result, model } = await generateJson<unknown>({ system: routerSystemPrompt, parts, schema: routerSchema })
    const readings = cleanReadings(result, parsed.data.pages.map(({ page }) => page))
    return json({ readings, model })
  } catch (error) {
    if (error instanceof GeminiError) return json({ error: error.message }, error.status)
    console.error("[THIẾT KẾ router]", { error: error instanceof Error ? error.name : typeof error })
    return json({ error: "Máy chủ không đọc được ảnh bản vẽ. Hãy thử lại." }, 500)
  }
}
