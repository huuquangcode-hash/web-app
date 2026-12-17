"use client"

import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react"
import { useRef, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { DatePicker } from "@/components/ui/date-picker"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

import { calendarDayInfo } from "../data/calendar-holidays"
import { calendarDates, calendarDayTasks, calendarOngoingTasks, calendarPreviewLimit, calendarStatistics, type CalendarDayTask, type CalendarMode } from "../data/task-calendar"
import { addDays, dateFromDay, formatDay, monthShift } from "../data/task-dates"
import type { TaskView, TaskWorkspace } from "../data/task-schema"
import { TaskDeadlineBadge, TaskStatusBadge, taskAppearance, type TaskAppearance } from "./task-badges"
import { TaskCategoryFilter } from "./task-category-filter"
import type { ScheduleAnchor } from "./task-editor"

/** Rounded pill + light green fill around the lunar date of the 1st and 15th (mùng 1, rằm), not the whole cell. */
const lunarMarkClass = "rounded-full bg-green-100 px-1.5 font-semibold text-green-800 ring-1 ring-green-600 dark:bg-green-900/50 dark:text-green-200 dark:ring-green-500"
const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]
const monthFormat = new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC", month: "long", year: "numeric" })

type OpenTask = (task: TaskView, anchor: ScheduleAnchor) => void

function lunarLabel(info: ReturnType<typeof calendarDayInfo>) {
  const { lunar } = info
  return lunar ? `Âm lịch ${lunar.day}/${lunar.month}${lunar.leap ? " nhuận" : ""}` : ""
}

function CalendarDay({ date, today, selected, outside, entries, ongoingCount, onSelect, onMore, onOpen }: {
  date: string
  today: string
  selected: boolean
  outside: boolean
  entries: CalendarDayTask[]
  ongoingCount: number
  onSelect: () => void
  onMore: () => void
  onOpen?: OpenTask
}) {
  const info = calendarDayInfo(date)
  const isToday = date === today
  const weekday = dateFromDay(date).getUTCDay()
  const weekend = weekday === 0 || weekday === 6
  // The lunar date of mùng 1 and rằm (15) is shown in a rounded light-green pill.
  const lunarMark = info.lunar?.day === 1 || info.lunar?.day === 15
  const preview = entries.slice(0, calendarPreviewLimit)
  const more = entries.length - preview.length
  const total = entries.length + ongoingCount
  const tones = [...new Set([...entries.map(({ tone }) => tone), ...(ongoingCount ? ["todo" as const] : [])])].slice(0, 3)

  return (
    <div data-calendar-day={date} className={cn(
      "relative min-h-11 min-w-0 bg-card p-0.5 @3xl/task-calendar:min-h-14 @3xl/task-calendar:px-1.5 @3xl/task-calendar:py-1",
      weekend && "bg-table-hover",
      outside && "bg-muted text-muted-foreground",
      selected && "z-10 bg-accent ring-2 ring-inset ring-primary",
    )}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" onClick={onSelect} aria-pressed={selected} aria-current={isToday ? "date" : undefined}
            aria-label={[formatDay(date), lunarLabel(info), info.holiday, `${total} việc`].filter(Boolean).join(", ")}
            className="w-full cursor-pointer text-left text-xs font-medium tabular-nums after:absolute after:inset-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-ring">
            <span className="flex flex-wrap items-center justify-between">
              <span className={cn("rounded-full px-1", isToday && !info.holiday && "bg-primary text-primary-foreground",
                info.holiday && "font-semibold text-status-red-foreground", isToday && info.holiday && "bg-status-red ring-1 ring-primary")}>{Number(date.slice(-2))}</span>
              {info.lunar && <span className={cn("text-xs leading-tight", lunarMark ? lunarMarkClass : info.highlightLunar ? "font-semibold text-status-red-foreground" : "font-normal text-muted-foreground")}>
                {`${info.lunar.day}/${info.lunar.month}${info.lunar.leap ? "*" : ""}`}
              </span>}
            </span>
            {info.holiday && <span className="block truncate px-1 font-semibold text-status-red-foreground">{info.holiday}</span>}
          </button>
        </TooltipTrigger>
        {info.holiday && <TooltipContent>{info.holiday}</TooltipContent>}
      </Tooltip>

      {total > 0 && <>
        <div aria-hidden="true" className="mt-1 flex flex-wrap items-center gap-0.5 px-0.5 text-xs font-medium tabular-nums @3xl/task-calendar:hidden">
          {tones.map((tone) => <span key={tone} className={cn("size-1.5 shrink-0 rounded-full", taskAppearance[tone].foreground, taskAppearance[tone].accent)} />)}
          <span>{total}</span>
        </div>
        {entries.length > 0 && <div className="mt-0.5 hidden min-w-0 space-y-0.5 @3xl/task-calendar:block">
          {preview.map(({ task, anchor, tone }) => {
            const label = anchor === "deadline" ? "Hạn" : "Bắt đầu"
            const done = task.status === "done"
            const content = <>
              <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 w-[3px]", taskAppearance[tone].accent, outside && "opacity-60")} />
              <span className={cn("line-clamp-2 wrap-anywhere", outside || done ? "text-muted-foreground" : "text-foreground", done && "line-through")}>{task.title}</span>
              <span className={cn("block", outside && "text-muted-foreground")}>{label}</span>
            </>
            const itemClass = cn("relative block w-full min-w-0 rounded-sm ps-2 pe-1 py-0.5 text-left text-xs leading-4",
              outside ? "bg-transparent" : "bg-card", taskAppearance[tone].foreground)
            return <Tooltip key={task.id}>
              <TooltipTrigger asChild>
                {onOpen ? <button type="button" className={cn(itemClass, "cursor-pointer hover:bg-table-hover focus-visible:outline-2 focus-visible:outline-ring")}
                  onClick={() => onOpen(task, anchor)} aria-label={`${task.title} · ${label}`}>{content}</button>
                  : <span className={itemClass} tabIndex={0}>{content}</span>}
              </TooltipTrigger>
              <TooltipContent className="whitespace-normal wrap-anywhere">{task.title}</TooltipContent>
            </Tooltip>
          })}
          {more > 0 && <button type="button" onClick={onMore}
            aria-label={`Xem đủ ${entries.length} việc ngày ${formatDay(date)}`}
            className={cn("relative max-w-full cursor-pointer truncate rounded-sm px-1 text-left text-xs font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring", outside ? "text-muted-foreground" : "text-primary")}>
            +{more} việc
          </button>}
        </div>}
        {ongoingCount > 0 && <button type="button" onClick={onMore}
          aria-label={`Xem ${ongoingCount} việc trong thời hạn ngày ${formatDay(date)}`}
          className="relative block w-full cursor-pointer rounded-sm px-1 text-left text-xs leading-4 wrap-anywhere text-muted-foreground hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          {ongoingCount} trong thời hạn
        </button>}
      </>}
    </div>
  )
}

