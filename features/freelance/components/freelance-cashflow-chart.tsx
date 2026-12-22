"use client"

import { useMemo, useState } from "react"
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

import {
  formatCompactDong,
  formatDong,
  formatMonthLong,
  formatMonthShort,
  monthlyCashflow,
  type CashflowMode,
  type CashflowRange,
} from "../data/freelance-calculations"
import type { ProjectView } from "../data/freelance-schema"

const RANGE_LABELS: Record<CashflowRange, string> = {
  all: "Tất cả thời gian",
  "12m": "12 tháng gần nhất",
  "6m": "6 tháng gần nhất",
  "3m": "3 tháng gần nhất",
}

export function FreelanceCashflowChart({
  projects,
  uid,
  today,
  showOwnerShare,
}: {
  projects: ProjectView[]
  uid: string
  today: string
  showOwnerShare: boolean
}) {
  const [timeRange, setTimeRange] = useState<CashflowRange>("all")
  const [mode, setMode] = useState<CashflowMode>("received")

  const personalLabel = showOwnerShare ? "Của chủ dự án" : "Của tôi"

  const chartConfig = useMemo(
    () =>
      ({
        team: {
          label: "Của cả đội",
          theme: {
            light: "#16a34a",
            dark: "#22c55e",
          },
        },
        personal: {
          label: personalLabel,
          theme: {
            light: "#dc2626",
            dark: "#ef4444",
          },
        },
      }) satisfies ChartConfig,
    [personalLabel],
  )

  const data = useMemo(
    () =>
      monthlyCashflow(projects, {
        uid: showOwnerShare ? undefined : uid,
        today,
        range: timeRange,
        mode,
      }),
    [mode, projects, showOwnerShare, timeRange, today, uid],
  )

  const totals = useMemo(
    () =>
      data.reduce(
        (acc, row) => {
          acc.team += row.team
          acc.personal += row.personal
          return acc
        },
        { team: 0, personal: 0 },
      ),
    [data],
  )

  return (
    <Card className="pt-0">
      <CardHeader className="flex flex-col gap-3 space-y-0 border-b py-4 sm:flex-row sm:items-center">
        <div className="grid flex-1 gap-1">
          <CardTitle>Biểu đồ dòng tiền theo tháng</CardTitle>
          <CardDescription>
            {data.length > 0 ? (
              <span>
                {mode === "received" ? "Thực thu" : "Thực thu & dự kiến"} ({RANGE_LABELS[timeRange].toLowerCase()}):{" "}
                <strong className="font-medium text-green-700 tabular-nums dark:text-green-400">
                  Cả đội {formatDong(totals.team)}
                </strong>
                {" · "}
                <strong className="font-medium text-red-700 tabular-nums dark:text-red-400">
                  {personalLabel} {formatDong(totals.personal)}
                </strong>
              </span>
            ) : (
              "Theo dõi dòng tiền của cả đội và phần cá nhân theo từng tháng"
            )}
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          <Select value={mode} onValueChange={(v) => setMode(v as CashflowMode)}>
            <SelectTrigger className="w-[155px] rounded-lg" aria-label="Loại dòng tiền">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="received" className="rounded-lg">
                Đã nhận (thực thu)
              </SelectItem>
              <SelectItem value="all" className="rounded-lg">
                Gồm cả dự kiến
              </SelectItem>
            </SelectContent>
          </Select>
          <Select value={timeRange} onValueChange={(v) => setTimeRange(v as CashflowRange)}>
            <SelectTrigger className="w-[165px] rounded-lg" aria-label="Khoảng thời gian">
              <SelectValue placeholder="Tất cả thời gian" />
            </SelectTrigger>
            <SelectContent className="rounded-xl">
              <SelectItem value="all" className="rounded-lg">
                Tất cả thời gian
              </SelectItem>
              <SelectItem value="12m" className="rounded-lg">
                12 tháng gần nhất
              </SelectItem>
              <SelectItem value="6m" className="rounded-lg">
                6 tháng gần nhất
              </SelectItem>
              <SelectItem value="3m" className="rounded-lg">
                3 tháng gần nhất
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        {data.length === 0 ? (
          <div className="flex h-[250px] items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">
            {mode === "received"
              ? "Chưa có đợt thanh toán đã nhận để hiển thị biểu đồ dòng tiền."
              : "Chưa có đợt thanh toán nào để hiển thị biểu đồ dòng tiền."}
          </div>
        ) : (
          <ChartContainer config={chartConfig} className="aspect-auto h-[260px] w-full">
            <AreaChart data={data} margin={{ left: 4, right: 12, top: 8, bottom: 0 }}>
              <defs>
                <linearGradient id="fillFreelanceTeam" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-team)" stopOpacity={0.75} />
                  <stop offset="95%" stopColor="var(--color-team)" stopOpacity={0.08} />
                </linearGradient>
                <linearGradient id="fillFreelancePersonal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-personal)" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="var(--color-personal)" stopOpacity={0.12} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="month"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={24}
                tickFormatter={(value) => formatMonthShort(String(value))}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                width={58}
                tickFormatter={(value) => formatCompactDong(Number(value))}
              />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    indicator="dot"
                    labelFormatter={(_, payload) => {
                      const month = payload?.[0]?.payload?.month
                      return typeof month === "string" ? formatMonthLong(month) : ""
                    }}
                    formatter={(value, name) => {
                      const label = name === "team" ? "Của cả đội" : personalLabel
                      const dotColor = name === "team" ? "var(--color-team)" : "var(--color-personal)"
                      return (
                        <div className="flex w-full items-center justify-between gap-4">
                          <span className="flex items-center gap-1.5 text-muted-foreground">
                            <span
                              className="size-2.5 shrink-0 rounded-[2px]"
                              style={{ backgroundColor: dotColor }}
                            />
                            {label}
                          </span>
                          <span className="font-mono font-semibold text-foreground tabular-nums">
                            {formatDong(Number(value))}
                          </span>
                        </div>
                      )
                    }}
                  />
                }
              />
              <Area
                dataKey="team"
                type="monotone"
                fill="url(#fillFreelanceTeam)"
                stroke="var(--color-team)"
                strokeWidth={2}
              />
              <Area
                dataKey="personal"
                type="monotone"
                fill="url(#fillFreelancePersonal)"
                stroke="var(--color-personal)"
                strokeWidth={2}
              />
              <ChartLegend content={<ChartLegendContent />} />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  )
}
