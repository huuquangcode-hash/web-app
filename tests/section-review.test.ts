import { describe, expect, it } from "vitest"

import { cleanFacts } from "@/features/company/data/drawing-facts"
import {
  formatVietnameseNumber, parseDrawingNumber, parseVietnameseNumber, rankFacts, resolveFindings, reviewedText, sameNumber,
  sectionStatus, textHash, type ReviewFact,
} from "@/features/company/data/section-review"

const fact = (id: string, value: string, quote: string, extra: Partial<ReviewFact> = {}): ReviewFact => ({
  id, drawingId: "d1", page: 21, name: "Chiều dài tuyến T1", value, unit: "m", quote, ...extra,
})

describe("number formats", () => {
  it("reads Vietnamese report numbers", () => {
    expect(parseVietnameseNumber("1.176,50")).toEqual({ int: "1176", frac: "50" })
    expect(parseVietnameseNumber("160,86")).toEqual({ int: "160", frac: "86" })
    expect(parseVietnameseNumber("23.348")).toEqual({ int: "23348", frac: "" })
    expect(parseVietnameseNumber("0.95")).toEqual({ int: "0", frac: "95" })
  })

  it("reads drawing numbers with either decimal mark", () => {
    expect(parseDrawingNumber("1176.50")).toEqual({ int: "1176", frac: "50" })
    expect(parseDrawingNumber("1,176.50")).toEqual({ int: "1176", frac: "50" })
    expect(parseDrawingNumber("160,86")).toEqual({ int: "160", frac: "86" })
    expect(parseDrawingNumber("1.234.567")).toEqual({ int: "1234567", frac: "" })
  })

  it("compares without rounding and formats in Vietnamese style keeping every digit", () => {
    expect(sameNumber(parseVietnameseNumber("9,5"), parseDrawingNumber("9.50"))).toBe(true)
    expect(sameNumber(parseVietnameseNumber("160,86"), parseDrawingNumber("160.9"))).toBe(false)
    expect(formatVietnameseNumber(parseDrawingNumber("1176.50"))).toBe("1.176,50")
    expect(formatVietnameseNumber(parseDrawingNumber("160.80"))).toBe("160,80")
    expect(formatVietnameseNumber(parseDrawingNumber("300"))).toBe("300")
  })
})

