"use client"

import { onIdTokenChanged } from "firebase/auth"
import { useEffect } from "react"

import { createDashboardSession } from "@/lib/dashboard-session-client"
import { getFirebaseAuth } from "@/lib/firebase"
import type { Access } from "../data/access"

export function Presence({ uid, state }: { uid: string; state: Access["state"] }) {
  useEffect(() => {
    const controller = new AbortController()
    const update = () => {
      if (document.visibilityState !== "visible") return
      void fetch("/api/auth/presence", {
        method: "POST", headers: { "x-presence-request": "1" }, signal: controller.signal,
      }).then((response) => {
        if (controller.signal.aborted) return
        if (response.status === 401 || response.status === 403) window.location.replace("/login")
        else if (response.ok && response.headers.get("x-account-state") !== state) window.location.replace("/dashboard")
      }).catch(() => {})
    }
    let first = true
    const unsubscribe = onIdTokenChanged(getFirebaseAuth(), (user) => {
      if (first) {
        first = false
        return
      }
      if (user?.uid === uid) void user.getIdToken().then(createDashboardSession).catch(() => {})
    })
    update()
    const interval = window.setInterval(update, 35_000)
    document.addEventListener("visibilitychange", update)
    return () => {
      controller.abort()
      unsubscribe()
      window.clearInterval(interval)
      document.removeEventListener("visibilitychange", update)
    }
  }, [uid, state])

  return null
}
