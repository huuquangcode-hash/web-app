import { z } from "zod"

import { documentId } from "@/features/extension/data/extension-schema"
import { daysBetween } from "@/features/task/data/task-dates"

export const generationLabels = { 1: "Ông bà", 2: "Các con", 3: "Các cháu" } as const
export const generations = [1, 2, 3] as const
export const genderLabels = { unspecified: "Chưa chọn", female: "Nữ", male: "Nam", other: "Khác" } as const
const text = (max: number) => z.string().trim().max(max)
export const familyDay = z.union([z.literal(""), z.iso.date().refine((day) => day >= "1800-01-01" && day <= "9999-12-31", "Ngày nằm ngoài khoảng hỗ trợ.")])
const identity = z.object({ number: text(60), expiresOn: familyDay })
export const familyMemberInput = z.object({
  name: text(120).min(1, "Nhập họ và tên."),
  generation: z.literal(generations),
  role: text(80),
  relationship: text(100),
  spouseId: z.union([z.literal(""), documentId]).optional(),
  siblingOrder: z.number().int().min(1).max(100).nullable().optional(),
  parentIds: z.array(documentId).max(2).refine((ids) => new Set(ids).size === ids.length, "Cha và mẹ phải là hai thành viên khác nhau."),
  birthDate: familyDay,
  gender: z.enum(["unspecified", "female", "male", "other"]),
  email: z.union([z.literal(""), z.email().max(254)]),
  phone: text(35),
  alternatePhone: text(35),
  identity,
  carLicense: identity,
  birthCertificate: text(60).optional(),
  otherIdentity: identity.optional(),
})
export type FamilyMemberInput = z.infer<typeof familyMemberInput>
export type FamilyMember = FamilyMemberInput & { id: string; photoId: string | null }

export function newFamilyMember(): FamilyMemberInput {
  return {
    name: "", generation: 1, role: "", relationship: "", spouseId: "", siblingOrder: null, parentIds: [], birthDate: "",
    gender: "unspecified", email: "", phone: "", alternatePhone: "",
    identity: { number: "", expiresOn: "" }, carLicense: { number: "", expiresOn: "" },
    birthCertificate: "", otherIdentity: { number: "", expiresOn: "" },
  }
}

export const licenseLabels = {
  identity: "CCCD",
  carLicense: "Bằng lái ô tô",
  otherIdentity: "Giấy tờ khác",
} as const
export const licenseKeys = ["identity", "carLicense", "otherIdentity"] as const
export const birthCertificateLabel = "Giấy khai sinh"

export function formatFamilyDay(day: string) {
  return day ? day.split("-").reverse().join("/") : "—"
}
export const familyDocumentInput = z.object({ title: text(120).min(1, "Nhập tên tài liệu."), expiresOn: familyDay })
export type FamilyDocument = z.infer<typeof familyDocumentInput> & { id: string; memberId: string; name: string; size: number }
export type FamilyWorkspace = { members: FamilyMember[]; documents: FamilyDocument[]; today: string }
export const familyFileLimit = 3 * 1024 * 1024
export const familyDocumentLimit = 12
export const familyMemberLimit = 100
export const familyReminderDays = 30
export const familyCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), input: familyMemberInput }),
  z.object({ action: z.literal("update"), id: documentId, input: familyMemberInput }),
  z.object({ action: z.literal("delete"), id: documentId }),
  z.object({ action: z.literal("removeFile"), id: documentId }),
])
export type FamilyCommand = z.infer<typeof familyCommand>

export function completeFamilyParents(members: FamilyMember[], parentIds: string[], generation: FamilyMemberInput["generation"]) {
  if (parentIds.length !== 1) return parentIds
  const parent = members.find(({ id }) => id === parentIds[0])
  if (!parent?.spouseId || parent.spouseId === parent.id || parent.generation !== generation - 1) return parentIds
  const spouse = members.find(({ id }) => id === parent.spouseId)
  return spouse?.spouseId === parent.id && spouse.generation === parent.generation ? [parent.id, spouse.id] : parentIds
}

export function familyLinkError(members: FamilyMember[], id: string, input: FamilyMemberInput) {
  const invalidParent = input.parentIds.some((parentId) => parentId === id ||
    !members.some((member) => member.id === parentId && member.generation === input.generation - 1))
  if (invalidParent) return "Cha hoặc mẹ phải thuộc hàng thế hệ liền trước."
  if (members.some((member) => member.parentIds.includes(id) && member.generation !== input.generation + 1)) {
    return "Hãy bỏ liên kết của các con trước khi chuyển thành viên sang thế hệ khác."
  }
  if (input.spouseId) {
    const spouse = members.find((member) => member.id === input.spouseId)
    if (!spouse || spouse.id === id || spouse.generation !== input.generation) {
      return "Vợ hoặc chồng phải là thành viên khác trong cùng thế hệ."
    }
    if (spouse.spouseId && spouse.spouseId !== id) {
      return "Thành viên này đã liên kết với vợ hoặc chồng khác. Hãy gỡ liên kết đó trước."
    }
  }
}

function nextBirthday(birthDate: string, today: string) {
  const monthDay = birthDate.slice(5)
  function anniversary(year: number) {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
    return `${year}-${monthDay === "02-29" && !leap ? "02-28" : monthDay}`
  }
  const year = Number(today.slice(0, 4))
  const date = anniversary(year)
  return date < today ? anniversary(year + 1) : date
}

export function familyReminders({ members, documents, today }: FamilyWorkspace) {
  const items: { id: string; member: FamilyMember; title: string; date: string; kind: "birthday" | "expiry"; days: number }[] = []
  function add(member: FamilyMember, id: string, title: string, date: string, kind: "birthday" | "expiry") {
    if (!date) return
    const days = daysBetween(today, date)
    if (days <= familyReminderDays) items.push({ id, member, title, date, kind, days })
  }
  const owners = new Map(members.map((member) => [member.id, member]))
  for (const member of members) {
    if (member.birthDate && member.birthDate <= today) add(member, `${member.id}-birthday`, "Sinh nhật", nextBirthday(member.birthDate, today), "birthday")
    for (const key of licenseKeys) add(member, `${member.id}-${key}`, licenseLabels[key], member[key]?.expiresOn ?? "", "expiry")
  }
  for (const doc of documents) {
    const owner = owners.get(doc.memberId)
    if (owner) add(owner, doc.id, doc.title, doc.expiresOn, "expiry")
  }
  return items.sort((a, b) => a.days - b.days || a.title.localeCompare(b.title, "vi"))
}
