import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"
import type { Access } from "@/features/system/data/access"
import { TaskCalendar } from "@/features/task/components/task-calendar"
import { TaskModule } from "@/features/task/components/task-module"
import { taskRecordFilter } from "@/features/task/data/task-access"
import { vietnamDay } from "@/features/task/data/task-dates"

export function OverviewCalendar({ access }: { access: Access }) {
  if (taskRecordFilter(access, "read")?.length !== 0) {
    return <TaskModule itemId="lich" access={access} section="Tổng quan" />
  }

  return (
    <DashboardModulePage section="Tổng quan" title="Lịch công việc" wide>
      <p className="mb-4 text-sm text-muted-foreground">Tài khoản chưa có quyền xem công việc trên lịch.</p>
      <TaskCalendar workspace={{ today: vietnamDay(), tasks: [], categories: [] }} />
    </DashboardModulePage>
  )
}
