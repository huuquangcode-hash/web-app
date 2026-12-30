"use client"

import { EyeIcon, FileSpreadsheetIcon, SaveIcon, Trash2Icon, XIcon } from "lucide-react"
import { useMemo, useRef, useState } from "react"
import { toast } from "sonner"

import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatVietnamDateTime } from "@/lib/date-format"
import { cn } from "@/lib/utils"

import {
  cellAddress, columnName, displayNumber, parseRange, quantityItems, rangeSize, rangeText, vietnameseValue, type CellRange, type SheetCell,
} from "../data/excel-quantities"
import { quantityLimits, type QuantityItem, type QuantityRange, type ReportDetail } from "../data/report-schema"
import { readWorkbook, type WorkbookData } from "../services/excel-workbook"
import { loadQuantityRange } from "../services/report-client"
import type { RunReportCommand } from "./report-workspace"

/** Lưới xem trước: giới hạn để trang không nặng; vùng ô vẫn nhập được ngoài phần xem trước. */
const previewRows = 400
const previewCols = 30
const listedItems = 300

const cellKey = (row: number, col: number) => `${row}:${col}`

function cellText(cell: SheetCell | undefined) {
  if (!cell) return ""
  if (cell.kind === "missing") return "⚠ thiếu giá trị"
  if (cell.kind === "text") return cell.text ?? ""
  const shown = displayNumber(cell.number!, cell.numFmt)
  return shown === null ? String(cell.number) : vietnameseValue(shown)
}

