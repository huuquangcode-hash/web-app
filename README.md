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
| THIẾT KẾ | `features/company/` |
| FREELANCE | `features/freelance/` |
| Tiện ích - EXTENSION | `features/extension/` |
| Quản trị hệ thống | `features/system/` |

Mỗi nhóm có `data/` cho cấu hình và dữ liệu, `components/` cho giao diện và `services/` cho logic lấy dữ liệu của trang. Các trang khung hiện lấy tiêu đề và cấu hình từ `data/navigation.ts`. Hồ sơ cá nhân và tài khoản hiển thị thông tin của phiên Firebase đã xác minh.

`app/dashboard/` khai báo tuyến và kiểm tra phiên đăng nhập. `lib/dashboard-navigation.ts` tập hợp các nhóm theo thứ tự hiển thị trong sidebar. `features/shared/components/` chứa giao diện dùng chung.

## Firestore và module TASK

Ứng dụng lưu công việc, danh mục, thành viên, tùy chọn, thông báo và tệp đính kèm trong database `(default)` của project `web-app-8d1b9`. Firebase Auth xác minh người dùng. API Next.js dùng Firebase Admin SDK và chỉ truy cập `taskWorkspaces/{uid}` của phiên đã xác minh. Tệp được lưu theo từng đoạn trong Firestore. Mỗi lần lưu có thể tải tối đa 4 tệp với tổng dung lượng 4 MiB để phù hợp giới hạn request của Vercel.

### Kích hoạt Quản trị hệ thống

