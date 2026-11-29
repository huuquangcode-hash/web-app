import "server-only"

import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app"
import { getFirestore } from "firebase-admin/firestore"

export class FirestoreConfigurationError extends Error {}

export function getAppFirestore() {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (projectId !== "web-app-8d1b9") {
    throw new FirestoreConfigurationError("Máy chủ chưa cấu hình đúng project Firestore web-app-8d1b9.")
  }

  const emulator = process.env.FIRESTORE_EMULATOR_HOST
  if (emulator && process.env.VERCEL === "1") {
    throw new FirestoreConfigurationError("Cấu hình Firestore Emulator chỉ dành cho máy cục bộ.")
  }

  const existing = getApps().find((app) => app.name === "app-firestore")
  if (existing) return getFirestore(existing)

  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  if (!emulator && !json && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new FirestoreConfigurationError("Máy chủ chưa cấu hình thông tin xác thực Firestore.")
  }

  try {
    const account = !emulator && json ? JSON.parse(json) : undefined
    if (account && account.project_id !== projectId) {
      throw new FirestoreConfigurationError("Service account Firestore không thuộc project đã cấu hình.")
    }
    const credential = emulator ? undefined : account ? cert(account) : applicationDefault()
    return getFirestore(initializeApp(credential ? { projectId, credential } : { projectId }, "app-firestore"))
  } catch (error) {
    if (error instanceof FirestoreConfigurationError) throw error
    throw new FirestoreConfigurationError("Thông tin xác thực Firestore của máy chủ không hợp lệ.")
  }
}
