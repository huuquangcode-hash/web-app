export const freelanceNavigation = {
  id: "freelance",
  title: "FREELANCE",
  items: [
    { id: "tong-quan", title: "Tổng quan" },
    { id: "du-an", title: "Dự án thiết kế" },
    { id: "noi-dung-chi-tiet", title: "Nội dung chi tiết" },
  ],
} as const

export type FreelanceView = (typeof freelanceNavigation.items)[number]["id"]

/** Sections shown as tabs inside "Nội dung chi tiết"; the ids were standalone menu items before. */
export const freelanceDetailTabs = [
  { id: "cong-su", title: "Cộng sự & tỷ lệ chia" },
  { id: "tien-do-thiet-ke", title: "Nội dung công việc" },
  { id: "thu-tien-cong-no", title: "Tạm ứng & thanh toán" },
  { id: "san-pham-thiet-ke", title: "Kế hoạch nộp hồ sơ" },
] as const

export type FreelanceDetailTab = (typeof freelanceDetailTabs)[number]["id"]

export function isFreelanceDetailTab(value: unknown): value is FreelanceDetailTab {
  return freelanceDetailTabs.some(({ id }) => id === value)
}

/** Link to a "Nội dung chi tiết" tab, optionally filtered to one project. */
export function freelanceDetailHref(tab: FreelanceDetailTab, projectId?: string) {
  const params = new URLSearchParams({ muc: tab })
  if (projectId) params.set("duAn", projectId)
  return `/dashboard/freelance/noi-dung-chi-tiet?${params}`
}

export const freelanceLegacyRoutes = new Map([
  ["khach-hang", "du-an"], ["bao-gia", "du-an"], ["hop-dong", "du-an"],
  ["chi-phi", "thu-tien-cong-no"], ["doanh-thu-loi-nhuan", "thu-tien-cong-no"],
])
