import type { NextRequest } from "next/server"

import { adminCommand } from "@/features/system/data/access"
import { getAccess, writeAudit } from "@/features/system/services/access-store"
import { AdminError, commandTarget, executeAdminCommand, loadAdminView } from "@/features/system/services/admin-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

const cache = { "Cache-Control": "private, no-store" }
const failure = (message: string, status: number) => Response.json({ error: message }, { status, headers: cache })

function handleError(error: unknown, action?: string) {
  if (error instanceof AdminError) return failure(error.message, error.status)
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined
  if (code === "auth/email-already-exists") return failure("Email đã có tài khoản Firebase.", 409)
  if (code === "auth/user-not-found") return failure("Không tìm thấy tài khoản Firebase.", 404)
  if (action === "purge-account" && code === "auth/insufficient-permission") {
    return failure("Service account thiếu quyền firebaseauth.users.delete. Hãy cấp quyền rồi thử lại.", 503)
  }
  console.error("[System API]", { code, message: error instanceof Error ? error.message : "unknown" })
  return failure("Máy chủ không xử lý được dữ liệu quản trị. Hãy kiểm tra kết nối và quyền Firebase.", 500)
}

export async function GET(request: NextRequest) {
  const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
  if (!user) return failure("Phiên đã hết hạn.", 401)
  const item = request.nextUrl.searchParams.get("view") ?? ""
  try {
    const subject = request.nextUrl.searchParams.get("subject")?.slice(0, 250)
    return Response.json(await loadAdminView(await getAccess(user), item, subject), { headers: cache })
  } catch (error) {
    if (error instanceof AdminError && error.status === 403) {
      await writeAudit(user.uid, "view", item.slice(0, 100), { scope: "system" }, "denied").catch(console.error)
    }
    return handleError(error)
  }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("x-system-request") !== "1") return failure("Yêu cầu không hợp lệ.", 403)
  const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
  if (!user) return failure("Phiên đã hết hạn.", 401)
  const parsed = adminCommand.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return failure(parsed.error.issues[0].message, 400)
  const command = parsed.data
  try {
    await executeAdminCommand(await getAccess(user), command)
    return new Response(null, { status: 204, headers: cache })
  } catch (error) {
    const subject = ("uid" in command ? command.uid : "id" in command ? command.id : undefined) ?? ""
    await writeAudit(user.uid, command.action, subject, commandTarget(command),
      error instanceof AdminError && error.status === 403 ? "denied" : "failed",
      error instanceof AdminError ? { detail: error.message } : {}).catch(console.error)
    return handleError(error, command.action)
  }
}
