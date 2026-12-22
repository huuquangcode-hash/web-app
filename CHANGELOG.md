# Nhật ký tối ưu & thay đổi dự án (CHANGELOG)

Tài liệu tổng hợp các đợt tối ưu, sửa đổi kỹ thuật và kết quả kiểm chứng của dự án `webapp`.

---

## 2026-12-22 — Nhóm 4: Kiểm thử tự động (Vitest) & Vệ sinh mã nguồn

### Mục tiêu
Bổ sung bộ kiểm thử đơn vị tự động bằng Vitest cho các khối logic thuần quan trọng (RBAC, tính toán Freelance, ngày giờ/nhắc việc TASK, mã hóa OAuth Google Drive, chuẩn hóa link Drive cho COMPANY) và dọn các file/thư mục mẫu dư thừa.

### Thay đổi chính
1. **Phần 4A — Cài đặt & viết 5 bộ Unit Test (Vitest)**
   - `package.json` & `vitest.config.mts` & `tests/stubs/server-only.ts`: Cài `vitest`, thêm script `npm test` / `npm run test:watch`, cấu hình alias `@/*` và stub `server-only` cho môi trường test.
   - `tests/access.test.ts`: Kiểm thử `can`, `canOpenArea`, `canOpenAnyArea`, `isSystemAdmin` (cờ `sharedWorkspace` + fallback legacy `"admin"`), `isSystemReadOnly`, `canSeeFreelanceOwnShare`, `hasSystemItem`.
   - `tests/freelance-calculations.test.ts`: Kiểm thử `allocateDong` (làm tròn `BigInt`), `partnerSharePoints`/`personalSharePoints`, `paymentStages`, `paymentAgreement`, `paymentStageAmounts`, `projectFinance`, `portfolioFinance`, `submissionIsOverdue`.
   - `tests/task-dates-lists.test.ts`: Kiểm thử `addDays`, `daysBetween`, `monthShift`, `deadlineBucket`, `latestReminder` (`none`/`daily`/`weekly`/`monthly` theo giờ VN), `kanbanColumn`, `compareTaskGroups`, `priorityTasks`.
   - `tests/drive-oauth.test.ts`: Kiểm thử cấu hình redirect URI, mã hóa/giải mã AES-256-GCM (`seal`/`unseal`, chống giả mạo AAD/ciphertext), PKCE `beginDriveOAuth` & `verifyDriveOAuth` (kể cả hết hạn cookie).
   - `tests/company-files.test.ts`: Kiểm thử `parseGoogleDriveReference` và schema `companyFileRefInput`.

2. **Phần 4B — Vệ sinh file mẫu & thư mục rỗng (đã duyệt xóa)**
   - Xóa 7 file template shadcn không được import (0 refs): `components/chart-area-interactive.tsx`, `components/data-table.tsx`, `components/section-cards.tsx`, `components/nav-documents.tsx`, `components/nav-projects.tsx`, `components/nav-secondary.tsx`, `components/team-switcher.tsx`.
   - Xóa 4 thư mục rỗng trong `app/`: `app/actions`, `app/calendar-qa-step3-local`, `app/family-layout-qa`, `app/wide-layout-qa`.

3. **Tài liệu**
   - `CLAUDE.md`: Cập nhật hướng dẫn chạy `npm test` và `npm run test:watch`.

### Kết quả kiểm chứng & phát hành
- `npm test`: Pass (**5/5 file, 18/18 test** trong `671 ms`, 0 cảnh báo).
- `npm run lint`: Pass (0 lỗi, 0 cảnh báo).
- `npm run build`: Pass (TypeScript strict + sinh 72/72 trang thành công).
- Đã commit & push lên nhánh `main` (thêm 7 file test/cấu hình Vitest, cập nhật `package.json`, `package-lock.json`, `CLAUDE.md`, `CHANGELOG.md`, xóa 7 file template shadcn không sử dụng và 4 thư mục rỗng).

---

## 2026-12-22 — Nhóm 3: Kiến trúc dài hạn (Biến cấu hình & Hướng lưu hồ sơ lớn cho COMPANY) (`6a06d78`)

### Mục tiêu
Loại bỏ các giá trị hardcode Project ID / Email Super Admin để sẵn sàng dựng môi trường Staging/Test độc lập (vẫn tương thích ngược 100% với Vercel Production), và chốt kiến trúc + schema lưu trữ hồ sơ dung lượng lớn cho module `COMPANY` theo Phương án A (Metadata trên Firestore + Liên kết Google Drive).

