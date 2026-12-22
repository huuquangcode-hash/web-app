export const MAINLINE_GRADES = [60, 80, 100, 120] as const
export type MainlineGrade = (typeof MAINLINE_GRADES)[number]

export type MainlineStandard = {
  grade: MainlineGrade
  qcvnNote?: string
  /** Hàng 2 Bảng 4 TCVN / Hàng 2 Bảng 1 QCVN (%) */
  maxSuperelevation: number
  /** Hàng 3 Bảng 4 TCVN / Hàng 3 Bảng 1 QCVN: Rmin ứng với isc = +8% (m) */
  rMin8: number
  /** Hàng 4 Bảng 4 TCVN: R nhỏ nhất thông thường ứng với isc = +5% (m) */
  rNormal5: number
  /** Hàng 5 Bảng 4 TCVN / Hàng 4 Bảng 1 QCVN: R ứng với isc = +2% (m) */
  rPlus2: number
  /** Hàng 6 Bảng 4 TCVN / Hàng 5 Bảng 1 QCVN: R không cần nghiêng 1 mái isc = -2% (m) */
  rMinus2: number
  /** Hàng 7 Bảng 4 TCVN / Hàng 6 Bảng 1 QCVN: L chuyển tiếp ứng với Rmin (m) */
  lMinAtRMin: number
  /** Hàng 8 Bảng 4 TCVN: L chuyển tiếp ứng với R nhỏ nhất thông thường (m) */
  lNormalAtRNormal: number
  /** Hàng 9 (trong ngoặc) Bảng 4 TCVN: R tham chiếu (m) */
  rRefRow9: number
  /** Hàng 9 Bảng 4 TCVN: L chuyển tiếp ứng với R trong ngoặc (m) */
  lRefRow9: number
  /** Ưu tiên QCVN 117:2024 Bảng 1 hàng 7 (m) */
  stoppingSightDistance: number
  /** Đối chiếu TCVN 5729:2012 Bảng 4 hàng 10 khi khác QCVN (m) */
  stoppingSightDistanceTcvn?: number
  /** QCVN Bảng 1 hàng 8 & TCVN Bảng 4 hàng 11 (%) */
  maxUpgrade: number
  /** Ưu tiên QCVN 117:2024 Bảng 1 hàng 9 (%) */
  maxDowngrade: number
  /** Đối chiếu TCVN 5729:2012 Bảng 4 hàng 12 khi khác QCVN (%) */
  maxDowngradeTcvn?: number
  /** QCVN Bảng 1 hàng 10 & TCVN Bảng 4 hàng 13 / Bảng 6 (m) */
  crestRadiusLimit: number
  /** QCVN Bảng 1 hàng 11 & TCVN Bảng 6 (m) */
  crestRadiusNormal: number
  /** TCVN Bảng 6 trị số trong ngoặc đạt yêu cầu thu nhận thị giác (m) */
  crestRadiusVisualTcvn: number
  /** Ưu tiên QCVN 117:2024 Bảng 1 hàng 12 (m) */
  sagRadiusLimit: number
  /** Đối chiếu TCVN 5729:2012 Bảng 4 hàng 14 / Bảng 6 khi khác QCVN (m) */
  sagRadiusLimitTcvn?: number
  /** QCVN Bảng 1 hàng 13 & TCVN Bảng 6 (m) */
  sagRadiusNormal: number
  /** TCVN Bảng 6 trị số trong ngoặc đạt yêu cầu thu nhận thị giác (m) */
  sagRadiusVisualTcvn: number
  /** QCVN Bảng 1 hàng 14 & TCVN Bảng 6 (m) */
  verticalLengthLimit: number
  /** QCVN 117:2024 Bảng 1 hàng 15 (m) — TCVN không quy định riêng */
  verticalLengthNormal: number
  /** TCVN 5729:2012 Mục 7.11.1: Chiều dài dốc dọc tối thiểu (m) */
  minGradeLength: number
  /** TCVN 5729:2012 Mục 7.8: Tầm nhìn tối thiểu gần nút giao, trạm dịch vụ, trạm thu phí (m) */
  interchangeApproachSight: number
}

