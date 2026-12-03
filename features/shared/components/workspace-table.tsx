"use client"

import { createPaginatedRowModel, FlexRender, rowPaginationFeature, tableFeatures, useTable, type ColumnDef } from "@tanstack/react-table"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"

export const workspaceTableFeatures = tableFeatures({ rowPaginationFeature, paginatedRowModel: createPaginatedRowModel() })
export type WorkspaceColumn<T extends { id: string }> = ColumnDef<typeof workspaceTableFeatures, T>

export function WorkspaceTable<T extends { id: string }>({ data, columns, label, empty, compact = false, columnClasses, layout, stickyHeader = false }: {
  data: T[]
  columns: WorkspaceColumn<T>[]
  label: string
  empty: string
  compact?: boolean
  columnClasses?: Record<string, string>
  layout?: { numberWidth: number; minWidth: number; columnWidths: Record<string, number> }
  stickyHeader?: boolean
}) {
  const [page, setPage] = useState(0)
  const pageSize = 15
  const pageIndex = Math.min(page, Math.max(0, Math.ceil(data.length / pageSize) - 1))
  const table = useTable({
    features: workspaceTableFeatures, data, columns, getRowId: (item) => item.id,
    state: { pagination: { pageIndex, pageSize } }, autoResetPageIndex: false,
  })

  return (
    <div className={cn("min-w-0", stickyHeader ? "flex min-h-0 flex-1 flex-col gap-2" : "space-y-2")}>
      <div className={cn("overflow-hidden rounded-xl border bg-card", stickyHeader && "flex min-h-0 flex-1 flex-col")}>
        <Table aria-label={label} scrollRegion={stickyHeader ? label : undefined} className={layout ? "table-fixed" : undefined} style={layout ? { minWidth: layout.minWidth } : undefined}>
          {layout && <colgroup>
            <col style={{ width: layout.numberWidth }} />
            {table.getAllLeafColumns().map(({ id }) => <col key={id} style={{ width: layout.columnWidths[id] }} />)}
          </colgroup>}
          <TableHeader className={stickyHeader ? "sticky top-0 z-10 bg-card" : undefined}>
            {table.getHeaderGroups().map((group) => <TableRow key={group.id} className="bg-muted/50">
              <TableHead className={compact ? "w-8 px-1 text-center" : "w-12 text-center"} aria-label="Số thứ tự">STT</TableHead>
              {group.headers.map((header) => (
                <TableHead key={header.id} className={cn(
                  header.column.id === "completed" && "text-center",
                  compact && "h-auto px-1.5 py-2 text-xs leading-tight whitespace-normal",
                  columnClasses?.[header.column.id],
                )}>
                  <FlexRender header={header} />
                </TableHead>
              ))}
            </TableRow>)}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row, index) => <TableRow key={row.id}>
              <TableCell className={cn("text-center text-muted-foreground tabular-nums", compact && "px-1")}>{pageIndex * pageSize + index + 1}</TableCell>
              {row.getAllCells().map((cell) => <TableCell key={cell.id} className={cn(
                compact && "px-1.5 py-2",
                columnClasses?.[cell.column.id],
              )}><FlexRender cell={cell} /></TableCell>)}
            </TableRow>)}
            {!data.length && <TableRow>
              <TableCell colSpan={columns.length + 1} className="h-24 text-center text-muted-foreground">{empty}</TableCell>
            </TableRow>}
          </TableBody>
        </Table>
      </div>
      {table.getPageCount() > 1 && (
        <div className="flex shrink-0 items-center justify-end gap-2 text-sm text-muted-foreground">
          <Button variant="outline" size="sm" disabled={!table.getCanPreviousPage()} onClick={() => setPage(pageIndex - 1)}>Trước</Button>
          <span>Trang {pageIndex + 1}/{table.getPageCount()}</span>
          <Button variant="outline" size="sm" disabled={!table.getCanNextPage()} onClick={() => setPage(pageIndex + 1)}>Sau</Button>
        </div>
      )}
    </div>
  )
}
