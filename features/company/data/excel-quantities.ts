import { quotedAsNumber } from "./drawing-facts"
import { quantityLimits, type QuantityItem, type QuantityRangeInput } from "./report-schema"
import { formatVietnameseNumber } from "./section-review"

/**
 * Nguồn SL: khối lượng lấy từ file Excel. File đọc trên trình duyệt (không tải lên máy chủ); người dùng chọn sheet,
 * vùng ô và hạng mục; chỉ giá trị trong vùng được lưu. Giá trị ô lấy đúng như Excel hiển thị theo định dạng số
 * của chính ô đó (app không làm tròn thêm); ô công thức không có giá trị lưu sẵn được liệt kê, không dùng.
 */

/** Một ô đã đọc từ file Excel (đánh số dòng/cột từ 1). */
export type SheetCell = {
  row: number
  col: number
  /** number: có giá trị số (kể cả kết quả công thức đã lưu); missing: công thức không có giá trị lưu sẵn hoặc lỗi. */
  kind: "number" | "text" | "missing"
  number?: number
  text?: string
  numFmt?: string
}

export function columnName(col: number) {
  let name = ""
  for (let rest = col; rest > 0; rest = Math.floor((rest - 1) / 26)) name = String.fromCharCode(65 + ((rest - 1) % 26)) + name
  return name
}

export const cellAddress = (row: number, col: number) => `${columnName(col)}${row}`

function columnNumber(name: string) {
  let col = 0
  for (const char of name) col = col * 26 + (char.charCodeAt(0) - 64)
  return col
}

export type CellRange = { top: number; left: number; bottom: number; right: number }

const rangePattern = /^\s*\$?([A-Za-z]{1,3})\$?(\d{1,7})\s*(?::\s*\$?([A-Za-z]{1,3})\$?(\d{1,7}))?\s*$/

/** Đọc vùng ô dạng "B5:F195" (hoặc một ô "E24"); trả về null khi không hợp lệ. */
export function parseRange(text: string): CellRange | null {
  const match = rangePattern.exec(text)
  if (!match) return null
  const [, c1, r1, c2 = c1, r2 = r1] = match
  const cols = [columnNumber(c1.toUpperCase()), columnNumber(c2.toUpperCase())]
  const rows = [Number(r1), Number(r2)]
  if (rows.some((row) => row < 1) || cols.some((col) => col < 1 || col > 16_384)) return null
  return { top: Math.min(...rows), bottom: Math.max(...rows), left: Math.min(...cols), right: Math.max(...cols) }
}

export const rangeText = ({ top, left, bottom, right }: CellRange) => `${cellAddress(top, left)}:${cellAddress(bottom, right)}`
export const rangeSize = ({ top, left, bottom, right }: CellRange) => (bottom - top + 1) * (right - left + 1)

/** Tách các phần của định dạng số theo dấu ";" (bỏ qua ";" trong chuỗi ngoặc kép). */
function formatSections(format: string) {
  const sections: string[] = []
  let current = ""
  let quoted = false
  for (let index = 0; index < format.length; index++) {
    const char = format[index]
    if (char === "\\" && index + 1 < format.length) {
      current += char + format[++index]
      continue
    }
    if (char === "\"") quoted = !quoted
    if (char === ";" && !quoted) {
      sections.push(current)
      current = ""
    } else current += char
  }
  sections.push(current)
  return sections
}

/** Bỏ phần chữ hiển thị, ký tự canh lề và màu/điều kiện của một phần định dạng, chỉ giữ mã định dạng số. */
const formatCode = (section: string) => section
  .replace(/"[^"]*"/g, "").replace(/\\./g, "").replace(/[_*]./g, "").replace(/\[[^\]]*\]/g, "")

/** Chuỗi thập phân đầy đủ (không dạng mũ) của số với 15 chữ số có nghĩa — độ chính xác Excel hiển thị. */
function plainDigits(value: number) {
  const [mantissa, exponentText] = Math.abs(value).toPrecision(15).split("e")
  const exponent = Number(exponentText ?? 0)
  const [intPart, fracPart = ""] = mantissa.split(".")
  const digits = intPart + fracPart
  const point = intPart.length + exponent
  if (point <= 0) return `0.${"0".repeat(-point)}${digits}`
  if (point >= digits.length) return digits + "0".repeat(point - digits.length)
  return `${digits.slice(0, point)}.${digits.slice(point)}`
}