export const MAINLINE_STANDARDS: Record<MainlineGrade, MainlineStandard> = {
  60: {
    grade: 60,
    qcvnNote: "Áp dụng tại địa hình đặc biệt phức tạp, yếu tố QP-AN (Mục 1.4 QCVN 117:2024)",
    maxSuperelevation: 8,
    rMin8: 140,
    rNormal5: 250,
    rPlus2: 700,
    rMinus2: 1500,
    lMinAtRMin: 150,
    lNormalAtRNormal: 90,
    rRefRow9: 450,
    lRefRow9: 50,
    stoppingSightDistance: 75,
    maxUpgrade: 6,
    maxDowngrade: 6,
    crestRadiusLimit: 1500,
    crestRadiusNormal: 2000,
    crestRadiusVisualTcvn: 9000,
    sagRadiusLimit: 1000,
    sagRadiusNormal: 1500,
    sagRadiusVisualTcvn: 6000,
    verticalLengthLimit: 50,
    verticalLengthNormal: 120,
    minGradeLength: 150,
    interchangeApproachSight: 200,
  },
  80: {
    grade: 80,
    maxSuperelevation: 8,
    rMin8: 240,
    rNormal5: 450,
    rPlus2: 1300,
    rMinus2: 2500,
    lMinAtRMin: 170,
    lNormalAtRNormal: 140,
    rRefRow9: 675,
    lRefRow9: 75,
    stoppingSightDistance: 110,
    maxUpgrade: 6,
    maxDowngrade: 6,
    crestRadiusLimit: 3000,
    crestRadiusNormal: 4500,
    crestRadiusVisualTcvn: 12000,
    sagRadiusLimit: 2000,
    sagRadiusNormal: 3000,
    sagRadiusVisualTcvn: 8000,
    verticalLengthLimit: 70,
    verticalLengthNormal: 170,
    minGradeLength: 200,
    interchangeApproachSight: 270,
  },
  100: {
    grade: 100,
    maxSuperelevation: 8,
    rMin8: 450,
    rNormal5: 650,
    rPlus2: 2000,
    rMinus2: 4000,
    lMinAtRMin: 210,
    lNormalAtRNormal: 150,
    rRefRow9: 900,
    lRefRow9: 100,
    stoppingSightDistance: 160,
    maxUpgrade: 5,
    maxDowngrade: 6,
    maxDowngradeTcvn: 5.5,
    crestRadiusLimit: 6000,
    crestRadiusNormal: 10000,
    crestRadiusVisualTcvn: 16000,
    sagRadiusLimit: 3000,
    sagRadiusNormal: 4500,
    sagRadiusVisualTcvn: 10000,
    verticalLengthLimit: 85,
    verticalLengthNormal: 210,
    minGradeLength: 250,
    interchangeApproachSight: 350,
  },
  120: {
    grade: 120,
    maxSuperelevation: 8,
    rMin8: 650,
    rNormal5: 1000,
    rPlus2: 3000,
    rMinus2: 5500,
    lMinAtRMin: 210,
    lNormalAtRNormal: 150,
    rRefRow9: 1125,
    lRefRow9: 125,
    stoppingSightDistance: 210,
    stoppingSightDistanceTcvn: 230,
    maxUpgrade: 4,
    maxDowngrade: 5.5,
    crestRadiusLimit: 12000,
    crestRadiusNormal: 17000,
    crestRadiusVisualTcvn: 20000,
    sagRadiusLimit: 4000,
    sagRadiusLimitTcvn: 5000,
    sagRadiusNormal: 6000,
    sagRadiusVisualTcvn: 12000,
    verticalLengthLimit: 100,
    verticalLengthNormal: 250,
    minGradeLength: 300,
    interchangeApproachSight: 400,
  },
}

/** Mặt cắt ngang tiêu chuẩn 4 làn xe — QCVN 117:2024 Mục 2.2 & TCVN 5729:2012 Bảng 1 */
export const MAINLINE_CROSS_SECTION: Record<
  MainlineGrade,
  {
    laneWidth: number
    carriageway2Lanes: number
    emergencyLane: number
    innerSafetyStrip: number
    separateLeftSafetyStrip: number
    grassShoulder: number
    roadbedPavedNoPier: number
    roadbedPavedWithPier: number
    roadbedUnpavedMedian: number
  }
> = {
  60: {
    laneWidth: 3.5,
    carriageway2Lanes: 7.0,
    emergencyLane: 2.5,
    innerSafetyStrip: 0.5,
    separateLeftSafetyStrip: 0.75,
    grassShoulder: 0.75,
    roadbedPavedNoPier: 22.0,
    roadbedPavedWithPier: 23.0,
    roadbedUnpavedMedian: 24.5,
  },
  80: {
    laneWidth: 3.5,
    carriageway2Lanes: 7.0,
    emergencyLane: 2.5,
    innerSafetyStrip: 0.5,
    separateLeftSafetyStrip: 0.75,
    grassShoulder: 0.75,
    roadbedPavedNoPier: 22.0,
    roadbedPavedWithPier: 23.0,
    roadbedUnpavedMedian: 24.5,
  },
  100: {
    laneWidth: 3.75,
    carriageway2Lanes: 7.5,
    emergencyLane: 3.0,
    innerSafetyStrip: 0.75,
    separateLeftSafetyStrip: 1.0,
    grassShoulder: 0.75,
    roadbedPavedNoPier: 24.75,
    roadbedPavedWithPier: 25.5,
    roadbedUnpavedMedian: 27.0,
  },
  120: {
    laneWidth: 3.75,
    carriageway2Lanes: 7.5,
    emergencyLane: 3.0,
    innerSafetyStrip: 0.75,
    separateLeftSafetyStrip: 1.0,
    grassShoulder: 0.75,
    roadbedPavedNoPier: 24.75,
    roadbedPavedWithPier: 25.5,
    roadbedUnpavedMedian: 27.0,
  },
}

/** Bảng 5 TCVN 5729:2012 — Chiều dài dốc tối đa với các độ dốc khác nhau (m) */
export const MAINLINE_MAX_GRADE_LENGTH = [
  { gradePercent: 4, values: { 120: 700, 100: 800, 80: 900, 60: 1000 } },
  { gradePercent: 5, values: { 120: null, 100: 600, 80: 700, 60: 800 } },
  { gradePercent: 6, values: { 120: null, 100: null, 80: 500, 60: 600 } },
] as const