function ItemsTable({ items }: { items: readonly QuantityItem[] }) {
  return (
    <Table scrollRegion="Số liệu khối lượng">
      <TableHeader>
        <TableRow>
          <TableHead className="w-20">Ô</TableHead>
          <TableHead>Tên (chữ cùng dòng và tiêu đề cột)</TableHead>
          <TableHead className="w-32 text-right">Giá trị</TableHead>
          <TableHead className="w-20">Đơn vị</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.slice(0, listedItems).map((item) => (
          <TableRow key={item.cell}>
            <TableCell className="font-mono text-xs">{item.cell}</TableCell>
            <TableCell className="whitespace-normal text-xs" title={item.quote}>{item.name}</TableCell>
            <TableCell className="text-right text-xs font-medium tabular-nums">{vietnameseValue(item.value)}</TableCell>
            <TableCell className="text-xs">{item.unit || "—"}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/**
 * Tab "Khối lượng (Excel)" — nguồn SL: đọc file .xlsx trên trình duyệt, chọn sheet + vùng ô + hạng mục, lưu giá trị
 * như Excel hiển thị. File Excel không tải lên máy chủ.
 */
export function ReportQuantitiesPanel({ detail, canEdit, canDelete, busy, run }: {
  detail: ReportDetail
  canEdit: boolean
  canDelete: boolean
  busy: boolean
  run: RunReportCommand
}) {
  const { report, quantities } = detail
  const [book, setBook] = useState<WorkbookData | null>(null)
  const [reading, setReading] = useState(false)
  const [sheetName, setSheetName] = useState("")
  const [rangeInput, setRangeInput] = useState("")
  const [anchor, setAnchor] = useState<{ row: number; col: number } | null>(null)
  const [categoryId, setCategoryId] = useState(report.categories[0]?.id ?? "")
  const [viewed, setViewed] = useState<QuantityRange | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  const sheet = book?.sheets.find(({ name }) => name === sheetName)
  const cells = useMemo(() => new Map((sheet?.cells ?? []).map((cell) => [cellKey(cell.row, cell.col), cell])), [sheet])
  const range = useMemo(() => parseRange(rangeInput), [rangeInput])
  const tooBig = range ? rangeSize(range) > quantityLimits.rangeCells : false
  const result = useMemo(() => (sheet && range && !tooBig ? quantityItems(sheet.cells, range) : null), [sheet, range, tooBig])
  const categoryName = (id: string) => report.categories.find((category) => category.id === id)?.name ?? "Chưa gắn hạng mục"
  const full = quantities.length >= quantityLimits.ranges

  async function open(file: File) {
    setReading(true)
    try {
      const data = await readWorkbook(file)
      if (!data.sheets.length) throw new Error("File Excel không có sheet nào.")
      setBook(data)
      setSheetName(data.sheets.find(({ hidden }) => !hidden)?.name ?? data.sheets[0].name)
      setRangeInput("")
      setAnchor(null)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không đọc được file Excel.")
    } finally {
      setReading(false)
    }
  }

  function pick(row: number, col: number, extend: boolean) {
    if (extend && anchor) {
      setRangeInput(rangeText({
        top: Math.min(anchor.row, row), bottom: Math.max(anchor.row, row), left: Math.min(anchor.col, col), right: Math.max(anchor.col, col),
      }))
      return
    }
    setAnchor({ row, col })
    setRangeInput(cellAddress(row, col))
  }

  async function save(selected: CellRange) {
    if (!book || !sheet || !result) return
    const saved = await run({
      action: "save-quantity-range", reportId: report.id,
      quantity: {
        fileName: book.fileName, sheet: sheet.name, range: rangeText(selected), categoryId, items: result.items,
        missingCells: result.missing.slice(0, quantityLimits.missingCells), missingCount: result.missing.length,
      },
    }, `Đã lưu ${result.items.length} số liệu khối lượng.`)
    if (saved) {
      setRangeInput("")
      setAnchor(null)
    }
  }

  async function view(rangeId: string) {
    try {
      setViewed(await loadQuantityRange(report.id, rangeId))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tải được số liệu Excel.")
    }
  }

  const inRange = (row: number, col: number) => Boolean(range && row >= range.top && row <= range.bottom && col >= range.left && col <= range.right)
  const shownRows = Math.min(sheet?.rowCount ?? 0, previewRows)
  const shownCols = Math.min(sheet?.columnCount ?? 0, previewCols)

  return (
    <div className="space-y-4 rounded-lg border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold">Khối lượng từ Excel (nguồn SL)</h3>
          <p className="text-xs text-muted-foreground">
            File Excel đọc ngay trên trình duyệt và không tải lên máy chủ; chỉ lưu giá trị trong vùng ô đã chọn, đúng như Excel hiển thị
            theo định dạng số của từng ô. Ô công thức chưa có giá trị lưu sẵn được liệt kê và không dùng.
          </p>
        </div>
        {canEdit && (
          <>
            <input ref={fileInput} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ""
                if (file) void open(file)
              }} />
            <Button size="sm" disabled={busy || reading || full} onClick={() => fileInput.current?.click()}
              title={full ? `Mỗi hồ sơ lưu tối đa ${quantityLimits.ranges} vùng ô.` : undefined}>
              <FileSpreadsheetIcon /> {reading ? "Đang đọc file…" : "Chọn file Excel (.xlsx)"}
            </Button>
          </>
        )}
      </div>

      {book && sheet && (
        <div className="space-y-3 rounded-md border p-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <p className="text-xs font-medium">{book.fileName}</p>
              <NativeSelect size="sm" value={sheetName} onChange={(event) => { setSheetName(event.target.value); setRangeInput(""); setAnchor(null) }}>
                {book.sheets.map(({ name, hidden }) => <NativeSelectOption key={name} value={name}>{name}{hidden ? " (ẩn)" : ""}</NativeSelectOption>)}
              </NativeSelect>
            </div>
            <label className="space-y-1 text-xs font-medium">
              <span className="block">Vùng ô</span>
              <Input className="h-8 w-36 font-mono" placeholder="B5:F195" value={rangeInput} onChange={(event) => setRangeInput(event.target.value)} />
            </label>
            <label className="space-y-1 text-xs font-medium">
              <span className="block">Hạng mục</span>
              <NativeSelect size="sm" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
                {report.categories.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
              </NativeSelect>
            </label>
            <Button size="sm" disabled={busy || !range || !result || !result.items.length || !categoryId || full}
              onClick={() => range && void save(range)}>
              <SaveIcon /> Lưu vùng ô
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setBook(null)}><XIcon /> Đóng file</Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Bấm một ô để chọn góc đầu, giữ Shift và bấm ô khác để chọn góc cuối (hoặc gõ vùng ô). Dòng đầu của vùng là dòng tiêu đề cột:
            dùng để đặt tên số liệu, nhận cột “Đơn vị/ĐVT” và bỏ cột “STT”. Mỗi vùng gắn với một hạng mục; một sheet có thể tách nhiều vùng.
          </p>
          {rangeInput && !range && <p className="text-xs text-destructive">Vùng ô không hợp lệ (vd. B5:F195).</p>}
          {tooBig && <p className="text-xs text-destructive">Vùng ô tối đa {quantityLimits.rangeCells.toLocaleString("vi-VN")} ô.</p>}
          {result && (
            <div className="space-y-1 text-xs">
              <p><span className="font-medium">{result.items.length}</span> số liệu (ô số khác 0) trong vùng {range && rangeText(range)}.</p>
              {result.skipped > 0 && <p className="text-destructive">Vượt giới hạn {quantityLimits.items} số liệu mỗi vùng: {result.skipped} ô không được lấy, hãy chia nhỏ vùng.</p>}
              {result.missing.length > 0 && (
                <p className="text-destructive">
                  {result.missing.length} ô công thức chưa có giá trị lưu sẵn ({result.missing.slice(0, 20).join(", ")}{result.missing.length > 20 ? "…" : ""}):
                  không dùng. Hãy mở file bằng Excel, bấm Lưu rồi chọn lại file.
                </p>
              )}
              {result.unsupported.length > 0 && (
                <p className="text-amber-700 dark:text-amber-300">
                  {result.unsupported.length} ô số có định dạng ngày/giờ hoặc chữ ({result.unsupported.slice(0, 20).join(", ")}): không lấy làm khối lượng.
                </p>
              )}
            </div>
          )}
          <div className="max-h-[28rem] overflow-auto rounded-md border">
            <table className="border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-muted">
                <tr>
                  <th className="sticky left-0 z-20 w-10 border bg-muted px-1" />
                  {Array.from({ length: shownCols }, (_, index) => <th key={index} className="min-w-16 border px-1 font-medium">{columnName(index + 1)}</th>)}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: shownRows }, (_, rowIndex) => {
                  const row = rowIndex + 1
                  return (
                    <tr key={row}>
                      <th className="sticky left-0 border bg-muted px-1 text-right font-medium">{row}</th>
                      {Array.from({ length: shownCols }, (_, colIndex) => {
                        const col = colIndex + 1
                        const cell = cells.get(cellKey(row, col))
                        return (
                          <td key={col} onClick={(event) => pick(row, col, event.shiftKey)} title={cellAddress(row, col)}
                            className={cn("max-w-48 cursor-cell truncate border px-1 py-0.5",
                              cell?.kind === "number" && "text-right tabular-nums",
                              cell?.kind === "missing" && "text-destructive",
                              inRange(row, col) && "bg-primary/10")}>
                            {cellText(cell)}
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {(sheet.rowCount > previewRows || sheet.columnCount > previewCols) && (
            <p className="text-xs text-muted-foreground">
              Xem trước {previewRows} dòng × {previewCols} cột đầu (sheet có {sheet.rowCount} dòng × {sheet.columnCount} cột); vùng ngoài phần này gõ trực tiếp.
            </p>
          )}
          {result && result.items.length > 0 && <ItemsTable items={result.items} />}
        </div>
      )}

      {quantities.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>File / sheet</TableHead>
              <TableHead className="w-28">Vùng ô</TableHead>
              <TableHead className="w-40">Hạng mục</TableHead>
              <TableHead className="w-24 text-right">Số liệu</TableHead>
              <TableHead className="w-32">Ô thiếu giá trị</TableHead>
              <TableHead className="w-36">Lưu lúc</TableHead>
              <TableHead className="w-32" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {quantities.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="whitespace-normal text-xs">{item.fileName} › {item.sheet}</TableCell>
                <TableCell className="font-mono text-xs">{item.range}</TableCell>
                <TableCell className={cn("text-xs", !item.categoryId && "text-destructive")}>{categoryName(item.categoryId)}</TableCell>
                <TableCell className="text-right text-xs">{item.count}</TableCell>
                <TableCell className={cn("text-xs", item.missingCount > 0 && "text-destructive")} title={item.missingCells.join(", ")}>
                  {item.missingCount > 0 ? `${item.missingCount} ô` : "—"}
                </TableCell>
                <TableCell className="text-xs">{formatVietnamDateTime(item.savedAt)}</TableCell>
                <TableCell className="text-right">
                  <Button size="xs" variant="ghost" onClick={() => void view(item.id)}><EyeIcon /> Xem</Button>
                  {canDelete && (
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button size="xs" variant="ghost" disabled={busy}><Trash2Icon /></Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Xóa vùng ô Excel?</AlertDialogTitle>
                          <AlertDialogDescription>{item.count} số liệu của {item.sheet}!{item.range} sẽ bị xóa.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Hủy</AlertDialogCancel>
                          <AlertDialogAction onClick={async () => {
                            if (await run({ action: "delete-quantity-range", reportId: report.id, rangeId: item.id }, "Đã xóa vùng ô Excel.")
                              && viewed?.id === item.id) setViewed(null)
                          }}>Xóa</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : !book && (
        <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
          Chưa có số liệu khối lượng. Chọn file Excel, chọn sheet và vùng ô, gắn hạng mục rồi lưu.
        </p>
      )}

      {viewed && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{viewed.fileName} › {viewed.sheet}!{viewed.range} — {categoryName(viewed.categoryId)}</p>
            <Button size="xs" variant="ghost" onClick={() => setViewed(null)}><XIcon /> Đóng</Button>
          </div>
          <ItemsTable items={viewed.items} />
          {viewed.items.length > listedItems && <p className="text-xs text-muted-foreground">Hiển thị {listedItems}/{viewed.items.length} số liệu.</p>}
        </div>
      )}
    </div>
  )
}
