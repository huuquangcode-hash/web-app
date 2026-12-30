import { describe, expect, it } from "vitest"

import { cleanFacts, quotedAsNumber, quotedValue } from "@/features/company/data/drawing-facts"
import {
  dedupeFacts, formatVietnameseNumber, numberSignature, parseDrawingNumber, parseVietnameseNumber, rankFacts, resolveFindings,
  reviewedText, reviewPrompt, sameNumber, sectionStatus, textHash, type ReviewFact,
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

  it("reads symbols and units around the number from the original text, never auto-fixing across them", () => {
    // Trường hợp thật (bộ Đập Côi tr. 12–13): agent cắt "98" khỏi "K98" và ghép với "dày 50cm"; ghép "40x40x5cm" với gạch mm.
    const text = "khuôn đường (50cm) K ≥ 0,98; lớp đất đầm chặt K98 dày 50cm. Gạch Terazzo kích thước 40x40x5cm; " +
      "vữa xi măng mác M75 dày 2cm; Bvh=2x2,0m; 32 vị trí; Rtk=(8-12)m."
    const drawing = [
      fact("k", "50", "- Lớp đất đầm chặt K98 dày 50cm.", { name: "Chiều dày Lớp đất đầm chặt K98", unit: "cm" }),
      fact("g", "400x400x50", "Gạch Tezzaro KT400x400x50", { name: "Kích thước gạch Tezzaro", unit: "mm" }),
      fact("v", "M75", "Vữa XM M75 dày 2cm", { name: "Mác vữa", unit: "" }),
      fact("h", "2000", "2000", { name: "Chiều rộng vỉa hè", unit: "mm" }),
      fact("n", "32", "32 VỊ TRÍ ĐÈN", { name: "Số vị trí đèn", unit: "vị trí" }),
      fact("r", "R=10m", "R=10m", { name: "Bán kính vuốt nối", unit: "m" }),
    ]
    const findings = resolveFindings({
      findings: [
        { context: "đầm chặt K98 dày 50cm", figure: "98", factId: "k", drawingValue: "50", description: "Độ chặt" },
        { context: "kích thước 40x40x5cm", figure: "40", factId: "g", drawingValue: "400", description: "Gạch dài" },
        { context: "kích thước 40x40x5cm", figure: "5", factId: "g", drawingValue: "50", description: "Gạch dày" },
        { context: "mác M75 dày 2cm", figure: "75", factId: "v", drawingValue: "M75", description: "Mác vữa" },
        { context: "Bvh=2x2,0m", figure: "2,0", factId: "h", drawingValue: "2000", description: "Vỉa hè" },
        { context: "32 vị trí", figure: "32", factId: "n", drawingValue: "32", description: "Số vị trí" },
        { context: "Rtk=(8-12)m", figure: "12", factId: "r", drawingValue: "10", description: "Bán kính" },
      ],
    }, text, drawing)
    expect(findings.map(({ before, status }) => [before, status])).toEqual([
      ["98", "conflict"], ["40", "conflict"], ["5", "conflict"], ["75", "match"], ["2,0", "conflict"], ["32", "match"], ["12", "conflict"],
    ])
    expect(reviewedText(text, findings)).toBe(text)
  })

  describe("with Excel quantities (SL)", () => {
    // Trường hợp thật: bản vẽ tr. 21 ghi L=160.84m; Excel KHỐI LƯỢNG TỔNG HỢP!K24 ghi 160.86; tổng R24 = 1176.50 (bản vẽ không ghi).
    const text = "tổng chiều dài L= 1.176,50m; tuyến T1 có chiều dài L=160,86m; tuyến T2 có chiều dài L=125,50m."
    const drawing = [fact("f1", "160.84", "L=160.84m; i=0.00%"), fact("f2", "125.50", "L=125.50m; i=0.00%", { page: 26 })]
    const excel = (id: string, cell: string, value: string): ReviewFact => ({
      id, drawingId: "range1", page: 0, sheet: "KHỐI LƯỢNG TỔNG HỢP", cell, origin: "SL", name: `L (${cell})`, value, unit: "m",
      quote: `Cắt khe 5x50mm | m | L | ${value}`,
    })
    const quantities = [excel("q1", "K24", "160.86"), excel("q2", "L24", "125.50"), excel("q3", "R24", "1176.50")]
    const raw = {
      findings: [
        { context: "tổng chiều dài L= 1.176,50m", figure: "1.176,50", factId: "", drawingValue: "", quantityId: "q3", quantityValue: "1176.50", description: "Tổng" },
        { context: "T1 có chiều dài L=160,86m", figure: "160,86", factId: "f1", drawingValue: "160.84", quantityId: "q1", quantityValue: "160.86", description: "T1" },
        { context: "T2 có chiều dài L=125,50m", figure: "125,50", factId: "f2", drawingValue: "125.50", quantityId: "q2", quantityValue: "125.50", description: "T2" },
      ],
    }

    it("KT section: drawing decides, never fixes when drawing and Excel disagree, Excel-only stays unsourced", () => {
      const findings = resolveFindings(raw, text, drawing, { quantities, primary: "KT" })
      expect(findings.map(({ before, status, after }) => [before, status, after ?? null])).toEqual([
        ["1.176,50", "no-source", null], ["160,86", "conflict", null], ["125,50", "match", null],
      ])
      expect(findings[0].note).toContain("Excel KHỐI LƯỢNG TỔNG HỢP!R24")
      expect(findings[0].other).toMatchObject({ origin: "SL", cell: "R24" })
      expect(findings[1].note).toBe("Hai nguồn lệch nhau: bản vẽ trang 21 ghi 160,84, Excel KHỐI LƯỢNG TỔNG HỢP!K24 ghi 160,86.")
      expect(findings[2]).toMatchObject({ source: { page: 26 }, other: { cell: "L24" } })
      expect(reviewedText(text, findings)).toBe(text)
    })

    it("SL section: Excel decides and auto-fixes from the copied cell value", () => {
      const slText = "khối lượng vét hữu cơ 10.762,70m3."
      const [finding] = resolveFindings({
        findings: [{ context: "vét hữu cơ 10.762,70m3", figure: "10.762,70m3", factId: "", drawingValue: "", quantityId: "q9", quantityValue: "10762.77", description: "Vét hữu cơ" }],
      }, slText, [], { quantities: [{ ...excel("q9", "E7", "10762.77"), unit: "m3", quote: "1 | Vét hữu cơ | m3 | 10762.77" }], primary: "SL" })
      expect(finding).toMatchObject({ status: "fixed", after: "10.762,77m3", source: { origin: "SL", cell: "E7" } })
    })
  })

  it("does not auto-fix when the drawing value already appears elsewhere in the section", () => {
    // Trường hợp thật (mục e): agent ghép "bó vỉa mác M250" với câu bản vẽ của lớp đệm móng "Bê tông M150 đá 2x4".
    const text = "Viên bó vỉa bằng bê tông mác M250 đúc sẵn; lớp đệm móng bằng bê tông xi măng mác M150 đá 2x4."
    const facts = [fact("f1", "M150", "Bê tông M150 đá 2x4", { page: 13, name: "Mác bê tông bó vỉa", unit: "" })]
    const [finding] = resolveFindings({
      findings: [{ context: "bê tông mác M250 đúc sẵn", figure: "250", factId: "f1", drawingValue: "M150", description: "Mác bê tông bó vỉa" }],
    }, text, facts)
    expect(finding).toMatchObject({ before: "250", status: "conflict", source: { page: 13 } })
    expect(finding.note).toContain("đã có ở chỗ khác trong mục")
    expect(reviewedText(text, [finding])).toBe(text)
  })

  it("does not auto-fix when the report value also appears on the drawings (doubtful pairing)", () => {
    // Trường hợp thật (mục e): "mặt đường BTXM dốc 5%" bị ghép với độ dốc ngang 2.0%, trong khi bản vẽ có "5.0%".
    const text = "Đan rãnh: vuốt dốc đan rãnh 5% bằng mặt đường BTXM dốc 5%."
    const drawing = [
      fact("i", "2.0%", "2.0%", { page: 7, name: "Độ dốc mặt đường", unit: "%" }),
      fact("j", "5.0", "5.0%", { page: 13, name: "Độ dốc kết cấu mặt đường", unit: "%" }),
    ]
    const [finding] = resolveFindings({
      findings: [{ context: "mặt đường BTXM dốc 5%", figure: "5%", factId: "i", drawingValue: "2.0%", description: "Độ dốc" }],
    }, text, drawing)
    expect(finding).toMatchObject({ before: "5%", status: "conflict", source: { page: 7 } })
    expect(finding.note).toContain("trang 13")
    expect(finding.after).toBeUndefined()
  })

  it("reads number signatures of dimension groups and plain numbers", () => {
    const at = (text: string, core: string) => numberSignature(text, text.indexOf(core), text.indexOf(core) + core.length)
    expect(at("bó vỉa KT30x15cm,", "15")).toEqual({ prefix: "", suffix: "cm" })
    expect(at("diện tích 23.348,57m2.", "23.348,57")).toEqual({ prefix: "", suffix: "m2" })
    expect(at("ống D600 dài", "600")).toEqual({ prefix: "d", suffix: "" })
    expect(at("L=1.176,50m,", "1.176,50")).toEqual({ prefix: "", suffix: "m" })
    expect(at("taluy 1/1,5.", "1,5")).toEqual({ prefix: "", suffix: "" })
  })

  it("drops facts repeated on pages of the same sheet", () => {
    const repeated = [
      fact("a", "5.50", "Bề rộng mặt đường: 5.50 m", { page: 22, sheet: "TRẮC NGANG CHI TIẾT TUYẾN T1", name: "Cọc 1" }),
      fact("b", "5.50", "Bề rộng mặt đường: 5.50 m", { page: 23, sheet: "TRẮC NGANG CHI TIẾT TUYẾN T1", name: "Cọc 9" }),
      fact("c", "5.50", "Bề rộng mặt đường: 5.50 m", { page: 27, sheet: "TRẮC NGANG CHI TIẾT TUYẾN T2", name: "Cọc 1" }),
    ]
    expect(dedupeFacts(repeated).map(({ id }) => id)).toEqual(["a", "c"])
    expect(reviewPrompt({ title: "t", body: "b" }, repeated.slice(0, 1))).toContain("\"sheet\":\"TRẮC NGANG CHI TIẾT TUYẾN T1\"")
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

  it("reviews SL-only sections against Excel quantities", () => {
    const sl = { ...section, sources: ["SL"] }
    expect(sectionStatus(sl, undefined, 0, 0)).toBe("missing-quantities")
    expect(sectionStatus(sl, undefined, 0, 12)).toBe("not-reviewed")
    expect(sectionStatus(sl, review("match"), 0, 12)).toBe("matched")
    // Có cả KT và SL: bản vẽ là nguồn chính.
    expect(sectionStatus({ ...section, sources: ["KT", "SL"] }, undefined, 0, 12)).toBe("missing-drawing")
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

  it("requires the value to stand as a whole number in the quote", () => {
    // Trường hợp thật (tr. 13): value "150" với câu trích "Bê tông M150 đá 2x4".
    expect(quotedAsNumber("Bê tông M150 đá 2x4", "150")).toBe(false)
    expect(quotedAsNumber("Bê tông M150 đá 2x4", "M150")).toBe(true)
    expect(quotedAsNumber("Lớp đất đầm chặt K98 dày 50cm", "98")).toBe(false)
    expect(quotedAsNumber("cọc 150", "50")).toBe(false)
    expect(quotedAsNumber("L=2.50m", "50")).toBe(false)
    expect(quotedAsNumber("L=150.5m", "150")).toBe(false)
    expect(quotedAsNumber("Bó vỉa KT30x15cm", "30")).toBe(true)
    expect(quotedAsNumber("Gạch Tezzaro KT400x400x50", "400x400x50")).toBe(true)
    expect(quotedAsNumber("Đắp nền K>=0.95", "0.95")).toBe(true)
    expect(quotedAsNumber("Mặt đường BTXM M300 dày 20cm", "20")).toBe(true)
    expect(quotedAsNumber("Bề rộng mặt đường: 5.50 m2", "5.50")).toBe(true)
    // Ký hiệu bị cắt được lấy lại nguyên văn từ câu trích (tr. 59: "R6.00").
    expect(quotedValue("R6.00", "6.00")).toBe("R6.00")
    expect(quotedValue("Bê tông M150 đá 2x4", "150")).toBe("M150")
    expect(quotedValue("cọc 150", "50")).toBeNull()
    expect(cleanFacts({ pages: [{ page: 59, facts: [{ name: "Bán kính", value: "6.00", unit: "m", quote: "R6.00" }] }] }, [59]))
      .toEqual([{ page: 59, facts: [{ name: "Bán kính", value: "R6.00", unit: "m", quote: "R6.00" }] }])
  })
})