/** Bảng 7 TCVN 5729:2012 — Tiêu chuẩn kỹ thuật tuyến chính trong phạm vi nút giao khác mức liên thông */
export const MAINLINE_INTERCHANGE_TABLE = [
  { label: "Bán kính đường cong nằm tối thiểu — Thông thường", unit: "m", values: { 120: 2000, 100: 1500, 80: 1100, 60: 500 } },
  { label: "Bán kính đường cong nằm tối thiểu — Giới hạn", unit: "m", values: { 120: 1500, 100: 1000, 80: 700, 60: 350 } },
  { label: "Bán kính đường cong đứng lồi — Thông thường", unit: "m", values: { 120: 45000, 100: 25000, 80: 12000, 60: 6000 } },
  { label: "Bán kính đường cong đứng lồi — Giới hạn", unit: "m", values: { 120: 23000, 100: 15000, 80: 6000, 60: 3000 } },
  { label: "Bán kính đường cong đứng lõm — Thông thường", unit: "m", values: { 120: 16000, 100: 12000, 80: 8000, 60: 4000 } },
  { label: "Bán kính đường cong đứng lõm — Giới hạn", unit: "m", values: { 120: 12000, 100: 8000, 80: 4000, 60: 2000 } },
  { label: "Độ dốc dọc lớn nhất — Thông thường", unit: "%", values: { 120: 2.0, 100: 2.0, 80: 3.0, 60: 4.5 } },
  { label: "Độ dốc dọc lớn nhất — Giới hạn", unit: "%", values: { 120: 3.0, 100: 3.0, 80: 4.0, 60: 5.5 } },
] as const

/** 34 mốc bán kính mặc định khớp Sheet "Bang tra da ban kinh" (File Excel 1) */
export const DEFAULT_MAINLINE_RADII = [
  140, 200, 240, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 900, 1000,
  1125, 1200, 1300, 1400, 1500, 1600, 1800, 2000, 2200, 2500, 3000, 3500, 4000, 4500, 5000, 5500, 6000,
] as const

export type ClothoidStatus = "no-transition" | "pass" | "acceptable-large-r" | "increase-l"
export type DrainageSeverity = "none" | "caution" | "mandatory"

export type MainlineCurveResult =
  | {
      valid: false
      error: string
      standard: MainlineStandard
    }
  | {
      valid: true
      standard: MainlineStandard
      radius: number
      iscRaw: number
      iscRounded: number
      superelevationZone: "r3-r4" | "r4-r5" | "r5-r6" | "no-superelevation"
      transitionLength: number
      clothoidA: number
      clothoidStatus: ClothoidStatus
      clothoidMessage: string
      /** Chiều dài L tối thiểu để đạt A ≥ R/2 (từ A = √(R·L) => L = R/4) */
      recommendedLForHalfR: number
      /** Chiều dài đường cong tối thiểu Kmin = max(1,67·Vtt, 2·L) theo Mục 7.3.4 */
      minCurveLengthK: number
      belowNormalRadius: boolean
      drainageSeverity: DrainageSeverity
      drainageMessage: string | null
    }

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals
  const rounded = Math.round((value + Number.EPSILON) * factor) / factor
  return Object.is(rounded, -0) ? 0 : rounded
}

function roundToHalfPercent(value: number): number {
  const rounded = Math.round(value * 2) / 2
  return Object.is(rounded, -0) ? 0 : rounded
}

/**
 * Nội suy siêu cao (Mục 7.4.1 — bậc nhất theo 1/R, làm tròn 0,5%)
 * và chiều dài đường cong chuyển tiếp Clôtôít (Mục 7.5.2 — bậc nhất theo R)
 * cho tuyến chính đường cao tốc theo TCVN 5729:2012 & QCVN 117:2024/BGTVT.
 */
