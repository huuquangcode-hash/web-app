import "server-only"

import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app"
import { getFirestore } from "firebase-admin/firestore"
import { getAuth } from "firebase-admin/auth"

export class FirestoreConfigurationError extends Error {}

function getAdminApp() {
  const expectedProjectId = process.env.FIREBASE_EXPECTED_PROJECT_ID?.trim() || "web-app-8d1b9"
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (!projectId || projectId !== expectedProjectId) {
    throw new FirestoreConfigurationError(`Máy chủ chưa cấu hình đúng project Firestore ${expectedProjectId}.`)
  }

  const emulator = process.env.FIRESTORE_EMULATOR_HOST
  const authEmulator = process.env.FIREBASE_AUTH_EMULATOR_HOST
  const usesRemoteEmulator = [emulator, authEmulator].some((host) => host && !/^(127\.0\.0\.1|localhost):\d+$/.test(host))
  if (usesRemoteEmulator || (emulator || authEmulator) && process.env.VERCEL === "1") {
    throw new FirestoreConfigurationError("Cấu hình Firestore Emulator chỉ dành cho máy cục bộ.")
  }

  const existing = getApps().find((app) => app.name === "app-firestore")
  if (existing) return existing

  const json = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  if (!emulator && !json && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new FirestoreConfigurationError("Máy chủ chưa cấu hình thông tin xác thực Firestore.")
  }

  try {
    const account = json && !(emulator && authEmulator) ? JSON.parse(json) : undefined
    if (account && account.project_id !== projectId) {
      throw new FirestoreConfigurationError("Service account Firestore không thuộc project đã cấu hình.")
    }
    const credential = account ? cert(account) : emulator && (authEmulator || !process.env.GOOGLE_APPLICATION_CREDENTIALS) ? undefined : applicationDefault()
    return initializeApp(credential ? { projectId, credential } : { projectId }, "app-firestore")
  } catch (error) {
    if (error instanceof FirestoreConfigurationError) throw error
    throw new FirestoreConfigurationError("Thông tin xác thực Firestore của máy chủ không hợp lệ.")
  }
}

export const getAppFirestore = () => getFirestore(getAdminApp())
export const getAppAdminAuth = () => getAuth(getAdminApp())
