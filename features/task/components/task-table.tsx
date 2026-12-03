"use client"

import {
  createColumnHelper, createPaginatedRowModel, createSortedRowModel, FlexRender,
  rowPaginationFeature, rowSortingFeature, sortFn_basic, tableFeatures, useTable, type SortingState,
} from "@tanstack/react-table"
import { SearchIcon } from "lucide-react"
import { useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

import { formatDay, isApproaching } from "../data/task-dates"
import { priorityRank } from "../data/task-lists"
import { priorities, statuses, type TaskView, type TaskWorkspace } from "../data/task-schema"
import { deadlineLabels, PriorityBadge, TaskDeadlineBadge, TaskStatusBadge } from "./task-badges"
import { TaskCategoryFilter } from "./task-category-filter"

const features = tableFeatures({
  rowSortingFeature, rowPaginationFeature,
  sortedRowModel: createSortedRowModel(), paginatedRowModel: createPaginatedRowModel(),
  sortFns: { basic: sortFn_basic },
})
const column = createColumnHelper<typeof features, TaskView>()

const statusRank = { todo: 0, doing: 1, paused: 2, done: 3 }

function searchText(value: string) {
  return value.toLocaleLowerCase("vi-VN").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d")
}

export function TaskTable({ workspace, tasks, planning, initialStatus, initialDeadline, initialQuery, onOpen, completion }: {
  workspace: TaskWorkspace
  tasks: TaskView[]
  planning: boolean
  initialStatus: string
  initialDeadline: string
  initialQuery: string
  onOpen: (task: TaskView) => void
  completion?: { busy: boolean; allowed: (task: TaskView) => boolean; update: (task: TaskView, completed: boolean) => void }
}) {
  const [query, setQuery] = useState(initialQuery)
  const [status, setStatus] = useState(initialStatus)
  const [category, setCategory] = useState("")
  const [priority, setPriority] = useState("")
  const [deadline, setDeadline] = useState(initialDeadline)
  const [sort, setSort] = useState(planning ? "start" : "deadline")
  const [page, setPage] = useState(0)
  const categories = useMemo(() => new Map(workspace.categories.map((item) => [item.id, item.name])), [workspace.categories])
  const members = useMemo(() => new Map(workspace.members.map((item) => [item.id, item.name])), [workspace.members])
  const visible = useMemo(() => {
    const term = searchText(query.trim())
    return tasks.filter((task) =>
      (!status || task.status === status) && (!category || task.categoryId === category) &&
      (!priority || task.priority === priority) &&
      (!deadline || task.deadlineBucket === deadline || (deadline === "upcoming" && isApproaching(task, workspace.warningDays) && task.deadlineBucket !== "today")) &&
      (!term || searchText([task.title, task.description, task.notes, task.id, categories.get(task.categoryId), members.get(task.assigneeId)].join(" ")).includes(term))
    )
  }, [tasks, query, status, category, priority, deadline, categories, members, workspace.warningDays])

  const columns = useMemo(() => [
    column.display({ id: "title",
      header: "Công việc",
      cell: ({ row }) => <Button
        variant="link"
        title={row.original.title}
        className="h-auto max-w-64 justify-start overflow-hidden px-0 text-start font-semibold whitespace-normal [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]"
        onClick={() => onOpen(row.original)}
      >{row.original.title}</Button>,
    }),
    column.display({ id: "category", header: "Danh mục", cell: ({ row }) => categories.get(row.original.categoryId) ?? "—" }),
    column.display({ id: "assignee", header: "Người thực hiện", cell: ({ row }) => members.get(row.original.assigneeId) ?? "Bản thân" }),
    column.accessor((task): unknown => task.startDate || "9999-12-31", {
      id: "start", sortFn: "basic", header: "Bắt đầu", cell: ({ row }) => formatDay(row.original.startDate),
    }),
    column.accessor((task): unknown => task.deadline || "9999-12-31", {
      id: "deadline", sortFn: "basic", header: "Deadline", cell: ({ row }) => (
        <div className="flex flex-col gap-1">
          <span>{formatDay(row.original.deadline)}</span>
          {row.original.status !== "done" && row.original.deadlineBucket !== "later" && (
            <TaskDeadlineBadge deadline={row.original.deadlineBucket} />
          )}
        </div>
      ),
    }),
    column.accessor((task): unknown => priorityRank[task.priority], {
      id: "priority", sortFn: "basic", header: "Ưu tiên", cell: ({ row }) => <PriorityBadge priority={row.original.priority} />,
    }),
    column.accessor((task): unknown => statusRank[task.status], {
      id: "status", sortFn: "basic", header: "Trạng thái", cell: ({ row }) => (
        <div className="space-y-1">
          <TaskStatusBadge status={row.original.status} />
          <p className="text-xs text-muted-foreground">{row.original.progress}%</p>
        </div>
      ),
    }),
  ], [categories, members, onOpen])
  const sorting = useMemo<SortingState>(() => [{ id: sort, desc: sort === "priority" }], [sort])
  const pageSize = 10
  const pageIndex = Math.min(page, Math.max(0, Math.ceil(visible.length / pageSize) - 1))
  const table = useTable({
    features, data: visible, columns,
    state: { sorting, pagination: { pageIndex, pageSize } },
    autoResetPageIndex: false,
    getRowId: (task) => task.id,
  })

  function changeFilter(update: (value: string) => void, value: string) {
    update(value)
    setPage(0)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-60">
          <SearchIcon aria-hidden="true" className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
          <Input aria-label="Tìm công việc" placeholder="Tìm công việc" className="pl-8" value={query} onChange={(e) => changeFilter(setQuery, e.target.value)} />
        </div>
        <TaskCategoryFilter categories={workspace.categories} label="Lọc theo danh mục" value={category} onChange={(value) => changeFilter(setCategory, value)} />
        <NativeSelect aria-label="Lọc theo trạng thái" value={status} onChange={(e) => changeFilter(setStatus, e.target.value)}>
          <NativeSelectOption value="">Mọi trạng thái</NativeSelectOption>
          {Object.entries(statuses).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect aria-label="Lọc theo mức ưu tiên" value={priority} onChange={(e) => changeFilter(setPriority, e.target.value)}>
          <NativeSelectOption value="">Mọi mức ưu tiên</NativeSelectOption>
          {Object.entries(priorities).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect aria-label="Lọc theo deadline" value={deadline} onChange={(e) => changeFilter(setDeadline, e.target.value)}>
          <NativeSelectOption value="">Mọi deadline</NativeSelectOption>
          <NativeSelectOption value="upcoming">Sắp đến hạn theo cài đặt</NativeSelectOption>
          {Object.entries(deadlineLabels).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect aria-label="Sắp xếp theo" value={sort} onChange={(e) => changeFilter(setSort, e.target.value)}>
          <NativeSelectOption value="deadline">Theo deadline</NativeSelectOption>
          <NativeSelectOption value="priority">Theo mức ưu tiên</NativeSelectOption>
          <NativeSelectOption value="status">Theo trạng thái</NativeSelectOption>
          <NativeSelectOption value="start">Theo ngày bắt đầu</NativeSelectOption>
        </NativeSelect>
      </div>
      <div className="overflow-hidden rounded-xl border bg-card">
        <div className="overflow-x-auto">
          <Table aria-label="Danh sách công việc" className={completion ? "min-w-[1150px] table-fixed" : "min-w-[1050px] table-fixed"}>
          <TableHeader>
            {table.getHeaderGroups().map((group) => <TableRow key={group.id} className="bg-muted/45">
              <TableHead className="w-14 text-center" aria-label="Số thứ tự">STT</TableHead>
              {group.headers.map((header) => <TableHead key={header.id}><FlexRender header={header} /></TableHead>)}
              {completion && <TableHead className="w-28 text-center">Hoàn thành</TableHead>}
            </TableRow>)}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row, index) => <TableRow key={row.id}>
              <TableCell className="text-center tabular-nums text-muted-foreground">{pageIndex * pageSize + index + 1}</TableCell>
              {row.getAllCells().map((cell) => <TableCell key={cell.id}><FlexRender cell={cell} /></TableCell>)}
              {completion && (
                <TableCell className="px-0 align-middle">
                  <div className="flex items-center justify-center">
                    <Checkbox
                      aria-label={`Hoàn thành công việc ${row.original.title}`}
                      checked={row.original.status === "done"}
                      disabled={completion.busy || !completion.allowed(row.original)}
                      onCheckedChange={(checked) => completion.update(row.original, checked === true)}
                    />
                  </div>
                </TableCell>
              )}
            </TableRow>)}
            {!visible.length && <TableRow><TableCell colSpan={columns.length + (completion ? 2 : 1)} className="h-24 text-center text-muted-foreground">Chưa có công việc phù hợp.</TableCell></TableRow>}
          </TableBody>
          </Table>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <p>{visible.length} công việc</p>
        {table.getPageCount() > 1 && <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={!table.getCanPreviousPage()} onClick={() => setPage(pageIndex - 1)}>Trước</Button>
          <span>Trang {pageIndex + 1}/{table.getPageCount()}</span>
          <Button variant="outline" size="sm" disabled={!table.getCanNextPage()} onClick={() => setPage(pageIndex + 1)}>Sau</Button>
        </div>}
      </div>
    </div>
  )
}
