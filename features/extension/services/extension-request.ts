import "server-only"

import type { NextRequest } from "next/server"

import { can, canOpenAnyArea, type Permission } from "@/features/system/data/access"
import { getAccess, personalWorkspaceTarget } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"
import { FirestoreConfigurationError } from "@/lib/firestore-admin"

export class ExtensionError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export async function extensionWorkspace(
  request: NextRequest,
  permission: Permission = "read",
  options: { shareWithViewers?: boolean; areas?: readonly string[] } = {},
) {
  const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
  if (!user) throw new ExtensionError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)
  const access = await getAccess(user)
  const target = { scope: "personal" } as const
  if (!can(access, "read", target) || !can(access, permission, target) || (options.areas && !canOpenAnyArea(access, options.areas))) {
    throw new ExtensionError("Bạn chưa được cấp quyền cho thao tác này.", 403)
  }
  return { user, access, ...personalWorkspaceTarget(access, options.shareWithViewers ?? false) }
}

export function extensionJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } })
}

export function extensionFailure(operation: string, error: unknown) {
  if (error instanceof ExtensionError) return extensionJson({ error: error.message }, error.status)
  if (error instanceof FirestoreConfigurationError) return extensionJson({ error: error.message }, 503)
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined
  console.error("[EXTENSION]", { operation, code, errorType: error instanceof Error ? error.name : typeof error })
  return extensionJson({ error: "Máy chủ gặp lỗi. Hãy thử lại sau." }, 500)
}

export async function extensionCommand(request: NextRequest): Promise<unknown> {
  if (request.headers.get("x-extension-request") !== "1") {
    throw new ExtensionError("Yêu cầu không hợp lệ.", 403)
  }
  try {
    return await request.json()
  } catch {
    throw new ExtensionError("Dữ liệu gửi lên không hợp lệ.", 400)
  }
}