export function calculateMainlineCurve(grade: MainlineGrade, radius: number): MainlineCurveResult {
  const std = MAINLINE_STANDARDS[grade]

  if (!Number.isFinite(radius) || radius <= 0) {
    return { valid: false, error: "Bán kính R phải lớn hơn 0 m.", standard: std }
  }
  if (radius < std.rMin8) {
    return {
      valid: false,
      error: `Bán kính R = ${radius} m nhỏ hơn Rmin = ${std.rMin8} m của cấp ${grade} km/h (Hàng 3 Bảng 4 TCVN / Bảng 1 QCVN).`,
      standard: std,
    }
  }

  let iscRaw: number
  let superelevationZone: "r3-r4" | "r4-r5" | "r5-r6" | "no-superelevation"

  if (radius >= std.rMinus2) {
    iscRaw = -2
    superelevationZone = "no-superelevation"
  } else if (radius >= std.rPlus2) {
    iscRaw = 2 + (-2 - 2) * (1 / radius - 1 / std.rPlus2) / (1 / std.rMinus2 - 1 / std.rPlus2)
    superelevationZone = "r5-r6"
  } else if (radius >= std.rNormal5) {
    iscRaw = 5 + (2 - 5) * (1 / radius - 1 / std.rNormal5) / (1 / std.rPlus2 - 1 / std.rNormal5)
    superelevationZone = "r4-r5"
  } else {
    iscRaw = 8 + (5 - 8) * (1 / radius - 1 / std.rMin8) / (1 / std.rNormal5 - 1 / std.rMin8)
    superelevationZone = "r3-r4"
  }

  const iscRounded = radius >= std.rMinus2 ? -2 : roundToHalfPercent(iscRaw)

  let transitionLength: number
  if (radius >= std.rMinus2) {
    transitionLength = 0
  } else if (radius >= std.rRefRow9) {
    transitionLength = std.lRefRow9
  } else if (radius >= std.rNormal5) {
    const rawL =
      std.lNormalAtRNormal +
      ((std.lRefRow9 - std.lNormalAtRNormal) * (radius - std.rNormal5)) / (std.rRefRow9 - std.rNormal5)
    transitionLength = roundTo(rawL, 1)
  } else {
    const rawL =
      std.lMinAtRMin +
      ((std.lNormalAtRNormal - std.lMinAtRMin) * (radius - std.rMin8)) / (std.rNormal5 - std.rMin8)
    transitionLength = roundTo(rawL, 1)
  }

  const clothoidA = transitionLength > 0 ? roundTo(Math.sqrt(radius * transitionLength), 1) : 0

  let clothoidStatus: ClothoidStatus
  let clothoidMessage: string
  if (transitionLength === 0) {
    clothoidStatus = "no-transition"
    clothoidMessage = "Không bắt buộc đường cong chuyển tiếp (R ≥ R hàng 6)"
  } else if (clothoidA >= radius / 2 && clothoidA <= radius) {
    clothoidStatus = "pass"
    clothoidMessage = "Đạt khuyến nghị (R/2 ≤ A ≤ R)"
  } else if (clothoidA >= radius / 3 && clothoidA <= radius) {
    clothoidStatus = "acceptable-large-r"
    clothoidMessage = "Chấp nhận khi R rất lớn (R/3 ≤ A ≤ R)"
  } else {
    clothoidStatus = "increase-l"
    clothoidMessage = "Lưu ý: Nên tăng L để đạt R/2 ≤ A ≤ R"
  }

  let drainageSeverity: DrainageSeverity = "none"
  let drainageMessage: string | null = null
  if (superelevationZone === "r5-r6") {
    if (Math.abs(iscRounded) < 1) {
      drainageSeverity = "mandatory"
      drainageMessage =
        "Cảnh báo thoát nước bắt buộc: |isc| < 1,0% trong khoảng giữa hàng 5 và hàng 6. Theo Mục 2.5.3.3 QCVN 117:2024/BGTVT & Mục 7.10.3 TCVN 5729:2012, đoạn có độ dốc ngang mặt đường dưới 1,0% phải thiết kế độ dốc dọc tối thiểu 0,50% và kiểm tra thoát nước mặt đường."
    } else if (Math.abs(iscRounded) < 2) {
      drainageSeverity = "caution"
      drainageMessage =
        "Lưu ý thoát nước: Bán kính nằm giữa hàng 5 (isc = +2%) và hàng 6 (isc = -2%) nên trị số nội suy có |isc| < 2,0%. Cần kiểm tra độ dốc tổng hợp thoát nước mặt đường (xem thêm Mục 7.4.1 & 7.10.3 TCVN 5729:2012)."
    }
  }

  const minCurveLengthK = roundTo(Math.max(1.67 * grade, 2 * transitionLength), 1)

  return {
    valid: true,
    standard: std,
    radius,
    iscRaw: roundTo(iscRaw, 3),
    iscRounded,
    superelevationZone,
    transitionLength,
    clothoidA,
    clothoidStatus,
    clothoidMessage,
    recommendedLForHalfR: roundTo(radius / 4, 1),
    minCurveLengthK,
    belowNormalRadius: radius < std.rNormal5,
    drainageSeverity,
    drainageMessage,
  }
}

/* ============================================================================
 * PHẦN 2: ĐƯỜNG NHÁNH TRONG NÚT GIAO KHÁC MỨC LIÊN THÔNG
 * Căn cứ: Bảng 2 QCVN 117:2024/BGTVT & Mục 8.7 (Bảng 8–17) TCVN 5729:2012
 * ========================================================================== */

export const RAMP_BASE_SPEEDS = [30, 35, 40, 50, 60, 80] as const
export type RampBaseSpeed = (typeof RAMP_BASE_SPEEDS)[number]

/** Các tốc độ thường dùng (bao gồm 70 km/h nội suy bậc nhất theo chú thích dưới Bảng 17) */
export const RAMP_PRESET_SPEEDS = [30, 35, 40, 50, 60, 70, 80] as const

export const RAMP_AXIS_TYPES = [
  { id: "1-lan-mep", label: "1 làn - Mép mặt đường", lanes: 1 as const, pivot: "edge" as const, defaultWidth: 4.0 },
  { id: "1-lan-tim", label: "1 làn - Tim đường", lanes: 1 as const, pivot: "center" as const, defaultWidth: 4.0 },
  { id: "2-lan-mep", label: "2 làn - Mép mặt đường", lanes: 2 as const, pivot: "edge" as const, defaultWidth: 7.0 },
  { id: "2-lan-tim", label: "2 làn - Tim đường", lanes: 2 as const, pivot: "center" as const, defaultWidth: 7.0 },
] as const

export type RampAxisTypeId = (typeof RAMP_AXIS_TYPES)[number]["id"]

/** Bảng 2 QCVN 117:2024/BGTVT & Bảng 8 TCVN 5729:2012 */
export const RAMP_INTERCHANGE_SPEED_TABLE = [
  {
    type: "Liên thông giữa đường bộ cao tốc với đường bộ cao tốc và đường cấp I, cấp II",
    values: { 120: "80 ÷ 50", 100: "70 ÷ 40", 80: "60 ÷ 35", 60: "50 ÷ 35" },
  },
  {
    type: "Liên thông giữa đường bộ cao tốc với đường khác",
    values: { 120: "60 ÷ 35", 100: "50 ÷ 35", 80: "40 ÷ 30", 60: "35 ÷ 30" },
  },
] as const

