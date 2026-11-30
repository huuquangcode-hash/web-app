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
  return result
}

const dateTime = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" })

export function extensionDate(value?: string | null) {
  const timestamp = value ? Date.parse(value) : NaN
  return Number.isFinite(timestamp) ? dateTime.format(timestamp) : "—"
}
