"use client"

import { signOut } from "firebase/auth"
import { useEffect } from "react"
import { toast } from "sonner"

import { clearDashboardSession } from "@/lib/dashboard-session-client"
import { getFirebaseAuth } from "@/lib/firebase"

const idleLimitMs = 20 * 60_000
const warningMs = 60_000
const storageKey = "dashboard:last-activity"
const activityEvents = ["pointerdown", "keydown", "wheel", "touchstart", "scroll", "mousemove"] as const

/** Signs the browser out after 20 minutes without user activity, shared across tabs via localStorage. */
export function IdleLogout() {
  useEffect(() => {
    let last = Date.now()
    let warned = false
    let leaving = false
    let lastWrite = 0

    const read = () => {
      const stored = Number(window.localStorage.getItem(storageKey))
      return Number.isFinite(stored) && stored > last ? stored : last
    }
    const mark = () => {
      const now = Date.now()
      last = now
      if (warned) {
        warned = false
        toast.dismiss("idle-logout")
      }
      // Throttle storage writes; mousemove can fire very often.
      if (now - lastWrite > 5_000) {
        lastWrite = now
        try { window.localStorage.setItem(storageKey, String(now)) } catch {}
      }
    }
    const logout = async () => {
      if (leaving) return
      leaving = true
      try { window.localStorage.removeItem(storageKey) } catch {}
      await clearDashboardSession().catch(() => {})
      await signOut(getFirebaseAuth()).catch(() => {})
      window.location.replace("/login")
    }
    const check = () => {
      last = read()
      const idle = Date.now() - last
      if (idle >= idleLimitMs) void logout()
      else if (idle >= idleLimitMs - warningMs && !warned) {
        warned = true
        toast.warning("Bạn sẽ tự động đăng xuất sau 1 phút do không có thao tác.", { id: "idle-logout", duration: warningMs })
      }
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === storageKey && event.newValue) {
        last = Math.max(last, Number(event.newValue))
        if (warned) { warned = false; toast.dismiss("idle-logout") }
      } else if (event.key === storageKey && event.newValue === null && !leaving) {
        // Another tab signed out for inactivity.
        window.location.replace("/login")
      }
    }

    mark()
    activityEvents.forEach((name) => window.addEventListener(name, mark, { passive: true }))
    window.addEventListener("storage", onStorage)
    document.addEventListener("visibilitychange", check)
    const interval = window.setInterval(check, 15_000)
    return () => {
      activityEvents.forEach((name) => window.removeEventListener(name, mark))
      window.removeEventListener("storage", onStorage)
      document.removeEventListener("visibilitychange", check)
      window.clearInterval(interval)
    }
  }, [])

  return null
}
