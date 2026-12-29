"use client"

import { PlusIcon, SaveIcon, Trash2Icon, Undo2Icon } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

import { reportLimits, type Report, type ReportCategory } from "../data/report-schema"
import type { RunReportCommand } from "./report-workspace"

type Row = { id: string; name: string; keywords: string }

const toRows = (categories: ReportCategory[]): Row[] =>
  categories.map(({ id, name, keywords }) => ({ id, name, keywords: keywords.join("; ") }))

function toCategories(rows: Row[]): ReportCategory[] {
  return rows.map(({ id, name, keywords }) => ({
    id,
    name: name.trim(),
    keywords: [...new Set(keywords.split(/[;\n]/).map((keyword) => keyword.trim()).filter(Boolean))].slice(0, reportLimits.keywords),
  }))
}

/** Danh mục hạng mục dùng để phân đoạn bản vẽ; từ khóa so khớp không phân biệt hoa thường và dấu. */
export function ReportCategoriesPanel({ report, canEdit, busy, run }: {
  report: Report
  canEdit: boolean
  busy: boolean
  run: RunReportCommand
}) {
  const [rows, setRows] = useState(() => toRows(report.categories))
  const categories = toCategories(rows)
  const dirty = JSON.stringify(categories) !== JSON.stringify(report.categories)
  const invalid = categories.some(({ name }) => !name)
  const update = (id: string, patch: Partial<Row>) => setRows((current) => current.map((row) => row.id === id ? { ...row, ...patch } : row))

  return (
    <div className="space-y-3 rounded-lg border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-0.5">
          <h3 className="text-sm font-semibold">Hạng mục thiết kế</h3>
          <p className="text-xs text-muted-foreground">
            Từ khóa (cách nhau bằng dấu “;”) được so với chữ cỡ lớn của từng trang bản vẽ, không phân biệt hoa thường và dấu.
            Xóa hạng mục sẽ bỏ liên kết của các mục đề cương đang dùng hạng mục đó.
          </p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" disabled={busy || rows.length >= reportLimits.categories}
              onClick={() => setRows((current) => [...current, { id: `c-${crypto.randomUUID().slice(0, 8)}`, name: "", keywords: "" }])}>
              <PlusIcon /> Thêm hạng mục
            </Button>
            <Button size="sm" variant="ghost" disabled={busy || !dirty} onClick={() => setRows(toRows(report.categories))}>
              <Undo2Icon /> Hoàn tác
            </Button>
            <Button size="sm" disabled={busy || !dirty || invalid || rows.length === 0}
              onClick={() => void run({ action: "save-categories", reportId: report.id, categories }, "Đã lưu danh mục hạng mục.")}>
              <SaveIcon /> Lưu hạng mục
            </Button>
          </div>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-64">Tên hạng mục</TableHead>
            <TableHead>Từ khóa nhận diện trên bản vẽ</TableHead>
            {canEdit && <TableHead className="w-12" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.id}>
              <TableCell>
                <Input className="h-7" value={row.name} maxLength={100} disabled={!canEdit} aria-invalid={!row.name.trim()}
                  onChange={(event) => update(row.id, { name: event.target.value })} />
              </TableCell>
              <TableCell>
                <Input className="h-7" value={row.keywords} disabled={!canEdit} placeholder="Ví dụ: San nền; Mặt bằng san nền"
                  onChange={(event) => update(row.id, { keywords: event.target.value })} />
              </TableCell>
              {canEdit && (
                <TableCell>
                  <Button size="icon-xs" variant="ghost" title="Xóa hạng mục" disabled={rows.length <= 1}
                    onClick={() => setRows((current) => current.filter(({ id }) => id !== row.id))}><Trash2Icon /></Button>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