/** Làm tròn chuỗi thập phân không âm tới `places` chữ số (nửa lên, như Excel), thao tác trên chữ số. */
function roundDigits(text: string, places: number) {
  const [intPart, fracPart = ""] = text.split(".")
  if (fracPart.length <= places) return places ? `${intPart}.${fracPart.padEnd(places, "0")}` : intPart
  const kept = (intPart + fracPart.slice(0, places)).split("").map(Number)
  if (Number(fracPart[places]) >= 5) {
    let index = kept.length - 1
    while (index >= 0 && kept[index] === 9) kept[index--] = 0
    if (index < 0) kept.unshift(1)
    else kept[index]++
  }
  const joined = kept.join("")
  const split = joined.length - places
  const whole = joined.slice(0, split).replace(/^0+(?=\d)/, "") || "0"
  return places ? `${whole}.${joined.slice(split)}` : whole
}

const trimZeros = (text: string, keep: number) => {
  if (!text.includes(".")) return text
  const [intPart, fracPart] = text.split(".")
  let frac = fracPart
  while (frac.length > keep && frac.endsWith("0")) frac = frac.slice(0, -1)
  return frac ? `${intPart}.${frac}` : intPart
}

/** Định dạng General: tối đa 11 ký tự như Excel (cột đủ rộng), bỏ số 0 cuối. */
function generalText(value: number) {
  const digits = plainDigits(value)
  const sign = value < 0 ? "-" : ""
  const intLength = digits.split(".")[0].length
  const room = 11 - sign.length - intLength - 1
  const rounded = digits.includes(".") ? roundDigits(digits, Math.max(0, room)) : digits
  return sign + trimZeros(rounded, 0)
}

/**
 * Giá trị số như Excel hiển thị theo định dạng `numFmt`, viết chuẩn hóa: dấu "." thập phân, không ngăn cách hàng
 * nghìn, giữ số chữ số thập phân của định dạng ("#,##0.00" với 1176.5 → "1176.50"; "0%" với 0.02 → "2%").
 * Trả về null với định dạng ngày/giờ hoặc phần định dạng chỉ là chữ (không phải khối lượng).
 */
