import { describe, expect, it } from "vitest"

import {
  allocateDong,
  formatCompactDong,
  formatMonthLong,
  formatMonthShort,
  monthlyCashflow,
  partnerSharePoints,
  paymentAgreement,
  paymentStageAmounts,
  paymentStages,
  personalSharePoints,
  portfolioFinance,
  projectFinance,
  submissionIsOverdue,
  toSharePoints,
} from "@/features/freelance/data/freelance-calculations"
import type { FreelanceProject, Payment, Submission } from "@/features/freelance/data/freelance-schema"

function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: "pay-1",
    name: "Đợt thanh toán",
    kind: "payment",
    status: "planned",
    day: "2026-12-10",
    amount: 0,
    personalAmount: 0,
    note: "",
    ...overrides,
  }
}

function makeProject(overrides: Partial<FreelanceProject> = {}): FreelanceProject {
  return {
    id: "proj-1",
    ownerUid: "owner-1",
    ownerName: "Hữu Quang",
    name: "San nền Khu A",
    discipline: "infrastructure",
    investor: "Chủ đầu tư A",
    contractor: "",
    amount: 100_000_000,
    status: "active",
    description: "",
    revision: 1,
    partners: [{ id: "p1", name: "Cộng sự A", role: "HTKT", share: 30 }],
    work: [],
    payments: [],
    submissions: [],
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    ...overrides,
  }
}

