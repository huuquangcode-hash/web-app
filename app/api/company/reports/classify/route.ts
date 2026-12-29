import type { NextRequest } from "next/server"

import { canUseReports } from "@/features/company/data/report-access"
import {
  classifierPrompt, classifierSchema, classifierSystemPrompt, classifyRequest, cleanClassifications,
} from "@/features/company/data/page-classifier"
import { generateJson, GeminiError } from "@/features/company/services/gemini"
import { getAccess } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export const maxDuration = 60

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

/** Agent router: phân loại trang bản vẽ vào hạng mục theo chữ của tiêu đề trang (không gửi ảnh). */
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-company-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
    if (!user) return json({ error: "Phiên đã hết hạn. Hãy đăng nhập lại." }, 401)
    const access = await getAccess(user)
    if (!canUseReports(access, "update")) return json({ error: "Bạn chưa được cấp quyền cho thao tác này." }, 403)
    const parsed = classifyRequest.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.issues[0].message }, 400)

    const { result, model } = await generateJson<unknown>({
      system: classifierSystemPrompt, parts: [{ text: classifierPrompt(parsed.data) }], schema: classifierSchema,
    })
    return json({ results: cleanClassifications(result, parsed.data), model })
  } catch (error) {
    if (error instanceof GeminiError) return json({ error: error.message }, error.status)
    console.error("[THIẾT KẾ classify]", { error: error instanceof Error ? error.name : typeof error })
    return json({ error: "Máy chủ không phân loại được trang bản vẽ. Hãy thử lại." }, 500)
  }
}
