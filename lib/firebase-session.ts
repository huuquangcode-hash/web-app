import "server-only"

import { getAppAdminAuth } from "@/lib/firestore-admin"

export { dashboardSessionCookie } from "./dashboard-session-cookie"

export async function getFirebaseUserProfile(token: string | undefined) {
  if (!token || token.length > 3800) return null
  try {
    const auth = getAppAdminAuth()
    const tokenData = await auth.verifyIdToken(token)
    const account = await auth.getUser(tokenData.uid)
    if (account.disabled || (account.tokensValidAfterTime && tokenData.auth_time * 1000 < Date.parse(account.tokensValidAfterTime))) return null
    return {
      uid: account.uid,
      name: account.displayName?.trim() || null,
      email: account.email?.trim() || null,
      emailVerified: account.emailVerified && tokenData.email_verified === true && account.email === tokenData.email,
      avatar: account.photoURL?.trim() || null,
      authTime: tokenData.auth_time,
    }
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? error.code : undefined
    if (typeof code === "string" && ["auth/id-token-expired", "auth/id-token-revoked", "auth/argument-error", "auth/invalid-id-token", "auth/user-disabled", "auth/user-not-found"].includes(code)) return null
    console.error("[Auth] Không xác minh được phiên", { code })
    return null
  }
}

export type FirebaseProfile = NonNullable<Awaited<ReturnType<typeof getFirebaseUserProfile>>>
