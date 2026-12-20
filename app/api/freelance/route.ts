import type { NextRequest } from "next/server"

import { freelanceCommand } from "@/features/freelance/data/freelance-schema"
import { changeFreelanceProject, FreelanceError, getFreelanceWorkspace } from "@/features/freelance/services/freelance-service"
import { canOpenAnyArea } from "@/features/system/data/access"
import { freelancePageAreas } from "@/features/system/data/areas"
import { getAccess } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

async function userFor(request: NextRequest) {
  const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
  if (!user) throw new FreelanceError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)
  return user
}

function failure(operation: string, error: unknown) {
  if (error instanceof FreelanceError) return json({ error: error.message }, error.status)
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined
  console.error("[FREELANCE Firestore]", { operation, code, error: error instanceof Error ? error.name : typeof error })
  return json({ error: "Máy chủ không xử lý được dữ liệu dự án. Hãy thử lại." }, 500)
}

export async function GET(request: NextRequest) {
  try {
    const access = await getAccess(await userFor(request))
    if (!canOpenAnyArea(access, freelancePageAreas)) throw new FreelanceError("Bạn chưa được cấp quyền xem FREELANCE.", 403)
    return json(await getFreelanceWorkspace(access))
  } catch (error) {
    return failure("load", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-freelance-request") !== "1") return json({ error: "Yêu cầu không hợp lệ." }, 403)
    const user = await userFor(request)
    const parsed = freelanceCommand.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return json({ error: parsed.error.issues[0].message }, 400)
    const access = await getAccess(user)
    if (!canOpenAnyArea(access, freelancePageAreas)) throw new FreelanceError("Bạn chưa được cấp quyền xem FREELANCE.", 403)
    return json(await changeFreelanceProject(user, access, parsed.data))
  } catch (error) {
    return failure("update", error)
  }
}
