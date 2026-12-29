import { assignPages } from "./drawing-segmentation"
import type { ReportCategory, ReportDrawing, ReportSection, SectionReview } from "./report-schema"
import { sectionStatus, type SectionStatus } from "./section-review"

export type CategoryPage = { drawingId: string; page: number }

/** Trang của từng hạng mục trên mọi bộ bản vẽ, theo kết quả phân đoạn (kể cả điều chỉnh thủ công). */
export function pagesByCategory(
  drawings: readonly Pick<ReportDrawing, "id" | "pages" | "overrides">[],
  categories: readonly ReportCategory[],
) {
  const result = new Map<string, CategoryPage[]>(categories.map(({ id }) => [id, []]))
  for (const drawing of drawings) {
    for (const { page, categoryId } of assignPages(drawing.pages, categories, drawing.overrides)) {
      if (categoryId) result.get(categoryId)?.push({ drawingId: drawing.id, page })
    }
  }
  return result
}

/** Trạng thái đối chiếu của mọi mục đề cương. */
export function sectionStatuses(
  outline: readonly ReportSection[],
  reviews: readonly SectionReview[],
  categoryPages: ReadonlyMap<string, readonly CategoryPage[]>,
) {
  const byId = new Map(reviews.map((review) => [review.sectionId, review]))
  return new Map<string, SectionStatus>(outline.map((section) => [
    section.id,
    sectionStatus(section, byId.get(section.id), categoryPages.get(section.categoryId)?.length ?? 0),
  ]))
}
