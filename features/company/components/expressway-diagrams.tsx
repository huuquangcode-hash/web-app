"use client"

import { CompassIcon, LayersIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

import {
  formatVnNumber,
  MAINLINE_CROSS_SECTION,
  RAMP_AXIS_TYPES,
  type MainlineCurveResult,
  type RampCurveResult,
} from "../data/expressway-standards"

function formatSignedIsc(value: number) {
  const abs = formatVnNumber(Math.abs(value), 1)
  if (value > 0) return `+${abs}%`
  if (value < 0) return `-${abs}%`
  return "0,0%"
}

/**
 * Mũi tên chỉ độ dốc song song với bề mặt đường + nhãn đặt ngay phía trên và song song mũi tên.
 * Mũi tên luôn chỉ từ (xStart, yStart) đến (xEnd, yEnd); chữ luôn giữ thuận chiều đọc (không bị lộn ngược).
 */
function ParallelSlopeArrow({
  xStart,
  yStart,
  xEnd,
  yEnd,
  label,
  markerId,
}: {
  xStart: number
  yStart: number
  xEnd: number
  yEnd: number
  label: string
  markerId: string
}) {
  const mx = (xStart + xEnd) / 2
  const my = (yStart + yEnd) / 2
  // Góc để chữ luôn đọc từ trái sang phải (dx dương)
  const dx = xEnd >= xStart ? xEnd - xStart : xStart - xEnd
  const dy = xEnd >= xStart ? yEnd - yStart : yStart - yEnd
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI

  return (
    <g>
      <line
        x1={xStart}
        y1={yStart}
        x2={xEnd}
        y2={yEnd}
        className="stroke-primary"
        strokeWidth="1.6"
        markerEnd={`url(#${markerId})`}
      />
      <text
        x={0}
        y={-6}
        textAnchor="middle"
        transform={`translate(${mx.toFixed(1)}, ${my.toFixed(1)}) rotate(${angleDeg.toFixed(2)})`}
        className="fill-primary text-[10.5px] font-bold"
      >
        {label}
      </text>
    </g>
  )
}

/**
 * Bộ 2 sơ đồ kỹ thuật động cho Tuyến chính cao tốc:
 * 1) Mặt bằng tuyến: Đoạn thẳng – Clôtôít L – Cung tròn R (mũi tên & chữ cong theo tuyến)
 * 2) Mặt cắt ngang siêu cao (Hình 2 & Hình 3 TCVN 5729:2012, Mục 2.2 QCVN 117:2024)
 */
export function MainlineDiagrams({ result }: { result: Extract<MainlineCurveResult, { valid: true }> }) {
  const cross = MAINLINE_CROSS_SECTION[result.standard.grade]
  const hasTransition = result.transitionLength > 0
  const isNormalCrown = result.superelevationZone === "no-superelevation"

  // Tổng kích thước theo Bảng 1 TCVN 5729:2012 (loại 1: DPC có lớp phủ, không trụ)
  const medianWidth = result.standard.grade >= 100 ? 2.25 : 1.5
  const totalCarriageway = cross.carriageway2Lanes * 2 // 15,0 m hoặc 14,0 m
  const totalPavedWidth = cross.roadbedPavedNoPier - cross.grassShoulder * 2 // 23,25 m hoặc 20,50 m
  const totalRoadbed = cross.roadbedPavedNoPier // 24,75 m hoặc 22,00 m

  // Phóng đại độ dốc siêu cao để dễ quan sát (tối đa ±8% -> ±30px trên nửa mặt cắt)
  const slopeClamped = Math.max(-8, Math.min(8, result.iscRounded))
  const visualDrop = isNormalCrown ? 0 : (slopeClamped / 8) * 30

  // Tọa độ mặt cắt ngang tuyến chính (viewBox 520 x 248), bụng bên trái, lưng bên phải
  const centerX = 260
  const baseY = 108
  const medianHalf = 14
  const halfRoad = 128
  const emergencyW = 42
  const grassW = 24

  const leftRoadX = centerX - halfRoad
  const rightRoadX = centerX + halfRoad
  const leftMedianX = centerX - medianHalf
  const rightMedianX = centerX + medianHalf

  // Cao độ tại từng điểm theo mặt nghiêng 1 mái (dốc về trái = bụng) hoặc 2 mái mui luyện
  const yAtRoad = (x: number) => {
    if (isNormalCrown) {
      const dist = Math.max(0, Math.abs(x - centerX) - medianHalf)
      const span = halfRoad - medianHalf
      return baseY + (dist / span) * 11
    }
    const ratio = (x - centerX) / halfRoad // -1 ở mép trái (bụng), +1 ở mép phải (lưng)
    return baseY - ratio * visualDrop
  }

  const leftRoadY = yAtRoad(leftRoadX)
  const leftMedianY = yAtRoad(leftMedianX)
  const rightMedianY = yAtRoad(rightMedianX)
  const rightRoadY = yAtRoad(rightRoadX)

  // Làn dừng khẩn cấp (Mục 6.3.4): đường thẳng dốc 4%; đường cong phía bụng dốc = isc, phía lưng dốc 2% ra ngoài
  const leftEmgX = leftRoadX - emergencyW
  const rightEmgX = rightRoadX + emergencyW
  const leftEmgY = isNormalCrown ? leftRoadY + 7 : leftRoadY + (slopeClamped / 8) * 10
  const rightEmgY = isNormalCrown ? rightRoadY + 7 : rightRoadY + 5

  // Lề đất trồng cỏ 0,75m: luôn dốc 6% ra ngoài (Mục 6.4)
  const leftGrassX = leftEmgX - grassW
  const rightGrassX = rightEmgX + grassW
  const leftGrassY = leftEmgY + 8
  const rightGrassY = rightEmgY + 8

  const deckPath = isNormalCrown
    ? `M ${leftGrassX} ${leftGrassY} L ${leftEmgX} ${leftEmgY} L ${leftRoadX} ${leftRoadY} L ${leftMedianX} ${leftMedianY} L ${rightMedianX} ${rightMedianY} L ${rightRoadX} ${rightRoadY} L ${rightEmgX} ${rightEmgY} L ${rightGrassX} ${rightGrassY}`
    : `M ${leftGrassX} ${leftGrassY} L ${leftEmgX} ${leftEmgY} L ${leftRoadX} ${leftRoadY} L ${rightRoadX} ${rightRoadY} L ${rightEmgX} ${rightEmgY} L ${rightGrassX} ${rightGrassY}`

  const fillPath = `${deckPath} L ${rightGrassX + 14} ${rightGrassY + 24} L ${leftGrassX - 14} ${leftGrassY + 24} Z`

  // Tọa độ 2 mũi tên độ dốc ngắn đặt song song trên 2 phần mặt đường (trái & phải)
  const arrowOffset = 14
  const pad = 16
  // Phần mặt đường trái [leftRoadX + pad .. leftMedianX - pad]
  const lAx1 = leftMedianX - pad
  const lAx2 = leftRoadX + pad
  const lAy1 = yAtRoad(lAx1) - arrowOffset
  const lAy2 = yAtRoad(lAx2) - arrowOffset

  // Phần mặt đường phải [rightMedianX + pad .. rightRoadX - pad]
  const rAxLeft = rightMedianX + pad
  const rAxRight = rightRoadX - pad
  const rAyLeft = yAtRoad(rAxLeft) - arrowOffset
  const rAyRight = yAtRoad(rAxRight) - arrowOffset

  // Chiều mũi tên:
  // - Mui luyện: trái chỉ sang trái, phải chỉ sang phải
  // - Siêu cao isc > 0: cả 2 mũi tên chỉ về BỤNG (sang trái)
  // - Siêu cao isc < 0 (vùng hàng 5–6): cả 2 mũi tên chỉ về LƯNG (sang phải)
  // - isc = 0: hiển thị ngang
  const leftPointsRight = !isNormalCrown && result.iscRounded < 0
  const rightPointsRight = isNormalCrown || result.iscRounded < 0
  const slopeLabelText = isNormalCrown ? "2,0%" : formatSignedIsc(result.iscRounded)

  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {/* Sơ đồ 1: Mặt bằng đường cong nằm & Clôtôít */}
      <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <CompassIcon className="size-3.5 text-primary" />
            Minh họa mặt bằng — Đường cong tròn &amp; Clôtôít
          </p>
          <Badge variant="outline" className="text-[11px] tabular-nums">
            {hasTransition ? `A = ${formatVnNumber(result.clothoidA, 1)} m` : "Không cần Clôtôít"}
          </Badge>
        </div>

        <svg
          viewBox="0 0 520 248"
          className="h-auto w-full rounded-lg border border-border/60 bg-background/70"
          role="img"
          aria-label={`Minh họa mặt bằng tuyến chính bán kính R = ${result.radius} m, chiều dài chuyển tiếp L = ${result.transitionLength} m`}
        >
          <defs>
            <marker id="ml-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" className="text-primary" />
            </marker>
            {/* Cung đồng tâm phía trên để chữ "Cung tròn (Kmin ≥ ...)" uốn cong theo tuyến */}
            <path id="ml-arc-text-path" d="M 146 84 A 180 180 0 0 1 374 84" fill="none" />
          </defs>

          {/* Đường chuẩn đáy */}
          <line x1="20" y1="202" x2="500" y2="202" className="stroke-border/40" strokeWidth="0.75" strokeDasharray="3 3" />

          {/* Vùng nền mặt đường */}
          <path
            d="M 28 178 L 100 148 C 142 130, 165 104, 198 92 A 145 145 0 0 1 322 92 C 355 104, 378 130, 420 148 L 492 178"
            fill="none"
            className="stroke-muted"
            strokeWidth="26"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Đoạn thẳng 2 đầu */}
          <path d="M 28 178 L 100 148" fill="none" className="stroke-foreground/65" strokeWidth="3" strokeDasharray="6 4" />
          <path d="M 420 148 L 492 178" fill="none" className="stroke-foreground/65" strokeWidth="3" strokeDasharray="6 4" />

          {/* 2 đoạn Clôtôít */}
          <path
            d="M 100 148 C 142 130, 165 104, 198 92"
            fill="none"
            className={hasTransition ? "stroke-status-blue-foreground" : "stroke-primary/50"}
            strokeWidth="4"
          />
          <path
            d="M 322 92 C 355 104, 378 130, 420 148"
            fill="none"
            className={hasTransition ? "stroke-status-blue-foreground" : "stroke-primary/50"}
            strokeWidth="4"
          />

          {/* Cung tròn bán kính R (tâm hình học tại (260, 223.1), bán kính 145) */}
          <path d="M 198 92 A 145 145 0 0 1 322 92" fill="none" className="stroke-primary" strokeWidth="4.5" />

          {/* Đường gióng kéo dài ra cung kích thước đồng tâm */}
          <line x1="198" y1="92" x2="188" y2="71" className="stroke-primary/45" strokeWidth="1" strokeDasharray="3 2" />
          <line x1="322" y1="92" x2="332" y2="71" className="stroke-primary/45" strokeWidth="1" strokeDasharray="3 2" />

          {/* Mũi tên kích thước CONG đồng tâm theo tuyến (bán kính 166) */}
          <path
            d="M 189 74 A 166 166 0 0 1 331 74"
            fill="none"
            className="stroke-primary"
            strokeWidth="1.5"
            markerStart="url(#ml-arrow)"
            markerEnd="url(#ml-arrow)"
          />

          {/* Chữ chiều dài đường cong UỐN CONG theo tuyến */}
          <text className="fill-primary text-[11px] font-semibold">
            <textPath href="#ml-arc-text-path" startOffset="50%" textAnchor="middle">
              Cung tròn (Kmin ≥ {formatVnNumber(result.minCurveLengthK, 1)} m)
            </textPath>
          </text>

          {/* Tâm cong O & tia bán kính R */}
          <circle cx="260" cy="202" r="3.5" className="fill-primary" />
          <text x="268" y="213" className="fill-foreground text-[11px] font-semibold">
            Tâm O
          </text>
          <line x1="260" y1="202" x2="198" y2="92" className="stroke-muted-foreground/55" strokeWidth="1" strokeDasharray="4 3" />
          <line x1="260" y1="202" x2="322" y2="92" className="stroke-muted-foreground/55" strokeWidth="1" strokeDasharray="4 3" />
          <line
            x1="260"
            y1="202"
            x2="260"
            y2="84"
            className="stroke-primary"
            strokeWidth="1.6"
            markerEnd="url(#ml-arrow)"
          />

          {/* Nhãn R giữa tia bán kính */}
          <rect x="206" y="130" width="108" height="22" rx="6" className="fill-card stroke-primary/50" strokeWidth="1" />
          <text x="260" y="145" textAnchor="middle" className="fill-primary text-[11px] font-bold">
            R = {formatVnNumber(result.radius, 0)} m
          </text>

          {/* Điểm đặc trưng NĐ, TC, CT, NC */}
          {hasTransition && (
            <>
              <circle cx="100" cy="148" r="4" className="fill-status-blue-foreground" />
              <text x="91" y="138" textAnchor="end" className="fill-status-blue-foreground text-[10px] font-semibold">
                NĐ (TS)
              </text>
              <circle cx="420" cy="148" r="4" className="fill-status-blue-foreground" />
              <text x="429" y="138" textAnchor="start" className="fill-status-blue-foreground text-[10px] font-semibold">
                NC (ST)
              </text>
            </>
          )}
          <circle cx="198" cy="92" r="4.5" className="fill-primary" />
          <text x="184" y="90" textAnchor="end" className="fill-primary text-[10px] font-semibold">
            {hasTransition ? "TC (SC)" : "TĐ"}
          </text>
          <circle cx="322" cy="92" r="4.5" className="fill-primary" />
          <text x="336" y="90" textAnchor="start" className="fill-primary text-[10px] font-semibold">
            {hasTransition ? "CT (CS)" : "TC"}
          </text>

          {/* Nhãn chiều dài Clôtôít L hai bên */}
          {hasTransition ? (
            <>
              <rect x="48" y="96" width="96" height="22" rx="5" className="fill-status-blue stroke-status-blue-foreground/30" strokeWidth="1" />
              <text x="96" y="111" textAnchor="middle" className="fill-status-blue-foreground text-[10.5px] font-semibold">
                L = {formatVnNumber(result.transitionLength, 1)} m
              </text>
              <rect x="376" y="96" width="96" height="22" rx="5" className="fill-status-blue stroke-status-blue-foreground/30" strokeWidth="1" />
              <text x="424" y="111" textAnchor="middle" className="fill-status-blue-foreground text-[10.5px] font-semibold">
                L = {formatVnNumber(result.transitionLength, 1)} m
              </text>
            </>
          ) : (
            <>
              <rect x="148" y="170" width="224" height="20" rx="5" className="fill-status-green stroke-status-green-foreground/25" strokeWidth="1" />
              <text x="260" y="184" textAnchor="middle" className="fill-status-green-foreground text-[10.5px] font-semibold">
                R ≥ {formatVnNumber(result.standard.rMinus2, 0)} m: Không bắt buộc Clôtôít (L = 0 m)
              </text>
            </>
          )}

          {/* Nhãn đoạn thẳng */}
          <text x="46" y="198" className="fill-muted-foreground text-[10px]">
            Đoạn thẳng
          </text>
          <text x="474" y="198" textAnchor="end" className="fill-muted-foreground text-[10px]">
            Đoạn thẳng
          </text>

          {/* Chú giải đáy */}
          <g transform="translate(18, 228)" className="text-[9.5px]">
            <line x1="0" y1="4" x2="14" y2="4" className="stroke-status-blue-foreground" strokeWidth="3" />
            <text x="18" y="7" className="fill-muted-foreground">
              Clôtôít (L)
            </text>
            <line x1="82" y1="4" x2="96" y2="4" className="stroke-primary" strokeWidth="3" />
            <text x="100" y="7" className="fill-muted-foreground">
              Cung tròn (R)
            </text>
          </g>
        </svg>
      </div>

      {/* Sơ đồ 2: Mặt cắt ngang siêu cao tuyến chính */}
      <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <LayersIcon className="size-3.5 text-primary" />
            Minh họa mặt cắt ngang — Siêu cao &amp; cấu tạo (4 làn)
          </p>
          <Badge
            variant="outline"
            className={cn(
              "border-transparent text-[11px] tabular-nums",
              result.drainageSeverity === "mandatory"
                ? "bg-status-red text-status-red-foreground"
                : result.drainageSeverity === "caution"
                  ? "bg-status-orange text-status-orange-foreground"
                  : isNormalCrown
                    ? "bg-status-green text-status-green-foreground"
                    : "bg-status-orange text-status-orange-foreground",
            )}
          >
            {isNormalCrown ? "Mui luyện 2 mái (-2%)" : `Siêu cao isc = ${formatSignedIsc(result.iscRounded)}`}
          </Badge>
        </div>

        <svg
          viewBox="0 0 520 248"
          className="h-auto w-full rounded-lg border border-border/60 bg-background/70"
          role="img"
          aria-label={`Minh họa mặt cắt ngang siêu cao tuyến chính isc = ${formatSignedIsc(result.iscRounded)}, tổng mặt đường ${totalCarriageway} m, B nền ${totalRoadbed} m`}
        >
          <defs>
            <marker id="xs-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" className="text-primary" />
            </marker>
            <marker id="xs-dim" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" className="text-muted-foreground" />
            </marker>
          </defs>

          {/* Nhãn phía bụng & phía lưng đường cong */}
          <text x="20" y="20" className="fill-primary text-[10.5px] font-semibold">
            ◀ BỤNG ĐƯỜNG CONG
          </text>
          <text x="500" y="20" textAnchor="end" className="fill-muted-foreground text-[10.5px] font-medium">
            LƯNG ĐƯỜNG CONG ▶
          </text>

          {/* Đường ngang chuẩn tham chiếu */}
          <line x1="48" y1={baseY} x2="472" y2={baseY} className="stroke-muted-foreground/35" strokeWidth="1" strokeDasharray="4 4" />

          {/* Khối nền đắp mặt đường */}
          <path d={fillPath} className="fill-muted/70 stroke-border" strokeWidth="1" />

          {/* Phần xe chạy trái & phải */}
          <line x1={leftRoadX} y1={leftRoadY} x2={leftMedianX} y2={leftMedianY} className="stroke-primary" strokeWidth="4.5" />
          <line x1={rightMedianX} y1={rightMedianY} x2={rightRoadX} y2={rightRoadY} className="stroke-primary" strokeWidth="4.5" />

          {/* Dải giữa (gồm dải phân cách + 2 dải an toàn trong) */}
          <line x1={leftMedianX} y1={leftMedianY} x2={rightMedianX} y2={rightMedianY} className="stroke-muted-foreground" strokeWidth="4" />
          <line x1={centerX} y1={baseY - 46} x2={centerX} y2={baseY + 34} className="stroke-foreground/40" strokeWidth="1" strokeDasharray="5 3" />
          <rect x={centerX - 6} y={baseY - 9} width="12" height="9" rx="2" className="fill-muted-foreground/80" />
          <text x={centerX} y={baseY - 50} textAnchor="middle" className="fill-muted-foreground text-[9.5px] font-medium">
            Dải giữa ({medianWidth.toFixed(2).replace(".", ",")} m)
          </text>

          {/* Làn dừng xe khẩn cấp */}
          <line x1={leftEmgX} y1={leftEmgY} x2={leftRoadX} y2={leftRoadY} className="stroke-status-blue-foreground" strokeWidth="3.5" />
          <line x1={rightRoadX} y1={rightRoadY} x2={rightEmgX} y2={rightEmgY} className="stroke-status-blue-foreground" strokeWidth="3.5" />

          {/* Lề trồng cỏ 0,75m */}
          <line x1={leftGrassX} y1={leftGrassY} x2={leftEmgX} y2={leftEmgY} className="stroke-status-green-foreground" strokeWidth="3" />
          <line x1={rightEmgX} y1={rightEmgY} x2={rightGrassX} y2={rightGrassY} className="stroke-status-green-foreground" strokeWidth="3" />

          {/* 2 mũi tên độ dốc siêu cao chia riêng cho 2 phần mặt đường + thông số đặt trên và song song mũi tên */}
          <ParallelSlopeArrow
            xStart={leftPointsRight ? lAx2 : lAx1}
            yStart={leftPointsRight ? lAy2 : lAy1}
            xEnd={leftPointsRight ? lAx1 : lAx2}
            yEnd={leftPointsRight ? lAy1 : lAy2}
            label={slopeLabelText}
            markerId="xs-arrow"
          />
          <ParallelSlopeArrow
            xStart={rightPointsRight ? rAxLeft : rAxRight}
            yStart={rightPointsRight ? rAyLeft : rAyRight}
            xEnd={rightPointsRight ? rAxRight : rAxLeft}
            yEnd={rightPointsRight ? rAyRight : rAyLeft}
            label={slopeLabelText}
            markerId="xs-arrow"
          />

          {/* Độ dốc làn dừng khẩn cấp & lề cỏ (Mục 6.3.4 & 6.4) */}
          <text x={(leftEmgX + leftRoadX) / 2} y={leftEmgY - 10} textAnchor="middle" className="fill-status-blue-foreground text-[9.5px] font-semibold">
            {isNormalCrown ? "4%" : formatSignedIsc(result.iscRounded)}
          </text>
          <text x={(rightEmgX + rightRoadX) / 2} y={rightEmgY - 10} textAnchor="middle" className="fill-status-blue-foreground text-[9.5px] font-semibold">
            {isNormalCrown ? "4%" : "2%"}
          </text>
          <text x={leftGrassX + 4} y={leftGrassY - 8} textAnchor="middle" className="fill-status-green-foreground text-[9px] font-semibold">
            6%
          </text>
          <text x={rightGrassX - 4} y={rightGrassY - 8} textAnchor="middle" className="fill-status-green-foreground text-[9px] font-semibold">
            6%
          </text>

          {/* Hàng 1: Kích thước thành phần */}
          <g className="text-[9.5px] fill-muted-foreground" transform="translate(0, 166)">
            <text x={(leftGrassX + leftEmgX) / 2} y="0" textAnchor="middle">
              0,75
            </text>
            <text x={(leftEmgX + leftRoadX) / 2} y="0" textAnchor="middle" className="fill-status-blue-foreground font-medium">
              {cross.emergencyLane.toFixed(2).replace(".", ",")}
            </text>
            <text x={(leftRoadX + leftMedianX) / 2} y="0" textAnchor="middle" className="fill-foreground font-semibold">
              {cross.carriageway2Lanes.toFixed(2).replace(".", ",")}
            </text>
            <text x={centerX} y="0" textAnchor="middle" className="fill-muted-foreground font-medium">
              {medianWidth.toFixed(2).replace(".", ",")}
            </text>
            <text x={(rightMedianX + rightRoadX) / 2} y="0" textAnchor="middle" className="fill-foreground font-semibold">
              {cross.carriageway2Lanes.toFixed(2).replace(".", ",")}
            </text>
            <text x={(rightRoadX + rightEmgX) / 2} y="0" textAnchor="middle" className="fill-status-blue-foreground font-medium">
              {cross.emergencyLane.toFixed(2).replace(".", ",")}
            </text>
            <text x={(rightEmgX + rightGrassX) / 2} y="0" textAnchor="middle">
              0,75
            </text>
          </g>

          {/* Hàng 2: Đường kích thước Tổng chiều rộng mặt đường gia cố (từ mép ngoài LDKC trái đến phải) */}
          <g>
            <line x1={leftEmgX} y1="173" x2={leftEmgX} y2="188" className="stroke-primary/50" strokeWidth="1" />
            <line x1={rightEmgX} y1="173" x2={rightEmgX} y2="188" className="stroke-primary/50" strokeWidth="1" />
            <line
              x1={leftEmgX + 4}
              y1="181"
              x2={rightEmgX - 4}
              y2="181"
              className="stroke-primary"
              strokeWidth="1.2"
              markerStart="url(#xs-arrow)"
              markerEnd="url(#xs-arrow)"
            />
            <rect x="134" y="172" width="252" height="17" rx="4" className="fill-card" />
            <text x="260" y="184" textAnchor="middle" className="fill-primary text-[10px] font-bold">
              Tổng mặt đường: {totalPavedWidth.toFixed(2).replace(".", ",")} m (xe chạy {totalCarriageway.toFixed(1).replace(".", ",")} m)
            </text>
          </g>

          {/* Hàng 3: Đường kích thước Tổng bề rộng nền đường (Bảng 1 loại 1) */}
          <g>
            <line x1={leftGrassX} y1="173" x2={leftGrassX} y2="211" className="stroke-muted-foreground/55" strokeWidth="1" />
            <line x1={rightGrassX} y1="173" x2={rightGrassX} y2="211" className="stroke-muted-foreground/55" strokeWidth="1" />
            <line
              x1={leftGrassX + 4}
              y1="204"
              x2={rightGrassX - 4}
              y2="204"
              className="stroke-muted-foreground"
              strokeWidth="1.1"
              markerStart="url(#xs-dim)"
              markerEnd="url(#xs-dim)"
            />
            <rect x="180" y="195" width="160" height="16" rx="4" className="fill-card" />
            <text x="260" y="206.5" textAnchor="middle" className="fill-foreground text-[10px] font-semibold">
              B nền = {totalRoadbed.toFixed(2).replace(".", ",")} m (Bảng 1)
            </text>
          </g>

          {/* Chú giải đáy */}
          <g transform="translate(18, 228)" className="text-[9.5px]">
            <line x1="0" y1="4" x2="14" y2="4" className="stroke-primary" strokeWidth="3" />
            <text x="18" y="7" className="fill-muted-foreground">
              Phần xe chạy (4×{cross.laneWidth.toFixed(2).replace(".", ",")})
            </text>
            <line x1="126" y1="4" x2="140" y2="4" className="stroke-status-blue-foreground" strokeWidth="3" />
            <text x="144" y="7" className="fill-muted-foreground">
              Làn dừng KC (6.3.4)
            </text>
            <line x1="252" y1="4" x2="266" y2="4" className="stroke-status-green-foreground" strokeWidth="3" />
            <text x="270" y="7" className="fill-muted-foreground">
              Lề cỏ 6% (6.4)
            </text>
          </g>
        </svg>
      </div>
    </div>
  )
}

