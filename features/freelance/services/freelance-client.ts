export async function freelanceFetch<T>(options: { body?: object; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch("/api/freelance", {
    cache: "no-store",
    signal: options.signal,
    ...(options.body && {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-freelance-request": "1" },
      body: JSON.stringify(options.body),
    }),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? "Không thực hiện được yêu cầu.")
  return result
}
