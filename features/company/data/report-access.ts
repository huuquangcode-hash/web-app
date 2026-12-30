import { can, canOpenArea, type Access } from "@/features/system/data/access"

import { companyNavigation } from "./navigation"
import type { ReportPermissions } from "./report-schema"

export const reportItemId = "khu-dan-cu-thuyet-minh"
const companyScope = { scope: "company" } as const

/** Thuyết minh là hồ sơ riêng của từng người: cần mở được mục menu và có quyền tương ứng trong phạm vi THIẾT KẾ. */
export function canUseReports(access: Access, permission: "read" | "create" | "update" | "delete") {
  return canOpenArea(access, companyNavigation.id, reportItemId) && can(access, permission, companyScope)
}

export function reportPermissions(access: Access): ReportPermissions {
  return {
    canCreate: canUseReports(access, "create"),
    canUpdate: canUseReports(access, "update"),
    canDelete: canUseReports(access, "delete"),
  }
}