1. Trong Firebase Authentication của `web-app-8d1b9`, xác minh địa chỉ `huuquangcode@gmail.com` và lấy UID của chính tài khoản đó (khi tách môi trường Staging/Test sang project hoặc tài khoản khác, có thể ghi đè qua biến máy chủ `FIREBASE_EXPECTED_PROJECT_ID` và `FIREBASE_SUPER_ADMIN_EMAIL`). Nếu dùng Email/Password, chạy `.\scripts\verify-super-admin-email.ps1` từ thư mục dự án, nhập mật khẩu qua lời nhắc ẩn, mở thư xác minh rồi chạy lại để lấy UID. Điền UID vào `FIREBASE_SUPER_ADMIN_UID` trong cấu hình máy chủ. Nếu vừa xác minh email, đăng xuất rồi đăng nhập lại để làm mới token.
2. Service account trong `FIREBASE_SERVICE_ACCOUNT_JSON` cần quyền **Cloud Datastore User** và các quyền Authentication `firebaseauth.users.get`, `firebaseauth.users.create`, `firebaseauth.users.update` cho xác minh phiên, liệt kê, tạo và sửa tài khoản. Ưu tiên vai trò IAM tùy chỉnh chỉ gồm các quyền Authentication cần dùng. [Quyền Firebase Authentication trong Google Cloud IAM](https://docs.cloud.google.com/iam/docs/roles-permissions/firebaseauth)
3. Áp dụng Rules và indexes bằng `firebase deploy --only firestore:rules,firestore:indexes --project web-app-8d1b9`. Nếu dự án đã có bucket Cloud Storage, áp dụng thêm `firebase deploy --only storage --project web-app-8d1b9`. Tệp TASK đi qua API và hiện lưu trong Firestore.
4. Trên Vercel, đặt các biến máy chủ cho môi trường đích rồi redeploy. Đăng nhập bằng Super Admin, mở **Quản trị hệ thống → Phân quyền**, tạo vai trò và gán cho các tài khoản cần tiếp tục làm việc. Tài khoản hiện có giữ dữ liệu theo UID và sẽ ở trạng thái chờ cho đến khi được gán quyền.

Mục **Quản lý tài khoản** ghi nhận trực tuyến từ tín hiệu định kỳ của trang dashboard trong 90 giây gần nhất. Biểu mẫu **Gán hoặc thay thế vai trò** (trước đây ở mục Thành viên không gian làm việc) nằm dưới bảng tài khoản; người quản lý không gian có quyền quản lý thành viên vẫn mở được mục này và chỉ thấy tài khoản trong phạm vi của mình. Đăng xuất xóa tín hiệu của phiên hiện tại. Trình duyệt tự đăng xuất sau 20 phút không có thao tác (chuột, bàn phím, chạm, cuộn), tính chung cho mọi tab, và cảnh báo trước 1 phút. Xóa tài khoản trên giao diện là xóa mềm, giữ UID và dữ liệu để phục hồi. Thành viên đặt mật khẩu qua liên kết tự phục vụ trên trang đăng nhập.

Khi tạo vai trò ở **Phân quyền**, mục **Phạm vi áp dụng** là danh sách checkbox theo nhóm (Tổng quan, PERSONAL, TASK, TIỆN ÍCH, THIẾT KẾ, FREELANCE, Quản trị hệ thống) và từng mục con. Ô **FREELANCE → Giá trị của tôi** cho phép vai trò xem phần chia của chủ dự án. Vai trò lưu danh sách `areas` dạng `nhóm/mục` trong `accessRoles`; phạm vi dữ liệu (`scope`) được suy ra từ các nhóm đã chọn. Thanh điều hướng, từng trang và các API tương ứng (`PERSONAL`, `TASK`, `TIỆN ÍCH`, `FREELANCE`, `Quản trị hệ thống`) đều kiểm tra quyền theo danh sách `areas` đã tích. Vai trò cũ không có `areas` giữ nguyên hành vi theo phạm vi. Vai trò quản trị không gian dùng chung được cấu hình qua cờ tường minh trên vai trò (giữ tương thích ngược với vai trò cũ có tên `Admin`). Vai trò chỉ có quyền xem xem dữ liệu dùng chung của Super Admin. Gán vai trò tại **Quản lý tài khoản → Chỉnh sửa** chỉ cần chọn vai trò. Super Admin xóa hoặc ngừng vai trò đang được gán thì hệ thống tự thu hồi vai trò khỏi các tài khoản đó và ghi nhật ký.

Để dùng nút **Xóa vĩnh viễn**, thêm `firebaseauth.users.delete` vào vai trò IAM của service account. Chỉ Super Admin có thể xóa vĩnh viễn tài khoản đã xóa mềm. Thao tác xóa danh tính đăng nhập Firebase và bỏ quyền truy cập, giữ dữ liệu công việc và nhật ký kiểm toán.

### Cấu hình dữ liệu thật

1. Trong Firebase Console của `web-app-8d1b9`, mở **Firestore Database** và tạo database `(default)` ở chế độ Standard / Firestore Native nếu chưa có.
2. Trong Google Cloud IAM, cấp cho service account của ứng dụng quyền **Cloud Datastore User** (`roles/datastore.user`). Tạo khóa JSON cho tài khoản theo quy trình của dự án.
3. Giữ các biến `NEXT_PUBLIC_FIREBASE_*` hiện có. Đặt khóa trong biến phía máy chủ `FIREBASE_SERVICE_ACCOUNT_JSON`. Trong `.env.local`, đặt JSON trên một dòng, bao quanh bằng dấu nháy đơn. Trên Vercel, nhập JSON trực tiếp vào **Settings → Environment Variables → Production** rồi triển khai lại. Giữ khóa ngoài Git và tránh dùng tiền tố `NEXT_PUBLIC_`.

Trình duyệt gọi API Next.js. Rules trong dự án chặn truy cập trực tiếp từ SDK phía trình duyệt. Firebase Admin SDK dùng IAM. API kiểm tra vai trò và phạm vi trên từng yêu cầu.

### Chạy cục bộ

Để dùng Firestore thật sau khi cài thông tin xác thực vào `.env.local`:

```powershell
npm run dev -- --port 3001
```

Mở [localhost:3001](http://localhost:3001/login), đăng nhập và vào **Nhiệm vụ - TASK**. Để thử tách biệt dữ liệu cloud, chạy Firebase CLI với Java 21 trở lên trong terminal thứ nhất:

```powershell
firebase emulators:start --only auth,firestore --project web-app-8d1b9
```

Trong terminal thứ hai:

```powershell
$env:FIRESTORE_EMULATOR_HOST='127.0.0.1:8080'
$env:FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099'
$env:NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_URL='http://127.0.0.1:9099'
$env:FIREBASE_SUPER_ADMIN_UID='<UID Super Admin trong Auth Emulator>'
npm run dev -- --port 3001
```

Để thử quản trị, tạo tài khoản `huuquangcode@gmail.com` có email đã xác minh trong Auth Emulator và dùng UID của tài khoản mẫu làm biến trên. Các biến Emulator chỉ dùng cục bộ.

### Nhập dữ liệu SQLite cũ

Giữ bản sao SQLite trước khi chuyển đổi. Dùng Node.js 22.18 trở lên cho lệnh nhập. Lệnh đầu chỉ đếm dữ liệu và mở tệp nguồn ở chế độ chỉ đọc. Lệnh thứ hai dùng cấu hình Firestore của môi trường để nhập. Chạy trước khi đưa workspace vào sử dụng để giữ nguyên lịch sử và tùy chọn từ bản cũ.

```powershell
npm run tasks:import-sqlite -- .task-data/tasks.sqlite
npm run tasks:import-sqlite -- .task-data/tasks.sqlite --apply
```

Lệnh nhập giữ UID tài khoản, bỏ công việc mẫu, giữ các bản ghi Firestore đã có và dùng cùng khóa chống trùng với bộ xử lý nhắc việc. Khi thử nhập, có thể đặt `FIRESTORE_EMULATOR_HOST` để chọn Emulator.

### Nhắc việc

Máy chủ phân loại deadline theo ngày Việt Nam. Deadline có hiệu lực hết ngày đã chọn. Nhắc trước hạn đặt lúc 08:00 giờ Việt Nam. Mọi công việc chưa hoàn thành có deadline được nhắc tự động một lần khi còn 3 ngày đến hạn (kể cả công việc tạo khi đã còn dưới 3 ngày); nhắc 1 và 7 ngày vẫn tùy chọn theo từng công việc. Khi mở dashboard trên trình duyệt (và mỗi giờ khi trang còn mở), ứng dụng hiện thông báo nổi ở góc trên bên phải cho công việc đã quá hạn, hết hạn hôm nay hoặc ngày mai, và sự kiện PERSONAL (sinh nhật, giấy tờ đến hạn) diễn ra hôm nay hoặc ngày mai. Mỗi mục báo một lần mỗi ngày trong một tab; thông báo ở lại đến khi người dùng đóng. Nếu đã bấm "Bật thông báo", trình duyệt gửi thêm thông báo hệ thống qua Notification API. Đây không phải Web Push: trình duyệt đóng thì không nhận được. Nhắc tùy chỉnh và nhắc lặp dùng giờ đã chọn trong biểu mẫu. Trang TASK làm mới dữ liệu từ máy chủ khi mở và mỗi phút khi đang hiển thị.

Khi máy chủ Node.js chạy liên tục, tiến trình ứng dụng tự quét nhắc việc lúc khởi động và mỗi phút. Trên Vercel, dùng bộ lập lịch bên ngoài để gọi API nhắc việc. Đặt `TASK_REMINDER_SECRET` giống nhau ở ứng dụng và tiến trình xử lý, rồi chạy `npm run tasks:reminders`. Lệnh hỗ trợ `-- --watch` và `TASK_APP_URL` để trỏ tới bản triển khai.

## Tiện ích

Ghi chú và kết nối Drive được lưu theo UID tại `extensionWorkspaces/{uid}/notes` và `extensionWorkspaces/{uid}/driveAccounts`. Tiện ích dùng quyền của không gian Cá nhân & Gia đình. Quyền xem cho phép đọc dữ liệu của chính tài khoản đang đăng nhập. Thêm, sửa, xóa ghi chú lần lượt cần quyền tạo, sửa, xóa. Kết nối và ngắt kết nối Drive cần quyền sửa. API xác minh phiên Firebase và quyền trên máy chủ trước khi dùng Admin SDK. Firestore Rules hiện tại chặn truy cập trực tiếp từ trình duyệt. Các truy vấn dùng chỉ mục đơn mặc định. Menu bên hiện số ghi chú, sơ đồ tư duy, tài liệu và tài khoản Google Drive khi mở nhóm Tiện ích (`/api/extension/counts`).

### Kết nối Google Drive

1. Bật **Google Drive API** trong Google Cloud. Tạo OAuth 2.0 Client ID loại **Web application**. Khai báo URI chuyển hướng chính xác với địa chỉ ứng dụng, ví dụ `http://localhost:3001/api/extension/drive/callback` hoặc `https://huuquangxd.vercel.app/api/extension/drive/callback`.
2. Cấu hình màn hình đồng ý OAuth cho scope `https://www.googleapis.com/auth/drive.metadata.readonly`. Nếu ứng dụng ở chế độ **Testing**, thêm từng địa chỉ Google cần kết nối vào **Test users**. Với ứng dụng External ở chế độ Testing, Google thường cấp refresh token có hiệu lực 7 ngày cho scope này. Khi mở rộng đối tượng dùng, xem yêu cầu xác minh của Google cho scope Restricted.
3. Đặt `GOOGLE_DRIVE_CLIENT_ID`, `GOOGLE_DRIVE_CLIENT_SECRET`, `GOOGLE_DRIVE_REDIRECT_URI` và `GOOGLE_DRIVE_TOKEN_KEY` trong `.env.local` hoặc Vercel Production. Dùng lệnh bên dưới để tạo khóa mã hóa riêng cho môi trường, sau đó lưu khóa trong biến phía máy chủ. Giữ khóa ổn định giữa các lần triển khai để đọc được các kết nối cũ.

   ```powershell
   node -e "console.log(require('node:crypto').randomBytes(32).toString('base64'))"
   ```

4. Khởi động lại hoặc triển khai lại. Mở **Tiện ích → Quản lý Google Drive → Kết nối tài khoản Google**. Lặp lại thao tác để chọn thêm tài khoản. Dùng **Xem tệp** để duyệt Drive của tôi và nút cập nhật trên từng dòng để lấy lại dung lượng.

Kết nối Drive dùng quyền xem thông tin thư mục và tệp. Khi mở liên kết tệp, Google kiểm tra quyền của phiên Google trong trình duyệt. Nút ngắt kết nối xóa thông tin kết nối khỏi ứng dụng. Có thể thu hồi quyền OAuth của ứng dụng từ trang quản lý tài khoản Google.

## THIẾT KẾ & Biểu đồ dòng tiền FREELANCE

- **THIẾT KẾ (`features/company/`):** Gồm 3 mục **Đường cao tốc - Thông số kỹ thuật**, **Đường cao tốc - Thuyết minh TKKT** (đang để trống) và **Khu dân cư - Thuyết minh** (giữ mã phạm vi `company` để tương thích phân quyền). Toàn bộ dữ liệu tra cứu, nội suy siêu cao/Clôtôít tuyến chính & đường nhánh, sơ đồ minh họa mặt bằng/mặt cắt ngang và bảng tiêu chuẩn đều lấy căn cứ trực tiếp từ các tài liệu quy chuẩn, tiêu chuẩn trong thư mục `_input/` (ưu tiên `QCVN 117:2024/BGTVT`, đối chiếu và bổ sung đường nhánh theo `TCVN 5729:2012`).
- **Khu dân cư - Thuyết minh (lập thuyết minh, giai đoạn 1–4):** Mỗi người dùng có danh sách hồ sơ riêng (Firestore `companyReports/{id}`, chỉ chủ sở hữu đọc/sửa; kết quả phân đoạn từng bộ bản vẽ ở subcollection `companyReports/{id}/drawings/{drawingId}`). API `app/api/company/reports` (header `x-company-request: 1`) kiểm tra phiên, mục menu `company/khu-dan-cu-thuyet-minh` và quyền `read/create/update/delete` phạm vi `company`. Vai trò giới hạn theo **Phạm vi áp dụng** cần tích thêm mục mới này.
  - **Đề cương:** sửa trực tiếp; mỗi mục gắn nguồn dữ liệu PL/DD/KT/SL/CH và hạng mục bản vẽ; nhập từ file Word mẫu (`.docx`, đọc trên trình duyệt bằng `mammoth`, ưu tiên Heading style khi có từ 3 tiêu đề trở lên, nếu không thì theo đánh số PHẦN/La Mã/thập phân; chuyển mã theo từng đoạn). File `.doc` (Word 97–2003) phải mở bằng Word và lưu lại dạng `.docx`.
  - **Hạng mục:** danh mục mặc định San nền, Giao thông, Thoát nước mưa, Thoát nước thải, Cấp nước, Cấp điện, Chiếu sáng, Hào kỹ thuật, Đảm bảo giao thông; sửa được tên và từ khóa nhận diện. Từ khóa gắn với cấu kiện (cống tròn, gối cống, rãnh…) khác nhau giữa các dự án nên thêm theo từng hồ sơ, không đặt mặc định (vd. "gối cống" thuộc thoát nước thải ở bộ Đập Cối nhưng thoát nước mưa ở bộ TDP6 Nam Hồng).
  - **Bản vẽ & phân đoạn:** PDF được phân tích ngay trên trình duyệt bằng `pdfjs-dist` (không tải file gốc lên máy chủ, tránh giới hạn 4,5 MB request của Vercel). Lớp chữ được nhận diện bảng mã theo từng font (Unicode/TCVN3/VNI) và chuyển sang Unicode; trang không trích được chữ được chụp ảnh thu nhỏ để kiểm tra. Chữ lặp lại trên ≥ 15% số trang (khung tên) bị loại khi tóm tắt trang. Trang phân cách tự động: ≤ 6 đoạn chữ riêng và chữ tiêu đề cao ≥ 2 lần cỡ tiêu đề thông thường, hoặc agent router xác nhận từ ảnh; hạng mục không khớp thì suy từ tiêu đề các trang sau (đánh dấu cần kiểm tra). Người dùng điều chỉnh từng trang và lưu kết quả.
  - **Giai đoạn 3 — thông tin dự án, soạn thảo, xuất Word:** thuyết minh Word mẫu thuộc **dự án khác**, chỉ dùng làm khuôn câu chữ và bố cục; mọi số liệu, tên dự án, địa danh lấy từ bản vẽ, Excel, văn bản pháp lý hoặc người dùng.
    - **Tab Thông tin dự án:** agent đọc **văn bản pháp lý** (PDF scan, chọn nhiều file một lần, mỗi file chọn trang cần đọc riêng và được đọc lần lượt — file lỗi giữ lại để đọc lại; chụp ảnh từng trang trên trình duyệt, lô 2 trang 2400 px, tối đa 30 trang/văn bản, 30 văn bản/hồ sơ) và **khung tên bản vẽ** (tối đa 24 trang/hồ sơ) qua `app/api/company/reports/sources`, chỉ chép nguyên văn (giá trị phải nằm trong câu trích); lưu ở `companyReports/{id}/legalDocs/{docId}` và `titleBlocks/{drawingId}_{page}`, không lưu file. Người dùng chọn giá trị (kèm nguồn) hoặc tự nhập cho 5 trường: tên công trình, chủ đầu tư, đơn vị tư vấn, địa điểm, bước thiết kế (lệnh `save-project`; máy chủ kiểm tra giá trị chọn từ nguồn phải khớp kết quả đã đọc). Văn bản pháp lý được gửi lên Gemini gói miễn phí theo đồng ý của người dùng.
    - **Tab Soạn thảo & xuất Word:** agent tổng hợp (`app/api/company/reports/draft`) soạn từng mục theo khuôn của mẫu, chỉ dùng số liệu bản vẽ (KT), Excel (SL), văn bản pháp lý (PL) và thông tin dự án đã xác nhận; phần nguồn không có được agent đặt trong `[[ ]]`. Máy chủ kiểm tra lại: số không có trong nguồn (cùng ký hiệu, đơn vị trùng hoặc chỉ một bên ghi) và cụm tên riêng chép từ mẫu mà nguồn không nhắc tới được tô **đỏ FF0000 nghiêng** kèm lý do. Mục CH giữ nguyên văn mẫu; mục PL chưa có văn bản và mục DD chưa có nguồn địa danh giữ văn mẫu tô đỏ; mục KT không có trang bản vẽ (hoặc SL không có Excel) tô đỏ, tiêu đề đậm, thêm dòng "Bổ sung nội dung hạng mục này - Chưa có trong bản vẽ." Bản soạn lưu ở `companyReports/{id}/drafts/{sectionId}`; sửa trong editor TipTap (đậm, nghiêng, tô đỏ/bỏ tô đỏ). Xuất Word trên trình duyệt bằng `docx`: Times New Roman 14 pt, giãn dòng 1,5, cách đoạn 6 pt, thụt đầu dòng 1 cm, A4, lề 20/20/30/15 mm, trang bìa (chủ đầu tư, đơn vị tư vấn, ô ký), quốc hiệu/tiêu ngữ, số trang giữa đầu trang từ trang thứ hai; mục chưa soạn được xuất bằng văn mẫu tô đỏ. Nhật ký: `company.report.read-legal`, `company.report.read-title-block`, `company.report.save-project`, `company.report.draft`, `company.report.save-draft`.
  - **Giai đoạn 4 — địa danh, điều kiện tự nhiên (nguồn DD):** khóa Gemini gói miễn phí **không dùng được Google Search grounding** (đo ngày 30/12/2026: mọi model khóa gọi được đều trả 429 khi bật công cụ tìm kiếm, gọi thường vẫn 200), nên nguồn DD do app tải về và người dùng thêm, ở mục **4. Nguồn địa danh – điều kiện tự nhiên** của tab Thông tin dự án (`components/report-place-panel.tsx`, route `app/api/company/reports/places`, quyền `update`, xóa cần `delete`):
    - **Wikipedia tiếng Việt:** tìm theo địa điểm dự án, máy chủ lấy nội dung trang qua API `vi.wikipedia.org` (User-Agent chung, không gửi thông tin người dùng).
    - **Trang web công khai:** máy chủ tải trang (`services/place-fetch.ts`): chỉ http/https cổng 80/443, chặn địa chỉ nội bộ/riêng (kiểm tra cả sau phân giải DNS và từng lần chuyển hướng, tối đa 3), 15 giây, 3 MB, chỉ HTML/văn bản; trang cần đăng nhập hoặc dựng bằng JavaScript có thể không đọc được.
    - **File PDF có lớp chữ** (đọc trên trình duyệt, không gửi file; bản scan báo lỗi) và **văn bản dán**; người dùng ghi tên tài liệu, ghi chú (cơ quan, năm, trang) và kiểm tra nội dung trước khi lưu.
    - Lưu ở `companyReports/{id}/placeSources/{sourceId}` (tối đa 20 nguồn, 150.000 ký tự/nguồn); nhật ký `company.report.add-place-source`, `update-place-source`, `delete-place-source`. Nguồn mô tả theo đơn vị hành chính trước ngày 01/7/2025 được người dùng đánh dấu **Địa danh cũ**.
    - **Soạn mục DD:** agent nhận nguồn với mã S1, S2… (tối đa 40.000 ký tự/nguồn, 150.000 ký tự/lần), viết theo khuôn mẫu, mỗi đoạn ghi nguồn và cho biết có dùng địa danh cũ không. Máy chủ kiểm tra từng đoạn: số phải có trong **chính các nguồn đoạn đó trích** (hoặc thông tin dự án); **mỗi câu phải có ≥ 80% cặp âm tiết liền nhau xuất hiện trong các nguồn đó** (chặn trường hợp chép câu mẫu rồi gắn nguồn); đoạn không ghi nguồn hợp lệ, hoặc dùng địa danh cũ (agent nhận diện hoặc nguồn bị đánh dấu), tô đỏ toàn bộ kèm ghi chú. Nguồn của đoạn lưu ở `paragraphs[].refs`, giữ nguyên khi sửa trong editor (hiển thị nhãn [n]).
    - **Xuất Word:** cuối đoạn ghi số [n], [n, m]; cuối thuyết minh có **TÀI LIỆU THAM KHẢO** đánh số theo thứ tự trích lần đầu (Wikipedia: `Wikipedia tiếng Việt, “Tên trang”, URL, truy cập ngày dd/mm/yyyy.`). Nguồn đã xóa không còn được đánh số.
  - **Agent router (Gemini):** trang không có lớp chữ riêng (chữ vẽ bằng nét) được chụp ảnh 1600 px JPEG trên trình duyệt, gửi theo lô 3 trang tới `app/api/company/reports/vision` (quyền `update`); model chỉ chép tiêu đề/số hiệu bản vẽ nhìn thấy. Kết quả lưu vào `pages[].vision` (lệnh `save-page-vision`, chỉ nhận trang không đọc được chữ). Với kết quả đã lưu, người dùng chọn lại đúng file PDF (khớp tên và dung lượng). Lỗi 429 tự chờ 30 giây rồi thử lại tối đa 3 lần.
  - **Agent router — phân loại theo tiêu đề:** trang có tiêu đề nhưng không khớp từ khóa hạng mục (vd. nhóm "CÁC BẢN VẼ ĐIỂN HÌNH" gồm nhiều hạng mục) được gửi **chỉ phần chữ tiêu đề** tới `app/api/company/reports/classify` (lô 60 trang). Kết quả lưu vào `pages[].router` (lệnh `save-page-router`) kèm cụm chữ căn cứ; căn cứ không nằm trong tiêu đề của chính trang hoặc hạng mục ngoài danh sách thì bị bỏ. Thứ tự ưu tiên: điều chỉnh tay → tiêu đề trang khớp từ khóa → agent router → kế thừa trang phân cách. Trang phân cách chỉ nhận hạng mục từ các trang sau khi một hạng mục chiếm quá nửa.
  - **Đối chiếu (giai đoạn 2):** nhập Word mẫu lấy cả nội dung từng mục (`outline[].body`, chỉ chữ ngoài bảng; nhập lại giữ mã, nguồn và hạng mục của mục trùng số + tiêu đề). **Agent chuyên biệt** (`app/api/company/reports/facts`, lô 2 trang ảnh 2400 px) chép số liệu thiết kế kèm câu nguyên văn, lưu ở `companyReports/{id}/facts/{drawingId}_{page}`; giá trị phải nằm trong câu trích như một số độc lập (ký hiệu một chữ cái bị cắt như "6.00" của "R6.00" được lấy lại nguyên văn). **Agent đối chiếu** (`app/api/company/reports/review`) nhận số liệu bản vẽ đã gộp trùng (cùng tiêu đề trang, giá trị, câu trích), kèm tiêu đề trang để xác định đối tượng, và chỉ ghép cặp số trong nội dung mẫu với số liệu bản vẽ; máy chủ tự định vị, so giá trị (không làm tròn) và tự sửa số lệch theo bản vẽ (đổi dấu thập phân sang kiểu Việt Nam, giữ mọi chữ số), lưu ở `companyReports/{id}/reviews/{sectionId}` kèm nguồn trang và câu trích; hoàn tác từng thay đổi bằng lệnh `set-review-finding`. Số không có nguồn giữ nguyên và tô đỏ nghiêng. Không tự sửa (chỉ đánh dấu cần xem, kèm lý do) khi: lệch ký hiệu/đơn vị — máy chủ tự đọc ký hiệu đứng trước (M, K, D…) và đơn vị của cả cụm số trong văn bản gốc, không dựa vào phần agent cắt ra; chỉ một bên ghi đơn vị; hoặc giá trị trong văn cũng có trên bản vẽ của hạng mục (ghép cặp đáng ngờ). Nhật ký: `company.report.extract-facts`, `company.report.review`, `company.report.set-review-finding`. Trạng thái mục: ✅ khớp bản vẽ / 🔴 thiếu bản vẽ / ✏️ cần bổ sung.
  - **Khối lượng (Excel, nguồn SL):** tab **Khối lượng (Excel)** đọc file `.xlsx` ngay trên trình duyệt bằng `exceljs` (không tải file gốc lên máy chủ; file `.xls` phải lưu lại dạng `.xlsx`). Người dùng chọn sheet, vùng ô (gõ `B5:F195` hoặc bấm ô, Shift+bấm để mở rộng) và **một hạng mục cho mỗi vùng**; chỉ các khoản mục đã chọn được gửi lên và lưu ở `companyReports/{id}/quantities/{rangeId}` (tối đa 60 vùng/hồ sơ, 60.000 ô/vùng, 1.500 khoản mục/vùng). Giá trị ô lấy **đúng như Excel hiển thị** theo định dạng số của chính ô đó (vd. lưu 673.4018999999998, định dạng `#,##0.00` → 673,40), không làm tròn thêm; ô công thức là kết quả Excel đã lưu. Ô công thức chưa có kết quả lưu sẵn, ô lỗi và ô định dạng ngày/giờ được liệt kê, không dùng — mở file bằng Excel, bấm Lưu rồi chọn lại. Dòng đầu của vùng (từ 2 dòng trở lên) là dòng tiêu đề cột; cột tiêu đề "Đơn vị/ĐVT" là đơn vị, cột "STT/TT" bị bỏ qua; mỗi khoản mục kèm câu trích là cả dòng Excel. Xóa hạng mục thì vùng ô đang gắn hạng mục đó bị bỏ gắn.
  - **Đối chiếu hai nguồn:** nguồn chính là bản vẽ với mục gắn KT, Excel với mục chỉ gắn SL (`reviewSource`); agent đối chiếu nhận cả số liệu bản vẽ và khoản mục Excel cùng hạng mục (tối đa 600 khoản mục mỗi lần). Số chỉ có ở nguồn phụ không được công nhận (mục KT mà số chỉ có ở Excel vẫn ✏️, kèm giá trị Excel để tham khảo). Bản vẽ và Excel ghi khác nhau → không tự sửa, ghi "Hai nguồn lệch nhau". Mục SL chưa có vùng Excel của hạng mục → ✏️ "Chưa có Excel khối lượng".
  - **Cấu hình Gemini:** đặt `GEMINI_API_KEY` (tạo tại Google AI Studio) và `GEMINI_MODEL` trong `.env.local` và Vercel; chạy `npm run gemini:models` để liệt kê model khóa gọi được. Gói miễn phí có giới hạn lượt gọi và Google có thể dùng dữ liệu gửi lên để cải thiện sản phẩm.

- **FREELANCE → Tổng quan (`features/freelance/`):** Bổ sung biểu đồ dòng tiền theo tháng (`AreaChart`) hiển thị dòng tiền **Của cả đội** (màu xanh) và **Của tôi** (màu đỏ) với bộ lọc khoảng thời gian (`Tất cả`, `12/6/3 tháng`) và trạng thái (`Đã nhận` / `Gồm cả dự kiến`).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!
