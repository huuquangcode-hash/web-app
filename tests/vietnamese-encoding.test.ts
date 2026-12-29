import { describe, expect, it } from "vitest"

import { convertWith, detectVietnameseEncoding, tcvn3Map, toUnicode } from "@/features/company/data/vietnamese-encoding"

// Chuỗi mẫu quen thuộc của từng bảng mã (quốc hiệu, tiêu ngữ), độc lập với bảng chuyển đổi trong mã nguồn.
const tcvn3 = "Céng hßa x· héi chñ nghÜa ViÖt Nam §éc lËp - Tù do - H¹nh phóc"
const tcvn3Upper = "CéNG HOµ X· HéI CHñ NGHÜA VIÖT NAM"
const vni = "Coäng hoøa xaõ hoäi chuû nghóa Vieät Nam Ñoäc laäp - Töï do - Haïnh phuùc"
const unicode = "Cộng hòa xã hội chủ nghĩa Việt Nam Độc lập - Tự do - Hạnh phúc"

describe("vietnamese-encoding", () => {
  it("maps 74 TCVN3 code points", () => {
    expect(tcvn3Map.size).toBe(74)
    expect(new Set(tcvn3Map.values()).size).toBe(74)
  })

  it("converts TCVN3 text, including upper-case fonts", () => {
    expect(convertWith(tcvn3, "tcvn3")).toBe(unicode)
    expect(convertWith(tcvn3Upper, "tcvn3")).toBe("CỘNG HOÀ XÃ HỘI CHỦ NGHĨA VIỆT NAM")
  })

  it("converts VNI-Windows text", () => {
    expect(convertWith(vni, "vni")).toBe(unicode)
    expect(convertWith("ngöôøi ñöôøng oáng caáp nöôùc", "vni")).toBe("người đường ống cấp nước")
  })

  it("restores TCVN3 'ư' that pdf.js reads as a hyphen, keeping real hyphens", () => {
    expect(convertWith("C«ng ty t- vÊn", "tcvn3")).toBe("Công ty tư vấn")
    expect(convertWith("®-êng èng n-íc -u tiªn", "tcvn3")).toBe("đường ống nước ưu tiên")
    expect(convertWith("MÆt c¾t A-A, cèng D-600, Tù do - H¹nh phóc", "tcvn3")).toBe("Mặt cắt A-A, cống D-600, Tự do - Hạnh phúc")
    expect(convertWith("mÆt c¾t b-b", "tcvn3")).toBe("mặt cắt b-b")
  })

  it("upper-cases words typed with TCVN3 upper-case fonts and drops stray soft hyphens in Unicode", () => {
    expect(convertWith("ThuyÕt minh B¶N VÏ THI C¤NG", "tcvn3")).toBe("Thuyết minh BẢN Vẽ THI CÔNG")
    expect(toUnicode("Nhu cầu dùng n\u00adước")).toEqual({ text: "Nhu cầu dùng nước", encoding: "unicode" })
  })

  it("detects each encoding", () => {
    expect(detectVietnameseEncoding(tcvn3)).toBe("tcvn3")
    expect(detectVietnameseEncoding(tcvn3Upper)).toBe("tcvn3")
    expect(detectVietnameseEncoding(vni)).toBe("vni")
    expect(detectVietnameseEncoding(unicode)).toBe("unicode")
    expect(detectVietnameseEncoding("D=600 L=125.50m")).toBe("ascii")
  })

  it("keeps Unicode text with drawing symbols unchanged", () => {
    expect(toUnicode("Cống tròn Ø600, góc 45°, diện tích 1.250 m²")).toEqual({
      text: "Cống tròn Ø600, góc 45°, diện tích 1.250 m²", encoding: "unicode",
    })
  })

  it("normalizes decomposed Unicode to NFC", () => {
    const decomposed = "Thoát nước mưa".normalize("NFD")
    expect(toUnicode(decomposed).text).toBe("Thoát nước mưa")
  })
})
