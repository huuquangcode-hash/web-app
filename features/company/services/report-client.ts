import type { QuantityRange, ReportCommand, ReportDetail, ReportList } from "../data/report-schema"

async function reportFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error ?? "Không thực hiện được yêu cầu.")
  return result as T
}

export function loadReports(signal?: AbortSignal) {
  return reportFetch<ReportList>("/api/company/reports", { signal })
}

export function loadReport(reportId: string, signal?: AbortSignal) {
  return reportFetch<ReportDetail>(`/api/company/reports?reportId=${encodeURIComponent(reportId)}`, { signal })
}

/** Gửi lệnh; máy chủ trả về chi tiết hồ sơ sau khi đổi, hoặc danh sách khi hồ sơ vừa bị xóa. */
export function sendReportCommand<T extends ReportDetail | ReportList>(command: ReportCommand) {
  return reportFetch<T>("/api/company/reports", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-company-request": "1" },
    body: JSON.stringify(command),
  })
}

/** Số liệu của một vùng ô Excel đã lưu. */
export async function loadQuantityRange(reportId: string, rangeId: string, signal?: AbortSignal) {
  const query = `reportId=${encodeURIComponent(reportId)}&rangeId=${encodeURIComponent(rangeId)}`
  return (await reportFetch<{ range: QuantityRange }>(`/api/company/reports/quantities?${query}`, { signal })).range
}
