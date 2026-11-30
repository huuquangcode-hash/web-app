"use client"

import { createPaginatedRowModel, FlexRender, rowPaginationFeature, tableFeatures, useTable, type ColumnDef } from "@tanstack/react-table"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

export const workspaceTableFeatures = tableFeatures({ rowPaginationFeature, paginatedRowModel: createPaginatedRowModel() })
export type WorkspaceColumn<T extends { id: string }> = ColumnDef<typeof workspaceTableFeatures, T>

export function WorkspaceTable<T extends { id: string }>({ data, columns, label, empty }: {
  data: T[]
  columns: WorkspaceColumn<T>[]
  label: string
  empty: string
}) {
  const [page, setPage] = useState(0)
  const pageSize = 15
  const pageIndex = Math.min(page, Math.max(0, Math.ceil(data.length / pageSize) - 1))
  const table = useTable({
    features: workspaceTableFeatures, data, columns, getRowId: (item) => item.id,
    state: { pagination: { pageIndex, pageSize } }, autoResetPageIndex: false,
  })

  return (
    <div className="min-w-0 space-y-2">
      <div className="overflow-hidden rounded-xl border bg-card">
        <Table aria-label={label}>
          <TableHeader>
            {table.getHeaderGroups().map((group) => <TableRow key={group.id} className="bg-muted/50">
              <TableHead className="w-12 text-center" aria-label="Số thứ tự">STT</TableHead>
              {group.headers.map((header) => (
                <TableHead key={header.id} className={header.column.id === "completed" ? "text-center" : undefined}>
                  <FlexRender header={header} />
                </TableHead>
              ))}
            </TableRow>)}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row, index) => <TableRow key={row.id}>
              <TableCell className="text-center text-muted-foreground tabular-nums">{pageIndex * pageSize + index + 1}</TableCell>
              {row.getAllCells().map((cell) => <TableCell key={cell.id}><FlexRender cell={cell} /></TableCell>)}
            </TableRow>)}
            {!data.length && <TableRow>
              <TableCell colSpan={columns.length + 1} className="h-24 text-center text-muted-foreground">{empty}</TableCell>
            </TableRow>}
          </TableBody>
        </Table>
      </div>
      {table.getPageCount() > 1 && (
        <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground">
          <Button variant="outline" size="sm" disabled={!table.getCanPreviousPage()} onClick={() => setPage(pageIndex - 1)}>Trước</Button>
          <span>Trang {pageIndex + 1}/{table.getPageCount()}</span>
          <Button variant="outline" size="sm" disabled={!table.getCanNextPage()} onClick={() => setPage(pageIndex + 1)}>Sau</Button>
        </div>
      )}
    </div>
  )
}
