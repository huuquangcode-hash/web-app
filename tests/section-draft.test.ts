import { describe, expect, it } from "vitest"

import {
  checkProjectInfo, cleanSourcePages, legalLabel, projectCandidates, sourceItem, type LegalDoc, type TitleBlockReading,
} from "@/features/company/data/project-info"
import {
  buildDraftParagraphs, draftChecker, draftMode, draftParagraphs, flagCount, missingDrawingLine, templateDraft, type DraftSources,
} from "@/features/company/data/section-draft"
import type { ReviewFact } from "@/features/company/data/section-review"

const fact = (id: string, value: string, quote: string, extra: Partial<ReviewFact> = {}): ReviewFact => ({
  id, drawingId: "d1", page: 21, name: "Chiều dài tuyến", value, unit: "m", quote, sheet: "TRẮC DỌC THIẾT KẾ TUYẾN D1", ...extra,
})
const noSources: DraftSources = { project: {}, facts: [], quantities: [], legal: [] }

describe("draftMode", () => {
  const available = { drawingPages: 3, quantities: 0, legalDocs: 0 }
  it("chooses how each section is drafted", () => {
    expect(draftMode({ sources: ["KT"], body: " " }, available)).toBe("empty")
    expect(draftMode({ sources: ["KT"], body: "x" }, available)).toBe("ai")
    expect(draftMode({ sources: ["KT"], body: "x" }, { ...available, drawingPages: 0 })).toBe("missing-drawing")
    expect(draftMode({ sources: ["SL"], body: "x" }, available)).toBe("missing-quantities")
    expect(draftMode({ sources: ["PL"], body: "x" }, available)).toBe("template-flagged")
    expect(draftMode({ sources: ["PL"], body: "x" }, { ...available, legalDocs: 1 })).toBe("ai")
    expect(draftMode({ sources: ["CH"], body: "x" }, available)).toBe("template")
    expect(draftMode({ sources: ["DD"], body: "x" }, available)).toBe("template-flagged")
    expect(draftMode({ sources: [], body: "x" }, available)).toBe("template-flagged")
  })

  it("marks sections without drawings red and inserts the agreed line", () => {
    const paragraphs = templateDraft("missing-drawing", "Đoạn 1\n\nĐoạn 2")
    expect(paragraphs.map(({ runs }) => runs[0].text)).toEqual([missingDrawingLine, "Đoạn 1", "Đoạn 2"])
    expect(paragraphs.every(({ runs }) => runs.every(({ flag }) => flag))).toBe(true)
    expect(flagCount(templateDraft("template", "A\nB"))).toBe(0)
  })
})

describe("buildDraftParagraphs", () => {
  const sources: DraftSources = {
    ...noSources,
    project: { location: { value: "xã Hưng Thịnh, tỉnh Nghệ An", source: "legal", ref: "QĐ số 12/QĐ-UBND · tr. 1", quote: "Địa điểm: xã Hưng Thịnh, tỉnh Nghệ An" } },
    facts: [
      fact("f1", "245.30", "L=245.30m; i=0.00%"),
      fact("f2", "M300", "Mặt đường BTXM M300 dày 20cm", { name: "Mác bê tông", unit: "" }),
    ],
  }
  const check = draftChecker(sources)
  const template = "Tuyến T1 tại xã Yên Trung có chiều dài L=160,86m, mặt đường BTXM M250 dày 22cm."

  it("keeps numbers copied from sources and flags the rest", () => {
    const [paragraph] = buildDraftParagraphs({
      paragraphs: ["Tuyến D1 có chiều dài L=245,30m, mặt đường BTXM M300 dày 20cm, độ dốc dọc 0,5%."],
    }, template, check)
    expect(paragraph.runs.filter(({ flag }) => flag).map(({ text }) => text)).toEqual(["0,5%"])
    expect(paragraph.runs.map(({ text }) => text).join("")).toBe("Tuyến D1 có chiều dài L=245,30m, mặt đường BTXM M300 dày 20cm, độ dốc dọc 0,5%.")
  })

  it("flags template numbers with another symbol, [[ ]] gaps and template place names", () => {
    const [paragraph] = buildDraftParagraphs({
      paragraphs: ["Tổng chiều dài L = [[chưa có số liệu]] m; mặt đường M250 tại xã Yên Trung, khu vực xã Hưng Thịnh."],
    }, template, check)
    const flagged = paragraph.runs.filter(({ flag }) => flag)
    expect(flagged.map(({ text }) => text)).toEqual(["chưa có số liệu", "M250", "Yên Trung"])
    expect(flagged[2].note).toContain("thuyết minh mẫu")
    expect(paragraph.runs.map(({ text }) => text).join("")).not.toContain("[[")
  })

  it("normalizes spacing before locating flagged parts", () => {
    const [paragraph] = buildDraftParagraphs({ paragraphs: ["  Dài   [[  thiếu ]]  và   99m  "] }, "", check)
    expect(paragraph.runs).toEqual([
      { text: "Dài " }, { text: "thiếu", flag: true, note: expect.any(String) }, { text: " và " },
      { text: "99m", flag: true, note: expect.any(String) },
    ])
  })

  it("accepts numbers from legal documents written the Vietnamese way", () => {
    const legal: LegalDoc[] = [{
      id: "l1", fileName: "qd.pdf", pageCount: 2, model: "m", readAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
      pages: [{
        page: 1,
        header: { docType: "QUYẾT ĐỊNH", number: "12/QĐ-UBND", date: "ngày 05 tháng 3 năm 2026", issuer: "UBND tỉnh Nghệ An", subject: "Về việc phê duyệt" },
        items: [{ field: "other", name: "Diện tích", value: "2,35 ha", quote: "Diện tích khoảng 2,35 ha" }],
      }],
    }]
    const [paragraph] = buildDraftParagraphs({
      paragraphs: ["Căn cứ Quyết định số 12/QĐ-UBND ngày 05 tháng 3 năm 2026; diện tích 2,35 ha; Luật Xây dựng ngày 18/6/2014."],
    }, "Căn cứ Luật Xây dựng ngày 18/6/2014", draftChecker({ ...noSources, legal }))
    expect(paragraph.runs.filter(({ flag }) => flag).map(({ text }) => text)).toEqual(["Luật Xây", "18/6/2014"])
  })

  it("rejects malformed agent output", () => {
    expect(buildDraftParagraphs({ text: "x" }, "", check)).toEqual([])
  })
})

