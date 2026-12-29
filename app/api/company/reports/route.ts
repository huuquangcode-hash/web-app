import type { NextRequest } from "next/server"

import { reportCommand } from "@/features/company/data/report-schema"
import { changeReport, getReport, listReports, ReportError } from "@/features/company/services/report-store"
import { getAccess } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

const reportIdPattern = /^[a-zA-Z0-9_-]{1,64}$/

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

async function userFor(request: NextRequest) {
  const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
  if (!user) throw new ReportError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)
  return user
}

function failure(operation: string, error: unknown) {
  if (error instanceof ReportError) return json({ error: error.message }, error.status)
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined
  console.error("[THIẾT KẾ thuyết minh Firestore]", { operation, code, error: error instanceof Error ? error.name : typeof error })
  return json({ error: "Máy chủ không xử lý được hồ sơ thuyết minh. Hãy thử lại." }, 500)
}

export async function GET(request: NextRequest) {
  try {
    const access = await getAccess(await userFor(request))
    const reportId = request.nextUrl.searchParams.get("reportId")
    if (reportId === null) return json(await listReports(access))
    if (!reportIdPattern.test(reportId)) return json({ error: "Mã hồ sơ không hợp lệ." }, 400)
    return json(await getReport(access, reportId))
  } catch (error) {
    return failure("load", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-company-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const user = await userFor(request)
    const parsed = reportCommand.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.issues[0].message }, 400)
    const access = await getAccess(user)
    const reportId = await changeReport(user, access, parsed.data)
    return json(reportId ? await getReport(access, reportId) : await listReports(access))
  } catch (error) {
    return failure(request.method, error)
  }
}
