import { z } from "zod"

export const disciplines = { traffic: "Giao thông", infrastructure: "Hạ tầng kỹ thuật", both: "Giao thông & hạ tầng kỹ thuật" } as const
export const projectStatuses = { planned: "Chuẩn bị", active: "Đang thực hiện", done: "Hoàn thành", paused: "Tạm dừng" } as const
export const workStatuses = { todo: "Chưa làm", doing: "Đang làm", done: "Hoàn thành" } as const
export const paymentKinds = { advance: "Tạm ứng", payment: "Thanh toán" } as const
export const paymentStatuses = { planned: "Dự kiến", received: "Đã nhận" } as const
export const sourceTypes = { investor: "Chủ đầu tư", contractor: "Thầu chính" } as const
export const submissionStatuses = { planned: "Chưa nộp", submitted: "Đã nộp", accepted: "Đã tiếp nhận" } as const

export const maxEntryCount = 80
const title = z.string().trim().min(1, "Hãy nhập tên.").max(150, "Tối đa 150 ký tự.")
const text = z.string().trim().max(150, "Tối đa 150 ký tự.")
const detail = z.string().trim().max(500, "Tối đa 500 ký tự.")
const day = z.iso.date("Hãy chọn ngày hợp lệ.")
const optionalDay = z.union([day, z.literal("")])
const money = z.number("Hãy nhập số tiền.").int("Nhập số nguyên đồng.").min(0).max(1_000_000_000_000, "Tối đa 1.000 tỷ đồng.")
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
const percent = z.number("Hãy nhập tỷ lệ.").min(0).max(100)
  .refine((value) => Math.abs(Math.round(value * 100) - value * 100) < 0.000001, "Nhập tối đa 2 chữ số thập phân.")

export const projectInput = z.object({
  name: title,
  discipline: z.enum(["traffic", "infrastructure", "both"]),
  status: z.enum(["planned", "active", "done", "paused"]),
  investor: text,
  contractor: text,
  amount: money,
  description: detail,
})

export const partnerInput = z.object({
  name: title,
  role: text,
  share: percent,
})

export const workInput = z.object({
  name: title,
  assignee: text,
  due: optionalDay,
  status: z.enum(["todo", "doing", "done"]),
  detail,
})

export const paymentInput = z.object({
  name: title,
  kind: z.enum(["advance", "payment"]),
  status: z.enum(["planned", "received"]),
  day,
  amount: money,
  personalAmount: money,
  payer: z.enum(["", "investor", "contractor"]).optional(),
  agreedAmount: money.optional(),
  agreedPercent: percent.optional(),
  note: detail,
}).refine((item) => !item.agreedAmount || !item.agreedPercent, {
  path: ["agreedPercent"], message: "Chỉ nhập một trong hai giá trị thỏa thuận: số tiền hoặc tỷ lệ.",
}).refine((item) => !(item.agreedAmount || item.agreedPercent) || !!item.payer, {
  path: ["payer"], message: "Chọn chủ đầu tư hoặc thầu chính cho đợt đã thỏa thuận.",
}).refine((item) => item.status !== "planned" || item.amount > 0 || !!item.agreedAmount || !!item.agreedPercent, {
  path: ["agreedAmount"], message: "Nhập số tiền hoặc tỷ lệ thỏa thuận cho đợt dự kiến.",
}).refine((item) => item.status !== "received" || item.amount > 0, {
  path: ["amount"], message: "Nhập số tiền đã nhận lớn hơn 0.",
}).refine((item) => item.status !== "received" || item.personalAmount <= item.amount, {
  path: ["personalAmount"], message: "Phần riêng không được lớn hơn giá trị đợt.",
})

export const submissionInput = z.object({
  name: title,
  source: z.enum(["investor", "contractor"]),
  requester: text,
  due: day,
  status: z.enum(["planned", "submitted", "accepted"]),
  submitted: optionalDay,
  detail,
}).refine((item) => (item.status === "planned") === !item.submitted, {
  path: ["submitted"], message: "Chọn ngày nộp thực tế cho hồ sơ đã nộp hoặc đã tiếp nhận.",
})

const entryFields = { projectId: id, entryId: id.optional(), revision: z.number().int().positive() }
export const freelanceCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create-project"), input: projectInput }),
  z.object({ action: z.literal("save-project"), projectId: id, revision: entryFields.revision, input: projectInput }),
  z.object({ action: z.literal("delete-project"), projectId: id, revision: entryFields.revision }),
  z.object({ action: z.literal("save-partner"), ...entryFields, input: partnerInput }),
  z.object({ action: z.literal("save-work"), ...entryFields, input: workInput }),
  z.object({ action: z.literal("save-payment"), ...entryFields, input: paymentInput }),
  z.object({ action: z.literal("save-submission"), ...entryFields, input: submissionInput }),
  z.object({ action: z.literal("delete-entry"), ...entryFields, entryId: id, kind: z.enum(["partners", "work", "payments", "submissions"]) }),
])

export type FreelanceCommand = z.infer<typeof freelanceCommand>
export type ProjectInput = z.infer<typeof projectInput>
export type Partner = z.infer<typeof partnerInput> & { id: string }
export type Work = z.infer<typeof workInput> & { id: string }
export type Payment = z.infer<typeof paymentInput> & { id: string }
export type Submission = z.infer<typeof submissionInput> & { id: string }
export type FreelanceProject = ProjectInput & {
  id: string
  ownerUid: string
  ownerName: string
  revision: number
  createdAt: string
  updatedAt: string
  partners: Partner[]
  work: Work[]
  payments: Payment[]
  submissions: Submission[]
}
export type ProjectView = FreelanceProject & { canCreateEntry: boolean; canUpdate: boolean; canDelete: boolean }
export type FreelanceWorkspace = { uid: string; canCreate: boolean; showOwnerShare: boolean; today: string; projects: ProjectView[] }
