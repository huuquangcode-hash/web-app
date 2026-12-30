import { Packer } from "docx"
import { strFromU8, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"

import { docToDraft, draftToDoc } from "@/features/company/data/draft-doc"
import {
  htmlToText, placeRequest, referenceLabel, referenceNumbers, referenceText, type PlaceSource, type PlaceSourceSummary,
} from "@/features/company/data/place-sources"
import type { Report } from "@/features/company/data/report-schema"
import {
  buildPlaceParagraphs, draftMode, placeDraftPrompt, placePromptSources, type SectionDraft,
} from "@/features/company/data/section-draft"
import { buildReportDocument } from "@/features/company/services/report-docx"

const source = (id: string, text: string, extra: Partial<PlaceSource> = {}): PlaceSource => ({
  id, kind: "wikipedia", title: `Trang ${id}`, url: `https://vi.wikipedia.org/wiki/${id}`, text, accessedAt: "2026-12-30T05:00:00.000Z",
  legacy: false, ...extra,
})

describe("htmlToText", () => {
  it("keeps article text, drops scripts and menus, decodes entities", () => {
    const html = `<html><head><title>Cổng &amp; tỉnh</title><meta property="og:title" content="Điều kiện tự nhiên"></head>
      <body><nav>Trang chủ | Tin tức</nav><article><h1>Vị trí</h1><p>Nhiệt độ trung bình 23,5&nbsp;°C.</p>
      <script>var x = 1</script><p>Lượng mưa &#7875; 1.800 mm</p></article><footer>Bản quyền</footer></body></html>`
    expect(htmlToText(html)).toEqual({ title: "Điều kiện tự nhiên", text: "Vị trí\nNhiệt độ trung bình 23,5 °C.\nLượng mưa ể 1.800 mm" })
  })
})

describe("placeRequest", () => {
  it("rejects too-short pasted text and bad URLs", () => {
    expect(placeRequest.safeParse({ action: "add-text", reportId: "r1", kind: "text", title: "A", note: "", text: "ngắn" }).success).toBe(false)
    expect(placeRequest.safeParse({ action: "add-web", reportId: "r1", url: "không phải url" }).success).toBe(false)
    expect(placeRequest.safeParse({ action: "add-web", reportId: "r1", url: "https://nghean.gov.vn/gioi-thieu" }).success).toBe(true)
  })
})

describe("references", () => {
  const outline = [{ id: "a" }, { id: "b" }]
  const drafts = new Map([
    ["b", { paragraphs: [{ refs: ["s1"] }] }],
    ["a", { paragraphs: [{ refs: ["s2", "gone"] }, { refs: ["s1", "s2"] }] }],
  ])

  it("numbers sources by first citation in outline order and ignores deleted sources", () => {
    const numbers = referenceNumbers(outline, drafts, new Set(["s1", "s2"]))
    expect([...numbers]).toEqual([["s2", 1], ["s1", 2]])
    expect(referenceLabel(["s1", "s2", "s1", "gone"], numbers)).toBe("[1, 2]")
    expect(referenceLabel(["gone"], numbers)).toBe("")
  })

  it("formats bibliography lines", () => {
    expect(referenceText(source("Nghệ_An", ""))).toBe("Wikipedia tiếng Việt, “Trang Nghệ_An”, https://vi.wikipedia.org/wiki/Nghệ_An, truy cập ngày 30/12/2026.")
    expect(referenceText({ kind: "pdf", title: "Niên giám thống kê 2024", note: "Cục Thống kê tỉnh", accessedAt: "" }))
      .toBe("Niên giám thống kê 2024, Cục Thống kê tỉnh.")
  })
})

describe("DD drafting", () => {
  const section = { id: "s", level: 2, number: "2.1", title: "Vị trí địa lý", sources: ["DD" as const], categoryId: "", body: "Xã Yên Trung nằm ở phía tây..." }

  it("uses the agent only when place sources exist", () => {
    const available = { drawingPages: 0, quantities: 0, legalDocs: 0 }
    expect(draftMode(section, available)).toBe("template-flagged")
    expect(draftMode(section, { ...available, placeSources: 2 })).toBe("ai")
  })

  it("sends short keys and truncated text to the agent", () => {
    const prompt = JSON.parse(placeDraftPrompt(section, {}, placePromptSources([source("x", "a".repeat(50_000)), source("y", "Bắc Ninh")])))
    expect(prompt.sources.map(({ id }: { id: string }) => id)).toEqual(["S1", "S2"])
    expect(prompt.sources[0].text).toHaveLength(40_000)
  })

  const sources = placePromptSources([
    source("p1", "Nhiệt độ trung bình năm 23,5°C; lượng mưa trung bình 1.800 mm."),
    source("p2", "Huyện Yên Phong cũ có diện tích 96,9 km²."),
    source("p3", "Tỉnh có 99 xã, phường.", { legacy: true }),
  ])

  it("keeps cited numbers, flags numbers missing from the cited sources and records refs", () => {
    const [paragraph] = buildPlaceParagraphs({
      paragraphs: [{ text: "Nhiệt độ trung bình năm 23,5°C; lượng mưa trung bình 1.800 mm; độ ẩm 84%.", sources: ["S1", "S9"], legacy: false }],
    }, section.body, {}, sources)
    expect(paragraph.refs).toEqual(["p1"])
    expect(paragraph.runs.filter(({ flag }) => flag).map(({ text }) => text)).toEqual(["84%"])
  })

  it("flags sentences whose wording is not in the cited sources (template copied with a citation)", () => {
    const [paragraph] = buildPlaceParagraphs({
      paragraphs: [{
        text: "Nhiệt độ trung bình năm 23,5°C. Khu vực chịu tác động mạnh bởi mạng lưới sông rạch chằng chịt và triều cường.",
        sources: ["S1"], legacy: false,
      }],
    }, "", {}, sources)
    expect(paragraph.runs).toEqual([
      { text: "Nhiệt độ trung bình năm 23,5°C. " },
      { text: "Khu vực chịu tác động mạnh bởi mạng lưới sông rạch chằng chịt và triều cường.", flag: true, note: expect.stringContaining("không khớp") },
    ])
  })

  it("does not accept a number that only another (uncited) source contains", () => {
    const [paragraph] = buildPlaceParagraphs({ paragraphs: [{ text: "Diện tích 96,9 km².", sources: ["S1"], legacy: false }] }, "", {}, sources)
    expect(paragraph.runs.some(({ flag, text }) => flag && text.includes("96,9"))).toBe(true)
  })

  it("flags whole paragraphs without sources or using pre-2025 administrative units", () => {
    const paragraphs = buildPlaceParagraphs({
      paragraphs: [
        { text: "[[Chưa có số liệu địa chất]] khu vực.", sources: [], legacy: false },
        { text: "Huyện Yên Phong có diện tích 96,9 km².", sources: ["S2"], legacy: true },
        { text: "Tỉnh có 99 xã, phường.", sources: ["S3"], legacy: false },
      ],
    }, "", {}, sources)
    expect(paragraphs.map(({ runs }) => runs.length === 1 && runs[0].flag)).toEqual([true, true, true])
    expect(paragraphs[0].runs[0].note).toBe("Đoạn không ghi nguồn.")
    expect(paragraphs[1].runs[0].note).toContain("01/7/2025")
    expect(paragraphs[2]).toMatchObject({ refs: ["p3"] })
  })
})

describe("DD in editor and Word", () => {
  it("round-trips paragraph refs through the editor and shows labels", () => {
    const paragraphs = [{ runs: [{ text: "Khí hậu nhiệt đới gió mùa." }], refs: ["p1", "p2"] }, { runs: [{ text: "Không nguồn" }] }]
    const doc = draftToDoc(paragraphs, () => "[1, 2]")
    expect(doc.content?.[0].attrs).toEqual({ refs: ["p1", "p2"], refLabel: "[1, 2]" })
    expect(docToDraft(doc)).toEqual(paragraphs)
  })

  it("adds citation numbers and a bibliography to the Word file", async () => {
    const outline: Report["outline"] = [
      { id: "s1", level: 2, number: "2.1", title: "Vị trí", sources: ["DD"], categoryId: "", body: "Mẫu" },
      { id: "s2", level: 2, number: "2.2", title: "Khí hậu", sources: ["DD"], categoryId: "", body: "Mẫu" },
    ]
    const draft = (sectionId: string, refs: string[]): SectionDraft => ({
      sectionId, mode: "ai", paragraphs: [{ runs: [{ text: `Nội dung ${sectionId}.` }], refs }], sourceCount: 1, generatedAt: "2026-12-30T00:00:00.000Z",
    })
    const summary = (id: string, title: string): PlaceSourceSummary =>
      ({ id, kind: "web", title, url: `https://example.vn/${id}`, accessedAt: "2026-12-30T05:00:00.000Z", legacy: false, chars: 100 })
    const document = buildReportDocument({ outline, project: {} }, new Map([["s1", draft("s1", ["b"])], ["s2", draft("s2", ["a", "b"])]]),
      [summary("a", "Khí hậu tỉnh"), summary("b", "Giới thiệu xã")])
    const xml = strFromU8(unzipSync(new Uint8Array(await Packer.toBuffer(document)))["word/document.xml"])
    const text = [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map(([, value]) => value).join("")
    expect(text).toContain("Nội dung s1. [1]")
    expect(text).toContain("Nội dung s2. [1, 2]")
    expect(text).toContain("TÀI LIỆU THAM KHẢO[1] “Giới thiệu xã”, https://example.vn/b, truy cập ngày 30/12/2026.[2] “Khí hậu tỉnh”")
  })
})
