import "server-only"

import { getAppAdminAuth } from "@/lib/firestore-admin"

export { dashboardSessionCookie } from "./dashboard-session-cookie"

type CachedAccount = {
  uid: string
  disabled: boolean
  tokensValidAfterMs: number | null
  name: string | null
  email: string | null
  emailVerified: boolean
  avatar: string | null
}

const userCacheTtlMs = 30_000
const userCacheLimit = 200
const userCache = new Map<string, { account: CachedAccount; expiresAt: number }>()
const inflightUsers = new Map<string, Promise<CachedAccount>>()

export function invalidateFirebaseUserCache(uid: string) {
  userCache.delete(uid)
}

function storeCachedAccount(uid: string, account: CachedAccount) {
  if (userCache.size >= userCacheLimit) {
    const oldest = userCache.keys().next().value
    if (oldest) userCache.delete(oldest)
  }
  userCache.set(uid, { account, expiresAt: Date.now() + userCacheTtlMs })
}

async function loadFirebaseAccount(uid: string, fresh: boolean): Promise<CachedAccount> {
  if (!fresh) {
    const cached = userCache.get(uid)
    if (cached && cached.expiresAt > Date.now()) return cached.account
    const pending = inflightUsers.get(uid)
    if (pending) return pending
  }

  const request = getAppAdminAuth().getUser(uid).then((account) => {
    const parsed: CachedAccount = {
      uid: account.uid,
      disabled: account.disabled,
      tokensValidAfterMs: account.tokensValidAfterTime ? Date.parse(account.tokensValidAfterTime) : null,
      name: account.displayName?.trim() || null,
      email: account.email?.trim() || null,
      emailVerified: account.emailVerified,
      avatar: account.photoURL?.trim() || null,
    }
    storeCachedAccount(uid, parsed)
    return parsed
  }).finally(() => {
    if (inflightUsers.get(uid) === request) inflightUsers.delete(uid)
  })

  if (!fresh) inflightUsers.set(uid, request)
  return request
}

export async function getFirebaseUserProfile(token: string | undefined, options?: { fresh?: boolean }) {
  if (!token || token.length > 3800) return null
  try {
    const auth = getAppAdminAuth()
    const tokenData = await auth.verifyIdToken(token)
    const account = await loadFirebaseAccount(tokenData.uid, options?.fresh === true)
    if (account.disabled || (account.tokensValidAfterMs !== null && tokenData.auth_time * 1000 < account.tokensValidAfterMs)) return null
    return {
      uid: account.uid,
      name: account.name,
      email: account.email,
      emailVerified: account.emailVerified && tokenData.email_verified === true && account.email === tokenData.email,
      avatar: account.avatar,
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
