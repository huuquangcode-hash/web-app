"use client"

import {
  AlertTriangleIcon,
  CalculatorIcon,
  CheckCircle2Icon,
  DropletsIcon,
  InfoIcon,
  PlusIcon,
  RotateCcwIcon,
  RulerIcon,
  TablePropertiesIcon,
  XIcon,
} from "lucide-react"
import { memo, useDeferredValue, useMemo, useState } from "react"

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

import {
  calculateMainlineCurve,
  DEFAULT_MAINLINE_RADII,
  formatVnNumber,
  MAINLINE_CROSS_SECTION,
  MAINLINE_GRADES,
  MAINLINE_INTERCHANGE_TABLE,
  MAINLINE_MAX_GRADE_LENGTH,
  MAINLINE_STANDARDS,
  type MainlineGrade,
} from "../data/expressway-standards"
import { MainlineDiagrams } from "./expressway-diagrams"
import { NumericInput } from "./numeric-input"

function formatIsc(value: number, decimals = 1) {
  const formatted = formatVnNumber(Math.abs(value), decimals)
  if (value > 0) return `+${formatted}%`
  if (value < 0) return `-${formatted}%`
  return "0,0%"
}

export function ExpresswayMainlinePanel() {
  const [grade, setGrade] = useState<MainlineGrade>(100)
  const [radiusInput, setRadiusInput] = useState("1000")
  const [radii, setRadii] = useState<number[]>(() => [...DEFAULT_MAINLINE_RADII])
  const [newRadiusInput, setNewRadiusInput] = useState("")
  const [showClothoidCol, setShowClothoidCol] = useState(true)
  const [onlyValidForGrade, setOnlyValidForGrade] = useState(false)

  const parsedRadius = radiusInput.trim() === "" ? NaN : Number(radiusInput.replace(",", "."))
  const deferredRadius = useDeferredValue(parsedRadius)
  const standard = MAINLINE_STANDARDS[grade]
  const result = useMemo(() => calculateMainlineCurve(grade, parsedRadius), [grade, parsedRadius])

  function handleAddRadius() {
    const val = Number(newRadiusInput.replace(",", "."))
    if (!Number.isFinite(val) || val <= 0) return
    setRadii((prev) => (prev.includes(val) ? prev : [...prev, val].sort((a, b) => a - b)))
    setNewRadiusInput("")
  }

  function handleRemoveRadius(target: number) {
    setRadii((prev) => prev.filter((r) => r !== target))
  }

  return (
    <div className="space-y-4">
      {/* 1. Tra cứu & nội suy nhanh */}
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalculatorIcon className="size-4 text-primary" />
                Tra cứu &amp; nội suy nhanh tuyến chính đường cao tốc
              </CardTitle>
              <CardDescription className="mt-1">
                Nội suy siêu cao bậc nhất theo 1/R làm tròn 0,5% (Mục 7.4.1) và chiều dài Clôtôít theo R (Mục 7.5.2 — TCVN 5729:2012 &amp; QCVN 117:2024/BGTVT).
              </CardDescription>
            </div>
            <Badge variant="secondary" className="bg-status-orange text-status-orange-foreground">
              Cấp {grade} km/h
            </Badge>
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
                <span className="text-sm font-semibold text-foreground">Nhập thông số thiết kế</span>
              </div>
              <span className="text-xs text-muted-foreground">Bấm vào ô số sẽ tự bôi đen để nhập nhanh</span>
            </div>

            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-2 lg:col-span-5">
                <Label className="font-semibold">Cấp tốc độ thiết kế Vtk (km/h)</Label>
                <div className="grid grid-cols-4 gap-2">
                  {MAINLINE_GRADES.map((g) => (
                    <Button
                      key={g}
                      type="button"
                      size="default"
                      variant={grade === g ? "default" : "outline"}
                      onClick={() => setGrade(g)}
                      className={cn("h-10 font-semibold tabular-nums", grade !== g && "bg-card")}
                    >
                      Cấp {g}
                    </Button>
                  ))}
                </div>
                {standard.qcvnNote && (
                  <p className="text-xs text-muted-foreground">{standard.qcvnNote}.</p>
                )}
              </div>

              <div className="space-y-2 lg:col-span-7">
                <Label htmlFor="mainline-radius" className="font-semibold">
                  Bán kính cong nằm thiết kế R (m)
                </Label>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-44">
                    <NumericInput
                      id="mainline-radius"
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
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: `Rmin (${standard.rMin8})`, value: standard.rMin8 },
                      { label: `Rtt (${standard.rNormal5})`, value: standard.rNormal5 },
                      { label: `R +2% (${standard.rPlus2})`, value: standard.rPlus2 },
                      { label: `R -2% (${standard.rMinus2})`, value: standard.rMinus2 },
                    ].map((preset) => (
                      <Button
                        key={preset.label}
                        type="button"
                        size="sm"
                        variant={parsedRadius === preset.value ? "secondary" : "outline"}
                        onClick={() => setRadiusInput(String(preset.value))}
                        className={cn("tabular-nums", parsedRadius !== preset.value && "bg-card")}
                      >
                        {preset.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Khu vực 2: Kết quả cần tra (nổi bật) */}
          <div className="rounded-xl border border-primary/25 bg-muted/35 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex size-5 items-center justify-center rounded-full bg-status-green-foreground text-xs font-bold text-white dark:bg-status-green dark:text-status-green-foreground">
                  2
                </span>
                <span className="text-sm font-semibold text-foreground">Kết quả nội suy &amp; kiểm tra</span>
              </div>
              {result.valid && (
                <span className="text-xs font-medium text-muted-foreground tabular-nums">
                  Cấp {grade} km/h · R = {formatVnNumber(result.radius, 1)} m
                </span>
              )}
            </div>

            {!result.valid ? (
              <Alert variant="destructive">
                <AlertTriangleIcon className="size-4" />
                <AlertTitle>Không đạt yêu cầu bán kính tối thiểu</AlertTitle>
                <AlertDescription>{result.error}</AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  {/* KPI chính 1: Siêu cao */}
                  <div className="rounded-xl border border-primary/40 border-t-[3px] border-t-primary bg-card p-3.5 shadow-sm">
                    <p className="text-xs font-medium text-muted-foreground">Độ dốc siêu cao thiết kế (0,5%)</p>
                    <p className="mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-primary">
                      {formatIsc(result.iscRounded, 1)}
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                      Chưa làm tròn: <strong className="text-foreground">{formatIsc(result.iscRaw, 3)}</strong>
                      {result.superelevationZone === "no-superelevation" ? " (không nghiêng 1 mái)" : ""}
                    </p>
                  </div>

                  {/* KPI chính 2: Chiều dài chuyển tiếp */}
                  <div className="rounded-xl border border-primary/40 border-t-[3px] border-t-primary bg-card p-3.5 shadow-sm">
                    <p className="text-xs font-medium text-muted-foreground">Chiều dài chuyển tiếp tối thiểu (L)</p>
                    <p className="mt-1.5 text-3xl font-bold tracking-tight tabular-nums text-primary">
                      {formatVnNumber(result.transitionLength, 1)} <span className="text-lg font-semibold">m</span>
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {result.transitionLength === 0
                        ? "Không bắt buộc bố trí Clôtôít"
                        : result.radius >= standard.rRefRow9
                          ? `Mốc hàng 9 (R ≥ ${formatVnNumber(standard.rRefRow9, 0)} m)`
                          : "Nội suy bậc nhất theo R (Mục 7.5.2)"}
                    </p>
                  </div>

                  {/* KPI 3: Clôtôít A */}
                  <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-muted-foreground">Thông số Clôtôít A = √(R×L)</p>
                      <Badge
                        variant="outline"
                        className={cn(
                          "border-transparent text-[11px]",
                          result.clothoidStatus === "pass" && "bg-status-green text-status-green-foreground",
                          result.clothoidStatus === "acceptable-large-r" && "bg-status-blue text-status-blue-foreground",
                          result.clothoidStatus === "increase-l" && "bg-status-orange text-status-orange-foreground",
                          result.clothoidStatus === "no-transition" && "bg-status-neutral text-status-neutral-foreground",
                        )}
                      >
                        {result.clothoidStatus === "pass"
                          ? "Đạt"
                          : result.clothoidStatus === "acceptable-large-r"
                            ? "Chấp nhận"
                            : result.clothoidStatus === "increase-l"
                              ? "Nên tăng L"
                              : "Không yêu cầu"}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">
                      {result.clothoidA > 0 ? `${formatVnNumber(result.clothoidA, 1)} m` : "—"}
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      {result.clothoidMessage}
                      {result.clothoidStatus === "increase-l" && ` (L ≥ ${formatVnNumber(result.recommendedLForHalfR, 1)} m)`}
                    </p>
                  </div>

                  {/* KPI 4: Kmin */}
                  <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
                    <p className="text-xs font-medium text-muted-foreground">Chiều dài đường cong tối thiểu (Kmin)</p>
                    <p className="mt-1.5 text-2xl font-bold tracking-tight tabular-nums">
                      {formatVnNumber(result.minCurveLengthK, 1)} m
                    </p>
                    <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
                      max(1,67×Vtt = {formatVnNumber(1.67 * grade, 1)} m; 2L = {formatVnNumber(2 * result.transitionLength, 1)} m)
                    </p>
                  </div>
                </div>

                {/* Alerts */}
                {result.drainageMessage && (
                  <Alert
                    className={cn(
                      result.drainageSeverity === "mandatory"
                        ? "border-destructive/40 bg-status-red/60 text-status-red-foreground"
                        : "border-status-orange-foreground/30 bg-status-orange/60 text-status-orange-foreground",
                    )}
                  >
                    <DropletsIcon className="size-4" />
                    <AlertTitle>
                      {result.drainageSeverity === "mandatory"
                        ? "Cảnh báo thoát nước bắt buộc (|isc| < 1,0%)"
                        : "Lưu ý kiểm tra thoát nước mặt đường (|isc| < 2,0%)"}
                    </AlertTitle>
                    <AlertDescription className="text-current/90">{result.drainageMessage}</AlertDescription>
                  </Alert>
                )}

                {result.belowNormalRadius && (
                  <Alert className="border-status-orange-foreground/30 bg-status-orange/50 text-status-orange-foreground">
                    <AlertTriangleIcon className="size-4" />
                    <AlertTitle>Bán kính nhỏ hơn trị số thông thường</AlertTitle>
                    <AlertDescription className="text-current/90">
                      R = {formatVnNumber(result.radius, 0)} m nhỏ hơn R nhỏ nhất thông thường = {formatVnNumber(standard.rNormal5, 0)} m (Hàng 4 Bảng 4). Theo Mục 7.3.1–7.3.2 TCVN 5729:2012, chỉ áp dụng khi đặc biệt khó khăn về kinh tế kỹ thuật.
                    </AlertDescription>
                  </Alert>
                )}

                {!result.drainageMessage && !result.belowNormalRadius && result.clothoidStatus === "pass" && (
                  <Alert className="border-status-green-foreground/25 bg-status-green/45 text-status-green-foreground">
                    <CheckCircle2Icon className="size-4" />
                    <AlertTitle>Thông số đường cong nằm đạt yêu cầu khuyến nghị</AlertTitle>
                    <AlertDescription className="text-current/90">
                      Bán kính R ≥ R thông thường, độ dốc siêu cao đảm bảo thoát nước và thông số Clôtôít thỏa mãn R/2 ≤ A ≤ R (Mục 7.5.3 TCVN 5729:2012).
                    </AlertDescription>
                  </Alert>
                )}

                {/* Hình ảnh minh họa động theo kết quả tra */}
                <MainlineDiagrams result={result} />
              </div>
            )}
          </div>

          {/* Mốc tham chiếu nhanh của cấp đang chọn */}
          <div className="rounded-lg border p-3">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-sm font-medium">
                <RulerIcon className="size-4 text-primary" />
                Mốc chỉ tiêu tham chiếu — Cấp {grade} km/h
              </p>
              <span className="text-xs text-muted-foreground">Ưu tiên QCVN 117:2024/BGTVT (kèm đối chiếu TCVN 5729:2012)</span>
            </div>
            <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-md bg-muted/40 p-2">
                <span className="text-muted-foreground">Rmin (+8%) / Rtt (+5%)</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatVnNumber(standard.rMin8, 0)} m / {formatVnNumber(standard.rNormal5, 0)} m
                </p>
              </div>
              <div className="rounded-md bg-muted/40 p-2">
                <span className="text-muted-foreground">R (+2%) / R (-2%)</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatVnNumber(standard.rPlus2, 0)} m / {formatVnNumber(standard.rMinus2, 0)} m
                </p>
              </div>
              <div className="rounded-md bg-muted/40 p-2">
                <span className="text-muted-foreground">Tầm nhìn dừng xe tối thiểu</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {standard.stoppingSightDistance} m
                  {standard.stoppingSightDistanceTcvn && (
                    <span className="ml-1 font-normal text-muted-foreground">(TCVN: {standard.stoppingSightDistanceTcvn} m)</span>
                  )}
                </p>
              </div>
              <div className="rounded-md bg-muted/40 p-2">
                <span className="text-muted-foreground">Dốc dọc max (lên / xuống)</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatVnNumber(standard.maxUpgrade, 1)}% / {formatVnNumber(standard.maxDowngrade, 1)}%
                  {standard.maxDowngradeTcvn && (
                    <span className="ml-1 font-normal text-muted-foreground">(TCVN: {formatVnNumber(standard.maxDowngradeTcvn, 1)}%)</span>
                  )}
                </p>
              </div>
              <div className="rounded-md bg-muted/40 p-2">
                <span className="text-muted-foreground">R đứng lồi (giới hạn / thông thường)</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatVnNumber(standard.crestRadiusLimit, 0)} / {formatVnNumber(standard.crestRadiusNormal, 0)} m
                </p>
              </div>
              <div className="rounded-md bg-muted/40 p-2">
                <span className="text-muted-foreground">R đứng lõm (giới hạn / thông thường)</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {formatVnNumber(standard.sagRadiusLimit, 0)} / {formatVnNumber(standard.sagRadiusNormal, 0)} m
                  {standard.sagRadiusLimitTcvn && (
                    <span className="ml-1 font-normal text-muted-foreground">(TCVN gh: {formatVnNumber(standard.sagRadiusLimitTcvn, 0)} m)</span>
                  )}
                </p>
              </div>
              <div className="rounded-md bg-muted/40 p-2">
                <span className="text-muted-foreground">L cong đứng (giới hạn / thông thường)</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {standard.verticalLengthLimit} m / {standard.verticalLengthNormal} m
                </p>
              </div>
              <div className="rounded-md bg-muted/40 p-2">
                <span className="text-muted-foreground">L chuyển tiếp (Rmin / Rtt / Hàng 9)</span>
                <p className="mt-0.5 font-semibold tabular-nums">
                  {standard.lMinAtRMin} / {standard.lNormalAtRNormal} / {standard.lRefRow9} m
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 2. Bảng tra đa bán kính tuyến chính (memoized + deferred highlight để nhập liệu không trễ) */}
      <Card>
        <CardHeader className="border-b">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <TablePropertiesIcon className="size-4 text-primary" />
                Bảng tra nội suy đa bán kính — Tuyến chính (isc, L, A)
              </CardTitle>
              <CardDescription className="mt-1">
                Bấm vào một dòng để nạp bán kính R lên ô tra cứu nhanh. Ô có nền cam/đỏ nhạt đánh dấu vùng cần lưu ý hoặc cảnh báo thoát nước (|isc| &lt; 2%).
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <NumericInput
                  value={newRadiusInput}
                  onValueChange={setNewRadiusInput}
                  onEnter={handleAddRadius}
                  placeholder="Thêm R (m)…"
                  aria-label="Thêm bán kính tuyến chính"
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
                variant={showClothoidCol ? "secondary" : "outline"}
                onClick={() => setShowClothoidCol((prev) => !prev)}
              >
                {showClothoidCol ? "Ẩn cột A" : "Hiện cột A"}
              </Button>
              <Button
                type="button"
                size="sm"
                variant={onlyValidForGrade ? "secondary" : "outline"}
                onClick={() => setOnlyValidForGrade((prev) => !prev)}
              >
                {onlyValidForGrade ? `Đang lọc R ≥ ${standard.rMin8} m` : `Lọc theo Cấp ${grade}`}
              </Button>
              {radii.length !== DEFAULT_MAINLINE_RADII.length && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setRadii([...DEFAULT_MAINLINE_RADII])}
                >
                  <RotateCcwIcon className="size-3.5" />
                  Mặc định
                </Button>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <MainlineMultiRadiusTable
            radii={radii}
            grade={grade}
            selectedRadius={deferredRadius}
            showClothoidCol={showClothoidCol}
            onlyValidForGrade={onlyValidForGrade}
            onSelectRadius={(r) => setRadiusInput(String(r))}
            onRemoveRadius={handleRemoveRadius}
          />
        </CardContent>
      </Card>
    </div>
  )
}