describe("freelance financial calculations", () => {
  it("computes share points and BigInt allocation with half-up rounding", () => {
    expect(toSharePoints(33.33)).toBe(3333)
    expect(partnerSharePoints([
      { id: "1", name: "A", role: "", share: 25.5 },
      { id: "2", name: "B", role: "", share: 14.5 },
    ])).toBe(4000)
    expect(personalSharePoints([
      { id: "1", name: "A", role: "", share: 25.5 },
      { id: "2", name: "B", role: "", share: 14.5 },
    ])).toBe(6000)

    // 100,000,001 * 50% = 50,000,000.5 -> rounded half-up to 50,000,001
    expect(allocateDong(100_000_001, 5000)).toBe(50_000_001)
    expect(allocateDong(1_000_000_000_000, 3333)).toBe(333_300_000_000)
  })

  it("labels payment stages and resolves planned vs received amounts", () => {
    const stages = paymentStages([
      makePayment({ id: "1", kind: "advance" }),
      makePayment({ id: "2", kind: "advance" }),
      makePayment({ id: "3", kind: "payment" }),
      makePayment({ id: "4", kind: "payment" }),
    ])
    expect(stages.map(({ code, position }) => `${position}:${code}`)).toEqual(["1:TƯ", "2:TƯ2", "3:TT1", "4:TT2"])

    const byPercent = makePayment({ status: "planned", agreedPercent: 25 })
    expect(paymentAgreement(byPercent, 200_000_000)?.amount).toBe(50_000_000)
    expect(paymentStageAmounts(byPercent, 200_000_000, 7000)).toEqual({ team: 50_000_000, personal: 35_000_000 })

    const legacyPlanned = makePayment({ status: "planned", amount: 20_000_000 })
    expect(paymentAgreement(legacyPlanned, 200_000_000)?.amount).toBe(20_000_000)

    const received = makePayment({ status: "received", amount: 40_000_000, personalAmount: 28_000_000 })
    expect(paymentStageAmounts(received, 200_000_000, 7000)).toEqual({ team: 40_000_000, personal: 28_000_000 })
  })

  it("aggregates project and portfolio finances respecting ownerUid filter", () => {
    const mine = makeProject({
      id: "mine",
      ownerUid: "owner-1",
      amount: 100_000_000,
      partners: [{ id: "p1", name: "A", role: "", share: 30 }],
      payments: [
        makePayment({ id: "1", status: "received", amount: 40_000_000, personalAmount: 28_000_000 }),
        makePayment({ id: "2", status: "planned", agreedPercent: 60 }),
      ],
    })
    const other = makeProject({
      id: "other",
      ownerUid: "owner-2",
      amount: 50_000_000,
      partners: [],
      payments: [makePayment({ id: "3", status: "received", amount: 10_000_000, personalAmount: 10_000_000 })],
    })

    expect(projectFinance(mine)).toEqual({
      share: 7000,
      personalTotal: 70_000_000,
      received: 40_000_000,
      personalReceived: 28_000_000,
      outstanding: 60_000_000,
      personalOutstanding: 42_000_000,
    })

    expect(portfolioFinance([mine, other], "owner-1")).toEqual({
      team: { agreed: 150_000_000, received: 50_000_000, outstanding: 100_000_000 },
      personal: { agreed: 70_000_000, received: 28_000_000, outstanding: 42_000_000 },
    })
  })

  it("flags overdue planned submissions only before today", () => {
    const base: Submission = {
      id: "s1",
      name: "Hồ sơ TKBVTC",
      source: "investor",
      requester: "Ban QLDA",
      due: "2026-12-20",
      status: "planned",
      submitted: "",
      detail: "",
    }
    expect(submissionIsOverdue(base, "2026-12-21")).toBe(true)
    expect(submissionIsOverdue(base, "2026-12-20")).toBe(false)
    expect(submissionIsOverdue({ ...base, status: "submitted", submitted: "2026-12-20" }, "2026-12-25")).toBe(false)
  })

  it("aggregates monthly cashflow for team and personal share with continuous months and filters", () => {
    const mine = makeProject({
      id: "mine",
      ownerUid: "owner-1",
      amount: 100_000_000,
      partners: [{ id: "p1", name: "A", role: "", share: 30 }],
      payments: [
        makePayment({ id: "1", status: "received", day: "2026-09-10", amount: 20_000_000, personalAmount: 14_000_000 }),
        makePayment({ id: "2", status: "received", day: "2026-11-05", amount: 30_000_000, personalAmount: 21_000_000 }),
        makePayment({ id: "3", status: "planned", day: "2026-12-15", agreedPercent: 50 }),
      ],
    })
    const other = makeProject({
      id: "other",
      name: "Đường gom Khu B",
      ownerUid: "owner-2",
      amount: 50_000_000,
      partners: [],
      payments: [
        makePayment({ id: "4", status: "received", day: "2026-11-20", amount: 10_000_000, personalAmount: 10_000_000 }),
      ],
    })

    // Default received-only, all range: fills missing 2026-10 with zeros and excludes other's personal share for owner-1
    expect(monthlyCashflow([mine, other], { uid: "owner-1", today: "2026-12-22" })).toEqual([
      {
        month: "2026-09",
        team: 20_000_000,
        personal: 14_000_000,
        paymentCount: 1,
        projects: [{ projectId: "mine", projectName: "San nền Khu A", team: 20_000_000, personal: 14_000_000 }],
      },
      { month: "2026-10", team: 0, personal: 0, paymentCount: 0, projects: [] },
      {
        month: "2026-11",
        team: 40_000_000,
        personal: 21_000_000,
        paymentCount: 2,
        projects: [
          { projectId: "mine", projectName: "San nền Khu A", team: 30_000_000, personal: 21_000_000 },
          { projectId: "other", projectName: "Đường gom Khu B", team: 10_000_000, personal: 0 },
        ],
      },
    ])

    // Include planned payments + 3-month window ending 2026-12
    expect(monthlyCashflow([mine, other], { uid: "owner-1", today: "2026-12-22", range: "3m", mode: "all" })).toEqual([
      { month: "2026-10", team: 0, personal: 0, paymentCount: 0, projects: [] },
      {
        month: "2026-11",
        team: 40_000_000,
        personal: 21_000_000,
        paymentCount: 2,
        projects: [
          { projectId: "mine", projectName: "San nền Khu A", team: 30_000_000, personal: 21_000_000 },
          { projectId: "other", projectName: "Đường gom Khu B", team: 10_000_000, personal: 0 },
        ],
      },
      {
        month: "2026-12",
        team: 50_000_000,
        personal: 35_000_000,
        paymentCount: 1,
        projects: [{ projectId: "mine", projectName: "San nền Khu A", team: 50_000_000, personal: 35_000_000 }],
      },
    ])

    expect(formatMonthShort("2026-04")).toBe("04/2026")
    expect(formatMonthLong("2026-04")).toBe("Tháng 4/2026")
    expect(formatCompactDong(50_000_000)).toBe("50 tr")
    expect(formatCompactDong(1_500_000_000)).toBe("1,5 tỷ")
  })
})
