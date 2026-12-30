/**
 * Converts legacy Vietnamese 8-bit encodings (TCVN3/ABC and VNI-Windows) to Unicode NFC.
 *
 * Legacy fonts (.VnTime, VNI-Times...) store Vietnamese letters as Latin-1 code points, so a PDF or
 * Word file using them yields text such as "Hå s¬" (TCVN3) or "Hoà sô" (VNI) for "Hồ sơ".
 * The encoding is detected per text sample (callers group samples per font) by converting with every
 * candidate and keeping the one that leaves the fewest characters that cannot occur in Vietnamese.
 */

export type VietnameseEncoding = "unicode" | "tcvn3" | "vni" | "ascii"

export const vietnameseEncodingLabels: Record<VietnameseEncoding, string> = {
  unicode: "Unicode",
  tcvn3: "TCVN3 (ABC)",
  vni: "VNI-Windows",
  ascii: "Không dấu",
}

// TCVN3 (TCVN 5712:1993, bộ ABC): mã Latin-1 → chữ Việt. Font chữ hoa (.VnTimeH) dùng cùng mã với chữ thường.
const tcvn3Codes = [
  0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xab, 0xac, 0xad, 0xae,
  0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xbb, 0xbc, 0xbd, 0xbe, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xcb,
  0xcc, 0xce, 0xcf, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6,
  0xd7, 0xd8, 0xdc, 0xdd, 0xde,
  0xdf, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xeb, 0xec, 0xed, 0xee,
  0xef, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9,
  0xfa, 0xfb, 0xfc, 0xfd, 0xfe,
]
const tcvn3Letters = Array.from(
  "ĂÂÊÔƠƯĐăâêôơưđ" +
  "àảãáạằẳẵắặầẩẫấậ" +
  "èẻẽéẹềểễếệ" +
  "ìỉĩíị" +
  "òỏõóọồổỗốộờởỡớợ" +
  "ùủũúụừửữứự" +
  "ỳỷỹýỵ",
)

export const tcvn3Map: ReadonlyMap<string, string> = new Map(
  tcvn3Codes.map((code, index) => [String.fromCharCode(code), tcvn3Letters[index]]),
)

// VNI-Windows: nguyên âm ASCII + ký tự dấu đứng sau; một số chữ dùng 1 ký tự riêng.
const vniToneMarks = ["ù", "ø", "û", "õ", "ï"] // sắc, huyền, hỏi, ngã, nặng
const vniHatMarks = ["â", "á", "à", "å", "ã", "ä"] // mũ: gốc, sắc, huyền, hỏi, ngã, nặng
const vniBreveMarks = ["ê", "é", "è", "ú", "ü", "ë"] // trăng: gốc, sắc, huyền, hỏi, ngã, nặng

const vniPairs: [string, string[], string][] = [
  ["a", vniToneMarks, "áàảãạ"],
  ["a", vniHatMarks, "âấầẩẫậ"],
  ["a", vniBreveMarks, "ăắằẳẵặ"],
  ["e", vniToneMarks, "éèẻẽẹ"],
  ["e", vniHatMarks, "êếềểễệ"],
  ["o", vniToneMarks, "óòỏõọ"],
  ["o", vniHatMarks, "ôốồổỗộ"],
  ["ô", vniToneMarks, "ớờởỡợ"],
  ["u", vniToneMarks, "úùủũụ"],
  ["ö", vniToneMarks, "ứừửữự"],
  ["y", vniToneMarks, "ýỳỷỹỵ"],
]
const vniSingles: [string, string][] = [
  ["ñ", "đ"], ["ô", "ơ"], ["ö", "ư"], ["í", "í"], ["ì", "ì"], ["æ", "ỉ"], ["ó", "ĩ"], ["ò", "ị"], ["î", "ỵ"],
]

function buildVniMaps() {
  const pairs = new Map<string, string>()
  const singles = new Map<string, string>()
  for (const [base, marks, letters] of vniPairs) {
    const targets = Array.from(letters)
    marks.forEach((mark, index) => {
      pairs.set(base + mark, targets[index])
      pairs.set(base.toUpperCase() + mark.toUpperCase(), targets[index].toUpperCase())
    })
  }
  for (const [code, letter] of vniSingles) {
    singles.set(code, letter)
    singles.set(code.toUpperCase(), letter.toUpperCase())
  }
  return { pairs, singles }
}

export const vniMaps = buildVniMaps()

/** Latin-1 letters that genuine Unicode Vietnamese text uses. */
const unicodeVietnameseLatin1 = new Set(Array.from("ÀÁÂÃÈÉÊÌÍÒÓÔÕÙÚÝàáâãèéêìíòóôõùúý"))
/** Technical symbols common on drawings (độ, ±, m², m³, ×, đường kính Ø). */
const technicalLatin1 = new Set(Array.from("°±²³×Øø"))

/**
 * pdf.js đọc mã 0xAD (chữ "ư" của TCVN3) trong font khai báo WinAnsiEncoding thành dấu "-".
 * Dấu "-" dính liền chữ được khôi phục thành "ư"; giữ nguyên "D-600", "A-A" và " - " có khoảng trắng.
 */
const tcvn3Hyphen = /(?<=[\p{L}\u00a1-\u00ff])-(?![\d\p{Lu}])|(?<=^|\s)-(?=[\p{Ll}\u00a1-\u00ff])/gu

function convertTcvn3Word(word: string) {
  let result = ""
  for (const char of word) result += tcvn3Map.get(char) ?? char
  // Từ có từ 2 chữ ASCII trở lên và đều viết hoa được gõ bằng font chữ hoa (.VnTimeH...): "B¶N" → "BẢN".
  const ascii = word.replace(/[^A-Za-z]/g, "")
  return ascii.length >= 2 && ascii === ascii.toUpperCase() ? result.toLocaleUpperCase("vi") : result
}

