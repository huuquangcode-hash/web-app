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

## Firestore và module TASK

Ứng dụng lưu công việc, danh mục, thành viên, tùy chọn, thông báo và tệp đính kèm trong database `(default)` của project `web-app-8d1b9`. Firebase Auth xác minh người dùng. API Next.js dùng Firebase Admin SDK và chỉ truy cập `taskWorkspaces/{uid}` của phiên đã xác minh. Tệp được lưu theo từng đoạn trong Firestore. Mỗi lần lưu có thể tải tối đa 4 tệp với tổng dung lượng 4 MiB để phù hợp giới hạn request của Vercel.

### Cấu hình dữ liệu thật

1. Trong Firebase Console của `web-app-8d1b9`, mở **Firestore Database** và tạo database `(default)` ở chế độ Standard / Firestore Native nếu chưa có.
2. Trong Google Cloud IAM, cấp cho service account của ứng dụng quyền **Cloud Datastore User** (`roles/datastore.user`). Tạo khóa JSON cho tài khoản theo quy trình của dự án.
3. Giữ các biến `NEXT_PUBLIC_FIREBASE_*` hiện có. Đặt khóa trong biến phía máy chủ `FIREBASE_SERVICE_ACCOUNT_JSON`. Trong `.env.local`, đặt JSON trên một dòng, bao quanh bằng dấu nháy đơn. Trên Vercel, nhập JSON trực tiếp vào **Settings → Environment Variables → Production** rồi triển khai lại. Giữ khóa ngoài Git và tránh dùng tiền tố `NEXT_PUBLIC_`.

Trình duyệt gọi API Next.js. Trong **Firestore Database → Rules**, có thể chặn truy cập trực tiếp tới dữ liệu TASK bằng quy tắc sau trong khối `match /databases/{database}/documents` hiện có:

```text
match /taskWorkspaces/{document=**} {
  allow read, write: if false;
}
```

Giữ các quy tắc đang dùng cho collection khác và kiểm tra các quy tắc rộng có thể cấp quyền chồng lên đường dẫn này. Firebase Admin SDK dùng IAM. File `firestore.rules` là cấu hình tối thiểu dùng khi kiểm thử dự án này.

### Chạy cục bộ

Để dùng Firestore thật sau khi cài thông tin xác thực vào `.env.local`:

```powershell
npm run dev -- --port 3001
```

Mở [localhost:3001](http://localhost:3001/login), đăng nhập và vào **Nhiệm vụ - TASK**. Để thử tách biệt dữ liệu cloud, chạy Firebase CLI với Java 21 trở lên trong terminal thứ nhất:

```powershell
firebase emulators:start --only firestore --project web-app-8d1b9
```

Trong terminal thứ hai:

```powershell
$env:FIRESTORE_EMULATOR_HOST='127.0.0.1:8080'
npm run dev -- --port 3001
```

Phiên Emulator vẫn dùng Firebase Auth hiện có để xác minh người dùng. Biến `FIRESTORE_EMULATOR_HOST` chỉ dùng cục bộ.

### Nhập dữ liệu SQLite cũ

Giữ bản sao SQLite trước khi chuyển đổi. Dùng Node.js 22.18 trở lên cho lệnh nhập. Lệnh đầu chỉ đếm dữ liệu và mở tệp nguồn ở chế độ chỉ đọc. Lệnh thứ hai dùng cấu hình Firestore của môi trường để nhập. Chạy trước khi đưa workspace vào sử dụng để giữ nguyên lịch sử và tùy chọn từ bản cũ.

```powershell
npm run tasks:import-sqlite -- .task-data/tasks.sqlite
npm run tasks:import-sqlite -- .task-data/tasks.sqlite --apply
```

Lệnh nhập giữ UID tài khoản, bỏ công việc mẫu, giữ các bản ghi Firestore đã có và dùng cùng khóa chống trùng với bộ xử lý nhắc việc. Khi thử nhập, có thể đặt `FIRESTORE_EMULATOR_HOST` để chọn Emulator.

### Nhắc việc

Máy chủ phân loại deadline theo ngày Việt Nam. Deadline có hiệu lực hết ngày đã chọn. Nhắc trước hạn đặt lúc 08:00 giờ Việt Nam. Nhắc tùy chỉnh và nhắc lặp dùng giờ đã chọn trong biểu mẫu. Trang TASK làm mới dữ liệu từ máy chủ khi mở và mỗi phút khi đang hiển thị.

Khi máy chủ Node.js chạy liên tục, tiến trình ứng dụng tự quét nhắc việc lúc khởi động và mỗi phút. Trên Vercel, dùng bộ lập lịch bên ngoài để gọi API nhắc việc. Đặt `TASK_REMINDER_SECRET` giống nhau ở ứng dụng và tiến trình xử lý, rồi chạy `npm run tasks:reminders`. Lệnh hỗ trợ `-- --watch` và `TASK_APP_URL` để trỏ tới bản triển khai.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!
