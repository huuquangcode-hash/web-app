import { describe, expect, it } from "vitest"

import { outlineFromBlocks, type DocBlock } from "@/features/company/data/outline-import"
import { defaultResidentialCategories, reportSectionInput } from "@/features/company/data/report-schema"

function ids() {
  let next = 0
  return () => `s-${++next}`
}

const paragraphs = (...texts: string[]): DocBlock[] => texts.map((text) => ({ headingLevel: null, text }))
const shape = (outline: ReturnType<typeof outlineFromBlocks>["outline"]) =>
  outline.map(({ level, number, title, sources, categoryId }) => [level, number, title, sources.join(","), categoryId])

describe("outline-import", () => {
  it("uses Heading styles when the document has enough of them", () => {
    const { outline, usedHeadingStyles } = outlineFromBlocks([
      { headingLevel: 1, text: "CHƯƠNG 1. GIỚI THIỆU CHUNG" },
      { headingLevel: null, text: "1.1 Đoạn văn thường không phải tiêu đề" },
      { headingLevel: 2, text: "1.2. Giải pháp thiết kế san nền" },
      { headingLevel: 3, text: "Thoát nước mưa" },
    ], defaultResidentialCategories, ids())
    expect(usedHeadingStyles).toBe(true)
    expect(shape(outline)).toEqual([
      [1, "", "CHƯƠNG 1. GIỚI THIỆU CHUNG", "", ""],
      [2, "1.2", "Giải pháp thiết kế san nền", "KT", "san-nen"],
      [3, "", "Thoát nước mưa", "KT", "thoat-nuoc-mua"],
    ])
    outline.forEach((section) => expect(reportSectionInput.safeParse(section).success).toBe(true))
  })

  it("ignores a lone heading style and reads numbering (structure of the sample KDC report)", () => {
    const { outline, usedHeadingStyles, encodings } = outlineFromBlocks([
      { headingLevel: 6, text: "ThuyÕt minh B¶N VÏ THI C¤NG" },
      ...paragraphs(
        "I. KHÁI QUÁT CHUNG:",
        "II. NHỮNG CĂN CỨ PHÁP LÝ:",
        "Căn cứ Luật Xây dựng ngày 18/6/2014;",
        "III. TỔNG QUAN VÙNG DỰ ÁN:",
        "1. Vị trí địa lý:",
        "- Phía Đông giáp xã Nghi Lộc.",
        "V. gi¶i ph¸p thiÕt kÕ:",
        "5.1 San nền: Thiết kế san nền tham khảo TCVN 9362-2012 và TCVN 4447-2012 về công tác đất; cụ thể:",
        "5.2 Đường giao thông:",
        "5.2.2 Kết quả thiết kế cơ bản:",
        "a) Bình diện, trắc dọc, trắc ngang:",
        "5.6 Hệ thống cấp điện:",
        "5.6.1 Phạm vi cấp điện:",
        "1. Phạm vi cấp điện",
        "III. 2.2. Các giải pháp kỹ thuật chính đường dây trung thế 35kV",
        "5.7 Hệ thống điện chiếu sáng:",
        "VI. CHỈ DẪN KỸ THUẬT",
        "1.4 Lu lèn đất đắp",
        "VII. PHÒNG CHỐNG CHÁY NỔ",
        "Nội dung đoạn văn bình thường của thuyết minh, có dấu chấm cuối câu.",
      ),
    ], defaultResidentialCategories, ids())
    expect(usedHeadingStyles).toBe(false)
    expect(encodings.sort()).toEqual(["tcvn3", "unicode"])
    expect(shape(outline)).toEqual([
      [1, "I.", "KHÁI QUÁT CHUNG", "", ""],
      [1, "II.", "NHỮNG CĂN CỨ PHÁP LÝ", "PL", ""],
      [1, "III.", "TỔNG QUAN VÙNG DỰ ÁN", "DD", ""],
      [2, "1", "Vị trí địa lý", "DD", ""],
      [1, "V.", "giải pháp thiết kế", "", ""],
      [2, "5.1", "San nền", "KT", "san-nen"],
      [2, "5.2", "Đường giao thông", "KT", "giao-thong"],
      [3, "5.2.2", "Kết quả thiết kế cơ bản", "KT", "giao-thong"],
      [4, "a)", "Bình diện, trắc dọc, trắc ngang", "KT", "giao-thong"],
      [2, "5.6", "Hệ thống cấp điện", "KT", "cap-dien"],
      [3, "5.6.1", "Phạm vi cấp điện", "KT", "cap-dien"],
      [4, "1", "Phạm vi cấp điện", "KT", "cap-dien"],
      [4, "III.", "2.2. Các giải pháp kỹ thuật chính đường dây trung thế 35kV", "KT", "cap-dien"],
      [2, "5.7", "Hệ thống điện chiếu sáng", "KT", "chieu-sang"],
      [1, "VI.", "CHỈ DẪN KỸ THUẬT", "CH", ""],
      [3, "1.4", "Lu lèn đất đắp", "CH", ""],
      [1, "VII.", "PHÒNG CHỐNG CHÁY NỔ", "CH", ""],
    ])
  })

  it("keeps the paragraphs under each heading, including text after the title on the same line", () => {
    const { outline } = outlineFromBlocks([
      { headingLevel: null, text: "THUYẾT MINH THIẾT KẾ" }, // trang bìa, trước mục đầu tiên
      { headingLevel: null, text: "V. GIẢI PHÁP THIẾT KẾ:" },
      { headingLevel: null, text: "5.1 San nền: Thiết kế san nền tham khảo TCVN 9362-2012; cụ thể:" },
      { headingLevel: null, text: "- Thiết kế san nền trong phạm vi diện tích: 23.348,57m2." },
      { headingLevel: null, text: "5.2 Đường giao thông:" },
      { headingLevel: null, text: "- Mặt cắt ngang các tuyến: có Bnền=9,5m, Bmặt=5,5m, Bvh=2x2,0m." },
    ], defaultResidentialCategories, ids())
    expect(outline.map(({ number, body }) => [number, body])).toEqual([
      ["V.", ""],
      ["5.1", "Thiết kế san nền tham khảo TCVN 9362-2012; cụ thể:\n- Thiết kế san nền trong phạm vi diện tích: 23.348,57m2."],
      ["5.2", "- Mặt cắt ngang các tuyến: có Bnền=9,5m, Bmặt=5,5m, Bvh=2x2,0m."],
    ])
  })
})
