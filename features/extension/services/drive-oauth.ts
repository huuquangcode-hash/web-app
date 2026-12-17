import "server-only"

import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto"
import { z } from "zod"

import { ExtensionError } from "./extension-request"

const scope = "https://www.googleapis.com/auth/drive.metadata.readonly"
export const callbackPath = "/api/extension/drive/callback"
export const oauthCookie = "extension-drive-oauth"
export const oauthLifetime = 600

/** Names (never values) of the variables that are absent or unusable, for the setup guide. */
export function driveSetupIssues() {
  const { GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REDIRECT_URI, GOOGLE_DRIVE_TOKEN_KEY } = process.env
  return [
    !GOOGLE_DRIVE_CLIENT_ID && "GOOGLE_DRIVE_CLIENT_ID",
    !GOOGLE_DRIVE_CLIENT_SECRET && "GOOGLE_DRIVE_CLIENT_SECRET",
    !validRedirect(GOOGLE_DRIVE_REDIRECT_URI) && "GOOGLE_DRIVE_REDIRECT_URI",
    tokenKey(GOOGLE_DRIVE_TOKEN_KEY).length !== 32 && "GOOGLE_DRIVE_TOKEN_KEY",
  ].filter((name) => name !== false)
}

const tokenKey = (value = "") => Buffer.from(value, "base64")

function validRedirect(value = "") {
  const redirect = URL.parse(value)
  return redirect && redirect.pathname === callbackPath && !redirect.search && !redirect.hash && !redirect.username && !redirect.password &&
    (redirect.protocol === "https:" || redirect.protocol === "http:" && redirect.hostname === "localhost") ? redirect : null
}

function configuration() {
  const { GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET, GOOGLE_DRIVE_REDIRECT_URI, GOOGLE_DRIVE_TOKEN_KEY } = process.env
  const key = tokenKey(GOOGLE_DRIVE_TOKEN_KEY)
  const redirect = validRedirect(GOOGLE_DRIVE_REDIRECT_URI)
  if (!GOOGLE_DRIVE_CLIENT_ID || !GOOGLE_DRIVE_CLIENT_SECRET || key.length !== 32 || !redirect) return null
  return { clientId: GOOGLE_DRIVE_CLIENT_ID, clientSecret: GOOGLE_DRIVE_CLIENT_SECRET, redirect, key }
}

export function driveConfigured() {
  return configuration() !== null
}

function requireConfiguration() {
  const config = configuration()
  if (!config) throw new ExtensionError("Máy chủ chưa cấu hình kết nối Google Drive.", 503)
  return config
}

export function seal(value: string, context: string) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", requireConfiguration().key, nonce)
  cipher.setAAD(Buffer.from(context))
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString("base64url")
}

export function unseal(value: string, context: string) {
  const encoded = Buffer.from(value, "base64url")
  const decipher = createDecipheriv("aes-256-gcm", requireConfiguration().key, encoded.subarray(0, 12))
  decipher.setAAD(Buffer.from(context))
  decipher.setAuthTag(encoded.subarray(12, 28))
  return Buffer.concat([decipher.update(encoded.subarray(28)), decipher.final()]).toString("utf8")
}

const pending = z.object({ state: z.string(), verifier: z.string(), expires: z.number() })
const sessionContext = (uid: string, authTime: number, owner: string) =>
  JSON.stringify(owner === uid ? ["oauth", uid, authTime] : ["oauth", uid, authTime, owner])

export function beginDriveOAuth(requestOrigin: string, uid: string, authTime: number, owner: string) {
  const { clientId, redirect } = requireConfiguration()
  if (requestOrigin !== redirect.origin) {
    throw new ExtensionError("Hãy mở ứng dụng bằng đúng địa chỉ đã cấu hình cho Google Drive.", 400)
  }
  const state = randomBytes(32).toString("base64url")
  const verifier = randomBytes(32).toString("base64url")
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth")
  url.search = new URLSearchParams({
    client_id: clientId, redirect_uri: redirect.href, response_type: "code", scope,
    access_type: "offline", prompt: "consent select_account", state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  }).toString()
  const cookie = seal(JSON.stringify({ state, verifier, expires: Date.now() + oauthLifetime * 1000 }), sessionContext(uid, authTime, owner))
  return { url: url.href, cookie, secure: redirect.protocol === "https:" }
}

export function verifyDriveOAuth(cookie: string | undefined, state: string | null, uid: string, authTime: number, owner: string) {
  if (!cookie || !state) return null
  try {
    const data = pending.parse(JSON.parse(unseal(cookie, sessionContext(uid, authTime, owner))))
    const expected = Buffer.from(data.state)
    const actual = Buffer.from(state)
    return Date.now() <= data.expires && expected.length === actual.length && timingSafeEqual(expected, actual)
      ? data.verifier : null
  } catch {
    return null
  }
}

const tokenSchema = z.object({ access_token: z.string(), refresh_token: z.string().optional(), scope: z.string().optional() })

async function token(parameters: Record<string, string>, isRefresh: boolean) {
  const { clientId, clientSecret } = requireConfiguration()
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ ...parameters, client_id: clientId, client_secret: clientSecret }),
    cache: "no-store", signal: AbortSignal.timeout(12_000),
  })
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    if (isRefresh && result?.error === "invalid_grant") {
      throw new ExtensionError("Quyền truy cập Google Drive đã hết hạn. Hãy kết nối lại tài khoản.", 409)
    }
    console.error("[Google Drive OAuth]", { status: response.status, operation: isRefresh ? "refresh" : "exchange" })
    throw new ExtensionError("Google chưa cấp được quyền truy cập. Hãy thử lại.", 502)
  }
  return tokenSchema.parse(await response.json())
}

export async function exchangeDriveCode(code: string, verifier: string) {
  const result = await token({
    code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: requireConfiguration().redirect.href,
  }, false)
  if (!result.scope?.split(" ").includes(scope) || !result.refresh_token) {
    throw new ExtensionError("Google chưa cấp quyền xem danh mục tệp hoặc quyền duy trì kết nối.", 400)
  }
  return { accessToken: result.access_token, refreshToken: result.refresh_token }
}

export async function refreshDriveToken(refreshToken: string) {
  return (await token({ refresh_token: refreshToken, grant_type: "refresh_token" }, true)).access_token
}
