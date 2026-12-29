import type { DrawingOverride, DrawingPage, ReportCategory } from "./report-schema"

/**
 * Phân đoạn bộ bản vẽ PDF theo hạng mục (hiệu chỉnh theo bộ BVTC mẫu trong `_input/`).
 *
 * - Trang phân cách có lớp chữ: không quá {@link separatorMaxItems} đoạn chữ riêng và cỡ chữ tiêu đề
 *   ≥ {@link separatorHeightFactor} lần trung vị cỡ chữ tiêu đề của các trang bản vẽ thông thường (mẫu: 38,3 so với 12–14).
 * - Trang phân cách không có lớp chữ (chữ là nét vẽ): agent router đọc ảnh và đánh dấu `vision.isSeparator`.
 * - Hạng mục của trang phân cách lấy theo tiêu đề (khớp từ khóa dài nhất). Trang phân cách phụ không khớp hạng mục
 *   (vd. "CÁC BẢN VẼ ĐIỂN HÌNH") lấy hạng mục chiếm quá nửa trong tiêu đề các trang sau nó; các trang sau thuộc nhiều
 *   hạng mục, không hạng mục nào quá nửa, thì để trống ("mixed"); không trang nào khớp thì giữ hạng mục trước ("previous").
 * - Tiêu đề riêng của trang khớp đúng một hạng mục thì dùng hạng mục đó (bộ bản vẽ nhóm theo loại bản vẽ, vd. bộ TDP6
 *   Nam Hồng, có trang thoát nước thải nằm sau trang phân cách thoát nước mưa). Kế đến là kết quả phân loại của agent
 *   router (`page.router`), cuối cùng mới kế thừa hạng mục của trang phân cách đứng trước.
 * - Trang chưa đọc được (cần ảnh) không bị tự đoán nội dung.
 */
export const separatorMaxItems = 6
export const separatorHeightFactor = 2

export type PageRole = "separator" | "inherited" | "title" | "router" | "manual" | "none"
export type CategorySource = "title" | "following-pages" | "mixed" | "previous" | "router" | "manual"

export type PageAssignment = {
  page: number
  categoryId: string | null
  role: PageRole
  /** Cách xác định hạng mục của trang phân cách. */
  categoryFrom?: CategorySource
  /** Các hạng mục khớp tiêu đề, khớp dài nhất trước. */
  matches: string[]
  autoSeparator: boolean
  /** Trang chưa có lớp chữ riêng và chưa được đọc ảnh. */
  needsImage: boolean
  /** Tiêu đề dùng để phân loại và nguồn của nó. */
  title: string
  titleSource: "text" | "vision" | "none"
}

export type DrawingSegment = { categoryId: string | null; fromPage: number; toPage: number; pageCount: number }

/**
 * Bỏ dấu, chữ thường, bỏ dấu câu. `lossy` bỏ thêm chữ "u": pdf.js làm rơi chữ "ư" của font TCVN3
 * (mã 0xAD bị coi là ký tự định dạng vô hình), nên "NƯỚC MƯA" trích ra thành "NỚC MA".
 */
export function foldText(text: string, lossy = false) {
  const folded = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim()
  return ` ${lossy ? folded.replace(/u/g, "").replace(/\s+/g, " ") : folded} `
}

/** Hạng mục khớp văn bản, sắp theo độ dài từ khóa khớp giảm dần. */
export function scoreCategories(text: string, categories: readonly ReportCategory[], lossy = false) {
  const folded = foldText(text, lossy)
  return categories
    .map((category) => ({
      id: category.id,
      length: Math.max(0, ...[category.name, ...category.keywords].map((keyword) => {
        const needle = foldText(keyword, lossy)
        return needle.trim() && folded.includes(needle) ? needle.length : 0
      })),
    }))
    .filter(({ length }) => length > 0)
    .sort((a, b) => b.length - a.length)
}

export function matchCategories(text: string, categories: readonly ReportCategory[], lossy = false) {
  return scoreCategories(text, categories, lossy).map(({ id }) => id)
}

/** Hạng mục khớp từ khóa dài nhất ("Đảm bảo giao thông" thắng "Giao thông"); hòa nhau thì không chọn. */
export function bestCategory(text: string, categories: readonly ReportCategory[], lossy = false) {
  const [first, second] = scoreCategories(text, categories, lossy)
  return first && (!second || second.length < first.length) ? first.id : null
}

function median(values: number[]) {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

function majority(ids: readonly string[]) {
  const counts = new Map<string, number>()
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1)
  const ranked = [...counts].sort((a, b) => b[1] - a[1])
  // Cần quá nửa số phiếu: đoạn gồm nhiều hạng mục (vd. "CÁC BẢN VẼ ĐIỂN HÌNH" chung cho cả bộ) thì không gán.
  return ranked[0] && ranked[0][1] * 2 > ids.length ? ranked[0][0] : null
}

