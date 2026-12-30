import { Packer } from "docx"
import { strFromU8, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"

import { docToDraft, draftToDoc } from "@/features/company/data/draft-doc"
import type { Report } from "@/features/company/data/report-schema"
import { missingDrawingLine, templateDraft, type SectionDraft } from "@/features/company/data/section-draft"
import { buildReportDocument } from "@/features/company/services/report-docx"

describe("editor document", () => {
  it("round-trips paragraphs, bold/italic and flags with notes", () => {
    const paragraphs = [
      { runs: [{ text: "Tuyến D1 dài L=" }, { text: "245,30m", bold: true }, { text: " tại " }, { text: "xã X", flag: true, note: "Thiếu nguồn" }] },
      { runs: [{ text: "Đoạn hai", italic: true }] },
    ]
    expect(docToDraft(draftToDoc(paragraphs))).toEqual(paragraphs)
  })

  it("merges same-format runs, drops empty paragraphs and splits at hard breaks", () => {
    expect(docToDraft({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "  A" }, { type: "text", text: "B " }, { type: "hardBreak" }, { type: "text", text: "C" }] },
        { type: "paragraph" },
        { type: "paragraph", content: [{ type: "text", text: "D", marks: [{ type: "flag", attrs: { note: null } }, { type: "strike" }] }] },
      ],
    })).toEqual([{ runs: [{ text: "AB" }] }, { runs: [{ text: "C" }] }, { runs: [{ text: "D", flag: true }] }])
    expect(draftToDoc([])).toEqual({ type: "doc", content: [{ type: "paragraph" }] })
  })
})

describe("Word export", () => {
  const outline: Report["outline"] = [
    { id: "s1", level: 1, number: "I.", title: "KHÁI QUÁT CHUNG", sources: ["PL"], categoryId: "", body: "Mẫu 1" },
    { id: "s2", level: 2, number: "5.2", title: "Giao thông", sources: ["KT"], categoryId: "giao-thong", body: "Mẫu 2" },
    { id: "s3", level: 2, number: "5.9", title: "Hào kỹ thuật", sources: ["KT"], categoryId: "hao-ky-thuat", body: "Mẫu hào" },
  ]
  const draft = (sectionId: string, mode: SectionDraft["mode"], paragraphs: SectionDraft["paragraphs"]): SectionDraft =>
    ({ sectionId, mode, paragraphs, sourceCount: 0, generatedAt: "2026-12-30T00:00:00.000Z" })
  const drafts = new Map([
    ["s2", draft("s2", "ai", [{ runs: [{ text: "Tuyến D1 dài L=245,30m; tổng " }, { text: "chưa có số liệu", flag: true }] }])],
    ["s3", draft("s3", "missing-drawing", templateDraft("missing-drawing", "Mẫu hào"))],
  ])

  it("writes NĐ30 layout, cover page, red flagged text and the missing-drawing line", async () => {
    const zip = unzipSync(new Uint8Array(await Packer.toBuffer(buildReportDocument({
      outline,
      project: {
        investor: { value: "UBND xã Hưng Thịnh", source: "drawing", ref: "tr. 2", quote: "UBND xã Hưng Thịnh" },
        designPhase: { value: "Thiết kế bản vẽ thi công", source: "user", ref: "", quote: "" },
      },
    }, drafts))))
    const xml = strFromU8(zip["word/document.xml"])
    const styles = strFromU8(zip["word/styles.xml"])
    expect(styles).toContain("Times New Roman")
    expect(styles).toMatch(/<w:sz w:val="28"\/>/)
    expect(styles).toMatch(/w:line="360"/)
    expect(xml).toMatch(/w:top="1134"[^>]*w:right="850"[^>]*w:bottom="1134"[^>]*w:left="1701"/)
    expect(xml).toContain("UBND XÃ HƯNG THỊNH")
    expect(xml).toContain("THIẾT KẾ BẢN VẼ THI CÔNG")
    expect(xml).toContain("[Bổ sung tên công trình / dự án]")
    expect(xml).toContain("Tuyến D1 dài L=245,30m")
    expect(xml).toMatch(/<w:color w:val="FF0000"\/>[\s\S]{0,200}chưa có số liệu/)
    expect(xml).toMatch(/<w:color w:val="FF0000"\/>[\s\S]{0,200}5\.9 Hào kỹ thuật/)
    expect(xml).toContain(missingDrawingLine)
    // Mục chưa soạn: chép văn mẫu tô đỏ để không mất ý.
    expect(xml).toMatch(/<w:color w:val="FF0000"\/>[\s\S]{0,200}Mẫu 1/)
    expect(xml).toContain("w:titlePg")
  })
})