### Thay đổi chính
1. **Phần 3A — Tách hardcode sang biến môi trường (fallback an toàn)**
   - `lib/firestore-admin.ts`: Đọc `FIREBASE_EXPECTED_PROJECT_ID` (mặc định `"web-app-8d1b9"`).
   - `features/system/services/access-store.ts`, `features/system/services/admin-store.ts`, `features/overview/components/overview-dashboard-page.tsx`: Thêm `getSuperAdminEmail()` đọc `FIREBASE_SUPER_ADMIN_EMAIL` (mặc định `"huuquangcode@gmail.com"`).
   - `scripts/import-task-sqlite.mjs` & `scripts/verify-super-admin-email.ps1`: Đọc 2 biến env mới thay cho giá trị cố định.
   - `.env.example` & `README.md`: Bổ sung hướng dẫn khai báo `FIREBASE_EXPECTED_PROJECT_ID` và `FIREBASE_SUPER_ADMIN_EMAIL`.

2. **Phần 3B (Phương án A) — Chuẩn hóa lưu trữ hồ sơ lớn qua Google Drive cho `COMPANY`**
   - `features/company/data/company-files.ts`: Định nghĩa danh mục hồ sơ HTKT (`companyFileCategories`), hàm nhận diện & tách ID tệp/thư mục Google Drive (`parseGoogleDriveReference`), và Zod schema `companyFileRefInput` (chỉ cho phép `https:`).
   - `docs/company-storage-architecture.md`: Tài liệu chốt kiến trúc Firestore metadata + Google Drive, cấu trúc collection đề xuất cho `companyProjects`, và cách tái sử dụng kết nối Drive từ module `EXTENSION`.

### Kết quả kiểm chứng & phát hành
- `npm run lint`: Pass (0 lỗi, 0 cảnh báo).
- `npm run build`: Pass (TypeScript strict + sinh 72/72 trang thành công).
- Đã commit & push lên nhánh `main` (11 file: 9 sửa, 2 tạo mới).

---

## 2026-12-20 — Nhóm 2: Bảo mật & Phân quyền API (`0b88d7a`)

### Mục tiêu
Đồng bộ kiểm tra phân quyền chi tiết theo mục con (`areas`) xuống tầng API (Defense in Depth), loại bỏ nhận diện vai trò quản trị theo chuỗi tên cứng `"admin"`, và thống nhất bảo vệ CSRF cho endpoint đăng xuất.

### Thay đổi chính
1. **Siết kiểm tra `canOpenArea` / `canOpenAnyArea` ở tầng API**
   - `features/system/data/areas.ts`: Bổ sung các tập area chuẩn `personalAreas`, `extensionAreas`, `taskApiAreas`, `freelancePageAreas`.
   - `features/system/data/access.ts`: Thêm helper `canOpenAnyArea(access, areas)`.
   - `features/extension/services/extension-request.ts`: Mở rộng `extensionWorkspace()` hỗ trợ kiểm tra danh sách `areas` bắt buộc.
   - Áp dụng kiểm tra đúng mục con cho toàn bộ route API:
     - `app/api/extension/notes/route.ts` (`tien-ich/ghi-chu`)
     - `app/api/extension/mind-maps/route.ts`, `file/route.ts`, `word/route.ts` (`tien-ich/so-do-tu-duy`)
     - `app/api/extension/personal-documents/route.ts` (`tien-ich/tai-lieu-cua-toi`)
     - `app/api/extension/drive/route.ts`, `drive/callback/route.ts` (`tien-ich/google-drive`)
     - `app/api/extension/counts/route.ts` (`tien-ich/*`)
     - `app/api/personal/route.ts`, `app/api/personal/file/route.ts` (`personal/*`)
     - `app/api/tasks/route.ts`, `app/api/tasks/attachments/[id]/route.ts` (`task/*` hoặc `tong-quan/*`)
     - `app/api/freelance/route.ts` (`freelance/*`)
     - `features/system/services/admin-store.ts` (`loadAdminView` kiểm tra thêm `canOpenArea(access, "quan-tri", item)`).
   - Đồng bộ `features/system/services/access-store.ts` (`dashboardLinks`) và `app/dashboard/layout.tsx` (`BrowserReminders`) để client không gọi API ngoài phạm vi area được cấp.

2. **Thay thế nhận diện `isSystemAdmin` bằng cờ tường minh `sharedWorkspace`**
   - `features/system/data/access.ts`: Thêm `sharedWorkspace?: boolean` vào `Role` và `roleInput`. Hàm `isSystemAdmin()` ưu tiên `role.sharedWorkspace === true` và chỉ fallback về tên `"admin"` với các role cũ trong Firestore chưa có trường `sharedWorkspace` (tương thích ngược 100%).
   - `features/system/services/admin-store.ts`: Lưu tường minh `sharedWorkspace` khi tạo/sửa vai trò (`save-role`).
   - `features/system/components/roles-panel.tsx`: Thêm checkbox *"Truy cập không gian dữ liệu dùng chung (vai trò quản trị hệ thống)"* trong biểu mẫu vai trò.

