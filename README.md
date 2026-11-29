This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Mở [http://localhost:3000/login](http://localhost:3000/login) để đăng nhập. Firebase Auth dùng `localhost` cho luồng đăng nhập Google khi chạy cục bộ.

## Cấu trúc dashboard

| Nhóm trong sidebar | Thư mục |
| --- | --- |
| Tổng quan | `features/overview/` |
| PERSONAL | `features/personal/` |
| Nhiệm vụ - TASK | `features/task/` |
| COMPANY | `features/company/` |
| FREELANCE | `features/freelance/` |
| Quản trị hệ thống | `features/system/` |

Mỗi nhóm có `data/` cho cấu hình và dữ liệu, `components/` cho giao diện và `services/` cho logic lấy dữ liệu của trang. Các trang khung hiện lấy tiêu đề và cấu hình từ `data/navigation.ts`. Hồ sơ cá nhân và tài khoản hiển thị thông tin của phiên Firebase đã xác minh.

`app/dashboard/` khai báo tuyến và kiểm tra phiên đăng nhập. `lib/dashboard-navigation.ts` tập hợp các nhóm theo thứ tự hiển thị trong sidebar. `features/shared/components/` chứa giao diện dùng chung.

## Nhiệm vụ và nhắc việc

Module TASK cần Node.js 22.13 trở lên. Dữ liệu và tệp đính kèm được lưu ở `.task-data/tasks.sqlite` theo UID Firebase. Khi triển khai, đặt `TASK_DB_PATH` tới ổ đĩa lưu dữ liệu bền vững. Thành viên gia đình là người được phân công trong không gian của chủ tài khoản. Chủ tài khoản có quyền tạo, sửa và mở lại công việc.

Để chạy bản mẫu bằng PowerShell khi dự án đã cấu hình Firebase:

```powershell
$env:TASK_DEMO_DATA = '1'
npm run dev -- --port 3001
```

Đăng nhập tại [localhost:3001](http://localhost:3001/login) rồi mở **Nhiệm vụ - TASK**. Lần đầu vào module, máy chủ tạo 12 công việc mẫu theo ngày Việt Nam trong `.task-data/tasks-demo.sqlite`. Có thể tạo, sửa và xóa như bình thường. Bỏ biến `TASK_DEMO_DATA` trước khi chạy phiên dùng dữ liệu thật.

Máy chủ phân loại deadline theo ngày Việt Nam. Deadline có hiệu lực hết ngày đã chọn. Nhắc trước hạn theo ngày được đặt lúc 08:00 giờ Việt Nam. Nhắc tùy chỉnh và nhắc lặp dùng giờ đã chọn trong biểu mẫu. Trang TASK làm mới dữ liệu từ máy chủ khi mở và mỗi phút khi đang hiển thị.

Khi máy chủ Node.js chạy liên tục, tiến trình của ứng dụng tự quét nhắc việc lúc khởi động và mỗi phút, kể cả khi không có trình duyệt mở. Để chạy từ bộ lập lịch bên ngoài, đặt `TASK_REMINDER_SECRET` giống nhau ở ứng dụng và tiến trình xử lý, rồi chạy `npm run tasks:reminders`. Lệnh hỗ trợ `-- --watch` để quét mỗi phút. Đặt `TASK_APP_URL` nếu máy chủ dùng địa chỉ khác. Các sự kiện được lưu trong SQLite với khóa chống tạo trùng, làm nguồn cho thông báo trong ứng dụng và cho bộ gửi email có thể tích hợp sau.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
