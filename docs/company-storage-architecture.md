# Kiến trúc lưu trữ hồ sơ lớn cho module COMPANY (Phương án A)

Tài liệu này chốt chuẩn lưu trữ cho phân hệ **COMPANY** (quản lý dự án thiết kế Hạ tầng kỹ thuật, giao thông, khảo sát, hợp đồng, thẩm tra, bàn giao và thanh toán).

## 1. Quyết định kiến trúc

- **Không** nhân bản cơ chế cắt tệp thành chunk 640 KiB vào Firestore như `TASK` / `PERSONAL`.
  - Lý do: Hồ sơ thiết kế HTKT (bản vẽ CAD `.dwg`, bản vẽ PDF xuất khổ A1/A3, hồ sơ khảo sát địa chất/địa hình, hợp đồng scan, hồ sơ thanh quyết toán) thường có dung lượng từ vài chục MB đến hàng trăm MB — vượt trần payload **4 MiB/request** của Vercel Serverless và làm tăng mạnh chi phí đọc/ghi Firestore.
- **Áp dụng Phương án A — Hybrid: Metadata trên Firestore + Liên kết Google Drive**:
  - Toàn bộ tệp và thư mục hồ sơ gốc lưu trên **Google Drive** (không giới hạn bởi trần 4 MiB của Vercel, không phát sinh thêm chi phí Cloud Storage / nâng cấp gói).
  - **Firestore** chỉ lưu metadata chuẩn hóa (`CompanyFileRef`) gắn với từng dự án/hạng mục: tên hồ sơ, phân loại (`hop-dong`, `khao-sat`, `thiet-ke-giao-thong`, `thiet-ke-htkt`, `tham-dinh`, `ban-giao`, `thanh-toan`, `khac`), mã hiệu bản vẽ/hợp đồng, phiên bản (`revision`), ghi chú, đường dẫn `https://`, và định danh tệp/thư mục Drive (nếu chọn từ kết nối Drive).

## 2. Schema chuẩn hóa sẵn sàng tái sử dụng

Schema và bộ phân tích liên kết Google Drive được định nghĩa tại:
- `features/company/data/company-files.ts`
  - `companyFileCategories`: Danh mục chuẩn cho 13 mục của `COMPANY`.
  - `parseGoogleDriveReference(url)`: Tự động nhận diện `drive-file`, `drive-folder`, hoặc `external-link` và tách `driveFileId` từ đường dẫn `drive.google.com` / `docs.google.com`.
  - `companyFileRefInput`: Validate đầu vào bằng Zod (chỉ chấp nhận `https:`, giới hạn độ dài, kiểm tra định dạng `driveAccountId` & `driveFileId`).

## 3. Cấu trúc Firestore đề xuất khi xây dựng `COMPANY`

```text
companyProjects/{projectId}
  ├─ (thông tin dự án, chủ đầu tư, nhà thầu tư vấn, trạng thái, tiến độ, giá trị hợp đồng)
  └─ files/{fileRefId}          # lưu CompanyFileRef (metadata + link Google Drive)
```

- Tương tự `freelanceProjects`, truy cập dữ liệu `COMPANY` đi hoàn toàn qua **Next.js API Route + Firebase Admin SDK** (`firestore.rules` tiếp tục chặn truy cập trực tiếp từ browser).
- API kiểm tra quyền theo `scope: "company"` kết hợp `canOpenArea(access, "company", <item>)` để đồng bộ với cơ chế phân quyền ở Nhóm 2.

## 4. Tích hợp với Google Drive đã có ở `EXTENSION`

1. **Cách 1 — Dán link Google Drive trực tiếp**: Người dùng copy link chia sẻ file/thư mục Drive dán vào biểu mẫu hồ sơ; `parseGoogleDriveReference()` tự nhận loại `drive-file` / `drive-folder` và lưu metadata.
2. **Cách 2 — Chọn trực tiếp từ Drive đã kết nối**: Tái sử dụng `listDriveAccounts` / `listDriveFiles` trong `features/extension/services/drive-store.ts` để mở hộp thoại duyệt thư mục Drive ngay trong trang `COMPANY` (chỉ đọc metadata bằng scope `drive.metadata.readonly`).
3. **Kiểm soát quyền xem tệp**: Khi bấm mở tệp/thư mục, trình duyệt mở trực tiếp liên kết Google Drive — Google tự xác thực quyền chia sẻ theo tài khoản Google đang đăng nhập của người xem, tránh lộ tệp nội bộ qua proxy server.
