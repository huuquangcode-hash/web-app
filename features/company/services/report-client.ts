import type { PlaceRequest } from "../data/place-sources"
import type { LegalDoc, TitleBlockReading } from "../data/project-info"
import type { QuantityRange, ReportCommand, ReportDetail, ReportList } from "../data/report-schema"
import type { DraftParagraph, SectionDraft } from "../data/section-draft"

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

/** Kết quả đọc khung tên và văn bản pháp lý (đầy đủ từng trang). */
export function loadSources(reportId: string, signal?: AbortSignal) {
  return reportFetch<{ legalDocs: LegalDoc[]; titleBlocks: TitleBlockReading[] }>(
    `/api/company/reports/sources?reportId=${encodeURIComponent(reportId)}`, { signal })
}

/** Bản soạn của mọi mục. */
export async function loadDrafts(reportId: string, signal?: AbortSignal) {
  return (await reportFetch<{ drafts: SectionDraft[] }>(`/api/company/reports/draft?reportId=${encodeURIComponent(reportId)}`, { signal })).drafts
}

/** Lưu nội dung đã sửa của một mục. */
export async function saveDraftContent(reportId: string, sectionId: string, paragraphs: DraftParagraph[]) {
  return (await reportFetch<{ draft: SectionDraft }>("/api/company/reports/draft", {
    method: "PUT",
    headers: { "Content-Type": "application/json", "x-company-request": "1" },
    body: JSON.stringify({ reportId, sectionId, paragraphs }),
  })).draft
}

export type WikipediaHit = { title: string; snippet: string; url: string }

/** Nguồn địa danh: tìm Wikipedia tiếng Việt. */
export async function searchPlaceWikipedia(reportId: string, query: string) {
  return (await reportFetch<{ results: WikipediaHit[] }>("/api/company/reports/places", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-company-request": "1" },
    body: JSON.stringify({ action: "search-wikipedia", reportId, query }),
  })).results
}

/** Nguồn địa danh: thêm, đánh dấu địa danh cũ, xóa; trả về chi tiết hồ sơ sau khi đổi. */
export async function sendPlaceCommand(command: Exclude<PlaceRequest, { action: "search-wikipedia" }>) {
  return (await reportFetch<{ detail: ReportDetail }>("/api/company/reports/places", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-company-request": "1" },
    body: JSON.stringify(command),
  })).detail
}
