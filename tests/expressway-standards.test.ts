import { describe, expect, it } from "vitest"

import {
  calculateMainlineCurve,
  calculateRampCurve,
  getRampStandards,
  getRampWidening,
  MAINLINE_STANDARDS,
} from "@/features/company/data/expressway-standards"

describe("Mainline expressway standards & interpolation (QCVN 117:2024 + TCVN 5729:2012)", () => {
  it("prioritizes QCVN 117:2024/BGTVT values and preserves TCVN 5729:2012 cross-references", () => {
    expect(MAINLINE_STANDARDS[120].stoppingSightDistance).toBe(210)
    expect(MAINLINE_STANDARDS[120].stoppingSightDistanceTcvn).toBe(230)
    expect(MAINLINE_STANDARDS[100].maxDowngrade).toBe(6)
    expect(MAINLINE_STANDARDS[100].maxDowngradeTcvn).toBe(5.5)
    expect(MAINLINE_STANDARDS[120].sagRadiusLimit).toBe(4000)
    expect(MAINLINE_STANDARDS[120].sagRadiusLimitTcvn).toBe(5000)
    expect(MAINLINE_STANDARDS[120].verticalLengthNormal).toBe(250)
    expect(MAINLINE_STANDARDS[60].verticalLengthNormal).toBe(120)
  })

  it("matches Excel 1 quick lookup example (Cấp 100, R = 1000 m)", () => {
    const res = calculateMainlineCurve(100, 1000)
    expect(res.valid).toBe(true)
    if (!res.valid) return

    expect(res.iscRaw).toBe(3.444)
    expect(res.iscRounded).toBe(3.5)
    expect(res.transitionLength).toBe(100)
    expect(res.clothoidA).toBe(316.2)
    expect(res.clothoidStatus).toBe("increase-l")
    expect(res.drainageSeverity).toBe("none")
    expect(res.belowNormalRadius).toBe(false)
  })

  it("matches Excel 1 multi-radius table across grades and flags drainage warnings", () => {
    const c60 = calculateMainlineCurve(60, 200)
    expect(c60.valid).toBe(true)
    if (c60.valid) {
      expect(c60.iscRounded).toBe(6.0)
      expect(c60.transitionLength).toBe(117.3)
      expect(c60.belowNormalRadius).toBe(true)
    }

    const c80 = calculateMainlineCurve(80, 500)
    expect(c80.valid).toBe(true)
    if (c80.valid) {
      expect(c80.iscRounded).toBe(4.5)
      expect(c80.transitionLength).toBe(125.6)
      expect(c80.drainageSeverity).toBe("none")
    }

    // Drainage mandatory warning when |isc| < 1% (between row 5 and row 6)
    const c120Zero = calculateMainlineCurve(120, 4000)
    expect(c120Zero.valid).toBe(true)
    if (c120Zero.valid) {
      expect(c120Zero.iscRounded).toBe(0)
      expect(c120Zero.transitionLength).toBe(125)
      expect(c120Zero.drainageSeverity).toBe("mandatory")
      expect(c120Zero.drainageMessage).toContain("0,50%")
    }

    // Drainage caution when 1% <= |isc| < 2% (between row 5 and row 6)
    const c80Caution = calculateMainlineCurve(80, 1400)
    expect(c80Caution.valid).toBe(true)
    if (c80Caution.valid) {
      expect(c80Caution.iscRounded).toBe(1.5)
      expect(c80Caution.drainageSeverity).toBe("caution")
    }

    // No superelevation at R >= row 6
    const c100Flat = calculateMainlineCurve(100, 4000)
    expect(c100Flat.valid).toBe(true)
    if (c100Flat.valid) {
      expect(c100Flat.iscRounded).toBe(-2)
      expect(c100Flat.transitionLength).toBe(0)
      expect(c100Flat.clothoidStatus).toBe("no-transition")
      expect(c100Flat.drainageSeverity).toBe("none")
    }

    // Rejects R < Rmin
    const invalid = calculateMainlineCurve(100, 400)
    expect(invalid.valid).toBe(false)
  })
})

