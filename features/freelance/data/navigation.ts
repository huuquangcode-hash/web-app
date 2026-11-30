export const freelanceNavigation = {
  id: "freelance",
  title: "FREELANCE",
  items: [
    { id: "tong-quan", title: "Tổng quan" },
    { id: "du-an", title: "Dự án thiết kế" },
    { id: "cong-su", title: "Cộng sự & tỷ lệ chia" },
    { id: "tien-do-thiet-ke", title: "Nội dung công việc" },
    { id: "thu-tien-cong-no", title: "Tạm ứng & thanh toán" },
    { id: "san-pham-thiet-ke", title: "Kế hoạch nộp hồ sơ" },
  ],
} as const

export type FreelanceView = (typeof freelanceNavigation.items)[number]["id"]

export const freelanceLegacyRoutes = new Map([
  ["khach-hang", "du-an"], ["bao-gia", "du-an"], ["hop-dong", "du-an"],
  ["chi-phi", "thu-tien-cong-no"], ["doanh-thu-loi-nhuan", "thu-tien-cong-no"],
])
