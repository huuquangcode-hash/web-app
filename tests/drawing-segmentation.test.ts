import { describe, expect, it } from "vitest"

import { assignPages, bestCategory, buildSegments, foldText, matchCategories, pagesForRouter } from "@/features/company/data/drawing-segmentation"
import { detectFontEncodings, findBoilerplate, summarizeDrawing, summarizePage, type RawTextItem } from "@/features/company/data/drawing-text"
import { defaultResidentialCategories, type DrawingPage } from "@/features/company/data/report-schema"

const categories = defaultResidentialCategories

/** Trang tóm tắt; mặc định là trang bản vẽ có chữ cỡ tiêu đề 12 (cỡ phổ biến của bộ mẫu). */
function page(number: number, titleText: string, options: Partial<DrawingPage> = {}): DrawingPage {
  return {
    page: number, itemCount: 40, rawItemCount: 60, chars: 400, readable: true, encodings: ["unicode"],
    titleText, titleHeight: 12, ...options,
  }
}
const separator = (number: number, title: string, options: Partial<DrawingPage> = {}) =>
  page(number, title, { itemCount: 3, rawItemCount: 3, titleHeight: 38.3, ...options })
/** Trang phân cách không có lớp chữ (chữ là nét vẽ), đã được agent router đọc ảnh. */
const imageSeparator = (number: number, title: string) => page(number, "", {
  itemCount: 0, rawItemCount: 0, chars: 0, readable: false, titleHeight: 0,
  vision: { title, drawingCode: "", isSeparator: true, model: "test", readAt: "2026-12-29T00:00:00.000Z" },
})
/** Trang bản vẽ dạng nét: chỉ còn khung tên lặp lại, chưa đọc ảnh. */
const vectorPage = (number: number) => page(number, "", { itemCount: 0, rawItemCount: 3, chars: 0, readable: false, titleHeight: 0 })

const roles = (pages: DrawingPage[], overrides: Parameters<typeof assignPages>[2] = []) =>
  assignPages(pages, categories, overrides).map(({ categoryId, role, categoryFrom }) => [categoryId, role, categoryFrom ?? null])

describe("category matching", () => {
  it("folds diacritics and case, and optionally the 'u' that pdf.js drops from TCVN3 'ư'", () => {
    expect(foldText("THOÁT NƯỚC MƯA")).toBe(" thoat nuoc mua ")
    expect(foldText("Đường giao thông")).toBe(" duong giao thong ")
    expect(foldText("THOÁT NỚC MA", true)).toBe(foldText("Thoát nước mưa", true))
  })

  it("prefers the longest keyword and refuses ties", () => {
    expect(bestCategory("ĐẢM BẢO GIAO THÔNG TRONG QUÁ TRÌNH THI CÔNG", categories)).toBe("dam-bao-giao-thong")
    expect(bestCategory("PHẦN : CÁC BẢN VẼ ĐZ TRUNG THẾ", categories)).toBe("cap-dien")
    expect(bestCategory("Mặt bằng cấp nước và cấp điện", categories)).toBeNull()
    expect(matchCategories("Mặt bằng cấp nước và cấp điện", categories).sort()).toEqual(["cap-dien", "cap-nuoc"])
    expect(bestCategory("CÁC BẢN VẼ ĐIỂN HÌNH", categories)).toBeNull()
  })
})

