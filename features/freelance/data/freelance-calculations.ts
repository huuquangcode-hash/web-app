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

export type CashflowRange = "all" | "12m" | "6m" | "3m"
export type CashflowMode = "received" | "all"
export type MonthlyCashflowProjectBreakdown = {
  projectId: string
  projectName: string
  team: number
  personal: number
}
export type MonthlyCashflowPoint = {
  month: string
  team: number
  personal: number
  paymentCount: number
  projects: MonthlyCashflowProjectBreakdown[]
}

function monthIndex(ym: string) {
  const [year, month] = ym.split("-").map(Number)
  return year * 12 + (month - 1)
}

function monthFromIndex(index: number) {
  const year = Math.floor(index / 12)
  const month = (index % 12) + 1
  return `${year}-${String(month).padStart(2, "0")}`
}

export function formatMonthShort(ym: string) {
  const [year, month] = ym.split("-")
  return year && month ? `${month}/${year}` : ym
}

export function formatMonthLong(ym: string) {
  const [year, month] = ym.split("-")
  return year && month ? `Tháng ${Number(month)}/${year}` : ym
}

export function formatCompactDong(value: number) {
  const abs = Math.abs(value)
  const sign = value < 0 ? "-" : ""
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tỷ`
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} tr`
  if (abs >= 1_000) return `${sign}${(abs / 1_000).toLocaleString("vi-VN", { maximumFractionDigits: 0 })}k`
  return `${sign}${abs}`
}

/**
 * Tổng hợp dòng tiền FREELANCE theo từng tháng (YYYY-MM) cho cả đội và phần cá nhân.
 * Điền đủ các tháng liên tục trong khoảng lọc để trục thời gian không bị đứt quãng.
 */
export function monthlyCashflow(
  projects: FreelanceProject[],
  options: { uid?: string; today?: string; range?: CashflowRange; mode?: CashflowMode } = {},
): MonthlyCashflowPoint[] {
  const { uid, today = vietnamDay(), range = "all", mode = "received" } = options
  const buckets = new Map<
    string,
    {
      month: string
      team: number
      personal: number
      paymentCount: number
      projects: Map<string, MonthlyCashflowProjectBreakdown>
    }
  >()

  for (const project of projects) {
    const share = personalSharePoints(project.partners)
    const includePersonal = uid === undefined || project.ownerUid === uid

    for (const payment of project.payments) {
      if (mode === "received" && payment.status !== "received") continue
      if (!/^\d{4}-\d{2}-\d{2}$/.test(payment.day)) continue

      const amounts = paymentStageAmounts(payment, project.amount, share)
      const teamAmount = amounts.team ?? 0
      const personalAmount = includePersonal ? (amounts.personal ?? 0) : 0
      if (teamAmount <= 0 && personalAmount <= 0) continue

      const month = payment.day.slice(0, 7)
      const current = buckets.get(month) ?? {
        month,
        team: 0,
        personal: 0,
        paymentCount: 0,
        projects: new Map<string, MonthlyCashflowProjectBreakdown>(),
      }
      current.team += teamAmount
      current.personal += personalAmount
      current.paymentCount += 1

      const projectEntry = current.projects.get(project.id) ?? {
        projectId: project.id,
        projectName: project.name,
        team: 0,
        personal: 0,
      }
      projectEntry.team += teamAmount
      projectEntry.personal += personalAmount
      current.projects.set(project.id, projectEntry)

      buckets.set(month, current)
    }
  }

  if (buckets.size === 0) return []

  const months = [...buckets.keys()].sort()
  const earliestIdx = monthIndex(months[0])
  const latestIdx = monthIndex(months[months.length - 1])
  const todayIdx = monthIndex(today.slice(0, 7))

  let startIdx: number
  let endIdx: number

  if (range === "all") {
    startIdx = earliestIdx
    endIdx = latestIdx
  } else {
    const span = range === "3m" ? 3 : range === "6m" ? 6 : 12
    endIdx = Math.max(latestIdx, todayIdx)
    startIdx = endIdx - (span - 1)
  }

  const series: MonthlyCashflowPoint[] = []
  for (let idx = startIdx; idx <= endIdx; idx++) {
    const month = monthFromIndex(idx)
    const bucket = buckets.get(month)
    if (!bucket) {
      series.push({ month, team: 0, personal: 0, paymentCount: 0, projects: [] })
      continue
    }
    const projectList = [...bucket.projects.values()].sort(
      (a, b) =>
        b.team - a.team ||
        b.personal - a.personal ||
        a.projectName.localeCompare(b.projectName, "vi"),
    )
    series.push({
      month: bucket.month,
      team: bucket.team,
      personal: bucket.personal,
      paymentCount: bucket.paymentCount,
      projects: projectList,
    })
  }
  return series
}