describe("Ramp interchange standards & linear speed interpolation (TCVN 5729:2012 Bảng 8–17)", () => {
  it("matches Excel 2 quick lookup example (V = 60 km/h, R = 200 m, B = 4.00 m, 1 làn - Mép)", () => {
    const res = calculateRampCurve({
      speed: 60,
      radius: 200,
      width: 4.0,
      axisType: "1-lan-mep",
    })
    expect(res.valid).toBe(true)
    if (!res.valid) return

    expect(res.superelevationRangeLabel).toBe("7% ~ 8%")
    expect(res.superelevationCalc).toBe(7.5)
    expect(res.clothoidAMin).toBe(70)
    expect(res.lClothoid).toBe(24.5)
    expect(res.transitionRateN).toBe(200)
    expect(res.lSuperelevation).toBe(60.0)
    expect(res.lSelected).toBe(60.0)
    expect(res.controllingFactor).toBe("superelevation")
    expect(res.widening).toBe(0)
    expect(res.zeroSlopeMinRateN).toBe(500)
  })

  it("linearly interpolates 70 km/h between 60 km/h and 80 km/h per note below Table 17", () => {
    const std70 = getRampStandards(70)
    expect(std70).not.toBeNull()
    if (!std70) return

    expect(std70.interpolated).toBe(true)
    expect(std70.bracket).toEqual([60, 80])
    expect(std70.rLimit).toBe(175)
    expect(std70.rNormal).toBe(215)
    expect(std70.clothoidA).toBe(105)
    expect(std70.maxGrade).toBe(4.5)
    expect(std70.stoppingSightDistance).toBe(92.5)
    expect(std70.superelevationBounds.rNoSuperelevation).toBe(2000)
    expect(std70.transitionRateN["1-lan-tim"]).toBe(237.5)
    expect(std70.transitionRateN["2-lan-mep"]).toBe(137.5)

    const calc70 = calculateRampCurve({ speed: 70, radius: 300, width: 4.0, axisType: "1-lan-mep" })
    expect(calc70.valid).toBe(true)
    if (calc70.valid) {
      expect(calc70.lClothoid).toBe(36.8) // 105^2 / 300 = 36.75 -> 36.8
    }
  })

  it("handles Table 13 boundary conventions, widening (Table 16), and initial cross slope", () => {
    // 35 km/h R = 70 -> 6~7% (fixed continuity for TCVN print typo)
    const r35 = calculateRampCurve({ speed: 35, radius: 70, width: 4, axisType: "1-lan-mep" })
    expect(r35.valid).toBe(true)
    if (r35.valid) expect(r35.superelevationRangeLabel).toBe("6% ~ 7%")

    // 50 km/h boundary around 500 m
    const r50At500 = calculateRampCurve({ speed: 50, radius: 500, width: 4, axisType: "1-lan-mep" })
    const r50At501 = calculateRampCurve({ speed: 50, radius: 501, width: 4, axisType: "1-lan-mep" })
    expect(r50At500.valid && r50At500.superelevationRangeLabel).toBe("3%")
    expect(r50At501.valid && r50At501.superelevationRangeLabel).toBe("2%")

    // Initial cross slope -2% adds 2% to delta slope
    const rWithInit = calculateRampCurve({
      speed: 60,
      radius: 200,
      width: 4.0,
      axisType: "1-lan-mep",
      initialCrossSlope: -2,
    })
    expect(rWithInit.valid).toBe(true)
    if (rWithInit.valid) {
      // 4 * ((7.5 - (-2)) / 100) * 200 = 76.0 m
      expect(rWithInit.lSuperelevation).toBe(76.0)
    }

    // Table 16 widening
    expect(getRampWidening(25, 1)).toBe(2.0)
    expect(getRampWidening(25, 2)).toBe(2.25)
    expect(getRampWidening(72, 1)).toBe(0)
    expect(getRampWidening(47, 2)).toBe(0)
    expect(getRampWidening(20, 1)).toBeNull()

    // Rejects invalid speed and R < Rgh
    expect(calculateRampCurve({ speed: 25, radius: 100, width: 4, axisType: "1-lan-mep" }).valid).toBe(false)
    expect(calculateRampCurve({ speed: 80, radius: 200, width: 4, axisType: "1-lan-mep" }).valid).toBe(false)
  })
})
