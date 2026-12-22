"use client"

import { useMemo, useState } from "react"
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts"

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
  type MonthlyCashflowPoint,
} from "../data/freelance-calculations"
import type { ProjectView } from "../data/freelance-schema"

const RANGE_LABELS: Record<CashflowRange, string> = {
  all: "Tất cả thời gian",
  "12m": "12 tháng gần nhất",
  "6m": "6 tháng gần nhất",
  "3m": "3 tháng gần nhất",
}

type CashflowSeries = "team" | "personal"
const SERIES_KEYS: CashflowSeries[] = ["team", "personal"]

function CashflowTooltip({
  active,
  payload,
  personalLabel,
  series,
}: {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: MonthlyCashflowPoint }>
  personalLabel: string
  series: "both" | CashflowSeries
}) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null

  const breakdown =
    series === "both"
      ? point.projects
      : [...point.projects]
          .filter((item) => item[series] > 0)
          .sort((a, b) => b[series] - a[series] || a.projectName.localeCompare(b.projectName, "vi"))

  return (
    <div className="min-w-[230px] max-w-[320px] rounded-lg border border-border/50 bg-background px-3 py-2 text-xs shadow-xl">
      <div className="mb-1.5 font-medium text-foreground">{formatMonthLong(point.month)}</div>
      <div className="grid gap-1">
        {(series === "both" || series === "team") && (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2.5 shrink-0 rounded-[2px] bg-green-600 dark:bg-green-500" />
              Của cả đội
            </span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {formatDong(point.team)}
            </span>
          </div>
        )}
        {(series === "both" || series === "personal") && (
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <span className="size-2.5 shrink-0 rounded-[2px] bg-red-600 dark:bg-red-500" />
              {personalLabel}
            </span>
            <span className="font-mono font-semibold text-foreground tabular-nums">
              {formatDong(point.personal)}
            </span>
          </div>
        )}
      </div>
      {breakdown.length > 0 && (
        <div className="mt-2 border-t border-border/60 pt-2">
          <div className="mb-1.5 text-[11px] font-medium text-muted-foreground">
            Chi tiết theo dự án ({breakdown.length})
          </div>
          <div className="grid gap-1.5">
            {breakdown.map((item) => (
              <div key={item.projectId} className="flex items-start justify-between gap-3">
                <span className="min-w-0 flex-1 leading-snug wrap-anywhere text-foreground">
                  {item.projectName}
                </span>
                {series === "both" ? (
                  <div className="shrink-0 text-right font-mono leading-tight tabular-nums">
                    <div className="font-medium text-green-700 dark:text-green-400">
                      {formatDong(item.team)}
                    </div>
                    {item.personal > 0 && (
                      <div className="text-[11px] text-red-700 dark:text-red-400">
                        {formatDong(item.personal)}
                      </div>
                    )}
                  </div>
                ) : (
                  <span
                    className={
                      series === "team"
                        ? "shrink-0 font-mono font-medium text-green-700 tabular-nums dark:text-green-400"
                        : "shrink-0 font-mono font-medium text-red-700 tabular-nums dark:text-red-400"
                    }
                  >
                    {formatDong(item[series])}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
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
  const [activeChart, setActiveChart] = useState<CashflowSeries>("team")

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

  const modeLabel = mode === "received" ? "Thực thu" : "Thực thu & dự kiến"
  const emptyMessage =
    mode === "received"
      ? "Chưa có đợt thanh toán đã nhận để hiển thị biểu đồ dòng tiền."
      : "Chưa có đợt thanh toán nào để hiển thị biểu đồ dòng tiền."

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="flex flex-col pt-0">
        <CardHeader className="flex flex-col gap-3 space-y-0 border-b py-4 2xl:flex-row 2xl:items-center">
          <div className="grid min-w-0 flex-1 gap-1">
            <CardTitle>Biểu đồ dòng tiền theo tháng</CardTitle>
            <CardDescription>
              {data.length > 0 ? (
                <span>
                  {modeLabel} ({RANGE_LABELS[timeRange].toLowerCase()}):{" "}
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
          <div className="flex flex-wrap items-center gap-2 2xl:ml-auto">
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
        <CardContent className="flex flex-1 flex-col justify-center px-2 pt-4 sm:px-6 sm:pt-6">
          {data.length === 0 ? (
            <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed px-4 text-center text-sm text-muted-foreground">
              {emptyMessage}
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
                  content={<CashflowTooltip personalLabel={personalLabel} series="both" />}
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

      <Card className="flex flex-col py-0">
        <CardHeader className="flex flex-col items-stretch border-b p-0! sm:flex-row">
          <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-5 pt-4 pb-3 sm:py-4">
            <CardTitle>Biểu đồ cột dòng tiền</CardTitle>
            <CardDescription>
              {modeLabel} · {RANGE_LABELS[timeRange].toLowerCase()}
            </CardDescription>
          </div>
          <div className="flex shrink-0">
            {SERIES_KEYS.map((series) => {
              const isTeam = series === "team"
              return (
                <button
                  key={series}
                  type="button"
                  data-active={activeChart === series}
                  aria-pressed={activeChart === series}
                  title={formatDong(totals[series])}
                  className="relative z-30 flex flex-1 cursor-pointer flex-col justify-center gap-1 border-t px-4 py-3 text-left transition-colors even:border-l hover:bg-muted/30 data-[active=true]:bg-muted/50 sm:border-t-0 sm:border-l sm:px-5 sm:py-4"
                  onClick={() => setActiveChart(series)}
                >
                  <span className="flex items-center gap-1.5 text-xs whitespace-nowrap text-muted-foreground">
                    <span
                      className={isTeam ? "size-2 shrink-0 rounded-full bg-green-600 dark:bg-green-500" : "size-2 shrink-0 rounded-full bg-red-600 dark:bg-red-500"}
                    />
                    {chartConfig[series].label}
                  </span>
                  <span className="text-sm leading-none font-bold whitespace-nowrap tabular-nums sm:text-base 2xl:text-lg">
                    {formatDong(totals[series])}
                  </span>
                </button>
              )
            })}
          </div>
        </CardHeader>
        <CardContent className="flex flex-1 flex-col justify-center px-2 py-4 sm:p-6">
          {data.length === 0 ? (
            <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed px-4 text-center text-sm text-muted-foreground">
              {emptyMessage}
            </div>
          ) : (
            <ChartContainer config={chartConfig} className="aspect-auto h-[260px] w-full">
              <BarChart
                accessibilityLayer
                data={data}
                margin={{
                  left: 4,
                  right: 12,
                  top: 8,
                  bottom: 0,
                }}
              >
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
                  content={<CashflowTooltip personalLabel={personalLabel} series={activeChart} />}
                />
                <Bar
                  dataKey={activeChart}
                  fill={`var(--color-${activeChart})`}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ChartContainer>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
