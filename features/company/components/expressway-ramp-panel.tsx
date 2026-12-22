"use client"

import {
  AlertTriangleIcon,
  CalculatorIcon,
  CheckCircle2Icon,
  DropletsIcon,
  InfoIcon,
  PlusIcon,
  RotateCcwIcon,
  SparklesIcon,
  TablePropertiesIcon,
  XIcon,
} from "lucide-react"
import { memo, useDeferredValue, useMemo, useState } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

import {
  calculateRampCurve,
  DEFAULT_RAMP_RADII,
  formatVnNumber,
  getRampStandards,
  RAMP_AXIS_TYPES,
  RAMP_BASE_DATA,
  RAMP_BASE_SPEEDS,
  RAMP_INTERCHANGE_SPEED_TABLE,
  RAMP_PRESET_SPEEDS,
  RAMP_TABLE_13_ORIGINAL_DISPLAY,
  RAMP_WIDENING_1_LANE,
  RAMP_WIDENING_2_LANES,
  RAMP_ZERO_SLOPE_MIN_RATE,
  type RampAxisTypeId,
} from "../data/expressway-standards"
import { RampDiagrams } from "./expressway-diagrams"
import { NumericInput } from "./numeric-input"

const INITIAL_SLOPE_OPTIONS = [
  { value: "0", label: "0% (Khớp Excel gốc: Δi = isc)" },
  { value: "-2", label: "-2% (Quay từ mui luyện / dốc ngược: Δi = isc + 2%)" },
  { value: "2", label: "+2% (Quay từ dốc cùng chiều: Δi = isc - 2%)" },
] as const