export function assignPages(
  pages: readonly DrawingPage[],
  categories: readonly ReportCategory[],
  overrides: readonly DrawingOverride[] = [],
): PageAssignment[] {
  const known = new Set(categories.map(({ id }) => id))
  const byPage = new Map(overrides.map((override) => [override.page, override]))
  const ordered = [...pages].sort((a, b) => a.page - b.page)
  // Cỡ chữ tiêu đề điển hình lấy từ các trang bản vẽ thông thường (nhiều chữ), không lẫn trang phân cách.
  const titled = ordered.filter((page) => page.readable && (page.titleHeight ?? 0) > 0)
  const ordinary = titled.filter((page) => page.itemCount > separatorMaxItems)
  const typicalHeight = median((ordinary.length ? ordinary : titled).map((page) => page.titleHeight ?? 0))

  const facts = ordered.map((page) => {
    const vision = page.readable ? undefined : page.vision
    const title = page.readable ? page.titleText : vision?.title ?? ""
    const lossy = page.readable && page.encodings.includes("tcvn3")
    const textSeparator = page.readable && page.itemCount <= separatorMaxItems && typicalHeight > 0 &&
      (page.titleHeight ?? 0) >= typicalHeight * separatorHeightFactor
    const autoSeparator = textSeparator || Boolean(vision?.isSeparator)
    const override = byPage.get(page.page)
    const separator = override?.mode === "separator" || (autoSeparator && override?.mode !== "not-separator" && override?.mode !== "assign")
    return {
      page, title, override, autoSeparator, separator,
      titleSource: page.readable ? "text" as const : vision ? "vision" as const : "none" as const,
      matches: matchCategories(title, categories, lossy),
      best: bestCategory(title, categories, lossy),
    }
  })

  /** Hạng mục chiếm đa số trong tiêu đề các trang sau trang phân cách, đến trang phân cách kế tiếp. */
  function followingVote(index: number) {
    const votes: string[] = []
    for (let next = index + 1; next < facts.length && !facts[next].separator; next++) {
      const fact = facts[next]
      if (fact.override?.mode === "assign") continue
      const vote = fact.best ?? routerCategory(fact.page)
      if (vote) votes.push(vote)
    }
    return { winner: majority(votes), voted: votes.length > 0 }
  }

  const validCategory = (categoryId: string) => categoryId && known.has(categoryId) ? categoryId : null
  /** Hạng mục do agent router phân loại; bỏ qua nếu hạng mục đó đã bị xóa. */
  function routerCategory(page: DrawingPage) {
    return page.router?.categoryId ? validCategory(page.router.categoryId) : null
  }
  let current: string | null = null

  return facts.map((fact, index) => {
    const base = {
      page: fact.page.page, matches: fact.matches, autoSeparator: fact.autoSeparator,
      needsImage: fact.titleSource === "none", title: fact.title, titleSource: fact.titleSource,
    }
    if (fact.override?.mode === "separator") {
      current = validCategory(fact.override.categoryId)
      return { ...base, categoryId: current, role: "separator", categoryFrom: "manual" }
    }
    if (fact.override?.mode === "assign") return { ...base, categoryId: validCategory(fact.override.categoryId), role: "manual" }
    if (fact.separator) {
      let categoryFrom: CategorySource = "title"
      const routed = routerCategory(fact.page)
      if (fact.best) {
        current = fact.best
      } else if (routed) {
        current = routed
        categoryFrom = "router"
      } else {
        const { winner, voted } = followingVote(index)
        categoryFrom = winner ? "following-pages" : voted ? "mixed" : "previous"
        if (winner || voted) current = winner
      }
      return { ...base, categoryId: current, role: "separator", categoryFrom }
    }
    if (fact.best) return { ...base, categoryId: fact.best, role: "title" }
    const routed = routerCategory(fact.page)
    if (routed) return { ...base, categoryId: routed, role: "router" }
    if (current) return { ...base, categoryId: current, role: "inherited" }
    return { ...base, categoryId: null, role: "none" }
  })
}

/**
 * Các trang cần agent router phân loại theo tiêu đề: có tiêu đề, tiêu đề không khớp đúng một hạng mục, chưa được
 * phân loại và chưa được người dùng gán tay. Kèm tiêu đề trang phân cách đứng trước làm ngữ cảnh.
 */
export function pagesForRouter(
  pages: readonly DrawingPage[],
  categories: readonly ReportCategory[],
  overrides: readonly DrawingOverride[] = [],
  /** Gồm cả trang đã phân loại nhưng chưa xếp được (vd. sau khi thêm hạng mục mới). */
  retryUnmatched = false,
) {
  const known = new Set(categories.map(({ id }) => id))
  const byPage = new Map(pages.map((page) => [page.page, page]))
  const routed = (page: number) => {
    const router = byPage.get(page)?.router
    return Boolean(router) && !(retryUnmatched && !known.has(router?.categoryId ?? ""))
  }
  const manual = new Set(overrides.filter(({ mode }) => mode !== "not-separator").map(({ page }) => page))
  let section = ""
  const result: { page: number; title: string; section: string }[] = []
  for (const assignment of assignPages(pages, categories, overrides)) {
    const title = assignment.title.trim()
    const pending = title && !manual.has(assignment.page) && assignment.role !== "title" &&
      !(assignment.role === "separator" && assignment.categoryFrom === "title") && !routed(assignment.page)
    if (pending) result.push({ page: assignment.page, title, section: assignment.role === "separator" ? "" : section })
    if (assignment.role === "separator") section = title
  }
  return result
}

/** Gộp các trang liên tiếp cùng hạng mục thành đoạn. */
export function buildSegments(assignments: readonly PageAssignment[]): DrawingSegment[] {
  const segments: DrawingSegment[] = []
  for (const { page, categoryId } of assignments) {
    const last = segments.at(-1)
    if (last && last.categoryId === categoryId && last.toPage === page - 1) {
      last.toPage = page
      last.pageCount++
    } else {
      segments.push({ categoryId, fromPage: page, toPage: page, pageCount: 1 })
    }
  }
  return segments
}