/**
 * Bộ 2 sơ đồ kỹ thuật động cho Đường nhánh nút giao:
 * 1) Mặt bằng đường nhánh: L chọn = max(L_cl, L_sc), R (chữ & mũi tên cong theo tuyến), bề rộng B & dải mở rộng ΔB (Bảng 16)
 * 2) Mặt cắt ngang siêu cao & trục xoay + Tổng chiều rộng mặt đường và nền đường (Mục 6.14 TCVN 5729:2012)
 */
export function RampDiagrams({ result }: { result: Extract<RampCurveResult, { valid: true }> }) {
  const axisMeta = RAMP_AXIS_TYPES.find((item) => item.id === result.axisType) ?? RAMP_AXIS_TYPES[0]
  const isOneLane = axisMeta.lanes === 1
  const isCenterPivot = axisMeta.pivot === "center"
  const wideningVal = result.widening ?? 0
  const hasWidening = wideningVal > 0
  const hasTransition = !result.keepNormalCrown && result.lSelected > 0
  const iscVal = result.superelevationCalc ?? 0

  // Tổng bề rộng mặt đường sau mở rộng & bề rộng nền đường theo Mục 6.14 TCVN 5729:2012
  const totalSurfaceWidth = result.width + wideningVal
  const totalRoadbedWidth = isOneLane ? totalSurfaceWidth + 2.0 + 1.0 * 2 : totalSurfaceWidth + 1.0 * 2 + 0.75 * 2

  // Tọa độ mặt cắt ngang đường nhánh (viewBox 520 x 248)
  const baseY = 112
  const roadLeftX = 160
  const roadRightX = 350
  const roadMidX = (roadLeftX + roadRightX) / 2

  // Phóng đại độ dốc siêu cao: tối đa 8% -> chênh cao tổng 36px trên bề rộng mặt đường
  const totalRise = result.keepNormalCrown ? 0 : (iscVal / 8) * 36

  let leftRoadY: number
  let rightRoadY: number
  let pivotX: number
  let pivotY: number

  if (result.keepNormalCrown) {
    leftRoadY = baseY + 9
    rightRoadY = baseY + 9
    pivotX = isCenterPivot ? roadMidX : roadLeftX
    pivotY = isCenterPivot ? baseY : leftRoadY
  } else if (isCenterPivot) {
    leftRoadY = baseY + totalRise / 2
    rightRoadY = baseY - totalRise / 2
    pivotX = roadMidX
    pivotY = baseY
  } else {
    leftRoadY = baseY + 12
    rightRoadY = leftRoadY - totalRise
    pivotX = roadLeftX
    pivotY = leftRoadY
  }

  const yAtRamp = (x: number) => {
    if (result.keepNormalCrown) {
      const ratio = Math.abs(x - roadMidX) / ((roadRightX - roadLeftX) / 2)
      return baseY + ratio * 9
    }
    const t = (x - roadLeftX) / (roadRightX - roadLeftX)
    return leftRoadY + t * (rightRoadY - leftRoadY)
  }

  // Mục 6.14 TCVN 5729:2012
  const leftSafetyW = isOneLane ? 0 : 34
  const rightSafetyW = isOneLane ? 54 : 34
  const grassW = isOneLane ? 28 : 24

  const leftSafetyX = roadLeftX - leftSafetyW
  const rightSafetyX = roadRightX + rightSafetyW
  const leftSafetyY = leftSafetyW > 0 ? leftRoadY + (result.keepNormalCrown ? 4 : (iscVal / 8) * 7) : leftRoadY
  const rightSafetyY = rightRoadY + 5

  const leftGrassX = leftSafetyX - grassW
  const rightGrassX = rightSafetyX + grassW
  const leftGrassY = leftSafetyY + 8
  const rightGrassY = rightSafetyY + 8

  const wideningPx = hasWidening ? 28 : 0

  const deckPath = result.keepNormalCrown
    ? `M ${leftGrassX} ${leftGrassY} L ${leftSafetyX} ${leftSafetyY} L ${roadLeftX} ${leftRoadY} L ${roadMidX} ${baseY} L ${roadRightX} ${rightRoadY} L ${rightSafetyX} ${rightSafetyY} L ${rightGrassX} ${rightGrassY}`
    : `M ${leftGrassX} ${leftGrassY} L ${leftSafetyX} ${leftSafetyY} L ${roadLeftX} ${leftRoadY} L ${roadRightX} ${rightRoadY} L ${rightSafetyX} ${rightSafetyY} L ${rightGrassX} ${rightGrassY}`

  const fillPath = `${deckPath} L ${rightGrassX + 14} ${rightGrassY + 24} L ${leftGrassX - 14} ${leftGrassY + 24} Z`

  // Mũi tên độ dốc song song mặt đường nhánh
  const slopeLabel = result.keepNormalCrown ? "2%" : `${formatVnNumber(iscVal, 1)}% (${result.superelevationShortLabel})`
  const rampArrowOffset = 14
  const splitRampArrows = !isOneLane || result.keepNormalCrown

  return (
    <div className="grid gap-3 xl:grid-cols-2">
      {/* Sơ đồ 1: Mặt bằng đường nhánh, Clôtôít L chọn & Mở rộng ΔB */}
      <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <CompassIcon className="size-3.5 text-primary" />
            Minh họa mặt bằng đường nhánh — Clôtôít &amp; Mở rộng
          </p>
          <Badge variant="outline" className="text-[11px] tabular-nums">
            {hasWidening
              ? `Mở rộng ΔB = +${wideningVal.toFixed(2).replace(".", ",")} m`
              : `B = ${result.width.toFixed(2).replace(".", ",")} m (không mở rộng)`}
          </Badge>
        </div>

        <svg
          viewBox="0 0 520 248"
          className="h-auto w-full rounded-lg border border-border/60 bg-background/70"
          role="img"
          aria-label={`Minh họa mặt bằng đường nhánh bán kính R = ${result.radius} m, L chọn = ${result.lSelected} m`}
        >
          <defs>
            <marker id="rmp-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" className="text-primary" />
            </marker>
            <path id="rmp-arc-text-path" d="M 146 84 A 180 180 0 0 1 374 84" fill="none" />
          </defs>

          <line x1="20" y1="202" x2="500" y2="202" className="stroke-border/40" strokeWidth="0.75" strokeDasharray="3 3" />

          {/* Dải mặt đường nhánh */}
          <path
            d="M 28 178 L 96 148 C 138 130, 162 104, 198 92 A 145 145 0 0 1 322 92 C 358 104, 382 130, 424 148 L 492 178"
            fill="none"
            className="stroke-muted"
            strokeWidth="26"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Dải mở rộng ΔB phía bụng đường cong */}
          {hasWidening && (
            <path
              d="M 198 104 A 133 133 0 0 1 322 104"
              fill="none"
              className="stroke-status-green-foreground/55"
              strokeWidth="9"
              strokeLinecap="round"
            />
          )}

          {/* Đoạn thẳng */}
          <path d="M 28 178 L 96 148" fill="none" className="stroke-foreground/65" strokeWidth="3" strokeDasharray="6 4" />
          <path d="M 424 148 L 492 178" fill="none" className="stroke-foreground/65" strokeWidth="3" strokeDasharray="6 4" />

          {/* 2 đoạn chuyển tiếp Clôtôít trùng đoạn nối siêu cao */}
          <path
            d="M 96 148 C 138 130, 162 104, 198 92"
            fill="none"
            className={hasTransition ? "stroke-status-blue-foreground" : "stroke-primary/50"}
            strokeWidth="4"
          />
          <path
            d="M 322 92 C 358 104, 382 130, 424 148"
            fill="none"
            className={hasTransition ? "stroke-status-blue-foreground" : "stroke-primary/50"}
            strokeWidth="4"
          />

          {/* Cung tròn R */}
          <path d="M 198 92 A 145 145 0 0 1 322 92" fill="none" className="stroke-primary" strokeWidth="4.5" />

          {/* Đường gióng & mũi tên CONG đồng tâm theo tuyến */}
          <line x1="198" y1="92" x2="188" y2="71" className="stroke-primary/45" strokeWidth="1" strokeDasharray="3 2" />
          <line x1="322" y1="92" x2="332" y2="71" className="stroke-primary/45" strokeWidth="1" strokeDasharray="3 2" />
          <path
            d="M 189 74 A 166 166 0 0 1 331 74"
            fill="none"
            className="stroke-primary"
            strokeWidth="1.5"
            markerStart="url(#rmp-arrow)"
            markerEnd="url(#rmp-arrow)"
          />
          <text className="fill-primary text-[11px] font-semibold">
            <textPath href="#rmp-arc-text-path" startOffset="50%" textAnchor="middle">
              Cung tròn nhánh · Vtt = {formatVnNumber(result.standards.speed, 1)} km/h
            </textPath>
          </text>

          {/* Tâm cong O & tia bán kính */}
          <circle cx="260" cy="202" r="3.5" className="fill-primary" />
          <text x="268" y="213" className="fill-foreground text-[11px] font-semibold">
            Tâm O
          </text>
          <line x1="260" y1="202" x2="198" y2="92" className="stroke-muted-foreground/50" strokeWidth="1" strokeDasharray="4 3" />
          <line x1="260" y1="202" x2="322" y2="92" className="stroke-muted-foreground/50" strokeWidth="1" strokeDasharray="4 3" />
          <line x1="260" y1="202" x2="260" y2="84" className="stroke-primary" strokeWidth="1.6" markerEnd="url(#rmp-arrow)" />

          {/* Nhãn R */}
          <rect x="206" y="130" width="108" height="22" rx="6" className="fill-card stroke-primary/50" strokeWidth="1" />
          <text x="260" y="145" textAnchor="middle" className="fill-primary text-[11px] font-bold">
            R = {formatVnNumber(result.radius, 1)} m
          </text>

          {/* Nhãn mở rộng phía bụng đường cong */}
          {hasWidening && (
            <>
              <rect x="164" y="160" width="192" height="20" rx="5" className="fill-status-green stroke-status-green-foreground/30" strokeWidth="1" />
              <text x="260" y="174" textAnchor="middle" className="fill-status-green-foreground text-[10px] font-semibold">
                Mở rộng ΔB = +{wideningVal.toFixed(2).replace(".", ",")} m (B+ΔB = {totalSurfaceWidth.toFixed(2).replace(".", ",")} m)
              </text>
            </>
          )}

          {/* Nhãn L chọn hai bên */}
          {hasTransition ? (
            <>
              <circle cx="96" cy="148" r="4" className="fill-status-blue-foreground" />
              <circle cx="424" cy="148" r="4" className="fill-status-blue-foreground" />
              <rect x="44" y="92" width="114" height="32" rx="5" className="fill-status-blue stroke-status-blue-foreground/30" strokeWidth="1" />
              <text x="101" y="106" textAnchor="middle" className="fill-status-blue-foreground text-[10.5px] font-bold">
                L chọn = {formatVnNumber(result.lSelected, 1)} m
              </text>
              <text x="101" y="118" textAnchor="middle" className="fill-status-blue-foreground/85 text-[9px]">
                max(Lcl {formatVnNumber(result.lClothoid, 1)}; Lsc {formatVnNumber(result.lSuperelevation, 1)})
              </text>

              <rect x="362" y="92" width="114" height="32" rx="5" className="fill-status-blue stroke-status-blue-foreground/30" strokeWidth="1" />
              <text x="419" y="106" textAnchor="middle" className="fill-status-blue-foreground text-[10.5px] font-bold">
                L chọn = {formatVnNumber(result.lSelected, 1)} m
              </text>
              <text x="419" y="118" textAnchor="middle" className="fill-status-blue-foreground/85 text-[9px]">
                A chọn = {formatVnNumber(result.clothoidAActual, 1)} m
              </text>
            </>
          ) : (
            <>
              <rect x="148" y="166" width="224" height="20" rx="5" className="fill-status-green stroke-status-green-foreground/25" strokeWidth="1" />
              <text x="260" y="180" textAnchor="middle" className="fill-status-green-foreground text-[10.5px] font-semibold">
                R ≥ {formatVnNumber(result.standards.superelevationBounds.rNoSuperelevation, 0)} m: Giữ mui luyện (L = 0 m)
              </text>
            </>
          )}

          <circle cx="198" cy="92" r="4.5" className="fill-primary" />
          <circle cx="322" cy="92" r="4.5" className="fill-primary" />

          {/* Chú giải */}
          <g transform="translate(18, 228)" className="text-[9.5px]">
            <line x1="0" y1="4" x2="14" y2="4" className="stroke-status-blue-foreground" strokeWidth="3" />
            <text x="18" y="7" className="fill-muted-foreground">
              Clôtôít + nối siêu cao (L chọn)
            </text>
            {hasWidening && (
              <>
                <line x1="162" y1="4" x2="176" y2="4" className="stroke-status-green-foreground" strokeWidth="4" />
                <text x="180" y="7" className="fill-muted-foreground">
                  Mở rộng ΔB (Bảng 16)
                </text>
              </>
            )}
          </g>
        </svg>
      </div>

      {/* Sơ đồ 2: Mặt cắt ngang siêu cao & trục xoay đường nhánh */}
      <div className="rounded-xl border border-border bg-card p-3.5 shadow-xs">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <LayersIcon className="size-3.5 text-primary" />
            Minh họa mặt cắt ngang — Trục xoay &amp; siêu cao nhánh
          </p>
          <Badge variant="outline" className="border-transparent bg-status-orange text-status-orange-foreground text-[11px]">
            {axisMeta.label}
          </Badge>
        </div>

        <svg
          viewBox="0 0 520 248"
          className="h-auto w-full rounded-lg border border-border/60 bg-background/70"
          role="img"
          aria-label={`Minh họa mặt cắt ngang đường nhánh ${axisMeta.label}, siêu cao ${result.superelevationRangeLabel}, tổng mặt đường ${totalSurfaceWidth.toFixed(2)} m`}
        >
          <defs>
            <marker id="rmp-xs-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" className="text-primary" />
            </marker>
            <marker id="rmp-xs-dim" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="currentColor" className="text-muted-foreground" />
            </marker>
          </defs>

          <text x="20" y="20" className="fill-primary text-[10.5px] font-semibold">
            ◀ BỤNG ĐƯỜNG CONG
          </text>
          <text x="500" y="20" textAnchor="end" className="fill-muted-foreground text-[10.5px] font-medium">
            LƯNG ĐƯỜNG CONG ▶
          </text>

          {/* Đường ngang chuẩn qua điểm xoay */}
          <line x1="60" y1={pivotY} x2="460" y2={pivotY} className="stroke-muted-foreground/35" strokeWidth="1" strokeDasharray="4 4" />

          {/* Khối nền đường */}
          <path d={fillPath} className="fill-muted/70 stroke-border" strokeWidth="1" />

          {/* Mặt đường nhánh */}
          {result.keepNormalCrown ? (
            <>
              <line x1={roadLeftX} y1={leftRoadY} x2={roadMidX} y2={baseY} className="stroke-primary" strokeWidth="4.5" />
              <line x1={roadMidX} y1={baseY} x2={roadRightX} y2={rightRoadY} className="stroke-primary" strokeWidth="4.5" />
            </>
          ) : (
            <line x1={roadLeftX} y1={leftRoadY} x2={roadRightX} y2={rightRoadY} className="stroke-primary" strokeWidth="4.5" />
          )}

          {/* Phần mở rộng ΔB tô màu xanh lá sát mép bụng */}
          {hasWidening && (
            <line
              x1={roadLeftX}
              y1={leftRoadY}
              x2={roadLeftX + wideningPx}
              y2={yAtRamp(roadLeftX + wideningPx)}
              className="stroke-status-green-foreground"
              strokeWidth="6"
            />
          )}

          {/* Dải an toàn (Mục 6.14) */}
          {leftSafetyW > 0 && (
            <line x1={leftSafetyX} y1={leftSafetyY} x2={roadLeftX} y2={leftRoadY} className="stroke-status-blue-foreground" strokeWidth="3.5" />
          )}
          <line x1={roadRightX} y1={rightRoadY} x2={rightSafetyX} y2={rightSafetyY} className="stroke-status-blue-foreground" strokeWidth="3.5" />

          {/* Lề trồng cỏ */}
          <line x1={leftGrassX} y1={leftGrassY} x2={leftSafetyX} y2={leftSafetyY} className="stroke-status-green-foreground" strokeWidth="3" />
          <line x1={rightSafetyX} y1={rightSafetyY} x2={rightGrassX} y2={rightGrassY} className="stroke-status-green-foreground" strokeWidth="3" />

          {/* Ký hiệu điểm trục xoay nâng siêu cao */}
          <line x1={pivotX} y1={pivotY - 34} x2={pivotX} y2={pivotY + 28} className="stroke-primary/60" strokeWidth="1.2" strokeDasharray="4 3" />
          <circle cx={pivotX} cy={pivotY} r="5.5" className="fill-card stroke-primary" strokeWidth="2.5" />
          <circle cx={pivotX} cy={pivotY} r="2" className="fill-primary" />
          <text
            x={pivotX}
            y={pivotY - 38}
            textAnchor="middle"
            className="fill-status-orange-foreground text-[9.5px] font-bold"
          >
            Trục xoay: {isCenterPivot ? "Tim" : "Mép"}
          </text>

          {/* Mũi tên độ dốc siêu cao song song với mặt đường + thông số đặt ngay trên & song song mũi tên */}
          {splitRampArrows ? (
            <>
              <ParallelSlopeArrow
                xStart={roadMidX - 10}
                yStart={yAtRamp(roadMidX - 10) - rampArrowOffset}
                xEnd={roadLeftX + 14}
                yEnd={yAtRamp(roadLeftX + 14) - rampArrowOffset}
                label={result.keepNormalCrown ? "2%" : `${formatVnNumber(iscVal, 1)}%`}
                markerId="rmp-xs-arrow"
              />
              <ParallelSlopeArrow
                xStart={result.keepNormalCrown ? roadMidX + 10 : roadRightX - 14}
                yStart={yAtRamp(result.keepNormalCrown ? roadMidX + 10 : roadRightX - 14) - rampArrowOffset}
                xEnd={result.keepNormalCrown ? roadRightX - 14 : roadMidX + 10}
                yEnd={yAtRamp(result.keepNormalCrown ? roadRightX - 14 : roadMidX + 10) - rampArrowOffset}
                label={result.keepNormalCrown ? "2%" : `${formatVnNumber(iscVal, 1)}%`}
                markerId="rmp-xs-arrow"
              />
            </>
          ) : (
            <ParallelSlopeArrow
              xStart={roadRightX - 30}
              yStart={yAtRamp(roadRightX - 30) - rampArrowOffset}
              xEnd={roadLeftX + 30}
              yEnd={yAtRamp(roadLeftX + 30) - rampArrowOffset}
              label={slopeLabel}
              markerId="rmp-xs-arrow"
            />
          )}

          {/* Hàng 1: Kích thước các bộ phận theo Mục 6.14 */}
          <g className="text-[9.5px] fill-muted-foreground" transform="translate(0, 166)">
            <text x={(leftGrassX + leftSafetyX) / 2} y="0" textAnchor="middle">
              {isOneLane ? "1,00" : "0,75"}
            </text>
            {leftSafetyW > 0 && (
              <text x={(leftSafetyX + roadLeftX) / 2} y="0" textAnchor="middle" className="fill-status-blue-foreground font-medium">
                1,00
              </text>
            )}
            <text x={roadMidX} y="0" textAnchor="middle" className="fill-foreground font-semibold">
              {result.width.toFixed(2).replace(".", ",")}{hasWidening ? ` + ${wideningVal.toFixed(2).replace(".", ",")}` : ""} m
            </text>
            <text x={(roadRightX + rightSafetyX) / 2} y="0" textAnchor="middle" className="fill-status-blue-foreground font-medium">
              {isOneLane ? "2,00" : "1,00"}
            </text>
            <text x={(rightSafetyX + rightGrassX) / 2} y="0" textAnchor="middle">
              {isOneLane ? "1,00" : "0,75"}
            </text>
          </g>

          {/* Hàng 2: Tổng chiều rộng mặt đường nhánh (B + ΔB) */}
          <g>
            <line x1={roadLeftX} y1="173" x2={roadLeftX} y2="188" className="stroke-primary/55" strokeWidth="1" />
            <line x1={roadRightX} y1="173" x2={roadRightX} y2="188" className="stroke-primary/55" strokeWidth="1" />
            <line
              x1={roadLeftX + 4}
              y1="181"
              x2={roadRightX - 4}
              y2="181"
              className="stroke-primary"
              strokeWidth="1.2"
              markerStart="url(#rmp-xs-arrow)"
              markerEnd="url(#rmp-xs-arrow)"
            />
            <rect x="172" y="172" width="166" height="17" rx="4" className="fill-card" />
            <text x={roadMidX} y="184" textAnchor="middle" className="fill-primary text-[10px] font-bold">
              Tổng mặt đường = {totalSurfaceWidth.toFixed(2).replace(".", ",")} m
            </text>
          </g>

          {/* Hàng 3: Tổng bề rộng nền đường nhánh (Mục 6.14) */}
          <g>
            <line x1={leftGrassX} y1="173" x2={leftGrassX} y2="211" className="stroke-muted-foreground/55" strokeWidth="1" />
            <line x1={rightGrassX} y1="173" x2={rightGrassX} y2="211" className="stroke-muted-foreground/55" strokeWidth="1" />
            <line
              x1={leftGrassX + 4}
              y1="204"
              x2={rightGrassX - 4}
              y2="204"
              className="stroke-muted-foreground"
              strokeWidth="1.1"
              markerStart="url(#rmp-xs-dim)"
              markerEnd="url(#rmp-xs-dim)"
            />
            <rect x="168" y="195" width="184" height="16" rx="4" className="fill-card" />
            <text x="260" y="206.5" textAnchor="middle" className="fill-foreground text-[10px] font-semibold">
              B nền = {totalRoadbedWidth.toFixed(2).replace(".", ",")} m (Mục 6.14)
            </text>
          </g>

          {/* Chú giải đáy */}
          <g transform="translate(18, 228)" className="text-[9.5px]">
            <text x="0" y="7" className="fill-muted-foreground">
              Nối siêu cao (Bảng 14): <tspan className="fill-foreground font-semibold">1/{formatVnNumber(result.transitionRateN, 1)}</tspan>
              {" · "}Tại i=0% (Bảng 15): <tspan className="fill-foreground font-semibold">1/{result.zeroSlopeMinRateN}</tspan>
            </text>
          </g>
        </svg>
      </div>
    </div>
  )
}
