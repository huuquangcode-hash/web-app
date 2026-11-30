import "server-only"

import { createHash } from "node:crypto"
import { z } from "zod"

import { getAppFirestore } from "@/lib/firestore-admin"

import type { DriveAccount, DrivePage } from "../data/extension-schema"
import { refreshDriveToken, seal, unseal } from "./drive-oauth"
import { ExtensionError } from "./extension-request"

const accounts = (uid: string) => getAppFirestore().collection("extensionWorkspaces").doc(uid).collection("driveAccounts")
const credentialContext = (uid: string, id: string) => JSON.stringify(["drive-token", uid, id])
const quotaSchema = z.object({
  user: z.object({ permissionId: z.string().min(1), displayName: z.string().optional(), emailAddress: z.string().min(1) }),
  storageQuota: z.object({
    limit: z.string().optional(), usage: z.string().optional(), usageInDrive: z.string().optional(),
  }).optional(),
})

async function driveRequest(path: "about" | "files", accessToken: string, fields: Record<string, string>, resource?: string) {
  const url = new URL(`https://www.googleapis.com/drive/v3/${path}`)
  url.search = new URLSearchParams(fields).toString()
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, ...(resource && { "X-Goog-Drive-Resource-Keys": resource }) },
    cache: "no-store", signal: AbortSignal.timeout(12_000),
  })
  if (response.ok) return response.json()
  console.error("[Google Drive API]", { operation: path, status: response.status })
  if (response.status === 401) throw new ExtensionError("Hãy kết nối lại tài khoản Google Drive.", 409)
  if (response.status === 403) throw new ExtensionError("Google từ chối quyền truy cập. Hãy kiểm tra quyền tài khoản và cấu hình Drive API.", 502)
  if (response.status === 429) throw new ExtensionError("Google Drive đang giới hạn yêu cầu. Hãy thử lại sau.", 503)
  throw new ExtensionError("Chưa tải được dữ liệu Google Drive. Hãy thử lại.", 502)
}

async function readAbout(accessToken: string): Promise<DriveAccount> {
  const { user, storageQuota } = quotaSchema.parse(await driveRequest("about", accessToken, {
    fields: "user(permissionId,displayName,emailAddress),storageQuota(limit,usage,usageInDrive)",
  }))
  return {
    id: createHash("sha256").update(user.permissionId).digest("hex"),
    name: user.displayName ?? "",
    email: user.emailAddress,
    used: storageQuota?.usage ?? null,
    driveUsed: storageQuota?.usageInDrive ?? null,
    limit: storageQuota?.limit ?? null,
    checkedAt: new Date().toISOString(),
  }
}

export async function saveDriveConnection(uid: string, accessToken: string, refreshToken: string) {
  const data = await readAbout(accessToken)
  const credential = seal(refreshToken, credentialContext(uid, data.id))
  await accounts(uid).doc(data.id).set({ ...data, credential })
}

export async function listDriveAccounts(uid: string): Promise<DriveAccount[]> {
  const result = await accounts(uid).orderBy("email").select("name", "email", "used", "driveUsed", "limit", "checkedAt").get()
  return result.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as DriveAccount)
}

async function accessTokenFor(uid: string, id: string) {
  const doc = await accounts(uid).doc(id).get()
  if (!doc.exists) throw new ExtensionError("Không tìm thấy kết nối Google Drive.", 404)
  let refreshToken: string
  try {
    refreshToken = unseal(doc.get("credential"), credentialContext(uid, id))
  } catch (error) {
    if (error instanceof ExtensionError) throw error
    throw new ExtensionError("Không đọc được kết nối. Hãy kết nối lại tài khoản Google Drive.", 409)
  }
  return refreshDriveToken(refreshToken)
}

export async function refreshDriveQuota(uid: string, id: string) {
  const account = await readAbout(await accessTokenFor(uid, id))
  if (id !== account.id) throw new ExtensionError("Tài khoản Google Drive đã thay đổi. Hãy kết nối lại.", 409)
  const { used, driveUsed, limit, checkedAt } = account
  await accounts(uid).doc(id).update({ used, driveUsed, limit, checkedAt })
  return account
}

export function removeDriveConnection(uid: string, id: string) {
  return accounts(uid).doc(id).delete()
}

export async function listDriveFiles(uid: string, id: string, folder: string, pageToken?: string, resourceKey?: string): Promise<DrivePage> {
  const accessToken = await accessTokenFor(uid, id)
  const params = {
    q: `'${folder}' in parents and trashed = false`,
    fields: "nextPageToken,files(id,name,mimeType,webViewLink,modifiedTime,size,resourceKey)",
    orderBy: "folder,name_natural",
    pageSize: "100",
    ...(pageToken && { pageToken }),
  }
  return driveRequest("files", accessToken, params, resourceKey ? `${folder}/${resourceKey}` : undefined)
}
