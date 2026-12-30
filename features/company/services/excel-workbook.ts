import type { SheetCell } from "../data/excel-quantities"

export type WorkbookSheet = { name: string; hidden: boolean; cells: SheetCell[]; rowCount: number; columnCount: number }
export type WorkbookData = { fileName: string; sheets: WorkbookSheet[] }

type CellValue = unknown

/** Chuyển giá trị ô của exceljs thành ô số/chữ/thiếu giá trị. Công thức lấy kết quả Excel đã lưu, không tính lại. */
function readValue(value: CellValue): Omit<SheetCell, "row" | "col" | "numFmt"> | null {
  if (value === null || value === undefined || value === "") return null
  if (typeof value === "number") return { kind: "number", number: value }
  if (typeof value === "string") return { kind: "text", text: value }
  if (typeof value === "boolean") return { kind: "text", text: value ? "TRUE" : "FALSE" }
  if (value instanceof Date) return { kind: "text", text: value.toISOString().slice(0, 10) }
  if (typeof value === "object") {
    const record = value as Record<string, unknown>
    if ("formula" in record || "sharedFormula" in record) {
      const result = record.result
      if (result === undefined || result === null || (typeof result === "object" && !(result instanceof Date))) return { kind: "missing" }
      return readValue(result)
    }
    if ("error" in record) return { kind: "missing" }
    if (Array.isArray(record.richText)) return { kind: "text", text: record.richText.map((part: { text?: string }) => part.text ?? "").join("") }
    if (typeof record.text === "string") return { kind: "text", text: record.text }
  }
  return null
}

/** Đọc file .xlsx trên trình duyệt (file không gửi lên máy chủ). Ô thuộc vùng gộp chỉ lấy ô đầu. */
export async function readWorkbook(file: File): Promise<WorkbookData> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error("Chỉ đọc được file Excel .xlsx. File .xls cũ hãy mở bằng Excel và lưu lại dạng .xlsx.")
  const { default: ExcelJS } = await import("exceljs")
  const workbook = new ExcelJS.Workbook()
  try {
    await workbook.xlsx.load(await file.arrayBuffer())
  } catch {
    throw new Error("Không đọc được file Excel. Hãy kiểm tra file có mở được bằng Excel không.")
  }
  const sheets: WorkbookSheet[] = []
  workbook.eachSheet((worksheet) => {
    const cells: SheetCell[] = []
    let rowCount = 0
    let columnCount = 0
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
        if (cell.isMerged && cell.master.address !== cell.address) return
        const read = readValue(cell.value)
        if (!read) return
        cells.push({ row: rowNumber, col: colNumber, ...read, ...(cell.numFmt && { numFmt: cell.numFmt }) })
        rowCount = Math.max(rowCount, rowNumber)
        columnCount = Math.max(columnCount, colNumber)
      })
    })
    sheets.push({ name: worksheet.name, hidden: worksheet.state !== "visible", cells, rowCount, columnCount })
  })
  return { fileName: file.name, sheets }
}
