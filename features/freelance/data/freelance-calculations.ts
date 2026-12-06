import { dateFromDay, vietnamDay } from "@/features/task/data/task-dates"

import type { FreelanceProject, Partner, Payment, Submission } from "./freelance-schema"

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

export function paymentAgreement(payment: Payment, projectAmount: number) {
  if (payment.agreedPercent) {
    return { amount: projectAmount > 0 ? allocateDong(projectAmount, toSharePoints(payment.agreedPercent)) : undefined, percentage: formatShare(payment.agreedPercent) }
  }
  // Older planned stages recorded the agreed amount directly in the amount field.
  const amount = payment.agreedAmount || (payment.status === "planned" ? payment.amount : 0)
  return amount > 0 ? { amount, percentage: formatPaymentPercent(amount, projectAmount) } : null
}

export function paymentStages(payments: Payment[]) {
  const counts = { advance: 0, payment: 0 }
  return payments.map((payment, index) => {
    const number = ++counts[payment.kind]
    const code = payment.kind === "payment" ? `TT${number}` : number === 1 ? "TƯ" : `TƯ${number}`
    return { payment, position: index + 1, code }
  })
}

export function paymentStageAmounts(payment: Payment, projectAmount: number, share: number) {
  if (payment.status === "received") return { team: payment.amount, personal: payment.personalAmount }
  const amount = paymentAgreement(payment, projectAmount)?.amount
  return { team: amount, personal: amount === undefined ? undefined : allocateDong(amount, share) }
}

export function projectFinance(project: FreelanceProject) {
  const share = personalSharePoints(project.partners)
  const personalTotal = allocateDong(project.amount, share)
  const receipts = project.payments.filter(({ status }) => status === "received")
  const received = receipts.reduce((sum, payment) => sum + payment.amount, 0)
  const personalReceived = receipts.reduce((sum, payment) => sum + payment.personalAmount, 0)
  return { share, personalTotal, received, personalReceived, outstanding: project.amount - received, personalOutstanding: personalTotal - personalReceived }
}

export function portfolioFinance(projects: FreelanceProject[], uid?: string) {
  return projects.reduce((totals, project) => {
    const finance = projectFinance(project)
    totals.team.agreed += project.amount
    totals.team.received += finance.received
    totals.team.outstanding += finance.outstanding
    if (uid === undefined || project.ownerUid === uid) {
      totals.personal.agreed += finance.personalTotal
      totals.personal.received += finance.personalReceived
      totals.personal.outstanding += finance.personalOutstanding
    }
    return totals
  }, { team: { agreed: 0, received: 0, outstanding: 0 }, personal: { agreed: 0, received: 0, outstanding: 0 } })
}

export function submissionIsOverdue(submission: Submission, today = vietnamDay()) {
  return submission.status === "planned" && submission.due < today
}