export function TaskCalendar({ workspace, onOpen, onCreate }: {
  workspace: Pick<TaskWorkspace, "today" | "tasks" | "categories">
  onOpen?: OpenTask
  onCreate?: (day: string) => void
}) {
  const [mode, setMode] = useState<CalendarMode>("month")
  const [day, setDay] = useState(workspace.today)
  const [category, setCategory] = useState("")
  const agendaHeading = useRef<HTMLHeadingElement>(null)
  const { today } = workspace
  const tasks = workspace.tasks.filter((task) => !category || task.categoryId === category)
  const dates = calendarDates(day, mode)
  const month = day.slice(0, 7)
  const counts = calendarStatistics(tasks, today, month)
  const metrics = [
    { label: "Đến hạn hôm nay", value: counts.today, tone: "today" },
    { label: "Quá hạn", value: counts.overdue, tone: "overdue" },
    { label: "Đang thực hiện", value: counts.doing, tone: "doing" },
    { label: "Hoàn thành trong tháng", value: counts.completed, tone: "done" },
  ] satisfies { label: string; value: number; tone: TaskAppearance }[]
  const selected = calendarDayInfo(day)
  const label = mode === "month" ? monthFormat.format(dateFromDay(day))
    : mode === "week" ? `${formatDay(dates[0])} – ${formatDay(dates[6])}` : formatDay(day)
  const dayTasks = calendarDayTasks(tasks, day, today)
  const agenda = [
    ...dayTasks.map(({ task, anchor }) => ({ task, anchor, ongoing: false })),
    ...calendarOngoingTasks(tasks, day)
      .map((task) => ({ task, anchor: "startDate" as const, ongoing: true })),
  ]

  function navigate(direction: number) {
    setDay((current) => mode === "month" ? monthShift(current, direction) : addDays(current, mode === "week" ? direction * 7 : direction))
  }

  function openAgenda(date: string) {
    setDay(date)
    agendaHeading.current?.focus({ preventScroll: true })
    agendaHeading.current?.scrollIntoView({ block: "start" })
  }

  return (
    <section className="@container/task-calendar space-y-2" aria-label="Lịch công việc theo giờ Việt Nam">
      <div className="grid grid-cols-2 gap-2 @3xl/task-calendar:grid-cols-4" aria-label="Thống kê lịch">
        {metrics.map(({ label, value, tone }) => {
          const { icon: Icon, background, foreground } = taskAppearance[tone]
          return <Card key={tone} size="sm" className="py-1.5">
            <CardContent className="flex min-w-0 items-center gap-2 px-2">
              <span className={cn("grid size-7 shrink-0 place-items-center rounded-md", background, foreground)}><Icon aria-hidden="true" className="size-4" /></span>
              <div className="min-w-0 flex-1">
                <h3 className="text-xs font-medium text-muted-foreground">{label}</h3>
                {tone === "done" && <p className="text-xs text-muted-foreground">
                  {month.slice(5)}/{month.slice(0, 4)}{counts.unknownCompletion > 0 && ` · ${counts.unknownCompletion} việc đã xong thiếu ngày hoàn thành`}
                </p>}
              </div>
              <p className={cn("text-lg leading-none font-semibold tabular-nums", foreground)}>{value}</p>
            </CardContent>
          </Card>
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon" aria-label="Kỳ trước" onClick={() => navigate(-1)}><ChevronLeftIcon /></Button>
        <Button variant="outline" size="icon" aria-label="Kỳ sau" onClick={() => navigate(1)}><ChevronRightIcon /></Button>
        <Button variant="outline" onClick={() => setDay(today)}>Hôm nay</Button>
        <h2 className="mr-auto text-sm font-semibold capitalize">{label}</h2>
        <DatePicker value={day} today={today} onChange={setDay} clearable={false} aria-label="Đến ngày" />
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
        <div className="overflow-hidden rounded-xl border bg-card shadow-(--card-shadow)">
          <div className="grid grid-cols-7 border-b bg-table-heading text-center text-xs font-medium text-muted-foreground">
            {weekdays.map((weekday, index) => <span key={weekday} className={cn("py-1", index >= 5 && "bg-table-hover")}>{weekday}</span>)}
          </div>
          <div className="grid grid-cols-7 gap-px bg-border">
            {dates.map((date) => <CalendarDay key={date} date={date} today={today} selected={date === day}
              outside={mode === "month" && date.slice(0, 7) !== month}
              entries={calendarDayTasks(tasks, date, today)} ongoingCount={calendarOngoingTasks(tasks, date).length}
              onSelect={() => mode === "week" ? openAgenda(date) : setDay(date)}
              onMore={() => openAgenda(date)} onOpen={onOpen} />)}
          </div>
          <p className="flex items-center gap-2 border-t px-2 py-1 text-xs text-muted-foreground">
            <span aria-hidden="true" className={cn("text-[10px] leading-tight", lunarMarkClass)}>1/1</span>
            Mùng 1 và ngày rằm (15) âm lịch
          </p>
        </div>
      )}

      <Card>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 ref={agendaHeading} tabIndex={-1} className="scroll-mt-4 rounded-sm font-semibold focus-visible:outline-2 focus-visible:outline-ring">Công việc ngày {formatDay(day)}</h3>
              {(selected.lunar || selected.holiday) && <p className="text-xs text-muted-foreground">
                {selected.lunar && <span className={cn(selected.lunar.day === 1 || selected.lunar.day === 15 ? lunarMarkClass : selected.highlightLunar && "text-status-red-foreground")}>{lunarLabel(selected)}</span>}
                {selected.lunar && selected.holiday && " · "}
                {selected.holiday && <span className="text-status-red-foreground">{selected.holiday}</span>}
              </p>}
            </div>
            {onCreate && <Button size="sm" variant="outline" onClick={() => onCreate(day)}><PlusIcon /> Thêm công việc</Button>}
          </div>
          {agenda.length ? <ul className="mt-3 divide-y">
            {agenda.map(({ task, anchor, ongoing }) => <li key={task.id} className="flex flex-wrap items-center gap-2 py-2">
              {onOpen ? <Button variant="link" className={cn("h-auto min-w-0 max-w-full flex-1 justify-start px-0 text-left whitespace-normal wrap-anywhere", task.status === "done" && "text-muted-foreground line-through hover:line-through")}
                onClick={() => onOpen(task, anchor)}>{task.title}</Button>
                : <span className={cn("min-w-0 flex-1 wrap-anywhere", task.status === "done" && "text-muted-foreground line-through")}>{task.title}</span>}
              <TaskStatusBadge status={task.status} />
              {anchor === "deadline" && task.status !== "done" && <TaskDeadlineBadge deadline={task.deadlineBucket} />}
              {!ongoing && anchor === "startDate" && <Badge variant="secondary">Bắt đầu</Badge>}
              {ongoing && <Badge variant="secondary">Trong thời gian thực hiện</Badge>}
            </li>)}
          </ul> : <p className="mt-2 text-sm text-muted-foreground">Chưa có công việc trong ngày này.</p>}
        </CardContent>
      </Card>
    </section>
  )
}
