import { z } from "zod"

export const statuses = {
  todo: "Chưa thực hiện",
  doing: "Đang thực hiện",
  paused: "Tạm dừng",
  done: "Hoàn thành",
} as const

export const priorities = {
  low: "Thấp",
  normal: "Bình thường",
  high: "Cao",
  urgent: "Khẩn cấp",
} as const

export const repeats = { none: "Không lặp", daily: "Hằng ngày", weekly: "Hằng tuần", monthly: "Hằng tháng" } as const
export const defaultCategories = ["Công việc cá nhân", "Công việc gia đình", "Công việc cho con", "Thanh toán hóa đơn", "Giấy tờ và thủ tục", "Nhà cửa", "Khác"]

export const taskSchema = z.object({
  title: z.string().trim().min(1, "Nhập tên công việc.").max(160),
  description: z.string().trim().max(12000),
  categoryId: z.string().max(60).regex(/^[a-zA-Z0-9-]*$/),
  assigneeId: z.string().max(60).regex(/^[a-zA-Z0-9-]*$/),
  startDate: z.union([z.iso.date(), z.literal("")]),
  deadline: z.union([z.iso.date(), z.literal("")]),
  priority: z.enum(["low", "normal", "high", "urgent"]),
  status: z.enum(["todo", "doing", "paused", "done"]),
  progress: z.number().int().min(0).max(100),
  reminderDays: z.array(z.enum(["1", "3", "7"])).max(3),
  reminderAt: z.union([z.iso.datetime({ local: true, precision: -1 }), z.literal("")]),
  repeat: z.enum(["none", "daily", "weekly", "monthly"]),
  notes: z.string().trim().max(12000),
}).superRefine((task, ctx) => {
  if (task.startDate && task.deadline && task.startDate > task.deadline) {
    ctx.addIssue({ code: "custom", path: ["deadline"], message: "Deadline phải từ ngày bắt đầu trở đi." })
  }
  if (task.reminderDays.length && !task.deadline) {
    ctx.addIssue({ code: "custom", path: ["deadline"], message: "Thêm deadline để đặt nhắc trước hạn." })
  }
  if (task.repeat !== "none" && !task.reminderAt) {
    ctx.addIssue({ code: "custom", path: ["reminderAt"], message: "Chọn thời điểm bắt đầu nhắc lặp." })
  }
  if (task.reminderAt && !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(task.reminderAt)) {
    ctx.addIssue({ code: "custom", path: ["reminderAt"], message: "Chọn ngày và giờ tại Việt Nam." })
  }
})

export type TaskInput = z.infer<typeof taskSchema>
export type TaskStatus = TaskInput["status"]
export type TaskPriority = TaskInput["priority"]
export type NamedItem = { id: string; name: string }
export type Attachment = { id: string; name: string; size: number }
export type Task = TaskInput & {
  id: string
  createdBy: string
  createdAt: string
  updatedAt: string
  completedAt: string | null
  attachments: Attachment[]
}

export type DeadlineBucket = "overdue" | "today" | "soon" | "week" | "later" | "none" | "completed"
export type TaskView = Task & { deadlineBucket: DeadlineBucket; daysUntilDeadline: number | null }
export type TaskNotification = { id: string; taskId: string; message: string; createdAt: string; readAt: string | null }
export type TaskWorkspace = {
  today: string
  warningDays: number
  tasks: TaskView[]
  categories: NamedItem[]
  members: NamedItem[]
  notifications: TaskNotification[]
  unreadCount: number
  sharedOverview?: { categories: NamedItem[]; upcomingCount: number }
  trash?: { id: string; title: string; deletedAt: string; canRestore: boolean; canPurge: boolean }[]
}

export const blankTask: TaskInput = {
  title: "", description: "", categoryId: "", assigneeId: "", startDate: "", deadline: "",
  priority: "normal", status: "todo", progress: 0, reminderDays: [], reminderAt: "",
  repeat: "none", notes: "",
}