export type RampStandardSet = {
  speed: number
  interpolated: boolean
  bracket?: [RampBaseSpeed, RampBaseSpeed]
  /** Bảng 9: R giới hạn thấp (m) */
  rLimit: number
  /** Bảng 9: R thông thường (m) */
  rNormal: number
  /** Bảng 10: Thông số Clôtôít A tối thiểu (m) */
  clothoidA: number
  /** Bảng 11: Độ dốc dọc lớn nhất (%) */
  maxGrade: number
  /** Bảng 12: Đường cong đứng (m) */
  verticalCurve: {
    crestNormal: number
    crestLimit: number
    sagNormal: number
    sagLimit: number
    lenNormal: number
    lenLimit: number
  }
  /** Bảng 13: Mốc cận dưới từng mức siêu cao (m) — dùng để tra cứu & nội suy */
  superelevationBounds: {
    r7to8: number
    r6to7: number
    r5to6: number
    r4to5: number
    r4: number
    r3: number
    r2: number
    rNoSuperelevation: number
  }
  /** Bảng 14: Mẫu số độ dốc nối siêu cao n (tỷ lệ 1/n) */
  transitionRateN: Record<RampAxisTypeId, number>
  /** Bảng 17: Tầm nhìn dừng xe tối thiểu (m) */
  stoppingSightDistance: number
}

export const RAMP_BASE_DATA: Record<RampBaseSpeed, Omit<RampStandardSet, "speed" | "interpolated" | "bracket">> = {
  30: {
    rLimit: 25,
    rNormal: 30,
    clothoidA: 20,
    maxGrade: 6.0,
    verticalCurve: { crestNormal: 500, crestLimit: 250, sagNormal: 400, sagLimit: 300, lenNormal: 30, lenLimit: 25 },
    superelevationBounds: { r7to8: 30, r6to7: 40, r5to6: 60, r4to5: 80, r4: 110, r3: 150, r2: 220, rNoSuperelevation: 350 },
    transitionRateN: { "1-lan-mep": 100, "1-lan-tim": 150, "2-lan-mep": 100, "2-lan-tim": 150 },
    stoppingSightDistance: 30,
  },
  35: {
    rLimit: 35,
    rNormal: 40,
    clothoidA: 30,
    maxGrade: 6.0,
    verticalCurve: { crestNormal: 700, crestLimit: 350, sagNormal: 700, sagLimit: 350, lenNormal: 35, lenLimit: 30 },
    // Ghi chú: Bản in gốc TCVN 5729:2012 in trùng "90 ~ 110" ở hàng 6~7%; hiệu chỉnh biên liên tục thành 60 ~ 90 (khớp Excel 2).
    superelevationBounds: { r7to8: 50, r6to7: 60, r5to6: 90, r4to5: 110, r4: 140, r3: 220, r2: 280, rNoSuperelevation: 500 },
    transitionRateN: { "1-lan-mep": 100, "1-lan-tim": 150, "2-lan-mep": 100, "2-lan-tim": 150 },
    stoppingSightDistance: 35,
  },
  40: {
    rLimit: 45,
    rNormal: 60,
    clothoidA: 35,
    maxGrade: 6.0,
    verticalCurve: { crestNormal: 900, crestLimit: 450, sagNormal: 900, sagLimit: 450, lenNormal: 40, lenLimit: 35 },
    superelevationBounds: { r7to8: 70, r6to7: 90, r5to6: 130, r4to5: 160, r4: 210, r3: 280, r2: 400, rNoSuperelevation: 600 },
    transitionRateN: { "1-lan-mep": 100, "1-lan-tim": 150, "2-lan-mep": 100, "2-lan-tim": 150 },
    stoppingSightDistance: 45,
  },
  50: {
    rLimit: 80,
    rNormal: 100,
    clothoidA: 50,
    maxGrade: 5.5,
    verticalCurve: { crestNormal: 1600, crestLimit: 800, sagNormal: 1400, sagLimit: 700, lenNormal: 60, lenLimit: 40 },
    // Ghi chú: Bản in gốc TCVN 5729:2012 ghi 410~590 ở hàng 3% và >500 ở hàng 2%; tính theo biên Excel 2 (r2 = 500).
    superelevationBounds: { r7to8: 120, r6to7: 160, r5to6: 200, r4to5: 240, r4: 310, r3: 410, r2: 500, rNoSuperelevation: 1000 },
    transitionRateN: { "1-lan-mep": 200, "1-lan-tim": 200, "2-lan-mep": 100, "2-lan-tim": 175 },
    stoppingSightDistance: 65,
  },
  60: {
    rLimit: 120,
    rNormal: 150,
    clothoidA: 70,
    maxGrade: 5.0,
    verticalCurve: { crestNormal: 2000, crestLimit: 1400, sagNormal: 1500, sagLimit: 1000, lenNormal: 70, lenLimit: 50 },
    superelevationBounds: { r7to8: 180, r6to7: 220, r5to6: 270, r4to5: 330, r4: 420, r3: 560, r2: 800, rNoSuperelevation: 1500 },
    transitionRateN: { "1-lan-mep": 200, "1-lan-tim": 225, "2-lan-mep": 125, "2-lan-tim": 175 },
    stoppingSightDistance: 75,
  },
  80: {
    rLimit: 230,
    rNormal: 280,
    clothoidA: 140,
    maxGrade: 4.0,
    verticalCurve: { crestNormal: 4500, crestLimit: 3000, sagNormal: 3000, sagLimit: 2000, lenNormal: 100, lenLimit: 70 },
    superelevationBounds: { r7to8: 330, r6to7: 380, r5to6: 450, r4to5: 540, r4: 670, r3: 870, r2: 1240, rNoSuperelevation: 2500 },
    transitionRateN: { "1-lan-mep": 200, "1-lan-tim": 250, "2-lan-mep": 150, "2-lan-tim": 200 },
    stoppingSightDistance: 110,
  },
}

/** Bảng 15 TCVN 5729:2012 — Mức độ biến đổi tối thiểu về siêu cao khi độ dốc ngang bằng 0% (1/n) */
export const RAMP_ZERO_SLOPE_MIN_RATE: Record<RampAxisTypeId, number> = {
  "1-lan-tim": 800,
  "1-lan-mep": 500,
  "2-lan-tim": 500,
  "2-lan-mep": 300,
}

