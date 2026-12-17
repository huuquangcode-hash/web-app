export const extensionCountsChanged = "extension-counts-changed"

/** Creating, deleting or disconnecting changes a sidebar counter; plain edits (e.g. mind map saves) do not. */
export function notifyCountsChanged(body: object) {
  const { action, id } = body as { action?: string; id?: string }
  if (action === "delete" || action === "disconnect" || !id && (action === "create" || action === "save")) {
    window.dispatchEvent(new Event(extensionCountsChanged))
  }
}

export async function extensionFetch<T>(path: string, options?: { body?: object; signal?: AbortSignal }): Promise<T> {
  const body = options?.body
  const response = await fetch(`/api/extension/${path}`, {
    cache: "no-store",
    signal: options?.signal,
    ...(body && {
      method: "POST", body: JSON.stringify(body),
      headers: { "Content-Type": "application/json", "x-extension-request": "1" },
    }),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? "Không thực hiện được yêu cầu.")
  if (body) notifyCountsChanged(body)
  return result
}

export { formatVietnamDateTime as extensionDate } from "@/lib/date-format"