/** Ký hiệu mặt cắt "a-a", "B-B": cùng một chữ cái đứng riêng hai bên dấu gạch. */
function isSectionMark(text: string, offset: number) {
  const before = text[offset - 1] ?? ""
  const after = text[offset + 1] ?? ""
  const isLetter = (char: string) => /\p{L}/u.test(char)
  return before !== "" && before.toLowerCase() === after.toLowerCase() &&
    !isLetter(text[offset - 2] ?? "") && !isLetter(text[offset + 2] ?? "")
}

function convertTcvn3(text: string) {
  const restored = text.replace(tcvn3Hyphen, (match, offset: number) => isSectionMark(text, offset) ? match : "\u00ad")
  const result = restored.split(/(\s+)/).map(convertTcvn3Word).join("")
  // A run with only upper-case ASCII letters came from an upper-case font (.VnTimeH, .VnArialH...).
  return /[A-Z]/.test(result) && !/[a-z]/.test(result) ? result.toLocaleUpperCase("vi") : result
}

function convertVni(text: string) {
  let result = ""
  for (let index = 0; index < text.length; index++) {
    const pair = vniMaps.pairs.get(text.slice(index, index + 2))
    if (pair) {
      result += pair
      index++
      continue
    }
    result += vniMaps.singles.get(text[index]) ?? text[index]
  }
  return result
}

/** Characters in U+0080–U+00FF that cannot appear in correctly encoded Vietnamese. */
function foreignCount(text: string) {
  let count = 0
  for (const char of text) {
    const code = char.charCodeAt(0)
    if (code >= 0x80 && code <= 0xff && !unicodeVietnameseLatin1.has(char) && !technicalLatin1.has(char)) count++
  }
  return count
}

/** Vần (cụm nguyên âm, đã bỏ dấu thanh) hợp lệ trong tiếng Việt. */
const validNuclei = new Set([
  "a", "ă", "â", "e", "ê", "i", "o", "ô", "ơ", "u", "ư", "y",
  "ai", "ao", "au", "ay", "âu", "ây", "eo", "êu", "ia", "iê", "iu", "oa", "oă", "oe", "oi", "ôi", "ơi",
  "ua", "uâ", "uê", "ui", "uô", "uơ", "uy", "ưa", "ưi", "ươ", "ưu", "yê",
  "iêu", "oai", "oao", "oay", "oeo", "uây", "uôi", "uya", "uyê", "uyu", "ươi", "ươu", "yêu",
])
const toneMarks = /[\u0300\u0301\u0303\u0309\u0323]/g

/**
 * Số từ có chữ Việt sai cấu trúc âm tiết (hơn một dấu thanh hoặc cụm nguyên âm không tồn tại).
 * Đọc nhầm bảng mã sinh ra các cụm như "oưa", "aừ", "ieọ" nên bị phát hiện ở đây.
 */
function invalidWordCount(text: string) {
  let count = 0
  for (const word of text.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (/^[a-z]+$/.test(word)) continue
    const decomposed = word.normalize("NFD")
    const base = decomposed.replace(toneMarks, "").normalize("NFC")
    if ((decomposed.match(toneMarks) ?? []).length > 1 || /[^a-zđăâêôơư]/.test(base)) {
      count++
      continue
    }
    // "qu" và "gi" (trước nguyên âm) là phụ âm đầu, không thuộc vần.
    const rhyme = /^(qu|gi)(?=[aăâeêioôơuưy])/.test(base) ? base.slice(2) : base
    const nuclei = rhyme.match(/[aăâeêioôơuưy]+/g) ?? []
    if (nuclei.length !== 1 || !validNuclei.has(nuclei[0])) count++
  }
  return count
}

export function convertWith(text: string, encoding: VietnameseEncoding) {
  // Ngoài TCVN3, 0xAD là dấu gạch mềm vô hình (hay sót lại khi sửa văn bản cũ): "n\u00adước" → "nước".
  const converted = encoding === "tcvn3" ? convertTcvn3(text) : (encoding === "vni" ? convertVni(text) : text).replaceAll("\u00ad", "")
  return converted.normalize("NFC")
}

const encodingPreference: VietnameseEncoding[] = ["unicode", "tcvn3", "vni"]

/** Chọn bảng mã mà kết quả chuyển đổi ít ký tự lạ và ít từ sai cấu trúc âm tiết nhất (hòa thì ưu tiên Unicode). */
export function detectVietnameseEncoding(sample: string): VietnameseEncoding {
  const text = sample.normalize("NFC")
  if (!/[\u0080-\uffff]/.test(text)) return "ascii"
  // Unicode-only Vietnamese letters (ă, đ, ơ, ư, ạ...) never occur in raw TCVN3/VNI text.
  if (/[ĂăĐđĨĩŨũƠơƯưẠ-ỹ]/u.test(text) && foreignCount(text) === 0) return "unicode"
  const scored = encodingPreference.map((encoding) => {
    const converted = convertWith(text, encoding)
    return { encoding, score: foreignCount(converted) + invalidWordCount(converted) }
  })
  scored.sort((a, b) => a.score - b.score || encodingPreference.indexOf(a.encoding) - encodingPreference.indexOf(b.encoding))
  return scored[0].encoding
}

/** Detects the encoding of a text and converts it to Unicode NFC. */
export function toUnicode(text: string, encoding: VietnameseEncoding = detectVietnameseEncoding(text)) {
  return { text: convertWith(text, encoding), encoding }
}