describe("resolveFindings", () => {
  const body = "Xây dựng 07 tuyến đường với tổng chiều dài L= 1.176,50m, gồm: Tuyến T1 có chiều dài L=160,86m; " +
    "kết cấu BTXM M300 dày 20cm; bó vỉa 30x15x100cm; cao độ +2,80m."
  const facts = [
    fact("f1", "160.80", "TUYẾN T1 L=160.80m"),
    fact("f2", "1176.50", "TỔNG CHIỀU DÀI 1176.50 m", { name: "Tổng chiều dài" }),
    fact("f3", "M250", "BTXM M250 đá 1x2 dày 20cm", { name: "Mác bê tông mặt đường", unit: "" }),
    fact("f4", "200", "dày 200mm", { name: "Chiều dày mặt đường", unit: "mm" }),
  ]

  it("auto-fixes mismatches from copied drawing values, keeps matches, flags missing sources and unit conflicts", () => {
    const findings = resolveFindings({
      findings: [
        { context: "tổng chiều dài L= 1.176,50m", figure: "1.176,50", factId: "f2", drawingValue: "1176.50", description: "Tổng chiều dài" },
        { context: "Tuyến T1 có chiều dài L=160,86m", figure: "L=160,86m", factId: "f1", drawingValue: "160.80", description: "Chiều dài T1" },
        { context: "BTXM M300 dày 20cm", figure: "M300", factId: "f3", drawingValue: "M250", description: "Mác BTXM" },
        { context: "M300 dày 20cm", figure: "20cm", factId: "f4", drawingValue: "200", description: "Chiều dày" },
        { context: "cao độ +2,80m", figure: "2,80", factId: "", drawingValue: "", description: "Cao độ san nền" },
        // Giá trị không chép từ số liệu bản vẽ: không được dùng để sửa.
        { context: "bó vỉa 30x15x100cm", figure: "30", factId: "f1", drawingValue: "35", description: "Bề rộng bó vỉa" },
        // Hai số trong một figure: bỏ.
        { context: "bó vỉa 30x15x100cm", figure: "30x15", factId: "", drawingValue: "", description: "" },
        // Không có trong nội dung mẫu: bỏ.
        { context: "tuyến T9", figure: "T9", factId: "", drawingValue: "", description: "" },
      ],
    }, body, facts)
    expect(findings.map(({ before, status, after }) => [before, status, after ?? null])).toEqual([
      ["1.176,50", "match", null],
      ["L=160,86m", "fixed", "L=160,80m"],
      ["M300", "fixed", "M250"],
      ["20cm", "conflict", null],
      ["30", "no-source", null],
      ["2,80", "no-source", null],
    ])
    expect(reviewedText(body, findings)).toContain("L=160,80m; kết cấu BTXM M250 dày 20cm")
    const undone = findings.map((finding) => finding.status === "fixed" ? { ...finding, applied: false } : finding)
    expect(reviewedText(body, undone)).toBe(body)
  })

  it("locates repeated figures by context without reusing a position", () => {
    const text = "BxH=(0,6x0,6)m"
    const findings = resolveFindings({
      findings: [
        { context: "BxH=(0,6x0,6)m", figure: "0,6", factId: "", drawingValue: "", description: "B" },
        { context: "BxH=(0,6x0,6)m", figure: "0,6", factId: "", drawingValue: "", description: "H" },
      ],
    }, text, [])
    expect(findings.map(({ start, end }) => [start, end])).toEqual([[5, 8], [9, 12]])
  })

  it("ranks facts that share values or words with the section when there are too many", () => {
    const many = [fact("a", "5.5", "Bmặt=5.5m", { name: "Bề rộng mặt đường" }), fact("b", "12", "R=12", { name: "Bán kính nút" }),
      fact("c", "99", "99", { name: "Khác" })]
    expect(rankFacts({ title: "Bình diện", body: "Bmặt=5,5m" }, many, 1).map(({ id }) => id)).toEqual(["a"])
  })
})

describe("sectionStatus", () => {
  const section = { sources: ["KT"], categoryId: "giao-thong", body: "L=160,86m" }
  const review = (status: "match" | "no-source") => ({
    bodyHash: textHash(section.body),
    findings: [{ id: "r1", start: 2, end: 8, before: "160,86", description: "", status }],
  })
  it("covers the report section states", () => {
    expect(sectionStatus({ ...section, sources: ["PL"] }, undefined, 3)).toBe("not-applicable")
    expect(sectionStatus({ ...section, categoryId: "" }, undefined, 3)).toBe("no-category")
    expect(sectionStatus(section, undefined, 0)).toBe("missing-drawing")
    expect(sectionStatus({ ...section, body: " " }, undefined, 3)).toBe("no-body")
    expect(sectionStatus(section, undefined, 3)).toBe("not-reviewed")
    expect(sectionStatus({ ...section, body: "L=161m" }, review("match"), 3)).toBe("stale")
    expect(sectionStatus(section, review("no-source"), 3)).toBe("needs-input")
    expect(sectionStatus(section, review("match"), 3)).toBe("matched")
  })
})

describe("cleanFacts", () => {
  it("keeps only digits copied inside the quote, per requested page, without duplicates", () => {
    expect(cleanFacts({
      pages: [
        { page: 21, facts: [
          { name: "Chiều dài tuyến T1", value: "160.86", unit: "m", quote: "TUYẾN T1  L=160.86m" },
          { name: "Chiều dài tuyến T1", value: "160.86", unit: "m", quote: "L=160.86m" },
          { name: "Tên tuyến", value: "T1", unit: "", quote: "TUYẾN T1" },
          { name: "Bề rộng", value: "5.5", unit: "m", quote: "Bmặt=5,5m" },
        ] },
        { page: 99, facts: [{ name: "x", value: "1", unit: "", quote: "1" }] },
      ],
    }, [21, 22])).toEqual([
      { page: 21, facts: [
        { name: "Chiều dài tuyến T1", value: "160.86", unit: "m", quote: "TUYẾN T1 L=160.86m" },
        { name: "Tên tuyến", value: "T1", unit: "", quote: "TUYẾN T1" },
      ] },
      { page: 22, facts: [] },
    ])
  })
})
