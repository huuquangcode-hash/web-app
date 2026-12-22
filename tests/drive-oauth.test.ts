import { randomBytes } from "node:crypto"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { beginDriveOAuth, driveConfigured, seal, unseal, verifyDriveOAuth } from "@/features/extension/services/drive-oauth"

const envKeys = [
  "GOOGLE_DRIVE_CLIENT_ID",
  "GOOGLE_DRIVE_CLIENT_SECRET",
  "GOOGLE_DRIVE_REDIRECT_URI",
  "GOOGLE_DRIVE_TOKEN_KEY",
] as const

const savedEnv: Partial<Record<(typeof envKeys)[number], string>> = {}

beforeEach(() => {
  for (const key of envKeys) savedEnv[key] = process.env[key]
  process.env.GOOGLE_DRIVE_CLIENT_ID = "client-id.apps.googleusercontent.com"
  process.env.GOOGLE_DRIVE_CLIENT_SECRET = "test-secret"
  process.env.GOOGLE_DRIVE_REDIRECT_URI = "http://localhost:3001/api/extension/drive/callback"
  process.env.GOOGLE_DRIVE_TOKEN_KEY = randomBytes(32).toString("base64")
})

afterEach(() => {
  vi.useRealTimers()
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key]
    else process.env[key] = savedEnv[key]
  }
})

describe("Google Drive OAuth encryption and PKCE verification", () => {
  it("validates configuration including redirect URI restrictions", () => {
    expect(driveConfigured()).toBe(true)

    process.env.GOOGLE_DRIVE_REDIRECT_URI = "http://example.com/api/extension/drive/callback"
    expect(driveConfigured()).toBe(false)

    process.env.GOOGLE_DRIVE_REDIRECT_URI = "https://huuquangxd.vercel.app/api/extension/drive/callback"
    expect(driveConfigured()).toBe(true)
  })

  it("seals and unseals values with AES-256-GCM and rejects mismatched AAD or tampering", () => {
    const token = "refresh-token-secret-value"
    const sealed = seal(token, "uid-1:account-1")
    expect(sealed).not.toContain(token)
    expect(unseal(sealed, "uid-1:account-1")).toBe(token)

    expect(() => unseal(sealed, "uid-2:account-1")).toThrow()
    const tampered = `${sealed.slice(0, -2)}${sealed.endsWith("AA") ? "BB" : "AA"}`
    expect(() => unseal(tampered, "uid-1:account-1")).toThrow()
  })

  it("creates PKCE OAuth state and verifies matching session context and expiry", () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date("2026-12-22T12:00:00.000Z"))

    const started = beginDriveOAuth("http://localhost:3001", "uid-1", 1_700_000_000, "uid-1")
    const authUrl = new URL(started.url)
    const state = authUrl.searchParams.get("state")

    expect(started.secure).toBe(false)
    expect(authUrl.searchParams.get("code_challenge_method")).toBe("S256")
    expect(state).toBeTruthy()

    const verifier = verifyDriveOAuth(started.cookie, state, "uid-1", 1_700_000_000, "uid-1")
    expect(verifier).toBeTruthy()

    // Rejects wrong state, wrong user/authTime, wrong origin, or expired cookie.
    expect(verifyDriveOAuth(started.cookie, "wrong-state", "uid-1", 1_700_000_000, "uid-1")).toBeNull()
    expect(verifyDriveOAuth(started.cookie, state, "uid-2", 1_700_000_000, "uid-2")).toBeNull()
    expect(() => beginDriveOAuth("http://localhost:3000", "uid-1", 1_700_000_000, "uid-1")).toThrow()

    vi.advanceTimersByTime(601_000)
    expect(verifyDriveOAuth(started.cookie, state, "uid-1", 1_700_000_000, "uid-1")).toBeNull()
  })
})