const MainlineMultiRadiusTable = memo(function MainlineMultiRadiusTable({
  radii,
  grade,
  selectedRadius,
  showClothoidCol,
  onlyValidForGrade,
  onSelectRadius,
  onRemoveRadius,
}: {
  radii: number[]
  grade: MainlineGrade
  selectedRadius: number
  showClothoidCol: boolean
  onlyValidForGrade: boolean
  onSelectRadius: (r: number) => void
  onRemoveRadius: (r: number) => void
}) {
  const minR = MAINLINE_STANDARDS[grade].rMin8
  const rows = useMemo(() => {
    const sorted = [...radii].sort((a, b) => a - b)
    const filtered = onlyValidForGrade ? sorted.filter((r) => r >= minR) : sorted
    return filtered.map((r) => ({
      r,
      isCustom: !DEFAULT_MAINLINE_RADII.includes(r as (typeof DEFAULT_MAINLINE_RADII)[number]),
      cells: MAINLINE_GRADES.map((g) => ({ grade: g, calc: calculateMainlineCurve(g, r) })),
    }))
  }, [minR, onlyValidForGrade, radii])

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table aria-label="Bảng tra nội suy đa bán kính đường cao tốc">
        <TableHeader>
          <TableRow>
            <TableHead rowSpan={2} className="w-24 border-r text-center">
              Bán kính R (m)
            </TableHead>
            {MAINLINE_GRADES.map((g) => (
              <TableHead
                key={g}
                colSpan={showClothoidCol ? 3 : 2}
                className={cn(
                  "border-r text-center last:border-r-0",
                  g === grade && "bg-primary/15 text-primary",
                )}
              >
                Cấp {g} km/h
              </TableHead>
            ))}
            <TableHead rowSpan={2} className="w-10 text-center">
              <span className="sr-only">Xóa</span>
            </TableHead>
          </TableRow>
          <TableRow>
            {MAINLINE_GRADES.map((g) => (
              <SubHeaders key={g} active={g === grade} showA={showClothoidCol} />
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
                {cells.map(({ grade: g, calc }) => {
                  const activeCol = g === grade
                  if (!calc.valid) {
                    return <MainlineEmptyCells key={g} active={activeCol} showA={showClothoidCol} />
                  }
                  const drainageTone =
                    calc.drainageSeverity === "mandatory"
                      ? "bg-status-red/60 text-status-red-foreground font-medium"
                      : calc.drainageSeverity === "caution"
                        ? "bg-status-orange/45 text-status-orange-foreground"
                        : ""
                  return (
                    <MainlineValueCells
                      key={g}
                      active={activeCol}
                      showA={showClothoidCol}
                      isc={formatIsc(calc.iscRounded, 1)}
                      length={formatVnNumber(calc.transitionLength, 1)}
                      clothoidA={calc.clothoidA > 0 ? formatVnNumber(calc.clothoidA, 1) : "—"}
                      drainageTone={drainageTone}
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

export const MainlineReferenceTables = memo(function MainlineReferenceTables() {
  return (
    <Card>
      <CardHeader className="border-b">
        <CardTitle className="flex items-center gap-2 text-base">
          <InfoIcon className="size-4 text-primary" />
          Các bảng tiêu chuẩn gốc — Tuyến chính đường bộ cao tốc
        </CardTitle>
        <CardDescription>
          Ưu tiên trị số theo QCVN 117:2024/BGTVT (hiệu lực 01/01/2025) và ghi chú đầy đủ các điểm đối chiếu, bổ sung từ TCVN 5729:2012.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs defaultValue="bang1-4">
          <TabsList className="flex h-auto flex-wrap justify-start gap-1">
            <TabsTrigger value="bang1-4">Bảng 1 QCVN &amp; Bảng 4 TCVN</TabsTrigger>
            <TabsTrigger value="mcn">Mặt cắt ngang (Mục 2.2 &amp; Bảng 1)</TabsTrigger>
            <TabsTrigger value="bang5-6">Bảng 5 &amp; Bảng 6 (Dốc dọc &amp; Cong đứng)</TabsTrigger>
            <TabsTrigger value="bang7">Bảng 7 (Phạm vi nút giao)</TabsTrigger>
          </TabsList>

          <TabsContent value="bang1-4" className="mt-3">
            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Bảng 1 QCVN 117:2024 và Bảng 4 TCVN 5729:2012">
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-72">Tên chỉ tiêu</TableHead>
                    <TableHead className="w-16 text-center">Đơn vị</TableHead>
                    <TableHead className="text-right">Cấp 120</TableHead>
                    <TableHead className="text-right">Cấp 100</TableHead>
                    <TableHead className="text-right">Cấp 80</TableHead>
                    <TableHead className="text-right">Cấp 60*</TableHead>
                    <TableHead className="min-w-52">Căn cứ &amp; đối chiếu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[
                    { label: "Độ dốc siêu cao lớn nhất isc không lớn hơn", unit: "%", v: [8, 8, 8, 8], src: "QCVN Bảng 1 & TCVN Bảng 4" },
                    { label: "Bán kính tối thiểu Rmin ứng với isc = +8%", unit: "m", v: [650, 450, 240, 140], src: "QCVN Bảng 1 & TCVN Bảng 4 (Hàng 3)" },
                    { label: "Bán kính nhỏ nhất thông thường ứng với isc = +5%", unit: "m", v: [1000, 650, 450, 250], src: "TCVN Bảng 4 (Hàng 4)" },
                    { label: "Bán kính tương ứng với isc = +2%", unit: "m", v: [3000, 2000, 1300, 700], src: "QCVN Bảng 1 & TCVN Bảng 4 (Hàng 5)" },
                    { label: "Bán kính tối thiểu không cần siêu cao isc = -2%", unit: "m", v: [5500, 4000, 2500, 1500], src: "QCVN Bảng 1 & TCVN Bảng 4 (Hàng 6)" },
                    { label: "Chiều dài tối thiểu đường cong chuyển tiếp ứng với Rmin", unit: "m", v: [210, 210, 170, 150], src: "QCVN Bảng 1 & TCVN Bảng 4 (Hàng 7)" },
                    { label: "Chiều dài đường cong chuyển tiếp ứng với R thông thường", unit: "m", v: [150, 150, 140, 90], src: "TCVN Bảng 4 (Hàng 8)" },
                    { label: "Chiều dài chuyển tiếp ứng với bán kính trong ngoặc", unit: "m", v: ["125 (1125)", "100 (900)", "75 (675)", "50 (450)"], src: "TCVN Bảng 4 (Hàng 9)" },
                    { label: "Tầm nhìn dừng xe tối thiểu", unit: "m", v: ["210", "160", "110", "75"], src: "Ưu tiên QCVN Bảng 1 (TCVN Cấp 120: 230 m)", diff: true },
                    { label: "Độ dốc dọc lên dốc lớn nhất", unit: "%", v: ["4", "5", "6", "6"], src: "QCVN Bảng 1 & TCVN Bảng 4" },
                    { label: "Độ dốc dọc xuống dốc lớn nhất", unit: "%", v: ["5,5", "6", "6", "6"], src: "Ưu tiên QCVN Bảng 1 (TCVN Cấp 100: 5,5%)", diff: true },
                    { label: "Bán kính đường cong đứng lồi tối thiểu giới hạn", unit: "m", v: [12000, 6000, 3000, 1500], src: "QCVN Bảng 1 & TCVN Bảng 4, 6" },
                    { label: "Bán kính đường cong đứng lồi tối thiểu thông thường", unit: "m", v: [17000, 10000, 4500, 2000], src: "QCVN Bảng 1 & TCVN Bảng 6" },
                    { label: "Bán kính đường cong đứng lõm tối thiểu giới hạn", unit: "m", v: [4000, 3000, 2000, 1000], src: "Ưu tiên QCVN Bảng 1 (TCVN Cấp 120: 5.000 m)", diff: true },
                    { label: "Bán kính đường cong đứng lõm tối thiểu thông thường", unit: "m", v: [6000, 4500, 3000, 1500], src: "QCVN Bảng 1 & TCVN Bảng 6" },
                    { label: "Chiều dài đường cong đứng tối thiểu giới hạn", unit: "m", v: [100, 85, 70, 50], src: "QCVN Bảng 1 & TCVN Bảng 6" },
                    { label: "Chiều dài đường cong đứng tối thiểu thông thường", unit: "m", v: [250, 210, 170, 120], src: "Bổ sung theo QCVN 117:2024 Bảng 1", diff: true },
                  ].map((row) => (
                    <TableRow key={row.label} className={row.diff ? "bg-status-blue/25" : undefined}>
                      <TableCell className="whitespace-normal font-medium">{row.label}</TableCell>
                      <TableCell className="text-center text-muted-foreground">{row.unit}</TableCell>
                      {row.v.map((val, idx) => (
                        <TableCell key={idx} className="text-right tabular-nums">
                          {typeof val === "number" ? formatVnNumber(val, 1) : val}
                        </TableCell>
                      ))}
                      <TableCell className="whitespace-normal text-xs text-muted-foreground">{row.src}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              *Theo Mục 1.4 QCVN 117:2024/BGTVT, tốc độ thiết kế 60 km/h (ghi trong ngoặc ở cột Cấp 80) cho phép áp dụng tại vị trí địa hình đặc biệt phức tạp hoặc có yếu tố quốc phòng, an ninh. Dốc dọc tối thiểu: 0,50% trên nền đào và đoạn chuyển tiếp có dốc ngang &lt; 1,0%; 0,30% trong hầm.
            </p>
          </TabsContent>

          <TabsContent value="mcn" className="mt-3">
            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Mặt cắt ngang tiêu chuẩn đường cao tốc 4 làn xe">
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-64">Yếu tố mặt cắt ngang (m)</TableHead>
                    <TableHead className="text-right">Cấp 120</TableHead>
                    <TableHead className="text-right">Cấp 100</TableHead>
                    <TableHead className="text-right">Cấp 80</TableHead>
                    <TableHead className="text-right">Cấp 60</TableHead>
                    <TableHead className="min-w-44">Căn cứ</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[
                    { label: "Chiều rộng 1 làn xe chạy tối thiểu", k: "laneWidth" as const, src: "QCVN Mục 2.2.1 & TCVN Bảng 1" },
                    { label: "Phần xe chạy 2 làn mỗi chiều", k: "carriageway2Lanes" as const, src: "TCVN Bảng 1" },
                    { label: "Làn dừng xe khẩn cấp tối thiểu", k: "emergencyLane" as const, src: "QCVN Mục 2.2.2 & TCVN Bảng 1" },
                    { label: "Dải an toàn phía trong (hai bên dải phân cách giữa)", k: "innerSafetyStrip" as const, src: "QCVN Mục 2.2.3.1 & TCVN Bảng 1" },
                    { label: "Dải an toàn bên trái khi bố trí 2 nền riêng biệt", k: "separateLeftSafetyStrip" as const, src: "QCVN Mục 2.2.3.2 & TCVN Chú thích 3" },
                    { label: "Chiều rộng lề đất trồng cỏ tối thiểu", k: "grassShoulder" as const, src: "QCVN Mục 2.2.4 & TCVN Bảng 1" },
                    { label: "Nền đường 4 làn — DPC có lớp phủ, không trụ (DPC 0,75/0,50 m)", k: "roadbedPavedNoPier" as const, src: "TCVN Bảng 1 (loại 1)" },
                    { label: "Nền đường 4 làn — DPC có lớp phủ, có trụ (DPC 1,50 m)", k: "roadbedPavedWithPier" as const, src: "TCVN Bảng 1 (loại 2)" },
                    { label: "Nền đường 4 làn — DPC không lớp phủ (DPC 3,00 m)", k: "roadbedUnpavedMedian" as const, src: "TCVN Bảng 1 (loại 3)" },
                  ].map((row) => (
                    <TableRow key={row.label}>
                      <TableCell className="whitespace-normal font-medium">{row.label}</TableCell>
                      {([120, 100, 80, 60] as const).map((g) => (
                        <TableCell key={g} className="text-right tabular-nums">
                          {MAINLINE_CROSS_SECTION[g][row.k].toFixed(2).replace(".", ",")}
                        </TableCell>
                      ))}
                      <TableCell className="whitespace-normal text-xs text-muted-foreground">{row.src}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Theo QCVN 117:2024 Mục 2.1.2, đường bộ cao tốc có quy mô tối thiểu 04 làn xe chạy (02 làn mỗi chiều) và bố trí làn dừng xe khẩn cấp liên tục (trừ cầu có nhịp ≥ 150 m, cầu có trụ cao ≥ 50 m, hầm, đoạn có làn tăng/giảm tốc hoặc làn phụ leo dốc).
            </p>
          </TabsContent>

          <TabsContent value="bang5-6" className="mt-3 space-y-4">
            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Bảng 5 TCVN 5729:2012 Chiều dài dốc tối đa">
                <TableHeader>
                  <TableRow>
                    <TableHead>Bảng 5 — Độ dốc dọc (%)</TableHead>
                    <TableHead className="text-right">Cấp 120 (m)</TableHead>
                    <TableHead className="text-right">Cấp 100 (m)</TableHead>
                    <TableHead className="text-right">Cấp 80 (m)</TableHead>
                    <TableHead className="text-right">Cấp 60 (m)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {MAINLINE_MAX_GRADE_LENGTH.map((row) => (
                    <TableRow key={row.gradePercent}>
                      <TableCell className="font-medium tabular-nums">{row.gradePercent}%</TableCell>
                      {([120, 100, 80, 60] as const).map((g) => (
                        <TableCell key={g} className="text-right tabular-nums">
                          {row.values[g] !== null ? formatVnNumber(row.values[g], 0) : "—"}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Bảng 6 TCVN 5729:2012 Đường cong đứng tuyến chính">
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-64">Bảng 6 — Đường cong đứng (trong ngoặc là trị số thị giác)</TableHead>
                    <TableHead className="text-right">Cấp 120 (m)</TableHead>
                    <TableHead className="text-right">Cấp 100 (m)</TableHead>
                    <TableHead className="text-right">Cấp 80 (m)</TableHead>
                    <TableHead className="text-right">Cấp 60 (m)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  <TableRow>
                    <TableCell className="font-medium">R đứng lồi — Tối thiểu giới hạn</TableCell>
                    {([120, 100, 80, 60] as const).map((g) => (
                      <TableCell key={g} className="text-right tabular-nums">
                        {formatVnNumber(MAINLINE_STANDARDS[g].crestRadiusLimit, 0)}
                      </TableCell>
                    ))}
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">R đứng lồi — Thông thường (thị giác TCVN)</TableCell>
                    {([120, 100, 80, 60] as const).map((g) => (
                      <TableCell key={g} className="text-right tabular-nums">
                        {formatVnNumber(MAINLINE_STANDARDS[g].crestRadiusNormal, 0)} ({formatVnNumber(MAINLINE_STANDARDS[g].crestRadiusVisualTcvn, 0)})
                      </TableCell>
                    ))}
                  </TableRow>
                  <TableRow className="bg-status-blue/25">
                    <TableCell className="font-medium">R đứng lõm — Tối thiểu giới hạn (ưu tiên QCVN)</TableCell>
                    {([120, 100, 80, 60] as const).map((g) => (
                      <TableCell key={g} className="text-right tabular-nums">
                        {formatVnNumber(MAINLINE_STANDARDS[g].sagRadiusLimit, 0)}
                        {MAINLINE_STANDARDS[g].sagRadiusLimitTcvn && (
                          <span className="ml-1 text-xs text-muted-foreground">
                            (TCVN: {formatVnNumber(MAINLINE_STANDARDS[g].sagRadiusLimitTcvn!, 0)})
                          </span>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">R đứng lõm — Thông thường (thị giác TCVN)</TableCell>
                    {([120, 100, 80, 60] as const).map((g) => (
                      <TableCell key={g} className="text-right tabular-nums">
                        {formatVnNumber(MAINLINE_STANDARDS[g].sagRadiusNormal, 0)} ({formatVnNumber(MAINLINE_STANDARDS[g].sagRadiusVisualTcvn, 0)})
                      </TableCell>
                    ))}
                  </TableRow>
                  <TableRow>
                    <TableCell className="font-medium">Chiều dài đường cong đứng — Giới hạn / Thông thường (QCVN)</TableCell>
                    {([120, 100, 80, 60] as const).map((g) => (
                      <TableCell key={g} className="text-right tabular-nums">
                        {MAINLINE_STANDARDS[g].verticalLengthLimit} / {MAINLINE_STANDARDS[g].verticalLengthNormal}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="bang7" className="mt-3">
            <div className="overflow-hidden rounded-lg border">
              <Table aria-label="Bảng 7 TCVN 5729:2012 Tuyến chính trong phạm vi nút giao">
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-72">Bảng 7 — Chỉ tiêu tuyến chính trong phạm vi nút giao liên thông</TableHead>
                    <TableHead className="w-16 text-center">Đơn vị</TableHead>
                    <TableHead className="text-right">Cấp 120</TableHead>
                    <TableHead className="text-right">Cấp 100</TableHead>
                    <TableHead className="text-right">Cấp 80</TableHead>
                    <TableHead className="text-right">Cấp 60</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {MAINLINE_INTERCHANGE_TABLE.map((row) => (
                    <TableRow key={row.label}>
                      <TableCell className="whitespace-normal font-medium">{row.label}</TableCell>
                      <TableCell className="text-center text-muted-foreground">{row.unit}</TableCell>
                      {([120, 100, 80, 60] as const).map((g) => (
                        <TableCell key={g} className="text-right tabular-nums">
                          {formatVnNumber(row.values[g], 1)}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
})

function SubHeaders({ active, showA }: { active: boolean; showA: boolean }) {
  return (
    <>
      <TableHead className={cn("text-right text-xs", active && "bg-primary/10 text-primary")}>isc (%)</TableHead>
      <TableHead className={cn("text-right text-xs", !showA && "border-r last:border-r-0", active && "bg-primary/10 text-primary")}>
        L (m)
      </TableHead>
      {showA && (
        <TableHead className={cn("border-r text-right text-xs last:border-r-0", active && "bg-primary/10 text-primary")}>
          A (m)
        </TableHead>
      )}
    </>
  )
}

function MainlineEmptyCells({ active, showA }: { active: boolean; showA: boolean }) {
  return (
    <>
      <TableCell className={cn("text-right text-muted-foreground/60", active && "bg-primary/5")}>—</TableCell>
      <TableCell className={cn("text-right text-muted-foreground/60", !showA && "border-r", active && "bg-primary/5")}>—</TableCell>
      {showA && <TableCell className={cn("border-r text-right text-muted-foreground/60", active && "bg-primary/5")}>—</TableCell>}
    </>
  )
}

function MainlineValueCells({
  active,
  showA,
  isc,
  length,
  clothoidA,
  drainageTone,
}: {
  active: boolean
  showA: boolean
  isc: string
  length: string
  clothoidA: string
  drainageTone: string
}) {
  return (
    <>
      <TableCell className={cn("text-right tabular-nums", active && "bg-primary/5", drainageTone)}>{isc}</TableCell>
      <TableCell className={cn("text-right tabular-nums", !showA && "border-r", active && "bg-primary/5")}>{length}</TableCell>
      {showA && (
        <TableCell className={cn("border-r text-right tabular-nums text-muted-foreground", active && "bg-primary/5")}>
          {clothoidA}
        </TableCell>
      )}
    </>
  )
}
