import { dateFromDay, vietnamDay } from "@/features/task/data/task-dates"

import type { FreelanceProject, Partner, Submission } from "./freelance-schema"

export { vietnamDay } from "@/features/task/data/task-dates"

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 })
const percentage = new Intl.NumberFormat("vi-VN", { style: "percent", maximumFractionDigits: 2 })
const date = new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC", day: "2-digit", month: "2-digit", year: "numeric" })

export const formatDay = (value: string) => value ? date.format(dateFromDay(value)) : "—"
export const formatDong = (value: number) => currency.format(value)
export const formatShare = (value: number) => percentage.format(value / 100)
export const formatPaymentPercent = (amount: number, total: number) => total > 0 ? percentage.format(amount / total) : "—"
export const toSharePoints = (value: number) => Math.round(value * 100)
export const partnerSharePoints = (partners: Partner[]) => partners.reduce((sum, partner) => sum + toSharePoints(partner.share), 0)
export const personalSharePoints = (partners: Partner[]) => 10_000 - partnerSharePoints(partners)
export const allocateDong = (amount: number, points: number) => Number((BigInt(amount) * BigInt(points) + BigInt(5_000)) / BigInt(10_000))

export function projectFinance(project: FreelanceProject) {
  const share = personalSharePoints(project.partners)
  const personalTotal = allocateDong(project.amount, share)
  const receipts = project.payments.filter(({ status }) => status === "received")
  const received = receipts.reduce((sum, payment) => sum + payment.amount, 0)
  const personalReceived = receipts.reduce((sum, payment) => sum + payment.personalAmount, 0)
  return { share, personalTotal, received, personalReceived, outstanding: project.amount - received, personalOutstanding: personalTotal - personalReceived }
}

export function submissionIsOverdue(submission: Submission, today = vietnamDay()) {
  return submission.status === "planned" && submission.due < today
}
