import type { NextRequest } from "next/server"
import { z } from "zod"

import { dedupeFacts, rankFacts, resolveFindings, reviewPrompt, reviewSchema, reviewSystemPrompt, textHash } from "@/features/company/data/section-review"
import { generateJson, GeminiError } from "@/features/company/services/gemini"
import { getReport, loadReviewContext, ReportError, saveReview } from "@/features/company/services/report-store"
import { getAccess } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export const maxDuration = 60

/** Số liệu tối đa gửi cho agent trong một lần đối chiếu (giữ yêu cầu trong giới hạn thời gian). */
const maxFacts = 1200
/** Số liệu Excel khối lượng tối đa gửi kèm (xếp ưu tiên giống số liệu bản vẽ). */
const maxQuantities = 600
const reviewRequest = z.object({
  reportId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  sectionId: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
})

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

/**
 * Agent đối chiếu (QA) một mục: so số liệu trong nội dung mẫu với số liệu bản vẽ và Excel khối lượng của hạng mục; số lệch
 * được tự sửa theo nguồn chính và ghi nhật ký (người dùng hoàn tác được từng thay đổi).
 */
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-company-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
    if (!user) return json({ error: "Phiên đã hết hạn. Hãy đăng nhập lại." }, 401)
    const access = await getAccess(user)
    const parsed = reviewRequest.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: "Yêu cầu đối chiếu không hợp lệ." }, 400)
    const { reportId, sectionId } = parsed.data

    const context = await loadReviewContext(access, reportId, sectionId)
    if (context.primary === "KT" && !context.facts.length) {
      return json({ error: `Chưa có số liệu bản vẽ của hạng mục “${context.categoryName}”. Hãy chạy agent trích số liệu trước.` }, 409)
    }
    const body = context.section.body ?? ""
    const section = { title: context.section.title, body }
    const distinct = dedupeFacts(context.facts)
    const facts = rankFacts(section, distinct, maxFacts)
    const quantities = rankFacts(section, context.quantities, maxQuantities)
    const { result, model } = await generateJson<unknown>({
      system: reviewSystemPrompt,
      parts: [{ text: reviewPrompt(section, facts, quantities) }],
      schema: reviewSchema,
    })
    const findings = resolveFindings(result, body, facts, { quantities, primary: context.primary })
    await saveReview(user, context.ref, {
      sectionId, bodyHash: textHash(body), findings, factCount: facts.length + quantities.length, model, reviewedAt: new Date().toISOString(),
    })
    return json({
      detail: await getReport(access, reportId),
      truncated: distinct.length > maxFacts || context.quantities.length > maxQuantities,
      unreadPages: context.pageCount - context.readPages,
    })
  } catch (error) {
    if (error instanceof ReportError || error instanceof GeminiError) return json({ error: error.message }, error.status)
    console.error("[THIẾT KẾ review]", { error: error instanceof Error ? error.name : typeof error })
    return json({ error: "Máy chủ không đối chiếu được mục này. Hãy thử lại." }, 500)
  }
}
