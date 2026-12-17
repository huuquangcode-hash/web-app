import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"

import { documentId } from "@/features/extension/data/extension-schema"
import { beginDriveOAuth, callbackPath, driveConfigured, driveSetupIssues, oauthCookie, oauthLifetime } from "@/features/extension/services/drive-oauth"
import { listDriveAccounts, listDriveFiles, refreshDriveQuota, removeDriveConnection } from "@/features/extension/services/drive-store"
import { isSystemAdmin } from "@/features/system/data/access"
import { extensionCommand, extensionFailure, extensionJson, extensionWorkspace } from "@/features/extension/services/extension-request"

const driveId = z.string().regex(/^[a-f0-9]{64}$/)
const fileQuery = z.object({
  account: driveId,
  folder: documentId,
  page: z.string().max(4096).optional(),
  key: documentId.optional(),
})
const driveCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("connect") }),
  z.object({ action: z.literal("refresh"), id: driveId }),
  z.object({ action: z.literal("disconnect"), id: driveId }),
])

export async function GET(request: NextRequest) {
  try {
    const { access, owner } = await extensionWorkspace(request)
    const params = request.nextUrl.searchParams
    if (!params.has("account")) {
      const configured = driveConfigured()
      return extensionJson({
        accounts: await listDriveAccounts(owner), configured,
        // Only administrators can act on the server configuration.
        ...(!configured && (access.superAdmin || isSystemAdmin(access)) && {
          setup: { missing: driveSetupIssues(), redirectUri: new URL(callbackPath, request.nextUrl.origin).href },
        }),
      })
    }
    const parsed = fileQuery.safeParse({
      account: params.get("account"), folder: params.get("folder") ?? "root",
      page: params.get("page") ?? undefined, key: params.get("key") ?? undefined,
    })
    if (!parsed.success) return extensionJson({ error: "Thư mục hoặc tài khoản Google Drive không hợp lệ." }, 400)
    const { account, folder, page, key } = parsed.data
    return extensionJson(await listDriveFiles(owner, account, folder, page, key))
  } catch (error) {
    return extensionFailure("load drive", error)
  }
}

export async function POST(request: NextRequest) {
  try {
    const parsed = driveCommand.safeParse(await extensionCommand(request))
    if (!parsed.success) return extensionJson({ error: "Thao tác Google Drive không hợp lệ." }, 400)
    const command = parsed.data
    const { user, owner } = await extensionWorkspace(request, command.action === "refresh" ? "read" : "update")
    if (command.action === "connect") {
      const start = beginDriveOAuth(request.nextUrl.origin, user.uid, user.authTime, owner)
      const response = NextResponse.json({ url: start.url }, { headers: { "Cache-Control": "private, no-store" } })
      response.cookies.set(oauthCookie, start.cookie, {
        httpOnly: true, secure: start.secure, sameSite: "lax", path: callbackPath, maxAge: oauthLifetime,
      })
      return response
    }
    if (command.action === "refresh") return extensionJson({ account: await refreshDriveQuota(owner, command.id) })
    await removeDriveConnection(owner, command.id)
    return extensionJson({ removed: true })
  } catch (error) {
    return extensionFailure("change drive", error)
  }
}