/** Bảng 16 TCVN 5729:2012 — Trị số mở rộng thêm phần xe chạy đường nhánh cong tròn (m) */
export const RAMP_WIDENING_1_LANE = [
  { range: "25 ~ < 27", min: 25, max: 27, value: 2.0 },
  { range: "27 ~ < 29", min: 27, max: 29, value: 1.75 },
  { range: "29 ~ < 32", min: 29, max: 32, value: 1.5 },
  { range: "32 ~ < 36", min: 32, max: 36, value: 1.25 },
  { range: "36 ~ < 42", min: 36, max: 42, value: 1.0 },
  { range: "42 ~ < 48", min: 42, max: 48, value: 0.75 },
  { range: "48 ~ < 58", min: 48, max: 58, value: 0.5 },
  { range: "58 ~ < 72", min: 58, max: 72, value: 0.25 },
  { range: "≥ 72", min: 72, max: Infinity, value: 0 },
] as const

export const RAMP_WIDENING_2_LANES = [
  { range: "25 ~ < 26", min: 25, max: 26, value: 2.25 },
  { range: "26 ~ < 27", min: 26, max: 27, value: 2.0 },
  { range: "27 ~ < 29", min: 27, max: 29, value: 1.75 },
  { range: "29 ~ < 31", min: 29, max: 31, value: 1.5 },
  { range: "31 ~ < 33", min: 31, max: 33, value: 1.25 },
  { range: "33 ~ < 36", min: 33, max: 36, value: 1.0 },
  { range: "36 ~ < 39", min: 36, max: 39, value: 0.75 },
  { range: "39 ~ < 43", min: 39, max: 43, value: 0.5 },
  { range: "43 ~ < 47", min: 43, max: 47, value: 0.25 },
  { range: "≥ 47", min: 47, max: Infinity, value: 0 },
] as const

/** Bảng 13 nguyên bản TCVN 5729:2012 (để hiển thị đối chiếu trung thực với văn bản gốc) */
export const RAMP_TABLE_13_ORIGINAL_DISPLAY = [
  { isc: "8", 80: "230 ~ 330", 60: "120 ~ 180", 50: "80 ~ 120", 40: "45 ~ 70", 35: "35 ~ 50", 30: "< 30" },
  { isc: "7 ~ 8", 80: "330 ~ 380", 60: "180 ~ 220", 50: "120 ~ 160", 40: "70 ~ 90", 35: "50 ~ 60", 30: "30 ~ 40" },
  { isc: "6 ~ 7", 80: "380 ~ 450", 60: "220 ~ 270", 50: "160 ~ 200", 40: "90 ~ 130", 35: "90 ~ 110*", 30: "40 ~ 60" },
  { isc: "5 ~ 6", 80: "450 ~ 540", 60: "270 ~ 330", 50: "200 ~ 240", 40: "130 ~ 160", 35: "90 ~ 110", 30: "60 ~ 80" },
  { isc: "4 ~ 5", 80: "540 ~ 670", 60: "330 ~ 420", 50: "240 ~ 310", 40: "160 ~ 210", 35: "110 ~ 140", 30: "80 ~ 110" },
  { isc: "4", 80: "670 ~ 870", 60: "420 ~ 560", 50: "310 ~ 410", 40: "210 ~ 280", 35: "140 ~ 220", 30: "110 ~ 150" },
  { isc: "3", 80: "870 ~ 1240", 60: "560 ~ 800", 50: "410 ~ 590**", 40: "280 ~ 400", 35: "220 ~ 280", 30: "150 ~ 220" },
  { isc: "2", 80: "> 1240", 60: "> 800", 50: "> 500**", 40: "> 400", 35: "> 280", 30: "> 220" },
  { isc: "Giữ nguyên mui luyện bình thường", 80: "2500", 60: "1500", 50: "1000", 40: "600", 35: "500", 30: "350" },
] as const

/** 36 mốc bán kính mặc định khớp Sheet "Bang tra da ban kinh" (File Excel 2) */
export const DEFAULT_RAMP_RADII = [
  25, 30, 35, 40, 45, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180,
  200, 220, 230, 250, 280, 300, 350, 400, 450, 500, 600, 700, 800, 1000, 1250, 1500, 2000, 2500,
] as const

function lerp(a: number, b: number, t: number, decimals = 1): number {
  return roundTo(a + (b - a) * t, decimals)
}

/**
 * Tra cứu hoặc nội suy bậc nhất các tiêu chuẩn đường nhánh (Bảng 9–17 TCVN 5729:2012)
 * theo tốc độ chạy xe tính toán Vtt ∈ [30, 80] km/h (bao gồm 70 km/h).
 */
