import { NextResponse, type NextRequest } from "next/server"

import { drivePagePath } from "@/features/extension/data/navigation"
import { callbackPath, exchangeDriveCode, oauthCookie, verifyDriveOAuth } from "@/features/extension/services/drive-oauth"
import { saveDriveConnection } from "@/features/extension/services/drive-store"
import { extensionWorkspace, ExtensionError } from "@/features/extension/services/extension-request"

export async function GET(request: NextRequest) {
  const { searchParams, origin, protocol } = request.nextUrl
  const destination = new URL(drivePagePath, origin)
  let result = "invalid"
  let verified = false
  try {
    const { user, owner } = await extensionWorkspace(request, "update", { areas: ["tien-ich/google-drive"] })
    const verifier = verifyDriveOAuth(request.cookies.get(oauthCookie)?.value, searchParams.get("state"), user.uid, user.authTime, owner)
    if (verifier) {
      verified = true
      const code = searchParams.get("code")
      if (searchParams.get("error") === "access_denied") result = "cancelled"
      else if (code && !searchParams.has("error")) {
        const { accessToken, refreshToken } = await exchangeDriveCode(code, verifier)
        await saveDriveConnection(owner, accessToken, refreshToken)
        result = "connected"
      }
    }
  } catch (error) {
    if (error instanceof ExtensionError && error.status === 401) result = "session"
    else if (error instanceof ExtensionError && error.status === 400) result = "consent"
    else {
      const code = error && typeof error === "object" && "code" in error ? error.code : undefined
      console.error("[Google Drive callback]", { status: error instanceof ExtensionError ? error.status : undefined, code })
      result = "failed"
    }
  }
  destination.searchParams.set("ket-noi", result)
  const response = NextResponse.redirect(destination)
  response.headers.set("Cache-Control", "no-store")
  response.headers.set("Referrer-Policy", "no-referrer")
  if (verified) response.cookies.set(oauthCookie, "", {
    httpOnly: true, secure: protocol === "https:", sameSite: "lax", path: callbackPath, maxAge: 0,
  })
  return response
}