describe("draftParagraphs schema", () => {
  it("limits the stored content", () => {
    expect(draftParagraphs.safeParse([{ runs: [{ text: "a", flag: true }] }]).success).toBe(true)
    expect(draftParagraphs.safeParse([{ runs: [{ text: "x".repeat(20_000) }, { text: "x".repeat(20_000) }, { text: "x".repeat(20_001) }] }]).success).toBe(false)
  })
})

describe("project info", () => {
  it("keeps only items whose value is quoted verbatim", () => {
    const pages = cleanSourcePages({
      pages: [
        { page: 1, header: { docType: "", number: "", date: "", issuer: "", subject: "" }, items: [
          { field: "investor", name: "Chủ đầu tư", value: "UBND XÃ HƯNG THỊNH", quote: "CHỦ ĐẦU TƯ:  UBND XÃ HƯNG THỊNH" },
          { field: "location", name: "Địa điểm", value: "xã Hưng Lộc", quote: "Địa điểm: xã Hưng Thịnh" },
          { field: "bogus", name: "Mã", value: "2026-01", quote: "MÃ SỐ DA: 2026-01" },
        ] },
        { page: 9, header: null, items: [] },
      ],
    }, [1, 2], "legal")
    expect(pages).toEqual([{ page: 1, header: null, items: [
      { field: "investor", name: "Chủ đầu tư", value: "UBND XÃ HƯNG THỊNH", quote: "CHỦ ĐẦU TƯ: UBND XÃ HƯNG THỊNH" },
      { field: "other", name: "Mã", value: "2026-01", quote: "MÃ SỐ DA: 2026-01" },
    ] }])
    for (const field of ["projectName", "investor", "consultant", "location", "designPhase", "other"]) {
      expect(sourceItem.safeParse({ field, name: "a", value: "b", quote: "b" }).success).toBe(true)
    }
  })

  it("lists candidates with their source and validates the chosen values", () => {
    const blocks: TitleBlockReading[] = [{
      drawingId: "d1", page: 3, model: "m", readAt: "2026-01-01T00:00:00.000Z",
      items: [{ field: "investor", name: "Chủ đầu tư", value: "UBND XÃ HƯNG THỊNH", quote: "CHỦ ĐẦU TƯ: UBND XÃ HƯNG THỊNH" }],
    }]
    const candidates = projectCandidates(blocks, [], () => "BVTC.pdf")
    expect(candidates.investor).toEqual([{
      source: "drawing", ref: "BVTC.pdf · bản vẽ tr. 3", value: "UBND XÃ HƯNG THỊNH", quote: "CHỦ ĐẦU TƯ: UBND XÃ HƯNG THỊNH",
    }])
    expect(checkProjectInfo({ investor: candidates.investor[0] }, candidates)).toBeNull()
    expect(checkProjectInfo({ investor: { ...candidates.investor[0], value: "UBND XÃ KHÁC" } }, candidates)).toContain("Chủ đầu tư")
    expect(checkProjectInfo({ investor: { value: "Tự nhập", source: "user", ref: "", quote: "" } }, candidates)).toBeNull()
    expect(legalLabel({ fileName: "a.pdf", header: { docType: "QUYẾT ĐỊNH", number: "12/QĐ-UBND", date: "", issuer: "", subject: "" } }))
      .toBe("QUYẾT ĐỊNH số 12/QĐ-UBND")
  })
})
