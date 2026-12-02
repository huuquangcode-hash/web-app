import type { FamilyCommand } from "../data/family"

export type FamilyPermissions = { create: boolean; update: boolean; delete: boolean; download: boolean }

export const familyFileUrl = (id: string) => `/api/personal/file?${new URLSearchParams({ id })}`

export async function familyFetch<T>(path = "", body?: FamilyCommand | FormData, signal?: AbortSignal): Promise<T> {
  const multipart = body instanceof FormData
  const response = await fetch(`/api/personal${path}`, {
    cache: "no-store",
    signal,
    ...(body && {
      method: "POST", body: multipart ? body : JSON.stringify(body),
      headers: multipart ? { "x-extension-request": "1" } : { "x-extension-request": "1", "Content-Type": "application/json" },
    }),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) throw new Error(data?.error ?? "Máy chủ không thực hiện được yêu cầu.")
  return data as T
}
