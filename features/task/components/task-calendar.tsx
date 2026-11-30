"use client"

import { toLunar } from "@nhatnguyet/am-lich"
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react"
import { useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DatePicker } from "@/components/ui/date-picker"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"

import { addDays, dateFromDay, formatDay, monthShift } from "../data/task-dates"
import type { TaskView, TaskWorkspace } from "../data/task-schema"
import { TaskDeadlineBadge, TaskStatusBadge, taskAppearance } from "./task-badges"
import { TaskCategoryFilter } from "./task-category-filter"
import type { ScheduleAnchor } from "./task-editor"

const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
type CalendarMode = "day" | "week" | "month"

function lunarDate(date: string) {
  const year = Number(date.slice(0, 4))
  if (year >= 1900 && year <= 2100) return toLunar(date, { country: "VN" })
}

export function TaskCalendar({ workspace, onOpen, onCreate }: {
  workspace: Pick<TaskWorkspace, "today" | "tasks" | "categories">
  onOpen?: (task: TaskView, anchor: ScheduleAnchor) => void
  onCreate?: (day: string) => void
}) {
  const [mode, setMode] = useState<CalendarMode>("month")
  const [day, setDay] = useState(workspace.today)
  const [category, setCategory] = useState("")
  const tasks = workspace.tasks.filter((task) => !category || task.categoryId === category)
  const first = mode === "month" ? `${day.slice(0, 7)}-01` : day
  const weekStart = addDays(first, -(dateFromDay(first).getUTCDay() + 6) % 7)
  const dates = Array.from({ length: mode === "month" ? 42 : mode === "week" ? 7 : 1 }, (_, index) => addDays(mode === "day" ? day : weekStart, index))
  const selectedLunar = mode === "day" ? lunarDate(day) : undefined
  const label = mode === "month"
    ? new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC", month: "long", year: "numeric" }).format(dateFromDay(day))
    : mode === "week" ? `${formatDay(weekStart)} – ${formatDay(dates[6])}` : formatDay(day)
  const highlighted = tasks.filter((task) => task.startDate === day || task.deadline === day || (
    task.startDate && task.deadline && task.startDate < day && task.deadline > day
  ))

  function navigate(direction: number) {
    setDay((current) => mode === "month" ? monthShift(current, direction) : addDays(current, mode === "week" ? direction * 7 : direction))
  }

  return (
    <section className="space-y-4" aria-label="Lịch công việc theo giờ Việt Nam">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Kỳ trước" onClick={() => navigate(-1)}><ChevronLeftIcon /></Button>
        <Button variant="outline" size="icon" aria-label="Kỳ sau" onClick={() => navigate(1)}><ChevronRightIcon /></Button>
        <Button variant="outline" onClick={() => setDay(workspace.today)}>Hôm nay</Button>
        <h2 className="mr-auto text-sm font-semibold capitalize">{label}</h2>
        <DatePicker value={day} today={workspace.today} onChange={setDay} clearable={false} aria-label="Đến ngày" />
        <ToggleGroup type="single" variant="outline" aria-label="Kiểu lịch" value={mode} onValueChange={(value) => {
          if (value === "day" || value === "week" || value === "month") setMode(value)
        }}>
          <ToggleGroupItem value="day">Ngày</ToggleGroupItem>
          <ToggleGroupItem value="week">Tuần</ToggleGroupItem>
          <ToggleGroupItem value="month">Tháng</ToggleGroupItem>
        </ToggleGroup>
        <TaskCategoryFilter categories={workspace.categories} label="Danh mục trên lịch" value={category} onChange={setCategory} />
      </div>

      {mode !== "day" && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <div className="grid min-w-80 grid-cols-7 border-b bg-muted/60 p-1 text-center text-xs font-medium text-muted-foreground">
            {weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}
          </div>
          <div className="grid min-w-80 grid-cols-7 divide-border">
            {dates.map((date) => {
              const due = tasks.filter((task) => task.deadline === date)
              const starts = tasks.filter((task) => task.startDate === date && task.deadline !== date)
              const selected = date === day
              const overdue = due.some((task) => task.deadlineBucket === "overdue")
              const lunar = lunarDate(date)
              const lunarLabel = lunar ? `Âm lịch ${lunar.day}/${lunar.month}${lunar.leap ? " nhuận" : ""}` : ""
              return (
                <Button type="button" variant="ghost" key={date} aria-pressed={selected} onClick={() => setDay(date)}
                  aria-label={`${formatDay(date)}${lunarLabel ? `, ${lunarLabel}` : ""}, ${due.length} hạn, ${starts.length} ngày bắt đầu`}
                  className={cn("h-auto min-h-13 min-w-0 flex-col items-start justify-start gap-1 overflow-hidden rounded-none border-r border-b border-r-border border-b-border px-0.5 py-1 text-left text-xs focus-visible:z-10 sm:min-h-18 sm:p-2", selected && "bg-muted ring-1 ring-inset ring-primary", date.slice(0, 7) !== day.slice(0, 7) && "text-muted-foreground")}>
                  <span className="flex w-full items-start justify-between gap-0.5">
                    <span className={cn("rounded-full px-0.5 font-medium sm:px-1", date === workspace.today && "bg-primary text-primary-foreground")}>
                      {Number(date.slice(-2))}
                    </span>
                    {lunar && <span title={lunarLabel} className="text-[0.625rem] leading-tight text-red-700 tabular-nums dark:text-red-300 sm:text-xs">
                      {lunar.day}/{lunar.month}{lunar.leap && <sup>*</sup>}
                    </span>}
                  </span>
                  {due.length > 0 && <span className={cn("w-full truncate", overdue ? taskAppearance.overdue.foreground : "text-muted-foreground")}>{due.length} hạn</span>}
                  {starts.length > 0 && <span className="w-full truncate text-muted-foreground">{starts.length} bắt đầu</span>}
                </Button>
              )
            })}
          </div>
        </div>
      )}

      <Card>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">Công việc ngày {formatDay(day)}
              {selectedLunar && <span className="ml-2 text-sm font-medium text-red-700 dark:text-red-300">
                Âm lịch {selectedLunar.day}/{selectedLunar.month}{selectedLunar.leap ? " nhuận" : ""}
              </span>}
            </h3>
            {onCreate && <Button size="sm" variant="outline" onClick={() => onCreate(day)}><PlusIcon /> Thêm công việc</Button>}
          </div>
          {highlighted.length ? <ul className="mt-3 divide-y">
            {highlighted.map((task) => <li key={task.id} className="flex flex-wrap items-center gap-2 py-2">
              <Button variant="link" title={task.title} className="h-auto min-w-0 max-w-full flex-1 justify-start overflow-hidden px-0 text-left whitespace-normal [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]" onClick={() => onOpen?.(task, task.deadline === day && task.startDate !== day ? "deadline" : "startDate")}>{task.title}</Button>
              <TaskStatusBadge status={task.status} />
              {task.deadline === day && task.status !== "done" && <TaskDeadlineBadge deadline={task.deadlineBucket} />}
              {task.startDate === day && <Badge variant="secondary">Bắt đầu</Badge>}
            </li>)}
          </ul> : <p className="mt-2 text-muted-foreground">Chưa có công việc trong ngày này.</p>}
        </CardContent>
      </Card>
    </section>
  )
}