export function displayNumber(value: number, numFmt = "General"): string | null {
  if (!Number.isFinite(value)) return null
  const sections = formatSections(numFmt || "General")
  const negativeSection = value < 0 && sections.length > 1
  const section = value === 0 && sections.length > 2 ? sections[2] : negativeSection ? sections[1] : sections[0]
  const code = formatCode(section).trim()
  if (!code || /^general$/i.test(code) || /e[+-]/i.test(code)) return generalText(value)
  if (!/[0#?]/.test(code)) return /@/.test(code) ? generalText(value) : null
  if (/[dmyhs]/i.test(code.replace(/[0#?.,%\s]/g, ""))) return null
  const percents = (code.match(/%/g) ?? []).length
  const point = code.indexOf(".")
  const decimals = point >= 0 ? (code.slice(point + 1).match(/^[0#?]+/)?.[0] ?? "") : ""
  const minPlaces = (decimals.match(/0/g) ?? []).length
  const scaled = percents ? Math.abs(value) * 100 ** percents : Math.abs(value)
  const text = trimZeros(roundDigits(plainDigits(scaled), decimals.length), minPlaces)
  // Phần định dạng số âm riêng tự thể hiện dấu (vd. "(1.00)"); viết chuẩn hóa thì luôn dùng "-".
  const sign = value < 0 && !/^0(\.0+)?$/.test(text) ? "-" : ""
  return `${sign}${text}${"%".repeat(percents)}`
}

/** Giá trị chuẩn hóa ("1176.50", "-466.69", "2%") viết theo kiểu Việt Nam để hiển thị: "1.176,50". */
export function vietnameseValue(value: string) {
  const match = /^(-?)(\d+)(?:\.(\d+))?(%*)$/.exec(value)
  if (!match) return value
  const [, sign, int, frac = "", percent] = match
  return `${sign}${formatVietnameseNumber({ int, frac })}${percent}`
}

const fold = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d")
  .toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()

/** Cột đơn vị và cột số thứ tự nhận theo tiêu đề cột ở dòng đầu của vùng. */
const unitHeaders = new Set(["don vi", "don vi tinh", "dvt", "dv"])
const orderHeaders = new Set(["stt", "tt", "so tt", "so thu tu"])

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

/**
 * Số liệu khối lượng trong vùng ô: mỗi ô số khác 0 là một số liệu; tên lấy từ chữ cùng dòng bên trái và tiêu đề cột
 * (dòng đầu của vùng); đơn vị lấy ở cột có tiêu đề "Đơn vị"/"ĐVT"; bỏ cột "STT". Ô công thức không có giá trị
 * lưu sẵn liệt kê ở `missing`, ô số có định dạng ngày/giờ ở `unsupported`. Ô thuộc vùng gộp (trừ ô đầu) đã được bỏ khi đọc file.
 */
export function quantityItems(cells: readonly SheetCell[], range: CellRange) {
  const inside = cells.filter(({ row, col }) => row >= range.top && row <= range.bottom && col >= range.left && col <= range.right)
  const display = new Map<string, string>()
  for (const cell of inside) {
    const text = cell.kind === "number" ? displayNumber(cell.number!, cell.numFmt) : cell.kind === "text" ? cell.text?.replace(/\s+/g, " ").trim() : ""
    if (text) display.set(`${cell.row}:${cell.col}`, text)
  }
  // Dòng đầu của vùng là dòng tiêu đề cột khi vùng có từ 2 dòng.
  const headerRow = range.bottom > range.top ? range.top : 0
  const headers = new Map<number, string>()
  for (const cell of inside) if (cell.row === headerRow && cell.kind === "text" && cell.text?.trim()) headers.set(cell.col, cell.text.trim())
  const unitCols = [...headers].filter(([, text]) => unitHeaders.has(fold(text))).map(([col]) => col)
  const orderCols = new Set([...headers].filter(([, text]) => orderHeaders.has(fold(text))).map(([col]) => col))

  const rows = new Map<number, SheetCell[]>()
  for (const cell of inside) rows.set(cell.row, [...(rows.get(cell.row) ?? []), cell])
  const items: QuantityItem[] = []
  const missing: string[] = []
  /** Ô số có định dạng không phải số lượng (ngày/giờ, chỉ chữ): không dùng, báo cho người dùng. */
  const unsupported: string[] = []
  let skipped = 0
  for (const [row, rowCells] of [...rows].sort(([a], [b]) => a - b)) {
    rowCells.sort((a, b) => a.col - b.col)
    const rowText = (cell: SheetCell) => display.get(`${row}:${cell.col}`) ?? ""
    const unit = unitCols.map((col) => display.get(`${row}:${col}`) ?? "").find(Boolean) ?? ""
    for (const cell of rowCells) {
      if (cell.kind === "missing") {
        missing.push(cellAddress(row, cell.col))
        continue
      }
      if (cell.kind !== "number" || orderCols.has(cell.col) || row === headerRow) continue
      const value = display.get(`${row}:${cell.col}`)
      if (!value) {
        unsupported.push(cellAddress(row, cell.col))
        continue
      }
      if (/^-?0(\.0+)?%*$/.test(value)) continue
      const label = rowCells.filter((other) => other.col < cell.col && other.kind === "text" && !unitCols.includes(other.col))
        .map(rowText).filter(Boolean).join(" ")
      const header = headers.get(cell.col)
      const name = clip([label, header && header !== label ? `(${header})` : ""].filter(Boolean).join(" ") || cellAddress(row, cell.col), 200)
      // Câu trích: cả dòng trong vùng theo thứ tự cột; dòng quá dài thì rút gọn còn tên, tiêu đề cột và giá trị.
      const whole = rowCells.map(rowText).filter(Boolean).join(" | ")
      const quote = whole.length <= 300 ? whole
        : [clip(label, 300 - value.length - (header?.length ?? 0) - 10), header, value].filter(Boolean).join(" | ")
      if (items.length >= quantityLimits.items) {
        skipped++
        continue
      }
      items.push({ cell: cellAddress(row, cell.col), name, value, unit: clip(unit, 20), quote })
    }
  }
  return { items, missing, unsupported, skipped }
}

/** Lỗi đầu tiên của vùng ô gửi lên, hoặc null khi hợp lệ. */
export function checkQuantityRange(input: QuantityRangeInput): string | null {
  const range = parseRange(input.range)
  if (!range) return "Vùng ô không hợp lệ."
  if (rangeSize(range) > quantityLimits.rangeCells) return `Vùng ô tối đa ${quantityLimits.rangeCells.toLocaleString("vi-VN")} ô.`
  const within = (address: string) => {
    const cell = parseRange(address)
    return cell && cell.top >= range.top && cell.top <= range.bottom && cell.left >= range.left && cell.left <= range.right
  }
  if (input.items.some(({ cell }) => !within(cell)) || input.missingCells.some((cell) => !within(cell))) return "Số liệu nằm ngoài vùng ô đã chọn."
  if (input.items.some(({ value, quote }) => !/^-?\d+(\.\d+)?%*$/.test(value) || !quotedAsNumber(quote, value))) {
    return "Giá trị ô không hợp lệ."
  }
  return null
}