describe("assignPages", () => {
  it("detects separators by relative title size and follows the real drawing-set structure", () => {
    const pages = [
      separator(1, "CÁC BẢN VẼ SAN NỀN"),
      page(2, "MẶT BẰNG CAO ĐỘ THIẾT KẾ SAN NỀN"),
      separator(3, "CÁC BẢN VẼ ĐIỂN HÌNH"), // phân cách phụ, không có tên hạng mục
      page(4, "MẶT CẮT NGANG ĐIỂN HÌNH TUYẾN ĐƯỜNG T1"),
      page(5, "CHI TIẾT AN TOÀN GIAO THÔNG", { itemCount: 2 }), // ít chữ nhưng cỡ chữ thường → không phải phân cách
      separator(6, "CÁC BẢN VẼ TRẮC DỌC TRẮC NGANG"),
      page(7, "TRẮC NGANG CHI TIẾT TUYẾN T1"),
      imageSeparator(8, "HẠNG MỤC: THOÁT NƯỚC MƯA"),
      vectorPage(9),
      imageSeparator(10, "CÁC BẢN VẼ ĐIỂN HÌNH"),
      vectorPage(11),
      separator(12, "ĐẢM BẢO GIAO THÔNG TRONG QUÁ TRÌNH THI CÔNG"),
    ]
    expect(roles(pages)).toEqual([
      ["san-nen", "separator", "title"],
      ["san-nen", "title", null],
      ["giao-thong", "separator", "following-pages"],
      ["giao-thong", "inherited", null],
      ["giao-thong", "title", null], // tiêu đề riêng khớp hạng mục
      ["giao-thong", "separator", "previous"],
      ["giao-thong", "inherited", null],
      ["thoat-nuoc-mua", "separator", "title"],
      ["thoat-nuoc-mua", "inherited", null],
      ["thoat-nuoc-mua", "separator", "previous"],
      ["thoat-nuoc-mua", "inherited", null],
      ["dam-bao-giao-thong", "separator", "title"],
    ])
    expect(buildSegments(assignPages(pages, categories)).map(({ categoryId, fromPage, toPage }) => [categoryId, fromPage, toPage]))
      .toEqual([["san-nen", 1, 2], ["giao-thong", 3, 7], ["thoat-nuoc-mua", 8, 11], ["dam-bao-giao-thong", 12, 12]])
  })

  it("flags pages without text that were not read from the image, without guessing", () => {
    const assignments = assignPages([
      separator(1, "CÁC BẢN VẼ SAN NỀN"), page(2, "MẶT BẰNG"), vectorPage(3), page(4, "", { rawItemCount: 0, itemCount: 0, readable: false }),
    ], categories)
    expect(assignments.map(({ needsImage, categoryId }) => [needsImage, categoryId]))
      .toEqual([[false, "san-nen"], [false, "san-nen"], [true, "san-nen"], [true, "san-nen"]])
  })

  it("assigns by page title before any separator", () => {
    expect(roles([page(1, "MẶT BẰNG CẤP ĐIỆN"), page(2, "CHI TIẾT")])).toEqual([["cap-dien", "title", null], [null, "none", null]])
  })

  it("applies manual overrides", () => {
    const pages = [vectorPage(1), page(2, "CHI TIẾT"), separator(3, "CÁC BẢN VẼ SAN NỀN"), page(4, "CHI TIẾT")]
    expect(roles(pages, [
      { page: 1, mode: "separator", categoryId: "giao-thong" },
      { page: 3, mode: "not-separator" },
      { page: 4, mode: "assign", categoryId: "cap-nuoc" },
    ])).toEqual([
      // Trang 3 không còn là trang phân cách nhưng tiêu đề riêng vẫn khớp San nền.
      ["giao-thong", "separator", "manual"], ["giao-thong", "inherited", null], ["san-nen", "title", null], ["cap-nuoc", "manual", null],
    ])
  })

  it("lets a page's own title beat the section, and leaves mixed sections empty (TDP6 Nam Hồng)", () => {
    const pages = [
      separator(1, "MẶT BẰNG - TRẮC DỌC HỆ THỐNG THOÁT NƯỚC"),
      page(2, "MẶT BẰNG THIẾT KẾ HỆ THỐNG THOÁT NƯỚC"),
      page(3, "TRẮC DỌC THIẾT KẾ THOÁT NƯỚC MƯA"),
      page(4, "TRẮC DỌC THIẾT KẾ THOÁT NƯỚC THẢI"),
      separator(5, "BẢN VẼ CHI TIẾT HỐ GA THOÁT NƯỚC MƯA"),
      page(6, "HỐ GA THOÁT NƯỚC MƯA GM1.1"),
    ]
    expect(roles(pages)).toEqual([
      [null, "separator", "mixed"], [null, "none", null], ["thoat-nuoc-mua", "title", null], ["thoat-nuoc-thai", "title", null],
      ["thoat-nuoc-mua", "separator", "title"], ["thoat-nuoc-mua", "title", null],
    ])
  })

  it("uses router classifications after own titles and before the section, ignoring deleted categories", () => {
    const routed = (categoryId: string) => ({ categoryId, evidence: "x", model: "test", readAt: "2026-12-29T00:00:00.000Z" })
    const pages = [
      separator(1, "CÁC BẢN VẼ ĐIỂN HÌNH", { router: routed("") }),
      page(2, "MẶT CẮT NGANG ĐIỂN HÌNH TUYẾN 1", { router: routed("giao-thong") }),
      page(3, "CỐNG TRÒN D600", { router: routed("da-xoa") }),
      page(4, "HỐ GA THOÁT NƯỚC THẢI GT1.1", { router: routed("giao-thong") }),
    ]
    expect(roles(pages)).toEqual([
      [null, "separator", "mixed"], ["giao-thong", "router", null], [null, "none", null], ["thoat-nuoc-thai", "title", null],
    ])
    expect(pagesForRouter(pages, categories).map(({ page }) => page)).toEqual([])
    expect(pagesForRouter(pages, categories, [], true)).toEqual([
      { page: 1, title: "CÁC BẢN VẼ ĐIỂN HÌNH", section: "" },
      { page: 3, title: "CỐNG TRÒN D600", section: "CÁC BẢN VẼ ĐIỂN HÌNH" },
    ])
    const fresh = pages.map((item) => ({ ...item, router: undefined }))
    expect(pagesForRouter(fresh, categories, [{ page: 2, mode: "assign", categoryId: "san-nen" }]).map(({ page }) => page)).toEqual([1, 3])
  })

  it("ignores overrides that point to deleted categories", () => {
    const [first] = assignPages([page(1, "X")], categories, [{ page: 1, mode: "separator", categoryId: "da-xoa" }])
    expect(first).toMatchObject({ categoryId: null, role: "separator" })
  })
})

