import { addDays } from "./task-dates"
import { blankTask, type TaskInput } from "./task-schema"

type DemoTask = Partial<TaskInput> & { title: string; due?: number; starts?: number }

const examples: DemoTask[] = [
  { title: "Thanh toán hóa đơn điện", categoryId: "category-4", due: -2, priority: "urgent" },
  { title: "Nộp hồ sơ gia hạn bảo hiểm", categoryId: "category-5", due: -1, priority: "high", status: "doing", progress: 70 },
  { title: "Đón con sau giờ học", categoryId: "category-3", starts: 0, due: 0, priority: "high" },
  { title: "Lên thực đơn cho tuần tới", categoryId: "category-2", starts: 0, due: 1, status: "doing", progress: 40, reminderDays: ["1"] },
  { title: "Đặt lịch khám định kỳ", categoryId: "category-1", starts: 1, due: 3, reminderDays: ["3"] },
  { title: "Đặt lịch bảo trì máy lạnh", categoryId: "category-6", starts: 2, due: 7, reminderDays: ["7"] },
  { title: "Chuẩn bị giấy tờ cho chuyến đi", categoryId: "category-5", starts: 6, due: 12 },
  { title: "Sắp xếp lại tủ sách", categoryId: "category-6", status: "paused", progress: 25, priority: "low" },
  { title: "Gửi giấy xác nhận cho trường", categoryId: "category-3", due: -3, status: "done", progress: 100 },
  { title: "Cập nhật ngân sách gia đình", categoryId: "category-2", due: -1, status: "done", progress: 100 },
  { title: "Kiểm tra lịch sinh hoạt gia đình", categoryId: "category-2", repeat: "weekly", priority: "low" },
  { title: "Chuẩn bị quà sinh nhật", categoryId: "category-7", starts: 4, due: 9 },
]

export function taskDemoExamples(today: string): TaskInput[] {
  return examples.map(({ starts, due, ...task }) => ({
    ...blankTask,
    ...task,
    startDate: starts === undefined ? "" : addDays(today, starts),
    deadline: due === undefined ? "" : addDays(today, due),
    reminderAt: task.repeat === "weekly" ? `${addDays(today, -1)}T08:00` : "",
  }))
}
