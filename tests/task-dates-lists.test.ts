import { describe, expect, it } from "vitest"

import {
  addDays,
  daysBetween,
  deadlineBucket,
  latestReminder,
  monthShift,
  vietnamInstant,
} from "@/features/task/data/task-dates"
import { compareTaskGroups, kanbanColumn, priorityTasks } from "@/features/task/data/task-lists"
import type { TaskView } from "@/features/task/data/task-schema"

function makeTask(overrides: Partial<TaskView> = {}): TaskView {
  return {
    id: "t-1",
    title: "Kiểm tra hồ sơ",
    description: "",
    categoryId: "",
    assigneeId: "",
    priority: "normal",
    status: "todo",
    progress: 0,
    startDate: "",
    deadline: "",
    reminderDays: [],
    reminderAt: "",
    repeat: "none",
    notes: "",
    attachments: [],
    createdBy: "user-1",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-01T00:00:00.000Z",
    completedAt: null,
    deadlineBucket: "none",
    daysUntilDeadline: null,
    ...overrides,
  }
}

describe("TASK date & reminder calculations", () => {
  it("handles date arithmetic and month-end clamping", () => {
    expect(addDays("2026-12-20", 12)).toBe("2027-01-01")
    expect(daysBetween("2026-12-20", "2026-12-25")).toBe(5)
    expect(daysBetween("2026-12-25", "2026-12-20")).toBe(-5)
    expect(monthShift("2026-01-31", 1)).toBe("2026-02-28")
    expect(monthShift("2024-01-31", 1)).toBe("2024-02-29")
  })

  it("classifies deadline buckets properly", () => {
    expect(deadlineBucket({ deadline: "", status: "todo" }, "2026-12-20")).toBe("none")
    expect(deadlineBucket({ deadline: "2026-12-10", status: "done" }, "2026-12-20")).toBe("completed")
    expect(deadlineBucket({ deadline: "2026-12-19", status: "doing" }, "2026-12-20")).toBe("overdue")
    expect(deadlineBucket({ deadline: "2026-12-20", status: "todo" }, "2026-12-20")).toBe("today")
    expect(deadlineBucket({ deadline: "2026-12-23", status: "todo" }, "2026-12-20")).toBe("soon")
    expect(deadlineBucket({ deadline: "2026-12-24", status: "todo" }, "2026-12-20")).toBe("later")
  })

  it("computes latestReminder across one-off, daily, weekly, and monthly schedules in Vietnam time", () => {
    const now = new Date("2026-12-22T09:00:00+07:00")
    expect(latestReminder({ reminderAt: "2026-12-22T10:00", repeat: "none" }, now)).toBeNull()
    expect(latestReminder({ reminderAt: "2026-12-22T08:30", repeat: "none" }, now)).toBe(vietnamInstant("2026-12-22T08:30"))

    // Daily reminder at 10:00 has not fired yet today at 09:00 -> latest is yesterday 10:00.
    expect(latestReminder({ reminderAt: "2026-12-10T10:00", repeat: "daily" }, now)).toBe(vietnamInstant("2026-12-21T10:00"))
    // Daily reminder at 08:00 already fired today at 09:00 -> latest is today 08:00.
    expect(latestReminder({ reminderAt: "2026-12-10T08:00", repeat: "daily" }, now)).toBe(vietnamInstant("2026-12-22T08:00"))

    // Weekly starting 2026-12-01 (Tue) at 08:00 -> latest by Tue 2026-12-22 09:00 is 2026-12-22 08:00.
    expect(latestReminder({ reminderAt: "2026-12-01T08:00", repeat: "weekly" }, now)).toBe(vietnamInstant("2026-12-22T08:00"))

    // Monthly starting Jan 31 -> clamped to Feb 28 in non-leap year 2026.
    const marchStart = new Date("2026-03-01T09:00:00+07:00")
    expect(latestReminder({ reminderAt: "2026-01-31T08:00", repeat: "monthly" }, marchStart)).toBe(vietnamInstant("2026-02-28T08:00"))
  })

  it("maps kanban columns and orders task groups and priority tasks", () => {
    expect(kanbanColumn({ status: "doing", deadlineBucket: "overdue" })).toBe("overdue")
    expect(kanbanColumn({ status: "paused", deadlineBucket: "later" })).toBe("todo")
    expect(kanbanColumn({ status: "done", deadlineBucket: "completed" })).toBe("done")

    const tasks = [
      makeTask({ id: "done-old", status: "done", completedAt: "2026-12-10T00:00:00.000Z" }),
      makeTask({ id: "done-new", status: "done", completedAt: "2026-12-20T00:00:00.000Z" }),
      makeTask({ id: "todo-no-due", status: "todo", deadline: "" }),
      makeTask({ id: "todo-due", status: "todo", deadline: "2026-12-25", deadlineBucket: "later", daysUntilDeadline: 3 }),
      makeTask({ id: "doing-urgent", status: "doing", priority: "urgent", deadline: "2026-12-21", deadlineBucket: "overdue", daysUntilDeadline: -1 }),
    ]

    expect([...tasks].sort(compareTaskGroups).map((t) => t.id)).toEqual([
      "doing-urgent",
      "todo-due",
      "todo-no-due",
      "done-new",
      "done-old",
    ])

    expect(priorityTasks({ tasks, warningDays: 3 }).map((t) => t.id)).toEqual(["doing-urgent", "todo-due"])
  })
})
