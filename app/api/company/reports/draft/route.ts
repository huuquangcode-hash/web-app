import { connection, type NextRequest } from "next/server"
import { z } from "zod"

import {
  buildDraftParagraphs, buildPlaceParagraphs, draftChecker, draftParagraphs, draftPrompt, draftSchema, draftSystemPrompt,
  placeDraftPrompt, placeDraftSchema, placeDraftSystemPrompt, placePromptSources, templateDraft, type SectionDraft,
} from "@/features/company/data/section-draft"
import { dedupeFacts, rankFacts } from "@/features/company/data/section-review"
import { generateJson, GeminiError } from "@/features/company/services/gemini"
import { listDrafts, loadDraftContext, ReportError, saveDraft, saveEditedDraft } from "@/features/company/services/report-store"
import { getAccess } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export const maxDuration = 60

/** Số liệu tối đa gửi cho agent tổng hợp trong một lần soạn (giữ yêu cầu trong giới hạn thời gian). */
const maxFacts = 1200
const maxQuantities = 600
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/)
const draftRequest = z.object({ reportId: id, sectionId: id })
const saveRequest = z.object({ reportId: id, sectionId: id, paragraphs: draftParagraphs })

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
  console.error("[THIẾT KẾ draft]", { error: error instanceof Error ? error.name : typeof error })
  return json({ error: "Máy chủ không soạn được mục này. Hãy thử lại." }, 500)
}

/** Bản soạn của mọi mục (editor và xuất Word). */
export async function GET(request: NextRequest) {
  await connection()
  try {
    const reportId = request.nextUrl.searchParams.get("reportId") ?? ""
    if (!id.safeParse(reportId).success) return json({ error: "Mã hồ sơ không hợp lệ." }, 400)
    const { access } = await session(request)
    return json({ drafts: await listDrafts(access, reportId) })
  } catch (error) {
    return failure(error)
  }
}

/**
 * Agent tổng hợp soạn một mục cho dự án đang làm (thay bản soạn cũ). Mục CH/DD/thiếu bản vẽ được soạn không cần agent;
 * bản agent viết được máy chủ kiểm tra từng số, số không có nguồn tô đỏ.
 */
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-company-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const { user, access } = await session(request)
    const parsed = draftRequest.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: "Yêu cầu soạn mục không hợp lệ." }, 400)
    const context = await loadDraftContext(access, parsed.data.reportId, parsed.data.sectionId)
    const { section, mode } = context
    const generatedAt = new Date().toISOString()
    let draft: SectionDraft
    if (mode !== "ai") {
      draft = { sectionId: section.id, mode, paragraphs: templateDraft(mode, section.body ?? ""), sourceCount: 0, generatedAt }
    } else if (!section.sources.includes("KT") && !section.sources.includes("SL") && !section.sources.includes("PL")) {
      // Mục DD: viết từ nguồn địa danh đã tải về, mỗi đoạn ghi nguồn.
      const sources = placePromptSources(context.places)
      const { result, model } = await generateJson<unknown>({
        system: placeDraftSystemPrompt, parts: [{ text: placeDraftPrompt(section, context.project, sources) }], schema: placeDraftSchema,
      })
      const paragraphs = buildPlaceParagraphs(result, section.body ?? "", context.project, sources)
      if (!paragraphs.length) return json({ error: "Agent không trả về nội dung. Hãy thử lại." }, 502)
      draft = { sectionId: section.id, mode, paragraphs, model, generatedAt, sourceCount: sources.length }
    } else {
      const usesDrawing = section.sources.includes("KT")
      if (usesDrawing && !context.facts.length) {
        return json({ error: `Chưa có số liệu bản vẽ của hạng mục “${context.categoryName}”. Hãy chạy agent trích số liệu ở tab Đối chiếu trước.` }, 409)
      }
      const legalSection = !usesDrawing && !section.sources.includes("SL") && section.sources.includes("PL")
      const pick = { title: section.title, body: section.body ?? "" }
      const sources = {
        project: context.project,
        facts: rankFacts(pick, dedupeFacts(context.facts), maxFacts),
        quantities: rankFacts(pick, context.quantities, maxQuantities),
        legal: legalSection || section.sources.includes("PL") ? context.legal : [],
      }
      const { result, model } = await generateJson<unknown>({
        system: draftSystemPrompt, parts: [{ text: draftPrompt(section, sources, legalSection) }], schema: draftSchema,
      })
      const paragraphs = buildDraftParagraphs(result, section.body ?? "", draftChecker(sources))
      if (!paragraphs.length) return json({ error: "Agent không trả về nội dung. Hãy thử lại." }, 502)
      draft = {
        sectionId: section.id, mode, paragraphs, model, generatedAt,
        sourceCount: sources.facts.length + sources.quantities.length + sources.legal.length,
      }
    }
    await saveDraft(user, context.ref, draft, "draft")
    return json({ draft })
  } catch (error) {
    return failure(error)
  }
}

/** Lưu nội dung người dùng đã sửa trong editor. */
export async function PUT(request: NextRequest) {
  try {
    if (request.headers.get("x-company-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const { user, access } = await session(request)
    const parsed = saveRequest.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Nội dung mục không hợp lệ." }, 400)
    const { reportId, sectionId, paragraphs } = parsed.data
    return json({ draft: await saveEditedDraft(user, access, reportId, sectionId, paragraphs) })
  } catch (error) {
    return failure(error)
  }
}
