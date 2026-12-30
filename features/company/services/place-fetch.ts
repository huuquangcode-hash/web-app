import "server-only"

import { lookup } from "node:dns/promises"
import { isIP } from "node:net"

import { decodeEntities, htmlToText, placeLimits } from "../data/place-sources"
import { ReportError } from "./report-store"

/** Wikimedia yêu cầu User-Agent mô tả ứng dụng; không gửi thông tin người dùng. */
const userAgent = "webapp-khu-dan-cu/1.0 (private design-report tool)"
const wikiApi = "https://vi.wikipedia.org/w/api.php"
const timeoutMs = 15_000

async function wiki(params: Record<string, string>) {
  const url = `${wikiApi}?${new URLSearchParams({ ...params, format: "json", formatversion: "2", utf8: "1" })}`
  let response: Response
  try {
    response = await fetch(url, { headers: { "User-Agent": userAgent }, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" })
  } catch {
    throw new ReportError("Không kết nối được Wikipedia. Hãy thử lại.", 504)
  }
  if (!response.ok) throw new ReportError(`Wikipedia lỗi (${response.status}). Hãy thử lại.`, 502)
  return response.json() as Promise<Record<string, unknown>>
}

export type WikiResult = { title: string; snippet: string; url: string }

export async function searchWikipedia(query: string): Promise<WikiResult[]> {
  const data = await wiki({ action: "query", list: "search", srsearch: query, srlimit: "8", srnamespace: "0" }) as {
    query?: { search?: { title: string; snippet: string }[] }
  }
  return (data.query?.search ?? []).map(({ title, snippet }) => ({
    title,
    snippet: decodeEntities(snippet.replace(/<[^>]+>/g, "")).slice(0, 300),
    url: `https://vi.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
  }))
}

/** Nội dung chữ của một trang Wikipedia (giữ tiêu đề mục dạng "== Khí hậu =="), theo tên trang; đi theo trang đổi hướng. */
export async function fetchWikipedia(title: string) {
  const data = await wiki({
    action: "query", prop: "extracts|info", inprop: "url", explaintext: "1", exsectionformat: "wiki", redirects: "1", titles: title,
  }) as { query?: { pages?: { title: string; missing?: boolean; extract?: string; fullurl?: string }[] } }
  const page = data.query?.pages?.[0]
  if (!page || page.missing || !page.extract?.trim()) throw new ReportError(`Không tìm thấy trang Wikipedia “${title}”.`, 404)
  return { title: page.title, url: page.fullurl ?? `https://vi.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`, text: page.extract.slice(0, placeLimits.text) }
}

function privateAddress(address: string) {
  if (isIP(address) === 4) {
    const [a, b] = address.split(".").map(Number)
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224
  }
  const lower = address.toLowerCase()
  if (lower.startsWith("::ffff:")) return privateAddress(lower.slice(7))
  return lower === "::" || lower === "::1" || lower.startsWith("fc") || lower.startsWith("fd") || lower.startsWith("fe8") ||
    lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb") || lower.startsWith("ff")
}

/** Chỉ cho tải trang web công khai: http(s), cổng mặc định, tên miền không trỏ về địa chỉ nội bộ. */
async function checkPublicUrl(raw: string) {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new ReportError("Địa chỉ trang web không hợp lệ.", 400)
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new ReportError("Chỉ hỗ trợ địa chỉ http hoặc https.", 400)
  if (url.username || url.password || (url.port && url.port !== "80" && url.port !== "443")) throw new ReportError("Địa chỉ trang web không được hỗ trợ.", 400)
  const host = url.hostname.replace(/^\[|\]$/g, "")
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => [])
  if (!addresses.length) throw new ReportError("Không tìm thấy máy chủ của trang web.", 400)
  if (addresses.some(({ address }) => privateAddress(address))) throw new ReportError("Không tải được địa chỉ nội bộ.", 400)
  return url
}

async function readLimited(response: Response) {
  const reader = response.body?.getReader()
  if (!reader) return new Uint8Array()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > placeLimits.webBytes) {
      await reader.cancel()
      throw new ReportError("Trang web quá lớn (trên 3 MB).", 413)
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return bytes
}

/** Tải một trang web công khai (tối đa 3 lần chuyển hướng, mỗi lần kiểm tra lại địa chỉ) và lấy phần chữ. */
export async function fetchWebPage(raw: string) {
  let url = await checkPublicUrl(raw)
  for (let redirect = 0; ; redirect++) {
    let response: Response
    try {
      response = await fetch(url, {
        headers: { "User-Agent": userAgent, Accept: "text/html,text/plain;q=0.9" },
        redirect: "manual", signal: AbortSignal.timeout(timeoutMs), cache: "no-store",
      })
    } catch {
      throw new ReportError("Không tải được trang web (hết thời gian hoặc lỗi kết nối).", 504)
    }
    if (response.status >= 300 && response.status < 400 && response.headers.get("location")) {
      if (redirect >= 3) throw new ReportError("Trang web chuyển hướng quá nhiều lần.", 400)
      url = await checkPublicUrl(new URL(response.headers.get("location")!, url).toString())
      continue
    }
    if (!response.ok) throw new ReportError(`Trang web trả lỗi ${response.status}.`, 502)
    const type = response.headers.get("content-type") ?? ""
    if (!/text\/html|text\/plain|application\/xhtml/i.test(type)) {
      throw new ReportError("Chỉ hỗ trợ trang HTML hoặc văn bản; file PDF hãy tải về rồi thêm bằng nút “Thêm file PDF”.", 415)
    }
    const charset = /charset=([\w-]+)/i.exec(type)?.[1] ?? "utf-8"
    const bytes = await readLimited(response)
    let body: string
    try {
      body = new TextDecoder(charset).decode(bytes)
    } catch {
      // Bảng mã lạ mà trình giải mã không hỗ trợ: đọc như UTF-8.
      body = new TextDecoder("utf-8").decode(bytes)
    }
    const parsed = /text\/plain/i.test(type) ? { title: "", text: body.slice(0, placeLimits.text) } : htmlToText(body)
    if (parsed.text.length < 200) throw new ReportError("Trang web gần như không có chữ (có thể cần đăng nhập hoặc chạy JavaScript).", 422)
    return { url: url.toString(), title: parsed.title || url.hostname, text: parsed.text }
  }
}
