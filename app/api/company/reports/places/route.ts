import type { NextRequest } from "next/server"

import { canUseReports } from "@/features/company/data/report-access"
import { placeRequest } from "@/features/company/data/place-sources"
import { fetchWebPage, fetchWikipedia, searchWikipedia } from "@/features/company/services/place-fetch"
import {
  addPlaceSource, changePlaceSource, checkPlaceSourceRoom, getReport, ReportError,
} from "@/features/company/services/report-store"
import { getAccess } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export const maxDuration = 60

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

function failure(error: unknown) {
  if (error instanceof ReportError) return json({ error: error.message }, error.status)
  console.error("[THIẾT KẾ places]", { error: error instanceof Error ? error.name : typeof error })
  return json({ error: "Máy chủ không xử lý được nguồn địa danh. Hãy thử lại." }, 500)
}

/**
 * Nguồn DD (địa danh – điều kiện tự nhiên): tìm và lấy trang Wikipedia tiếng Việt, tải trang web công khai, lưu văn bản người dùng
 * thêm (PDF đọc chữ trên trình duyệt, văn bản dán); đánh dấu nguồn ghi địa danh cũ; xóa nguồn.
 */
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-company-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
    if (!user) return json({ error: "Phiên đã hết hạn. Hãy đăng nhập lại." }, 401)
    const access = await getAccess(user)
    const parsed = placeRequest.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.issues[0]?.message ?? "Yêu cầu không hợp lệ." }, 400)
    const input = parsed.data
    const accessedAt = new Date().toISOString()

    switch (input.action) {
      case "search-wikipedia":
        if (!canUseReports(access, "update")) return json({ error: "Bạn chưa được cấp quyền cho thao tác này." }, 403)
        return json({ results: await searchWikipedia(input.query) })
      case "add-wikipedia": {
        await checkPlaceSourceRoom(access, input.reportId)
        const page = await fetchWikipedia(input.title)
        await addPlaceSource(user, access, input.reportId, { kind: "wikipedia", title: page.title, url: page.url, text: page.text, accessedAt })
        break
      }
      case "add-web": {
        await checkPlaceSourceRoom(access, input.reportId)
        const page = await fetchWebPage(input.url)
        await addPlaceSource(user, access, input.reportId, { kind: "web", title: page.title, url: page.url, text: page.text, accessedAt })
        break
      }
      case "add-text":
        await addPlaceSource(user, access, input.reportId, {
          kind: input.kind, title: input.title, ...(input.note && { note: input.note }), text: input.text, accessedAt,
        })
        break
      case "set-legacy":
        await changePlaceSource(user, access, input.reportId, input.sourceId, { legacy: input.legacy })
        break
      case "delete":
        await changePlaceSource(user, access, input.reportId, input.sourceId, "delete")
        break
    }
    return json({ detail: await getReport(access, input.reportId) })
  } catch (error) {
    return failure(error)
  }
}
