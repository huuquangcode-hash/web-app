export const overviewNavigation = {
  id: "tong-quan",
  title: "Tổng quan",
  items: [
    { id: "dashboard", title: "Dashboard tổng hợp" },
    { id: "lich-cong-viec", title: "Lịch công việc" },
    { id: "cong-viec-cua-toi", title: "Công việc của tôi" },
    { id: "thong-bao-nhac-viec", title: "Thông báo và nhắc việc" },
  ],
} as const

export const overviewActivityDescriptions = {
  "lich-cong-viec": "Lịch hẹn và các mốc công việc",
  "cong-viec-cua-toi": "Các đầu việc bạn cần theo dõi",
  "thong-bao-nhac-viec": "Cập nhật và nhắc việc cần xem",
} as const