export function ExpresswayRampPanel() {
  const [speedInput, setSpeedInput] = useState("60")
  const [radiusInput, setRadiusInput] = useState("200")
  const [widthInput, setWidthInput] = useState("4.00")
  const [axisType, setAxisType] = useState<RampAxisTypeId>("1-lan-mep")
  const [initialSlopeInput, setInitialSlopeInput] = useState("0")
  const [radii, setRadii] = useState<number[]>(() => [...DEFAULT_RAMP_RADII])
  const [newRadiusInput, setNewRadiusInput] = useState("")
  const [tableLengthMode, setTableLengthMode] = useState<"clothoid" | "selected">("clothoid")

  const speed = speedInput.trim() === "" ? NaN : Number(speedInput.replace(",", "."))
  const radius = radiusInput.trim() === "" ? NaN : Number(radiusInput.replace(",", "."))
  const width = widthInput.trim() === "" ? NaN : Number(widthInput.replace(",", "."))
  const initialCrossSlope = Number(initialSlopeInput)

  const deferredSpeed = useDeferredValue(speed)
  const deferredRadius = useDeferredValue(radius)
  const deferredWidth = useDeferredValue(width)

  const result = useMemo(
    () =>
      calculateRampCurve({
        speed,
        radius,
        width,
        axisType,
        initialCrossSlope,
      }),
    [axisType, initialCrossSlope, radius, speed, width],
  )

  function handleAxisChange(next: RampAxisTypeId) {
    const prevMeta = RAMP_AXIS_TYPES.find((item) => item.id === axisType)
    const nextMeta = RAMP_AXIS_TYPES.find((item) => item.id === next)
    setAxisType(next)
    if (prevMeta && nextMeta && prevMeta.lanes !== nextMeta.lanes) {
      if (width === prevMeta.defaultWidth) {
        setWidthInput(nextMeta.defaultWidth.toFixed(2))
      }
    }
  }

  function handleAddRadius() {
    const val = Number(newRadiusInput.replace(",", "."))
    if (!Number.isFinite(val) || val <= 0) return
    setRadii((prev) => (prev.includes(val) ? prev : [...prev, val].sort((a, b) => a - b)))
    setNewRadiusInput("")
  }

  function handleRemoveRadius(target: number) {
    setRadii((prev) => prev.filter((r) => r !== target))
  }

  const activeStandards = result.standards

  return (
    <div className="space-y-4">
      {/* 1. Tra cứu & tính toán nhanh đường nhánh */}
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalculatorIcon className="size-4 text-primary" />
                Tra cứu &amp; tính toán đường nhánh nút giao khác mức liên thông
              </CardTitle>
              <CardDescription className="mt-1">
                Căn cứ Bảng 2 QCVN 117:2024/BGTVT &amp; Mục 8.7.5 (Bảng 8–17) TCVN 5729:2012. Hỗ trợ nội suy bậc nhất theo tốc độ Vtt ∈ [30, 80] km/h (kể cả 70 km/h).
              </CardDescription>
            </div>
            {activeStandards && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary" className="bg-status-orange text-status-orange-foreground tabular-nums">
                  Vtt = {formatVnNumber(activeStandards.speed, 1)} km/h
                </Badge>
                {activeStandards.interpolated && activeStandards.bracket && (
                  <Badge variant="outline" className="border-transparent bg-status-blue text-status-blue-foreground">
                    <SparklesIcon className="size-3" />
                    Nội suy {activeStandards.bracket[0]}–{activeStandards.bracket[1]} km/h
                  </Badge>
                )}
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Khu vực 1: Nhập thông số (nổi bật) */}
          <div className="rounded-xl border-2 border-primary/35 bg-accent/55 p-4 shadow-xs dark:bg-accent/30">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-5 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  1
                </span>
                <span className="text-sm font-semibold text-foreground">Nhập thông số đường nhánh</span>
              </div>
              <span className="text-xs text-muted-foreground">Bấm vào ô số sẽ tự bôi đen để nhập nhanh</span>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-12">
              <div className="space-y-2 xl:col-span-5">
                <Label htmlFor="ramp-speed" className="font-semibold">
                  Tốc độ tính toán đường nhánh Vtt (30–80 km/h)
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-28">
                    <NumericInput
                      id="ramp-speed"
                      value={speedInput}
                      onValueChange={setSpeedInput}
                      prominent
                      placeholder="Vtt"
                      className="pr-11"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-[11px] font-medium text-muted-foreground">
                      km/h
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {RAMP_PRESET_SPEEDS.map((preset) => (
                      <Button
                        key={preset}
                        type="button"
                        size="sm"
                        variant={speed === preset ? "default" : "outline"}
                        onClick={() => setSpeedInput(String(preset))}
                        className={cn("h-9 px-2.5 font-semibold tabular-nums", speed !== preset && "bg-card")}
                      >
                        {preset}
                        {preset === 70 ? "*" : ""}
                      </Button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  *70 km/h (và mọi tốc độ trung gian trong 30–80 km/h) được nội suy bậc nhất theo chú thích dưới Bảng 17 TCVN 5729:2012.
                </p>
              </div>

              <div className="space-y-2 xl:col-span-3">
                <Label htmlFor="ramp-radius" className="font-semibold">
                  Bán kính cong nằm R (m)
                </Label>
                <div className="relative">
                  <NumericInput
                    id="ramp-radius"
                    value={radiusInput}
                    onValueChange={setRadiusInput}
                    prominent
                    placeholder="Nhập R…"
                    className="pr-9"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-medium text-muted-foreground">
                    m
                  </span>
                </div>
                {activeStandards && (
                  <div className="flex flex-wrap gap-1">
                    <Button
                      type="button"
                      size="xs"
                      variant={radius === activeStandards.rLimit ? "secondary" : "outline"}
                      className={cn("tabular-nums", radius !== activeStandards.rLimit && "bg-card")}
                      onClick={() => setRadiusInput(String(activeStandards.rLimit))}
                    >
                      Rgh ({formatVnNumber(activeStandards.rLimit, 1)})
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant={radius === activeStandards.rNormal ? "secondary" : "outline"}
                      className={cn("tabular-nums", radius !== activeStandards.rNormal && "bg-card")}
                      onClick={() => setRadiusInput(String(activeStandards.rNormal))}
                    >
                      Rtt ({formatVnNumber(activeStandards.rNormal, 1)})
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant={radius === activeStandards.superelevationBounds.rNoSuperelevation ? "secondary" : "outline"}
                      className={cn("tabular-nums", radius !== activeStandards.superelevationBounds.rNoSuperelevation && "bg-card")}
                      onClick={() => setRadiusInput(String(activeStandards.superelevationBounds.rNoSuperelevation))}
                    >
                      ML ({formatVnNumber(activeStandards.superelevationBounds.rNoSuperelevation, 0)})
                    </Button>
                  </div>
                )}
              </div>

              <div className="space-y-2 xl:col-span-4">
                <Label htmlFor="ramp-axis" className="font-semibold">
                  Loại đường nhánh &amp; trục xoay (Bảng 14)
                </Label>
                <Select value={axisType} onValueChange={(v) => handleAxisChange(v as RampAxisTypeId)}>
                  <SelectTrigger id="ramp-axis" className="h-10 w-full border-primary/50 bg-card font-medium shadow-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {RAMP_AXIS_TYPES.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="grid grid-cols-2 gap-2 pt-0.5">
                  <div className="space-y-1">
                    <Label htmlFor="ramp-width" className="text-xs font-medium text-muted-foreground">
                      Bề rộng B (m)
                    </Label>
                    <NumericInput
                      id="ramp-width"
                      value={widthInput}
                      onValueChange={setWidthInput}
                      placeholder="4.00"
                      className="h-9 border-primary/40 bg-card font-semibold"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="ramp-init-slope" className="text-xs font-medium text-muted-foreground">
                      Dốc ngang ban đầu i_n
                    </Label>
                    <Select value={initialSlopeInput} onValueChange={setInitialSlopeInput}>
                      <SelectTrigger id="ramp-init-slope" className="h-9 w-full border-primary/40 bg-card">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INITIAL_SLOPE_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Khu vực 2: Kết quả tra cứu & tính toán (nổi bật) */}
          <div className="rounded-xl border border-primary/25 bg-muted/35 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-5 items-center justify-center rounded-full bg-status-green-foreground text-xs font-bold text-white dark:bg-status-green dark:text-status-green-foreground">
                  2
                </span>
                <span className="text-sm font-semibold text-foreground">Kết quả tra cứu &amp; tính toán</span>
              </div>
              {result.valid && (
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  Vtt = {formatVnNumber(result.standards.speed, 1)} km/h · R = {formatVnNumber(result.radius, 1)} m · B = {result.width.toFixed(2).replace(".", ",")} m
                </span>
              )}
            </div>

            {!result.valid ? (
              <Alert variant="destructive">
                <AlertTriangleIcon className="size-4" />
                <AlertTitle>Thông số đầu vào chưa hợp lệ</AlertTitle>
                <AlertDescription>{result.error}</AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {/* KPI chính 1: Siêu cao */}
                  <div className="rounded-xl border border-primary/40 border-t-[3px] border-t-primary bg-card p-3.5 shadow-sm">
                    <p className="text-xs font-medium text-muted-foreground">Siêu cao đường nhánh (Bảng 13)</p>
                    <p className="mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-primary">
                      {result.superelevationCalc !== null ? `${formatVnNumber(result.superelevationCalc, 1)}%` : "Mui luyện"}
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      Mốc Bảng 13: <strong className="text-foreground">{result.superelevationRangeLabel}</strong>
                      {result.superelevationCalc !== null && result.superelevationRangeLabel.includes("~") && " (trị giữa)"}
                    </p>
                  </div>

                  {/* KPI chính 2: Chiều dài chuyển tiếp chọn L */}
                  <div className="rounded-xl border border-primary/40 border-t-[3px] border-t-primary bg-card p-3.5 shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-muted-foreground">Chiều dài chuyển tiếp chọn L</p>
                      <Badge variant="outline" className="border-transparent bg-status-green text-status-green-foreground text-[11px]">
                        {result.controllingFactor === "none"
                          ? "Không yêu cầu"
                          : result.controllingFactor === "superelevation"
                            ? "Theo Lsc"
                            : result.controllingFactor === "clothoid"
                              ? "Theo Lcl"
                              : "Lcl = Lsc"}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-primary">
                      {formatVnNumber(result.lSelected, 1)} <span className="text-lg font-semibold">m</span>
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                      max(L_cl = {formatVnNumber(result.lClothoid, 1)} m; L_sc = {formatVnNumber(result.lSuperelevation, 1)} m) — Chú thích 12
                    </p>
                  </div>

                  {/* KPI chính 3: Độ mở rộng */}
                  <div className="rounded-xl border border-primary/40 border-t-[3px] border-t-primary bg-card p-3.5 shadow-sm">
                    <p className="text-xs font-medium text-muted-foreground">Độ mở rộng phần xe chạy (Bảng 16)</p>
                    <p className="mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-primary">
                      {result.widening !== null ? (
                        <>
                          {result.widening.toFixed(2).replace(".", ",")} <span className="text-lg font-semibold">m</span>
                        </>
                      ) : (
                        "Ngoài bảng"
                      )}
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                      {result.widening !== null
                        ? `Bề rộng sau mở rộng: ${(result.width + result.widening).toFixed(2).replace(".", ",")} m`
                        : "Bảng 16 áp dụng từ R ≥ 25 m"}
                    </p>
                  </div>

                  {/* KPI 4: Clôtôít */}
                  <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-muted-foreground">Clôtôít tối thiểu (Bảng 10)</p>
                      {!result.keepNormalCrown && (
                        <Badge
                          variant="outline"
                          className={cn(
                            "border-transparent text-[11px]",
                            result.meetsNote10
                              ? "bg-status-green text-status-green-foreground"
                              : "bg-status-orange text-status-orange-foreground",
                          )}
                        >
                          {result.meetsNote10 ? "A ≥ 1,5R" : "A < 1,5R"}
                        </Badge>
                      )}
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">
                      A = {formatVnNumber(result.clothoidAMin, 1)} m
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                      L_cl = A²/R = {formatVnNumber(result.lClothoid, 1)} m
                      {result.clothoidAActual > 0 && ` · A chọn = ${formatVnNumber(result.clothoidAActual, 1)} m`}
                    </p>
                  </div>

                  {/* KPI 5: Đoạn nối siêu cao */}
                  <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                    <p className="text-xs font-medium text-muted-foreground">Đoạn nối siêu cao (Bảng 14 &amp; 15)</p>
                    <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">
                      {formatVnNumber(result.lSuperelevation, 1)} m
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                      Tỷ lệ Bảng 14: 1/{formatVnNumber(result.transitionRateN, 1)} · Tối thiểu tại i=0%: 1/{result.zeroSlopeMinRateN}
                    </p>
                  </div>

                  {/* KPI 6: Dốc dọc & Tầm nhìn */}
                  <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                    <p className="text-xs font-medium text-muted-foreground">Dốc dọc max (Bảng 11) &amp; Tầm nhìn (Bảng 17)</p>
                    <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">
                      {formatVnNumber(result.standards.maxGrade, 2)}% · {formatVnNumber(result.standards.stoppingSightDistance, 1)} m
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                      Cong đứng thông thường: R lồi {formatVnNumber(result.standards.verticalCurve.crestNormal, 0)} m · R lõm {formatVnNumber(result.standards.verticalCurve.sagNormal, 0)} m
                    </p>
                  </div>
                </div>

                {/* Alerts */}
                {result.belowNormalRadius && (
                  <Alert className="border-status-orange-foreground/30 bg-status-orange/50 text-status-orange-foreground">
                    <AlertTriangleIcon className="size-4" />
                    <AlertTitle>Bán kính dưới trị số thông thường (Bảng 9)</AlertTitle>
                    <AlertDescription className="text-current/90">
                      R = {formatVnNumber(result.radius, 1)} m nhỏ hơn R thông thường = {formatVnNumber(result.standards.rNormal, 1)} m. Theo Chú thích 9, nên dùng từ trị số thông thường trở lên, trừ trường hợp hạn chế đặc biệt về địa hình, địa vật.
                    </AlertDescription>
                  </Alert>
                )}

                {result.drainageNote && (
                  <Alert className="border-status-blue-foreground/25 bg-status-blue/40 text-status-blue-foreground">
                    <DropletsIcon className="size-4" />
                    <AlertTitle>Yêu cầu thoát nước đoạn chuyển tiếp siêu cao (Bảng 15 &amp; QCVN 117:2024)</AlertTitle>
                    <AlertDescription className="text-current/90">{result.drainageNote}</AlertDescription>
                  </Alert>
                )}

                {!result.keepNormalCrown && !result.meetsNote10 && (
                  <Alert className="border-status-orange-foreground/25 bg-status-orange/35 text-status-orange-foreground">
                    <InfoIcon className="size-4" />
                    <AlertTitle>Lưu ý Chú thích 10 (Bảng 10 TCVN 5729:2012)</AlertTitle>
                    <AlertDescription className="text-current/90">
                      Thông số Clôtôít thực tế A = {formatVnNumber(result.clothoidAActual, 1)} m nhỏ hơn 1,5R = {formatVnNumber(1.5 * result.radius, 1)} m. Nên xem xét tăng chiều dài đoạn chuyển tiếp khi điều kiện mặt bằng cho phép.
                    </AlertDescription>
                  </Alert>
                )}

                {result.keepNormalCrown && (
                  <Alert className="border-status-green-foreground/25 bg-status-green/45 text-status-green-foreground">
                    <CheckCircle2Icon className="size-4" />
                    <AlertTitle>Không cần nâng siêu cao</AlertTitle>
                    <AlertDescription className="text-current/90">
                      Bán kính R ≥ {formatVnNumber(result.standards.superelevationBounds.rNoSuperelevation, 1)} m: giữ nguyên độ dốc mui luyện bình thường theo Bảng 13 TCVN 5729:2012.
                    </AlertDescription>
                  </Alert>
                )}

                {/* Hình ảnh minh họa động theo kết quả tra đường nhánh */}
                <RampDiagrams result={result} />
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* 2. Bảng tra đa bán kính đường nhánh (memoized + deferred để nhập liệu không trễ) */}
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <TablePropertiesIcon className="size-4 text-primary" />
                Bảng tra đa bán kính đường nhánh (gồm cả 70 km/h nội suy)
              </CardTitle>
              <CardDescription className="mt-1">
                Bấm vào một dòng để nạp bán kính R lên công cụ tính. Có thể chuyển đổi giữa L_cl (Bảng 10 — khớp Sheet 3 Excel 2) và L_chọn = max(L_cl, L_sc) theo bề rộng B và trục xoay đang chọn.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <NumericInput
                  value={newRadiusInput}
                  onValueChange={setNewRadiusInput}
                  onEnter={handleAddRadius}
                  placeholder="Thêm R (m)…"
                  aria-label="Thêm bán kính đường nhánh"
                  className="h-8 w-32"
                />
                <Button type="button" size="sm" variant="outline" onClick={handleAddRadius}>
                  <PlusIcon className="size-3.5" />
                  Thêm
                </Button>
              </div>
              <Button
                type="button"
                size="sm"
                variant={tableLengthMode === "clothoid" ? "secondary" : "outline"}
                onClick={() => setTableLengthMode((prev) => (prev === "clothoid" ? "selected" : "clothoid"))}
              >
                {tableLengthMode === "clothoid" ? "Đang hiện: L_cl (Bảng 10)" : "Đang hiện: L_chọn (max)"}
              </Button>
              {radii.length !== DEFAULT_RAMP_RADII.length && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setRadii([...DEFAULT_RAMP_RADII])}>
                  <RotateCcwIcon className="size-3.5" />
                  Mặc định
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <RampMultiRadiusTable
            radii={radii}
            activeSpeed={deferredSpeed}
            selectedRadius={deferredRadius}
            width={deferredWidth}
            axisType={axisType}
            initialCrossSlope={initialCrossSlope}
            tableLengthMode={tableLengthMode}
            onSelectRadius={(r) => setRadiusInput(String(r))}
            onRemoveRadius={handleRemoveRadius}
          />
          <p className="mt-2 text-xs text-muted-foreground">
            Ký hiệu <strong>ML</strong>: Giữ nguyên độ dốc mui luyện bình thường. *Cột 70 km/h nội suy bậc nhất giữa 60 km/h và 80 km/h theo chú thích dưới Bảng 17 TCVN 5729:2012.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

const RampMultiRadiusTable = memo(function RampMultiRadiusTable({
  radii,
  activeSpeed,
  selectedRadius,
  width,
  axisType,
  initialCrossSlope,
  tableLengthMode,
  onSelectRadius,
  onRemoveRadius,
}: {
  radii: number[]
  activeSpeed: number
  selectedRadius: number
  width: number
  axisType: RampAxisTypeId
  initialCrossSlope: number
  tableLengthMode: "clothoid" | "selected"
  onSelectRadius: (r: number) => void
  onRemoveRadius: (r: number) => void
}) {
  const effectiveWidth = Number.isFinite(width) && width > 0 ? width : 4

  const rows = useMemo(
    () =>
      radii.map((r) => ({
        r,
        isCustom: !DEFAULT_RAMP_RADII.includes(r as (typeof DEFAULT_RAMP_RADII)[number]),
        cells: RAMP_PRESET_SPEEDS.map((v) => ({
          speed: v,
          calc: calculateRampCurve({
            speed: v,
            radius: r,
            width: effectiveWidth,
            axisType,
            initialCrossSlope,
          }),
        })),
      })),
    [axisType, effectiveWidth, initialCrossSlope, radii],
  )

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table aria-label="Bảng tra siêu cao và chiều dài chuyển tiếp đa bán kính đường nhánh">
        <TableHeader>
          <TableRow>
            <TableHead rowSpan={2} className="w-24 border-r text-center">
              Bán kính R (m)
            </TableHead>
            {RAMP_PRESET_SPEEDS.map((v) => (
              <TableHead
                key={v}
                colSpan={2}
                className={cn(
                  "border-r text-center last:border-r-0",
                  v === activeSpeed && "bg-primary/15 text-primary",
                  v === 70 && v !== activeSpeed && "bg-status-blue/30 text-status-blue-foreground",
                )}
              >
                {v} km/h{v === 70 ? "*" : ""}
              </TableHead>
            ))}
            <TableHead rowSpan={2} className="w-10 text-center">
              <span className="sr-only">Xóa</span>
            </TableHead>
          </TableRow>
          <TableRow>
            {RAMP_PRESET_SPEEDS.map((v) => (
              <RampSubHeaders
                key={v}
                active={v === activeSpeed}
                interpolated={v === 70}
                lengthLabel={tableLengthMode === "clothoid" ? "L_cl" : "L_chọn"}
              />
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ r, isCustom, cells }) => {
            const isSelected = r === selectedRadius
            return (
              <TableRow
                key={r}
                className={cn("cursor-pointer", isSelected && "bg-primary/12 font-medium")}
                onClick={() => onSelectRadius(r)}
              >
                <TableCell className="border-r text-right font-medium tabular-nums">
                  {formatVnNumber(r, 0)}
                </TableCell>
                {cells.map(({ speed: v, calc }) => {
                  const activeCol = v === activeSpeed
                  const interpCol = v === 70 && !activeCol
                  if (!calc.valid) {
                    return <RampEmptyCells key={v} active={activeCol} interpolated={interpCol} />
                  }
                  const len = tableLengthMode === "clothoid" ? calc.lClothoid : calc.lSelected
                  return (
                    <RampValueCells
                      key={v}
                      active={activeCol}
                      interpolated={interpCol}
                      isc={calc.superelevationShortLabel}
                      length={formatVnNumber(len, 1)}
                    />
                  )
                })}
                <TableCell
                  className="text-center"
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemoveRadius(r)
                  }}
                >
                  {isCustom && (
                    <Button type="button" size="icon-xs" variant="ghost" aria-label={`Xóa R = ${r}`}>
                      <XIcon className="size-3.5" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
    </div>
  )
})

export const RampReferenceTables = memo(function RampReferenceTables() {
  const ramp70 = useMemo(() => getRampStandards(70)!, [])

  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2 text-base">
          <InfoIcon className="size-4 text-primary" />
          Toàn bộ bảng tiêu chuẩn gốc — Đường nhánh trong nút giao (Bảng 2 QCVN &amp; Bảng 8–17 TCVN)
        </CardTitle>
        <CardDescription>
          Đối chiếu đầy đủ các bảng quy định hình học đường nhánh trong nút giao khác mức liên thông.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="bang8-11">
          <TabsList className="flex h-auto flex-wrap justify-start gap-1">
            <TabsTrigger value="bang8-11">Bảng 8, 9, 10, 11, 17</TabsTrigger>
            <TabsTrigger value="bang12">Bảng 12 (Cong đứng)</TabsTrigger>
            <TabsTrigger value="bang13">Bảng 13 (Siêu cao)</TabsTrigger>
            <TabsTrigger value="bang14-15">Bảng 14 &amp; 15 (Nối siêu cao)</TabsTrigger>
            <TabsTrigger value="bang16">Bảng 16 (Mở rộng &amp; MCN)</TabsTrigger>
          </TabsList>

          <TabsContent value="bang8-11" className="mt-3 space-y-4">
            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Bảng 2 QCVN 117:2024 và Bảng 8 TCVN 5729:2012 Tốc độ đường nhánh">
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-72">Bảng 2 QCVN / Bảng 8 TCVN — Đặc điểm nút giao liên thông</TableHead>
                    <TableHead className="text-center">Cấp 120</TableHead>
                    <TableHead className="text-center">Cấp 100</TableHead>
                    <TableHead className="text-center">Cấp 80</TableHead>
                    <TableHead className="text-center">Cấp 60</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {RAMP_INTERCHANGE_SPEED_TABLE.map((row) => (
                    <TableRow key={row.type}>
                      <TableCell className="whitespace-normal font-medium">{row.type}</TableCell>
                      {([120, 100, 80, 60] as const).map((g) => (
                        <TableCell key={g} className="text-center tabular-nums">
                          {row.values[g]} km/h
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Tổng hợp Bảng 9, 10, 11, 17 TCVN 5729:2012">
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-64">Chỉ tiêu đường nhánh (TCVN 5729:2012)</TableHead>
                    <TableHead className="w-16 text-center">Đơn vị</TableHead>
                    <TableHead className="text-right">80</TableHead>
                    <TableHead className="bg-status-blue/30 text-right text-status-blue-foreground">70*</TableHead>
                    <TableHead className="text-right">60</TableHead>
                    <TableHead className="text-right">50</TableHead>
                    <TableHead className="text-right">40</TableHead>
                    <TableHead className="text-right">35</TableHead>
                    <TableHead className="text-right">30</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[
                    { label: "Bảng 9 — Bán kính tối thiểu thông thường", unit: "m", val: (v: number) => (v === 70 ? ramp70.rNormal : RAMP_BASE_DATA[v as (typeof RAMP_BASE_SPEEDS)[number]].rNormal) },
                    { label: "Bảng 9 — Bán kính tối thiểu giới hạn thấp", unit: "m", val: (v: number) => (v === 70 ? ramp70.rLimit : RAMP_BASE_DATA[v as (typeof RAMP_BASE_SPEEDS)[number]].rLimit) },
                    { label: "Bảng 10 — Thông số Clôtôít A tối thiểu", unit: "m", val: (v: number) => (v === 70 ? ramp70.clothoidA : RAMP_BASE_DATA[v as (typeof RAMP_BASE_SPEEDS)[number]].clothoidA) },
                    { label: "Bảng 11 — Độ dốc dọc lớn nhất", unit: "%", val: (v: number) => (v === 70 ? ramp70.maxGrade : RAMP_BASE_DATA[v as (typeof RAMP_BASE_SPEEDS)[number]].maxGrade) },
                    { label: "Bảng 13 — Bán kính không cần nâng siêu cao", unit: "m", val: (v: number) => (v === 70 ? ramp70.superelevationBounds.rNoSuperelevation : RAMP_BASE_DATA[v as (typeof RAMP_BASE_SPEEDS)[number]].superelevationBounds.rNoSuperelevation) },
                    { label: "Bảng 17 — Tầm nhìn dừng xe tối thiểu", unit: "m", val: (v: number) => (v === 70 ? ramp70.stoppingSightDistance : RAMP_BASE_DATA[v as (typeof RAMP_BASE_SPEEDS)[number]].stoppingSightDistance) },
                  ].map((row) => (
                    <TableRow key={row.label}>
                      <TableCell className="whitespace-normal font-medium">{row.label}</TableCell>
                      <TableCell className="text-center text-muted-foreground">{row.unit}</TableCell>
                      {[80, 70, 60, 50, 40, 35, 30].map((v) => (
                        <TableCell key={v} className={cn("text-right tabular-nums", v === 70 && "bg-status-blue/15 font-medium")}>
                          {formatVnNumber(row.val(v), 1)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="text-xs text-muted-foreground">
              *Cột 70 km/h nội suy bậc nhất giữa 60 km/h và 80 km/h theo quy định dưới Bảng 17 TCVN 5729:2012.
            </p>
          </TabsContent>

          <TabsContent value="bang12" className="mt-3">
            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Bảng 12 TCVN 5729:2012 Đường cong đứng đường nhánh">
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-64">Bảng 12 — Chỉ tiêu đường cong đứng (m)</TableHead>
                    <TableHead className="text-right">80</TableHead>
                    <TableHead className="bg-status-blue/30 text-right text-status-blue-foreground">70*</TableHead>
                    <TableHead className="text-right">60</TableHead>
                    <TableHead className="text-right">50</TableHead>
                    <TableHead className="text-right">40</TableHead>
                    <TableHead className="text-right">35</TableHead>
                    <TableHead className="text-right">30</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[
                    { label: "R cong đứng lồi — Thông thường", k: "crestNormal" as const },
                    { label: "R cong đứng lồi — Giới hạn thấp", k: "crestLimit" as const },
                    { label: "R cong đứng lõm — Thông thường", k: "sagNormal" as const },
                    { label: "R cong đứng lõm — Giới hạn thấp", k: "sagLimit" as const },
                    { label: "Chiều dài tối thiểu — Thông thường", k: "lenNormal" as const },
                    { label: "Chiều dài tối thiểu — Giới hạn thấp", k: "lenLimit" as const },
                  ].map((row) => (
                    <TableRow key={row.label}>
                      <TableCell className="font-medium">{row.label}</TableCell>
                      {[80, 70, 60, 50, 40, 35, 30].map((v) => {
                        const value =
                          v === 70
                            ? ramp70.verticalCurve[row.k]
                            : RAMP_BASE_DATA[v as (typeof RAMP_BASE_SPEEDS)[number]].verticalCurve[row.k]
                        return (
                          <TableCell key={v} className={cn("text-right tabular-nums", v === 70 && "bg-status-blue/15 font-medium")}>
                            {formatVnNumber(value, 1)}
                          </TableCell>
                        )
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Chú thích 11: Trừ trường hợp đặc biệt khó khăn đều nên sử dụng từ trị số thông thường trở lên.
            </p>
          </TabsContent>

          <TabsContent value="bang13" className="mt-3 space-y-2">
            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Bảng 13 TCVN 5729:2012 Siêu cao đường nhánh">
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-center">80 km/h</TableHead>
                    <TableHead className="text-center">60 km/h</TableHead>
                    <TableHead className="text-center">50 km/h</TableHead>
                    <TableHead className="text-center">40 km/h</TableHead>
                    <TableHead className="text-center">35 km/h</TableHead>
                    <TableHead className="text-center">30 km/h</TableHead>
                    <TableHead className="min-w-44 text-center">Siêu cao (%)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {RAMP_TABLE_13_ORIGINAL_DISPLAY.map((row) => (
                    <TableRow key={row.isc}>
                      {([80, 60, 50, 40, 35, 30] as const).map((v) => (
                        <TableCell
                          key={v}
                          className={cn(
                            "text-center tabular-nums",
                            row[v].includes("*") && "bg-status-orange/35 font-medium text-status-orange-foreground",
                          )}
                        >
                          {row[v]}
                        </TableCell>
                      ))}
                      <TableCell className="whitespace-normal text-center font-semibold">{row.isc}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <div className="space-y-1 text-xs text-muted-foreground">
              <p>
                <strong>*Ghi chú cột 35 km/h (hàng 6~7%):</strong> Bản in gốc TCVN 5729:2012 in trùng <code>90 ~ 110</code> với hàng 5~6% (bỏ trống khoảng 60~90 m). Công cụ tra cứu &amp; nội suy hiệu chỉnh mốc biên liên tục thành <strong>60 ~ 90 m</strong> (khớp file Excel gốc).
              </p>
              <p>
                <strong>**Ghi chú cột 50 km/h (hàng 3% &amp; 2%):</strong> Bản in gốc TCVN 5729:2012 ghi <code>410 ~ 590</code> ở hàng 3% nhưng lại ghi <code>&gt; 500</code> ở hàng 2%. Công cụ tra cứu áp dụng theo mốc biên file Excel gốc: <strong>410 ~ 500 m → 3%</strong> và <strong>&gt; 500 m → 2%</strong>.
              </p>
            </div>
          </TabsContent>

          <TabsContent value="bang14-15" className="mt-3 space-y-4">
            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Bảng 14 TCVN 5729:2012 Mức độ biến đổi dần siêu cao">
                <TableHeader>
                  <TableRow>
                    <TableHead>Bảng 14 — Tốc độ nhánh (km/h)</TableHead>
                    <TableHead className="text-center">1 làn — Mép mặt đường</TableHead>
                    <TableHead className="text-center">1 làn — Tim đường</TableHead>
                    <TableHead className="text-center">2 làn — Mép mặt đường</TableHead>
                    <TableHead className="text-center">2 làn — Tim đường</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {([80, 70, 60, 50, 40] as const).map((v) => {
                    const rates = v === 70 ? ramp70.transitionRateN : RAMP_BASE_DATA[v].transitionRateN
                    return (
                      <TableRow key={v} className={v === 70 ? "bg-status-blue/15" : undefined}>
                        <TableCell className="font-medium tabular-nums">
                          {v === 40 ? "≤ 40" : v === 70 ? "70* (nội suy)" : String(v)}
                        </TableCell>
                        <TableCell className="text-center tabular-nums">1/{formatVnNumber(rates["1-lan-mep"], 1)}</TableCell>
                        <TableCell className="text-center tabular-nums">1/{formatVnNumber(rates["1-lan-tim"], 1)}</TableCell>
                        <TableCell className="text-center tabular-nums">1/{formatVnNumber(rates["2-lan-mep"], 1)}</TableCell>
                        <TableCell className="text-center tabular-nums">1/{formatVnNumber(rates["2-lan-tim"], 1)}</TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Bảng 15 TCVN 5729:2012 Mức độ biến đổi tối thiểu khi độ dốc ngang bằng 0%">
                <TableHeader>
                  <TableRow>
                    <TableHead>Bảng 15 — Vị trí trục xoay nâng siêu cao (khi i = 0%)</TableHead>
                    <TableHead className="text-center">Làn xe đơn một chiều</TableHead>
                    <TableHead className="text-center">Làn xe đôi (không tách riêng)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">Tim phần xe chạy</TableCell>
                    <TableCell className="text-center tabular-nums">1/{RAMP_ZERO_SLOPE_MIN_RATE["1-lan-tim"]}</TableCell>
                    <TableCell className="text-center tabular-nums">1/{RAMP_ZERO_SLOPE_MIN_RATE["2-lan-tim"]}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Mép mặt đường</TableCell>
                    <TableCell className="text-center tabular-nums">1/{RAMP_ZERO_SLOPE_MIN_RATE["1-lan-mep"]}</TableCell>
                    <TableCell className="text-center tabular-nums">1/{RAMP_ZERO_SLOPE_MIN_RATE["2-lan-mep"]}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
            <p className="text-xs text-muted-foreground">
              Chú thích 12: Đoạn nối siêu cao được bố trí trùng với đoạn chuyển tiếp Clôtôít. Chọn chiều dài theo trị số lớn hơn giữa kết quả tính từ Bảng 10 và Bảng 14.
            </p>
          </TabsContent>

          <TabsContent value="bang16" className="mt-3 space-y-3">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="overflow-hidden rounded-lg border">
                <Table aria-label="Bảng 16 Mở rộng đường nhánh 1 làn">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Đường nhánh 1 làn 1 chiều — Bán kính R (m)</TableHead>
                      <TableHead className="text-right">Mở rộng (m)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {RAMP_WIDENING_1_LANE.map((row) => (
                      <TableRow key={row.range}>
                        <TableCell className="tabular-nums">{row.range}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {row.value.toFixed(2).replace(".", ",")}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="overflow-hidden rounded-lg border">
                <Table aria-label="Bảng 16 Mở rộng đường nhánh 2 làn">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Đường nhánh 2 làn — Bán kính R (m)</TableHead>
                      <TableHead className="text-right">Mở rộng (m)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {RAMP_WIDENING_2_LANES.map((row) => (
                      <TableRow key={row.range}>
                        <TableCell className="tabular-nums">{row.range}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">
                          {row.value.toFixed(2).replace(".", ",")}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              <strong>Mục 6.14 TCVN 5729:2012:</strong> Mặt đường nhánh 1 chiều trên đoạn thẳng tối thiểu 4,00 m (thêm dải an toàn 2,0 m phía phải và 1,0 m lề trồng cỏ mỗi bên); đường nhánh 2 chiều tối thiểu 7,0 m (thêm mỗi bên 1,0 m dải an toàn và 0,75 m lề cỏ). Độ mở rộng Bảng 16 là phần mở rộng thêm của phần xe chạy chính.
            </p>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
})

function RampSubHeaders({
  active,
  interpolated,
  lengthLabel,
}: {
  active: boolean
  interpolated: boolean
  lengthLabel: string
}) {
  const tone = active
    ? "bg-primary/10 text-primary"
    : interpolated
      ? "bg-status-blue/20 text-status-blue-foreground"
      : ""
  return (
    <>
      <TableHead className={cn("text-center text-xs", tone)}>isc</TableHead>
      <TableHead className={cn("border-r text-right text-xs last:border-r-0", tone)}>{lengthLabel}</TableHead>
    </>
  )
}

function RampEmptyCells({ active, interpolated }: { active: boolean; interpolated: boolean }) {
  const tone = active ? "bg-primary/5" : interpolated ? "bg-status-blue/10" : ""
  return (
    <>
      <TableCell className={cn("text-center text-muted-foreground/60", tone)}>—</TableCell>
      <TableCell className={cn("border-r text-right text-muted-foreground/60", tone)}>—</TableCell>
    </>
  )
}

function RampValueCells({
  active,
  interpolated,
  isc,
  length,
}: {
  active: boolean
  interpolated: boolean
  isc: string
  length: string
}) {
  const tone = active ? "bg-primary/5" : interpolated ? "bg-status-blue/10" : ""
  return (
    <>
      <TableCell className={cn("text-center tabular-nums", tone)}>{isc}</TableCell>
      <TableCell className={cn("border-r text-right tabular-nums", tone)}>{length}</TableCell>
    </>
  )
}
