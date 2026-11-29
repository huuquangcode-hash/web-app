import "server-only"

import type { NextRequest } from "next/server"

import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"
import { FirestoreConfigurationError } from "@/lib/firestore-admin"

import { TaskStoreError } from "./task-store"

export function taskRequestUser(request: NextRequest) {
  return getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
}

export function taskError(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } })
}

export function taskFirestoreError(operation: string, error: unknown, fallback: string) {
  if (error instanceof TaskStoreError) return taskError(error.message, error.status)
  if (error instanceof FirestoreConfigurationError) {
    console.error("[TASK Firestore]", { operation, project: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, message: error.message })
    return taskError(error.message, 503)
  }
  const code = error && typeof error === "object" && "code" in error ? error.code : undefined
  console.error("[TASK Firestore]", {
    operation, project: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, database: "(default)",
    code, message: error instanceof Error ? error.message : String(error),
  })
  if (code === 7 || code === 16 || code === "permission-denied" || code === "unauthenticated") {
    return taskError("Máy chủ không có quyền truy cập Firestore. Hãy kiểm tra cấu hình service account.", 503)
  }
  if (code === 5 || code === "not-found") {
    return taskError("Không tìm thấy cơ sở dữ liệu Firestore (default) của dự án.", 503)
  }
  return taskError(fallback, 500)
}