export function getRampStandards(speed: number): RampStandardSet | null {
  if (!Number.isFinite(speed) || speed < 30 || speed > 80) return null

  const exact = RAMP_BASE_SPEEDS.find((base) => base === speed)
  if (exact !== undefined) {
    return { speed: exact, interpolated: false, ...RAMP_BASE_DATA[exact] }
  }

  let low: RampBaseSpeed = 30
  let high: RampBaseSpeed = 80
  for (let i = 0; i < RAMP_BASE_SPEEDS.length - 1; i++) {
    const a = RAMP_BASE_SPEEDS[i]
    const b = RAMP_BASE_SPEEDS[i + 1]
    if (speed > a && speed < b) {
      low = a
      high = b
      break
    }
  }

  const t = (speed - low) / (high - low)
  const d0 = RAMP_BASE_DATA[low]
  const d1 = RAMP_BASE_DATA[high]

  return {
    speed,
    interpolated: true,
    bracket: [low, high],
    rLimit: lerp(d0.rLimit, d1.rLimit, t, 1),
    rNormal: lerp(d0.rNormal, d1.rNormal, t, 1),
    clothoidA: lerp(d0.clothoidA, d1.clothoidA, t, 1),
    maxGrade: lerp(d0.maxGrade, d1.maxGrade, t, 2),
    verticalCurve: {
      crestNormal: lerp(d0.verticalCurve.crestNormal, d1.verticalCurve.crestNormal, t, 1),
      crestLimit: lerp(d0.verticalCurve.crestLimit, d1.verticalCurve.crestLimit, t, 1),
      sagNormal: lerp(d0.verticalCurve.sagNormal, d1.verticalCurve.sagNormal, t, 1),
      sagLimit: lerp(d0.verticalCurve.sagLimit, d1.verticalCurve.sagLimit, t, 1),
      lenNormal: lerp(d0.verticalCurve.lenNormal, d1.verticalCurve.lenNormal, t, 1),
      lenLimit: lerp(d0.verticalCurve.lenLimit, d1.verticalCurve.lenLimit, t, 1),
    },
    superelevationBounds: {
      r7to8: lerp(d0.superelevationBounds.r7to8, d1.superelevationBounds.r7to8, t, 1),
      r6to7: lerp(d0.superelevationBounds.r6to7, d1.superelevationBounds.r6to7, t, 1),
      r5to6: lerp(d0.superelevationBounds.r5to6, d1.superelevationBounds.r5to6, t, 1),
      r4to5: lerp(d0.superelevationBounds.r4to5, d1.superelevationBounds.r4to5, t, 1),
      r4: lerp(d0.superelevationBounds.r4, d1.superelevationBounds.r4, t, 1),
      r3: lerp(d0.superelevationBounds.r3, d1.superelevationBounds.r3, t, 1),
      r2: lerp(d0.superelevationBounds.r2, d1.superelevationBounds.r2, t, 1),
      rNoSuperelevation: lerp(d0.superelevationBounds.rNoSuperelevation, d1.superelevationBounds.rNoSuperelevation, t, 1),
    },
    transitionRateN: {
      "1-lan-mep": lerp(d0.transitionRateN["1-lan-mep"], d1.transitionRateN["1-lan-mep"], t, 1),
      "1-lan-tim": lerp(d0.transitionRateN["1-lan-tim"], d1.transitionRateN["1-lan-tim"], t, 1),
      "2-lan-mep": lerp(d0.transitionRateN["2-lan-mep"], d1.transitionRateN["2-lan-mep"], t, 1),
      "2-lan-tim": lerp(d0.transitionRateN["2-lan-tim"], d1.transitionRateN["2-lan-tim"], t, 1),
    },
    stoppingSightDistance: lerp(d0.stoppingSightDistance, d1.stoppingSightDistance, t, 1),
  }
}

/** Tra cứu độ mở rộng phần xe chạy đường nhánh theo Bảng 16 TCVN 5729:2012 */
export function getRampWidening(radius: number, lanes: 1 | 2): number | null {
  if (!Number.isFinite(radius) || radius < 25) return null
  const table = lanes === 1 ? RAMP_WIDENING_1_LANE : RAMP_WIDENING_2_LANES
  const hit = table.find((row) => radius >= row.min && radius < row.max)
  return hit ? hit.value : 0
}

export type RampCurveInput = {
  speed: number
  radius: number
  width: number
  axisType: RampAxisTypeId
  /** Độ dốc ngang ban đầu i_n (%) trước khi nâng siêu cao: 0 (khớp Excel gốc), -2 (mui luyện/dốc ngược), +2 (cùng chiều) */
  initialCrossSlope?: number
}

export type RampCurveResult =
  | {
      valid: false
      error: string
      standards: RampStandardSet | null
    }
  | {
      valid: true
      standards: RampStandardSet
      radius: number
      width: number
      axisType: RampAxisTypeId
      initialCrossSlope: number
      keepNormalCrown: boolean
      superelevationRangeLabel: string
      superelevationShortLabel: string
      /** Giá trị siêu cao tính toán (%) — lấy trị giữa khoảng như Excel 2; null nếu giữ mui luyện */
      superelevationCalc: number | null
      /** Thông số A tối thiểu (Bảng 10) */
      clothoidAMin: number
      /** Chiều dài Clôtôít L_cl = A² / R (Bảng 10) */
      lClothoid: number
      /** Mẫu số độ dốc nối siêu cao n (tỷ lệ 1/n, Bảng 14) */
      transitionRateN: number
      /** Mức biến đổi tối thiểu khi i = 0% (1/n, Bảng 15) */
      zeroSlopeMinRateN: number
      /** Chiều dài nối siêu cao tối thiểu L_sc (Bảng 14) */
      lSuperelevation: number
      /** Chiều dài đoạn chuyển tiếp chọn L = max(L_cl, L_sc) (Chú thích 12) */
      lSelected: number
      controllingFactor: "none" | "clothoid" | "superelevation" | "equal"
      /** Thông số A thực tế ứng với L_chọn: A = √(R × L_chọn) */
      clothoidAActual: number
      /** Kiểm tra Chú thích 10: Nên chọn A ≥ 1,5R */
      meetsNote10: boolean
      /** Độ mở rộng phần xe chạy (Bảng 16) */
      widening: number | null
      belowNormalRadius: boolean
      /** Cảnh báo khi đoạn chuyển tiếp đi qua độ dốc ngang 0% (Bảng 15 & Mục 7.10.3) */
      drainageNote: string | null
    }