describe("drawing-text", () => {
  const item = (str: string, font: string, height = 3.5, y = 100, x = 0): RawTextItem => ({ str, font, height, x, y })

  it("detects encodings per font and builds the title from the largest text", () => {
    const pages = [
      [item("H¹NG MôC: THO¸T N¦íC M¦A", "f1", 20, 500), item("C«ng ty t­ vÊn", "f1", 2.5), item("Tû lÖ 1/500", "f1", 2.5)],
      [item("Cống tròn D600", "f2", 3), item("L=125,5m", "f2", 3)],
    ]
    const encodings = detectFontEncodings(pages)
    expect(encodings.get("f1")).toBe("tcvn3")
    expect(encodings.get("f2")).toBe("unicode")
    expect(summarizePage(1, pages[0], encodings)).toMatchObject({
      page: 1, itemCount: 3, rawItemCount: 3, readable: true, encodings: ["tcvn3"], titleText: "HẠNG MỤC: THOÁT NƯỚC MƯA", titleHeight: 20,
    })
  })

  it("handles pdf.js output of a real TCVN3 PDF (WinAnsi font, 0xAD read as hyphen)", () => {
    // Đầu ra thực của pdf.js 6 (getTextContent, disableNormalization) trên PDF mẫu chứa byte TCVN3; trang 2 không có chữ.
    const pages = [[item("H¹NG MôC: THO¸T N¦íC M¦A", "g_d0_f1", 24, 700, 50), item("C«ng ty t- vÊn", "g_d0_f1", 8, 100, 50)], []]
    const encodings = detectFontEncodings(pages)
    expect(summarizePage(1, pages[0], encodings)).toMatchObject({ readable: true, titleText: "HẠNG MỤC: THOÁT NƯỚC MƯA" })
    expect(summarizePage(2, pages[1], encodings)).toMatchObject({ readable: false, rawItemCount: 0 })
  })

  it("drops title-block text repeated on many pages, leaving vector-only sheets unreadable", () => {
    const block = [item("HẠ TẦNG KỸ THUẬT KHU TÁI ĐỊNH CƯ", "f1", 8.6), item("BƯỚC: THIẾT KẾ BẢN VẼ THI CÔNG", "f1", 8.6)]
    const pages = [
      [item("CÁC BẢN VẼ SAN NỀN", "f2", 38.3, 400)],
      ...Array.from({ length: 6 }, () => block),
      [...block, item("MẶT BẰNG SAN NỀN", "f2", 12, 500), item("Cao độ 3,31", "f2", 3)],
    ]
    expect(findBoilerplate(pages).size).toBe(2)
    const summaries = summarizeDrawing(pages)
    expect(summaries[1]).toMatchObject({ readable: false, itemCount: 0, rawItemCount: 2 })
    expect(summaries[7]).toMatchObject({ readable: true, itemCount: 2, titleText: "MẶT BẰNG SAN NỀN" })
  })

  it("marks pages without usable text as unreadable", () => {
    const encodings = detectFontEncodings([[item("\uE001\uE002\uE003\uE004", "sym")]])
    expect(summarizePage(1, [], encodings)).toMatchObject({ readable: false, itemCount: 0, titleText: "" })
    expect(summarizePage(2, [item("\uE001\uE002\uE003\uE004", "sym")], encodings)).toMatchObject({ readable: false, titleText: "" })
  })
})
