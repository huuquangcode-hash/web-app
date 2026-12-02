"use client"

import { format } from "date-fns"
import { vi } from "date-fns/locale"
import { CalendarIcon } from "lucide-react"
import { useState, type ComponentProps } from "react"
import { labelDayButton, TZDate } from "react-day-picker"

import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"

const timeZone = "Asia/Ho_Chi_Minh"
const shortWeekdays = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"]

function calendarDate(value: string) {
  return new TZDate(`${value}T12:00:00+07:00`, timeZone)
}

type DatePickerProps = Omit<ComponentProps<typeof Button>, "value" | "onChange" | "children"> & {
  value: string
  onChange: (date: string) => void
  today: string
  clearable?: boolean
  yearRange?: { start: number; end: number }
}

export function DatePicker({
  value,
  onChange,
  today,
  clearable = true,
  yearRange,
  className,
  ...props
}: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const selected = value ? calendarDate(value) : undefined
  const currentDay = calendarDate(today)
  const year = (selected ?? currentDay).getFullYear()

  function choose(date: string) {
    onChange(date)
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          data-empty={!value}
          className={cn("justify-start text-left font-normal data-[empty=true]:text-muted-foreground", className)}
          {...props}
        >
          <CalendarIcon data-icon="inline-start" aria-hidden="true" />
          {selected ? format(selected, "dd/MM/yyyy") : "Chọn ngày"}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="Chọn ngày"
        align="start"
        collisionPadding={8}
        className="max-h-(--radix-popover-content-available-height) w-auto max-w-[calc(100vw-1rem)] gap-0 overflow-y-auto p-0"
      >
        <Calendar
          className="w-64 max-w-full [--cell-size:--spacing(8)]"
          mode="single"
          required
          autoFocus
          locale={vi}
          timeZone={timeZone}
          today={currentDay}
          selected={selected}
          defaultMonth={selected ?? currentDay}
          captionLayout="dropdown"
          navLayout="around"
          formatters={{
            formatMonthDropdown: (month) => `Tháng ${month.getMonth() + 1}`,
            formatWeekdayName: (day) => shortWeekdays[day.getDay()],
          }}
          labels={{
            labelNav: () => "Điều hướng lịch",
            labelMonthDropdown: () => "Chọn tháng",
            labelYearDropdown: () => "Chọn năm",
            labelPrevious: () => "Tháng trước",
            labelNext: () => "Tháng sau",
            labelDayButton: (...args) => labelDayButton(...args).replace(/^Today, /, "Hôm nay, ").replace(/, selected$/, ", đã chọn"),
          }}
          startMonth={new TZDate(yearRange?.start ?? year - 20, 0, 1, timeZone)}
          endMonth={new TZDate(yearRange?.end ?? year + 20, 11, 1, timeZone)}
          onSelect={(day) => choose(format(day, "yyyy-MM-dd"))}
        />
        {clearable && value && (
          <div className="border-t p-2">
            <Button type="button" variant="ghost" size="sm" className="w-full" onClick={() => choose("")}>
              Xóa ngày đã chọn
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
