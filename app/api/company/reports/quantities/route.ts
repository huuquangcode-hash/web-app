import { connection, type NextRequest } from "next/server"

import { getQuantityRange, ReportError } from "@/features/company/services/report-store"
import { getAccess } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

const idPattern = /^[a-zA-Z0-9_-]{1,64}$/

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

/** Số liệu của một vùng ô Excel khối lượng đã lưu (nguồn SL), để xem lại. */
export async function GET(request: NextRequest) {
  await connection()
  try {
    const reportId = request.nextUrl.searchParams.get("reportId") ?? ""
    const rangeId = request.nextUrl.searchParams.get("rangeId") ?? ""
    if (!idPattern.test(reportId) || !idPattern.test(rangeId)) return json({ error: "Mã hồ sơ hoặc vùng ô không hợp lệ." }, 400)
    const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
    if (!user) return json({ error: "Phiên đã hết hạn. Hãy đăng nhập lại." }, 401)
    return json({ range: await getQuantityRange(await getAccess(user), reportId, rangeId) })
  } catch (error) {
    if (error instanceof ReportError) return json({ error: error.message }, error.status)
    console.error("[THIẾT KẾ quantities]", { error: error instanceof Error ? error.name : typeof error })
    return json({ error: "Máy chủ không tải được số liệu Excel. Hãy thử lại." }, 500)
  }
}
