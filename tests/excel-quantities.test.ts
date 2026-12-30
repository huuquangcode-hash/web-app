import { describe, expect, it } from "vitest"

import {
  cellAddress, checkQuantityRange, displayNumber, parseRange, quantityItems, rangeText, type SheetCell,
} from "@/features/company/data/excel-quantities"

const accounting = "_-* #,##0.00_-;-* #,##0.00_-;_-* \"-\"??_-;_-@_-"

describe("displayNumber (như Excel hiển thị)", () => {
  it("uses the decimals of the cell format without extra rounding", () => {
    // Giá trị thật trong file KHOI LUONG SN_GT_TNT.xlsx.
    expect(displayNumber(673.4018999999998, accounting)).toBe("673.40")
    expect(displayNumber(1176.5, "0.00")).toBe("1176.50")
    expect(displayNumber(160.86, "_-* #,##0.00 _₫_-;-* #,##0.00 _₫_-;_-* \"-\"?? _₫_-;_-@_-")).toBe("160.86")
    expect(displayNumber(-466.69, accounting)).toBe("-466.69")
    expect(displayNumber(2.675, "0.00")).toBe("2.68")
    expect(displayNumber(1.005, "0.00")).toBe("1.01")
    expect(displayNumber(9.995, "#,##0.00")).toBe("10.00")
    expect(displayNumber(1512.5, "#,##0")).toBe("1513")
    expect(displayNumber(0.4, "0.0#")).toBe("0.4")
    expect(displayNumber(0.02, "0%")).toBe("2%")
    expect(displayNumber(1.5, "0.00 \"m\"")).toBe("1.50")
  })

  it("shows General numbers within 11 characters and trims floating-point noise", () => {
    expect(displayNumber(0.40040000000000003)).toBe("0.4004")
    expect(displayNumber(12844.348000000002, "General")).toBe("12844.348")
    expect(displayNumber(61290.729999999996)).toBe("61290.73")
    expect(displayNumber(1 / 3)).toBe("0.333333333")
    expect(displayNumber(16374.27)).toBe("16374.27")
    expect(displayNumber(-5.5)).toBe("-5.5")
  })

  it("refuses date/time formats", () => {
    expect(displayNumber(46000, "dd/mm/yyyy")).toBeNull()
    expect(displayNumber(0.5, "h:mm")).toBeNull()
  })
})

describe("ranges", () => {
  it("parses and prints A1 ranges", () => {
    expect(parseRange("b5:f195")).toEqual({ top: 5, left: 2, bottom: 195, right: 6 })
    expect(parseRange("$F$9:A1")).toEqual({ top: 1, left: 1, bottom: 9, right: 6 })
    expect(parseRange("E24")).toEqual({ top: 24, left: 5, bottom: 24, right: 5 })
    expect(parseRange("5:B")).toBeNull()
    expect(cellAddress(24, 28)).toBe("AB24")
    expect(rangeText({ top: 5, left: 2, bottom: 195, right: 6 })).toBe("B5:F195")
  })
})

describe("quantityItems", () => {
  // Trích từ sheet "KHỐI LƯỢNG TỔNG HỢP" (dòng 5 là tiêu đề cột).
  const text = (row: number, col: number, value: string): SheetCell => ({ row, col, kind: "text", text: value })
  const num = (row: number, col: number, value: number, numFmt = accounting): SheetCell => ({ row, col, kind: "number", number: value, numFmt })
  const cells: SheetCell[] = [
    text(5, 2, "STT"), text(5, 3, "Nội dung công việc"), text(5, 4, "Đơn vị"), text(5, 5, "Khối lượng"), text(5, 6, "Ghi chú"),
    num(7, 2, 1, "General"), text(7, 3, "Vét hữu cơ"), text(7, 4, "m3"), num(7, 5, 10762.765, "General"),
    num(8, 2, 2, "General"), text(8, 3, "Đào đất"), text(8, 4, "m3"), text(8, 5, "?"),
    text(11, 3, "Trừ chiếm chỗ rãnh thoát nước 60x60cm, L"), text(11, 4, "m3"), num(11, 5, -466.69),
    { row: 12, col: 5, kind: "missing" },
    num(13, 5, 0),
    num(14, 5, 46000, "dd/mm/yyyy"),
    num(24, 11, 160.86),
  ]

  it("turns every non-zero number into an item with its row, header and unit", () => {
    const { items, missing, unsupported } = quantityItems(cells, parseRange("B5:F14")!)
    expect(items).toEqual([
      { cell: "E7", name: "Vét hữu cơ (Khối lượng)", value: "10762.765", unit: "m3", quote: "1 | Vét hữu cơ | m3 | 10762.765" },
      { cell: "E11", name: "Trừ chiếm chỗ rãnh thoát nước 60x60cm, L (Khối lượng)", value: "-466.69", unit: "m3",
        quote: "Trừ chiếm chỗ rãnh thoát nước 60x60cm, L | m3 | -466.69" },
    ])
    expect(missing).toEqual(["E12"])
    expect(unsupported).toEqual(["E14"])
  })

  it("quotes the whole row in column order, shortening long rows to name, header and value", () => {
    const long = [text(30, 2, "Khe co"), num(30, 3, 160.86), num(30, 4, 125.5, "0.00"), text(30, 5, "x".repeat(400))]
    const { items } = quantityItems([text(29, 3, "T1"), text(29, 4, "T2"), ...long], parseRange("B29:E30")!)
    expect(items.map(({ cell, quote }) => [cell, quote.length <= 300, quote.endsWith("| T2 | 125.50")])).toEqual([["C30", true, false], ["D30", true, true]])
    const short = quantityItems([text(29, 3, "T1"), ...long.slice(0, 3)], parseRange("B29:D30")!).items
    expect(short[0].quote).toBe("Khe co | 160.86 | 125.50")
  })

  it("only reads cells inside the range", () => {
    expect(quantityItems(cells, parseRange("K24:K24")!).items.map(({ cell, value }) => [cell, value])).toEqual([["K24", "160.86"]])
  })

  it("server check keeps items inside the range with the value quoted", () => {
    const { items } = quantityItems(cells, parseRange("B5:F14")!)
    const input = { fileName: "KL.xlsx", sheet: "KHỐI LƯỢNG TỔNG HỢP", range: "B5:F14", categoryId: "san-nen", items, missingCells: ["E12"], missingCount: 1 }
    expect(checkQuantityRange(input)).toBeNull()
    expect(checkQuantityRange({ ...input, range: "B5:F10" })).toBe("Số liệu nằm ngoài vùng ô đã chọn.")
    expect(checkQuantityRange({ ...input, items: [{ ...items[0], value: "10762.8" }] })).toBe("Giá trị ô không hợp lệ.")
  })
})