export function calculateRampCurve(input: RampCurveInput): RampCurveResult {
  const { speed, radius, width, axisType, initialCrossSlope = 0 } = input
  const standards = getRampStandards(speed)

  if (!standards) {
    return {
      valid: false,
      error: "Tốc độ tính toán đường nhánh phải nằm trong khoảng 30 đến 80 km/h (Bảng 9–17 TCVN 5729:2012).",
      standards: null,
    }
  }
  if (!Number.isFinite(radius) || radius <= 0) {
    return { valid: false, error: "Bán kính cong nằm R phải lớn hơn 0 m.", standards }
  }
  if (!Number.isFinite(width) || width <= 0) {
    return { valid: false, error: "Chiều rộng mặt đường nhánh B phải lớn hơn 0 m.", standards }
  }
  if (radius < standards.rLimit) {
    return {
      valid: false,
      error: `Bán kính R = ${radius} m nhỏ hơn R giới hạn thấp = ${standards.rLimit} m ứng với Vtt = ${speed} km/h (Bảng 9 TCVN 5729:2012).`,
      standards,
    }
  }

  const axisMeta = RAMP_AXIS_TYPES.find((item) => item.id === axisType) ?? RAMP_AXIS_TYPES[0]
  const bounds = standards.superelevationBounds
  const transitionRateN = standards.transitionRateN[axisType]
  const zeroSlopeMinRateN = RAMP_ZERO_SLOPE_MIN_RATE[axisType]
  const widening = getRampWidening(radius, axisMeta.lanes)

  let keepNormalCrown = false
  let superelevationRangeLabel: string
  let superelevationShortLabel: string
  let superelevationCalc: number | null

  if (radius >= bounds.rNoSuperelevation) {
    keepNormalCrown = true
    superelevationRangeLabel = `Giữ mui luyện bình thường (≥ ${bounds.rNoSuperelevation} m)`
    superelevationShortLabel = "ML"
    superelevationCalc = null
  } else if (radius > bounds.r2) {
    superelevationRangeLabel = "2%"
    superelevationShortLabel = "2%"
    superelevationCalc = 2
  } else if (radius >= bounds.r3) {
    superelevationRangeLabel = "3%"
    superelevationShortLabel = "3%"
    superelevationCalc = 3
  } else if (radius >= bounds.r4) {
    superelevationRangeLabel = "4%"
    superelevationShortLabel = "4%"
    superelevationCalc = 4
  } else if (radius >= bounds.r4to5) {
    superelevationRangeLabel = "4% ~ 5%"
    superelevationShortLabel = "4~5%"
    superelevationCalc = 4.5
  } else if (radius >= bounds.r5to6) {
    superelevationRangeLabel = "5% ~ 6%"
    superelevationShortLabel = "5~6%"
    superelevationCalc = 5.5
  } else if (radius >= bounds.r6to7) {
    superelevationRangeLabel = "6% ~ 7%"
    superelevationShortLabel = "6~7%"
    superelevationCalc = 6.5
  } else if (radius >= bounds.r7to8) {
    superelevationRangeLabel = "7% ~ 8%"
    superelevationShortLabel = "7~8%"
    superelevationCalc = 7.5
  } else {
    superelevationRangeLabel = "8%"
    superelevationShortLabel = "8%"
    superelevationCalc = 8
  }

  const lClothoid = keepNormalCrown ? 0 : roundTo((standards.clothoidA ** 2) / radius, 1)

  let lSuperelevation = 0
  if (!keepNormalCrown && superelevationCalc !== null) {
    const effectiveWidth = axisMeta.pivot === "center" ? width / 2 : width
    const deltaSlope = Math.max(0, superelevationCalc - initialCrossSlope)
    lSuperelevation = roundTo(effectiveWidth * (deltaSlope / 100) * transitionRateN, 1)
  }

  const lSelected = keepNormalCrown ? 0 : Math.max(lClothoid, lSuperelevation)
  const controllingFactor = keepNormalCrown
    ? "none"
    : lClothoid === lSuperelevation
      ? "equal"
      : lClothoid > lSuperelevation
        ? "clothoid"
        : "superelevation"

  const clothoidAActual = lSelected > 0 ? roundTo(Math.sqrt(radius * lSelected), 1) : 0
  const meetsNote10 = keepNormalCrown ? true : clothoidAActual >= 1.5 * radius

  let drainageNote: string | null = null
  if (!keepNormalCrown) {
    drainageNote = `Tại vị trí chuyển tiếp qua độ dốc ngang 0%, đảm bảo mức biến đổi siêu cao tối thiểu 1/${zeroSlopeMinRateN} (Bảng 15 TCVN 5729:2012) và độ dốc dọc tối thiểu 0,50% trên đoạn có độ dốc ngang dưới 1,0% (Mục 2.5.3.3 QCVN 117:2024/BGTVT).`
  }

  return {
    valid: true,
    standards,
    radius,
    width,
    axisType,
    initialCrossSlope,
    keepNormalCrown,
    superelevationRangeLabel,
    superelevationShortLabel,
    superelevationCalc,
    clothoidAMin: standards.clothoidA,
    lClothoid,
    transitionRateN,
    zeroSlopeMinRateN,
    lSuperelevation,
    lSelected,
    controllingFactor,
    clothoidAActual,
    meetsNote10,
    widening,
    belowNormalRadius: radius < standards.rNormal,
    drainageNote,
  }
}

export function formatVnNumber(value: number, maxDecimals = 1): string {
  return value.toLocaleString("vi-VN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  })
}