3. **Thống nhất bảo vệ CSRF cho `DELETE /api/auth/session`**
   - `lib/dashboard-session-client.ts`: Gửi header `x-session-request: 1` trong `clearDashboardSession()`.
   - `app/api/auth/session/route.ts`: Từ chối `DELETE` với HTTP `403` nếu thiếu header `x-session-request: 1`.

4. **Tài liệu**
   - `README.md`: Cập nhật mô tả kiểm tra `areas` ở tầng API và cờ vai trò không gian dùng chung.

### Kết quả kiểm chứng
- `npm run lint`: Pass (0 lỗi, 0 cảnh báo).
- `npm run build`: Pass (TypeScript strict + sinh 72/72 trang thành công).
- Test thực tế trên Chrome (`localhost:3001`):
  - Trang **Phân quyền** (`/dashboard/quan-tri/phan-quyen`) và biểu mẫu **Tạo vai trò** hiển thị đúng checkbox *"Truy cập không gian dữ liệu dùng chung (vai trò quản trị hệ thống)"*.
  - Toàn bộ 9 endpoint GET đã siết `areas` (`/api/tasks`, `/api/personal`, `/api/freelance`, `/api/extension/{counts,notes,mind-maps,personal-documents,drive}`, `/api/system?view=phan-quyen`) đều trả `200` (`158–365 ms`, riêng `/api/system` `755 ms`).
  - Test CSRF: `DELETE /api/auth/session` thiếu header `x-session-request` bị chặn với HTTP `403` và giữ nguyên phiên đăng nhập (`GET /api/system` ngay sau đó vẫn `200`).
  - Mở kiểm tra các trang `/dashboard/tien-ich/ghi-chu` và `/dashboard/freelance/du-an` hiển thị đầy đủ dữ liệu, `0` lỗi console/API.

---

## 2026-12-20 — Nhóm 1: Hiệu năng & Chi phí vận hành (`7b6bb99`)

### Mục tiêu
Giảm lượt đọc Firestore thừa trong module TASK, giảm độ trễ xác thực lặp ở Firebase Admin, và hạn chế refetch / re-render thừa phía trình duyệt.

### Thay đổi chính
1. **Lọc thông minh quét nhắc việc trong TASK**
   - `features/task/data/task-documents.ts`: Thêm `lastReminderScanAt?: string` vào `TaskWorkspaceDocument`.
   - `features/task/services/task-store.ts`: Tính `triggerAt` trong bộ nhớ, chỉ đọc `systemSettings` và chạy `materializeCandidates()` cho nhắc việc mới từ sau `lastReminderScanAt` (task vừa sửa, nhắc việc vừa qua giờ kích hoạt, sang ngày mới hoặc quá chu kỳ dự phòng 30 phút).
   - `app/api/tasks/route.ts`: Chỉ đồng bộ nhắc việc sau các lệnh `POST` ảnh hưởng hạn/trạng thái (`save`, `copy`, `restore`, `completion`).

2. **Deduplicate & Cache ngắn 30s tra cứu người dùng Firebase**
   - `lib/firebase-session.ts`: Giữ xác minh JWT cục bộ (`verifyIdToken`) trên mọi request; thêm in-flight deduplication và cache tối đa 200 mục / TTL 30 giây cho `auth.getUser(uid)`, hỗ trợ `{ fresh: true }` và `invalidateFirebaseUserCache(uid)`.
   - `app/api/auth/session/route.ts` & `features/system/services/admin-store.ts`: Bắt buộc `fresh: true` khi đăng nhập và hủy cache ngay khi đăng xuất hoặc sửa/khóa/xóa tài khoản.

3. **Ổn định `TaskWorkspaceProvider`**
   - `features/task/components/task-workspace-provider.tsx`: Thêm cooldown 20 giây cho `visibilitychange`, bọc `showSidebarCounts` / `execute` bằng `useCallback` và context value bằng `useMemo`.

### Kết quả kiểm chứng
- `npm run lint` & `npm run build`: Pass (72/72 trang).
- Test thực tế trên Chrome (`localhost:3001`): `GET /api/tasks` warm giảm từ `~807 ms` xuống `326–341 ms` (~2.4×), `POST /api/auth/presence` từ `1,644 ms` xuống `654–740 ms`, chuyển tab trong 20s phát sinh `0` request thừa, `0` lỗi console/API.
