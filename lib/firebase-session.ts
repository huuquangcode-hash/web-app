import "server-only"

export const dashboardSessionCookie = "dashboard_session"

type FirebaseAccount = {
  localId: string
  disabled?: boolean
  displayName?: string
  email?: string
  photoUrl?: string
}

export async function getFirebaseUserProfile(token: string | undefined) {
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY
  if (!apiKey || !token || token.length > 3800) return null

  const url = new URL("https://identitytoolkit.googleapis.com/v1/accounts:lookup")
  url.searchParams.set("key", apiKey)

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: token }),
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) return null

    const result: { users?: FirebaseAccount[] } = await response.json()
    const account = result.users?.[0]
    if (typeof account?.localId !== "string" || account.disabled) return null

    return {
      uid: account.localId,
      name: account.displayName?.trim() || null,
      email: account.email?.trim() || null,
      avatar: account.photoUrl?.trim() || null,
    }
  } catch {
    return null
  }
}
