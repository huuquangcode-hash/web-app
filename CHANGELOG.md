# Nhật ký tối ưu & thay đổi dự án (CHANGELOG)

Tài liệu tổng hợp các đợt tối ưu, sửa đổi kỹ thuật và kết quả kiểm chứng của dự án `webapp`.

---

## 2026-12-30 — Nhóm 6: THIẾT KẾ → Khu dân cư - Thuyết minh (văn bản pháp lý: chọn nhiều file)

### Thay đổi chính
- Tab **Thông tin dự án**, mục 1: nút chọn văn bản pháp lý nhận **nhiều file PDF một lần** (theo yêu cầu người dùng: hồ sơ pháp lý gồm nhiều quyết định, văn bản). Mỗi file có ô chọn trang riêng, bỏ được từng file; bấm "Đọc N văn bản" để đọc lần lượt với một thanh tiến độ chung. File đọc lỗi được báo riêng và giữ lại trong danh sách chờ; file trùng (cùng tên, dung lượng, ngày sửa) không thêm lần hai; không vượt giới hạn 30 văn bản/hồ sơ.

### Kết quả kiểm chứng
- `npm test`, `npm run lint`, `npm run build`: Pass. Chưa thử trên trình duyệt với văn bản scan thật.

---

## 2026-12-30 — Nhóm 6: THIẾT KẾ → Khu dân cư - Thuyết minh (giai đoạn 4: địa danh – điều kiện tự nhiên)

### Kiểm tra trước
- Google Search grounding với khóa Gemini gói miễn phí: **không dùng được**. Mọi model khóa gọi được (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-flash-latest`, `gemini-3.5-flash`) trả 429 khi bật công cụ tìm kiếm, cùng lúc gọi thường trả 200; các model `gemini-2.5-*` trả 404 với khóa này.

### Quyết định của người dùng
- Nguồn DD: Wikipedia tiếng Việt (app tự lấy) + nguồn người dùng thêm (trang web, PDF, văn bản dán); agent chỉ viết từ nội dung đã lưu.
- Ghi nguồn: số [n] trong đoạn + danh mục **TÀI LIỆU THAM KHẢO** cuối thuyết minh.
- Nguồn ghi địa danh trước sắp xếp đơn vị hành chính (01/7/2025): vẫn dùng, tô đỏ kèm ghi chú.

### Thay đổi chính
1. `data/place-sources.ts`: kiểu nguồn, yêu cầu API, chuyển HTML → chữ, dòng tài liệu tham khảo, đánh số theo thứ tự trích lần đầu.
2. `services/place-fetch.ts`: tìm/lấy trang Wikipedia; tải trang web với chặn địa chỉ nội bộ (kể cả sau DNS và chuyển hướng), giới hạn thời gian, dung lượng, loại nội dung.
3. Route `app/api/company/reports/places`; `report-store.ts`: subcollection `placeSources`, kiểm tra quyền sở hữu hồ sơ trước khi tải trang ngoài; `ReportDetail.placeSources`.
4. `data/section-draft.ts`: mục DD có nguồn → agent soạn (`placeDraftSystemPrompt`, `buildPlaceParagraphs`); kiểm tra số theo nguồn được trích, **kiểm tra độ khớp câu với nguồn** (≥ 80% cặp âm tiết), tô đỏ toàn đoạn khi không có nguồn hoặc địa danh cũ; `paragraphs[].refs`.
5. Editor giữ nguồn của đoạn và hiện nhãn [n]; xuất Word thêm số trích dẫn và danh mục tài liệu tham khảo.
6. Giao diện mục **4. Nguồn địa danh – điều kiện tự nhiên** (`components/report-place-panel.tsx`); đọc chữ PDF trên trình duyệt (`pdfPlainText`).

### Kết quả kiểm chứng
- `npm test`: Pass (**16/16 file, 105/105 test**); `npm run lint`: Pass; `npm run build`: Pass.
- Chạy thật với 2 trang Wikipedia ("Yên Trung, Nghệ An" 2.799 ký tự, "Nghệ An" 27.501 ký tự) và 4 mục DD của thuyết minh mẫu (cùng xã Yên Trung): các câu được giữ (ranh giới xã, diện tích 37,74 km², khí hậu nhiệt đới gió mùa, gió phơn tây nam tháng 4–8, gió mùa đông bắc, kênh Nhà Lê) khớp nguyên văn nguồn; số liệu sáp nhập 3 xã cũ, địa hình, mùa mưa, thủy văn (nguồn không có) tô đỏ.
- Lần chạy đầu phát hiện agent chép câu mẫu mục Thủy văn ("chịu tác động mạnh bởi mạng lưới sông, rạch chằng chịt…") rồi gắn nguồn Wikipedia. Đo độ khớp cặp âm tiết: câu đúng nguồn 0,94–1,00, câu chép mẫu 0,11–0,55 → thêm kiểm tra ngưỡng 0,8; chạy lại, các câu đó đều bị tô đỏ.
- **Hạn chế:** câu diễn đạt lại khác nhiều so với nguồn cũng bị tô đỏ (vd. "chia làm hai mùa" so với nguồn "có 2 mùa rõ rệt" đạt 0,33) — người dùng kiểm tra rồi bỏ tô đỏ. Kiểm tra độ khớp không xác nhận câu đúng ngữ cảnh. Chưa thử giao diện trên trình duyệt; chưa thử trang web ngoài Wikipedia.

---

## 2026-12-30 — Nhóm 6: THIẾT KẾ → Khu dân cư - Thuyết minh (giai đoạn 3: thông tin dự án, soạn thảo, xuất Word)

### Quyết định của người dùng
- Thuyết minh Word mẫu thuộc **dự án khác**: chỉ dùng làm khuôn; agent viết lại từng mục từ nguồn của dự án đang làm.
- Thông tin dự án lấy từ khung tên bản vẽ và văn bản pháp lý tải lên (PDF scan, đồng ý gửi Gemini gói miễn phí); người dùng xác nhận.
- Mục PL: agent viết từ văn bản đã tải, căn cứ không có văn bản giữ câu mẫu tô đỏ. Mục CH giữ mẫu; DD tô đỏ (chờ giai đoạn 4).
- Thể thức Word: Times New Roman 14 pt, giãn dòng 1,5, cách đoạn 6 pt.

### Thay đổi chính
1. `data/project-info.ts`, route `app/api/company/reports/sources`: agent đọc khung tên và văn bản pháp lý, chỉ giữ thông tin có giá trị nằm nguyên văn trong câu trích; lệnh `save-project`, `delete-legal-doc`, `delete-title-blocks`; tab **Thông tin dự án**.
2. `data/section-draft.ts`, route `app/api/company/reports/draft`: cách soạn theo nguồn (`draftMode`), agent tổng hợp, kiểm tra từng số và tên riêng phía máy chủ (`buildDraftParagraphs`), lưu `drafts/{sectionId}`.
3. `components/draft-editor.tsx` (TipTap 3.35.3: đậm, nghiêng, tô đỏ "cần bổ sung"), `data/draft-doc.ts`; tab **Soạn thảo & xuất Word** (`report-draft-panel.tsx`).
4. `services/report-docx.ts`: xuất .docx trên trình duyệt theo thể thức NĐ30 đã chốt, có trang bìa.

### Kết quả kiểm chứng
- `npm test`: Pass (**15/15 file, 93/93 test**, `--maxWorkers=1 --pool=threads`); `npm run lint`: Pass; `npm run build`: Pass.
- Đọc khung tên thật (bộ Đập Côi tr. 6, 21, `gemini-3.5-flash-lite`): khung tên là dải ngang dọc mép dưới, các ô chủ đầu tư và tên công trình **không có nhãn**. Prompt đầu bỏ sót hai ô này và xếp tên bản vẽ vào tên dự án; sau khi mô tả bố cục trong prompt, 2/2 lần đọc đúng chủ đầu tư ("ỦY BAN NHÂN DÂN XÃ YÊN TRUNG"), tên công trình, đơn vị tư vấn, bước thiết kế ("THIẾT KẾ BẢN VẼ THI CÔNG"). Còn sai một ký tự ở mã số dự án ("ĐSBN" đọc thành "DSBN") — người dùng phải xác nhận trước khi dùng.
- Soạn thật mục 5.2 a) từ số liệu bản vẽ: chiều dài T1 viết 160,84 (đúng bản vẽ tr. 21, mẫu ghi 160,86), T2–T7 đúng bản vẽ; tổng chiều dài bản vẽ không ghi → để "[[chưa có số liệu]]", tô đỏ; bề rộng nền/mặt/vỉa hè giữ nguyên đơn vị bản vẽ (9500mm, 5500mm, 2000mm), không quy đổi.
- Xuất thử Word từ bản soạn trên, mở bằng Word: trang bìa, quốc hiệu, tiêu đề mục đỏ đậm và dòng "Bổ sung nội dung hạng mục này - Chưa có trong bản vẽ." hiển thị đúng.
- **Hạn chế:** kiểm tra số phía máy chủ chỉ xác nhận "số này có trong nguồn với cùng ký hiệu/đơn vị", không xác nhận đúng đối tượng (vd. "07 tuyến" được chấp nhận vì nguồn có số 7). Bảng trong Word mẫu chưa được nhập nên chưa được soạn. Chưa thử giao diện hai tab mới trên trình duyệt và chưa thử với văn bản pháp lý scan thật.

---

## 2026-12-30 — Nhóm 6: THIẾT KẾ → Khu dân cư - Thuyết minh (hạng mục SL: khối lượng từ Excel)

### Thay đổi chính
1. **Đọc Excel trên trình duyệt** (`exceljs` 4.4.0, `services/excel-workbook.ts`): chỉ nhận `.xlsx`; ô công thức lấy kết quả Excel đã lưu; ô công thức chưa có kết quả, ô lỗi bị liệt kê là "thiếu giá trị"; ô gộp chỉ lấy ô đầu. File gốc không gửi lên máy chủ.
2. **Giá trị ô như Excel hiển thị** (`data/excel-quantities.ts`, `displayNumber`): theo định dạng số của chính ô (số chữ số thập phân, %, phần định dạng cho số âm), làm tròn đúng kiểu Excel, không làm tròn thêm; ô định dạng ngày/giờ không dùng.
3. **Tab Khối lượng (Excel)** (`components/report-quantities-panel.tsx`): chọn sheet, vùng ô (gõ hoặc bấm/Shift+bấm trên lưới xem trước), một hạng mục cho mỗi vùng; xem trước khoản mục, cảnh báo ô thiếu giá trị/định dạng không hỗ trợ; lưu, xem lại, xóa vùng ô. Lưu ở `companyReports/{id}/quantities/{rangeId}` (lệnh `save-quantity-range`, `delete-quantity-range`; GET `app/api/company/reports/quantities`). Máy chủ kiểm tra lại: vùng hợp lệ, khoản mục nằm trong vùng, giá trị là số nằm nguyên văn trong câu trích (cả dòng Excel).
4. **Đối chiếu hai nguồn** (`resolveFindings`, `reviewSource`): mục KT lấy bản vẽ làm nguồn chính, mục chỉ gắn SL lấy Excel. Agent đối chiếu nhận cả hai nguồn của hạng mục. Số chỉ có ở nguồn phụ không được công nhận (✏️, kèm giá trị tham khảo); bản vẽ và Excel ghi khác nhau thì không tự sửa ("Hai nguồn lệch nhau"). Trạng thái mới "✏️ Chưa có Excel khối lượng" cho mục SL chưa có vùng ô.
5. **Thêm chốt chặn tự sửa:** giá trị nguồn đã có ở chỗ khác trong cùng mục (cùng ký hiệu/đơn vị) → không tự sửa. Số mũ của đơn vị (m2, m3) không còn bị tính là một số riêng.

### Kết quả kiểm chứng
- `npm test`: Pass (**13/13 file, 80/80 test**, chạy với `--maxWorkers=1`; chạy song song thỉnh thoảng lỗi khởi động runner của Vitest, không liên quan nội dung test); `npm run lint`: Pass; `npm run build`: Pass.
- Đọc 2 file Excel mẫu: `KHỐI LƯỢNG TỔNG HỢP!B5:F195` 149 khoản mục, 3 ô thiếu giá trị (E8, E79, E86); `J23:R30` 56 khoản mục (K24 = 160.86, R24 = 1176.50); `TỔNG TUYẾN!B3:L12` 34 khoản mục, thiếu F5–K5 (công thức chưa có kết quả lưu sẵn); `THKL thoat nuoc!A1:H164` 303 khoản mục — dòng 1 là tên bảng nên người dùng phải chọn vùng bắt đầu từ dòng tiêu đề cột.
- Đối chiếu thật mục 5.2 (bản vẽ Đập Côi + 3 vùng Excel trên, `gemini-3.5-flash-lite`):
  - Chiều dài T1: thuyết minh 160,86, bản vẽ tr. 21 160,84, Excel K24 160,86 → **không tự sửa**, ghi "Hai nguồn lệch nhau" (trước đây tự sửa theo bản vẽ).
  - Tổng chiều dài 1.176,50: bản vẽ không ghi, Excel R24 ghi 1.176,50 → vẫn ✏️, kèm giá trị Excel để tham khảo.
  - T2, T3, T5 (lần 1) và T2–T7 (lần 2) khớp bản vẽ, Excel cùng ghi giá trị đó.
  - Lần chạy đầu tự sửa sai "bó vỉa mác M250" → 150 (agent ghép với câu bản vẽ "Bê tông M150 đá 2x4" của lớp đệm móng, giá trị đã có ngay trong mục). Đã thêm chốt chặn ở mục 5 và test cho đúng ca này. Lần chạy thứ hai (sau khi thêm chốt chặn): không có lần tự sửa nào; T1 vẫn "Hai nguồn lệch nhau".
- Mẫu thuyết minh TĐC Yên Trung không có mục gắn SL có nội dung (mục XIII "xem quyển riêng"), nên chưa kiểm chứng thật trường hợp tự sửa theo Excel; mới có test đơn vị.
- Chưa thử giao diện tab Khối lượng (Excel) trên trình duyệt.

---

## 2026-12-30 — Nhóm 6: THIẾT KẾ → Khu dân cư - Thuyết minh (giai đoạn 2, bổ sung: chặn tự sửa sai khi đối chiếu)

### Thay đổi chính
1. **Ký hiệu/đơn vị do máy chủ tự đọc** (`numberSignature` trong `data/section-review.ts`): lấy ký hiệu đứng trước (M, K, D…) và đơn vị của cả cụm số (vd. `40x40x5cm` → cm) từ nội dung mẫu và từ câu trích bản vẽ, không dựa vào phần agent cắt ra. Lệch ký hiệu/đơn vị, hoặc chỉ một bên ghi đơn vị mà giá trị khác nhau → không tự sửa.
2. **Ghép cặp đáng ngờ không tự sửa:** giá trị trong văn cũng có ở số liệu bản vẽ của hạng mục (cùng ký hiệu/đơn vị) thì chỉ đánh dấu cần xem. Kết quả `conflict` có thêm `note` ghi lý do, hiển thị ở tab **Đối chiếu**.
3. **Ngữ cảnh cho agent đối chiếu:** mỗi số liệu gửi kèm tiêu đề trang bản vẽ (`sheet`); gộp số liệu trùng (cùng tiêu đề trang, giá trị, đơn vị, câu trích) trước khi gửi; `rankFacts` tính cả từ của tiêu đề trang; prompt bỏ qua số trong ký hiệu đối tượng (T1, N3, số hiệu cọc…).
4. **Agent trích số liệu** (`data/drawing-facts.ts`): prompt yêu cầu đọc hết các dòng chú thích vật liệu/lớp kết cấu. Giá trị phải nằm trong câu trích như một số độc lập (`quotedAsNumber`); ký hiệu một chữ cái bị cắt được lấy lại nguyên văn (`quotedValue`: "6.00" trong "R6.00" → "R6.00").

### Kết quả kiểm chứng
- `npm test`: Pass (**12/12 file, 68/68 test**, thêm các ca thật bên dưới); `npm run lint`: Pass; `npm run build`: Pass.
- Trích đủ 61 trang San nền + Giao thông bộ Đập Côi (920 số liệu, gộp trùng còn khoảng 500). Đối chiếu mục 5.2 với thuyết minh TĐC Yên Trung (`gemini-3.5-flash-lite`):
  - **Trước sửa:** 4 lần tự sửa sai: "K98" → 50 (ghép với "dày 50cm"); "40x40x5cm" → 400, 400, 50 (gạch ghi mm). Một lần chạy sau đó còn sửa sai "dốc 5%" → 2,0 (ghép nhầm với độ dốc ngang mặt đường, trong khi bản vẽ có "5.0%").
  - **Sau sửa:** 3 lần chạy, không còn lần tự sửa sai nào. Lần tự sửa duy nhất là chiều dài tuyến T1 160,86 → 160,84: bản vẽ tr. 21 ghi `L=160.84m`, lớp chữ tr. 24 ghi cọc cuối `Km: 0+160.84`, nguồn được lưu kèm.
  - Bề rộng nền/mặt/vỉa hè 9,5m, 5,5m, 2,0m được đánh dấu cần xem vì mặt cắt ngang điển hình ghi 9500, 5500, 2000 (mm).
- **Hạn chế còn lại:** agent đối chiếu dao động giữa các lần chạy dù số liệu không đổi. Ví dụ chiều dài T2–T7 ghép đủ 6/6 ở 2 lần chạy, 0/6 ở 1 lần (khi đó báo "chưa có nguồn", không sửa sai). Prompt trích mới bắt được "Bó vỉa KT30x15cm", "Bê tông đệm M100" ở tr. 13 (2/2 lần), nhưng số lượng số liệu mỗi trang vẫn dao động.

---

## 2026-12-30 — Nhóm 6: THIẾT KẾ → Khu dân cư - Thuyết minh (giai đoạn 2: trích số liệu bản vẽ, đối chiếu thuyết minh mẫu)

### Thay đổi chính
1. **Nội dung mẫu theo mục:** nhập Word mẫu lấy cả đoạn văn của từng mục (`outline[].body`, chữ ngoài bảng); nhập lại giữ mã, nguồn và hạng mục của mục trùng cấp + số + tiêu đề. Cột **Trạng thái** của đề cương hiển thị trạng thái đối chiếu thật.
2. **Agent chuyên biệt theo hạng mục:** `data/drawing-facts.ts`, route `app/api/company/reports/facts` (lô 2 trang ảnh 2400 px), lưu `companyReports/{id}/facts/{drawingId}_{page}`. Giá trị phải nằm nguyên văn trong câu trích; tối đa 80 số liệu/trang; bảng chi tiết chỉ lấy dòng tổng.
3. **Agent đối chiếu (QA):** `data/section-review.ts`, route `app/api/company/reports/review`. Agent chỉ ghép cặp; máy chủ tự định vị, so giá trị (không làm tròn) và tự sửa số lệch theo bản vẽ (đổi dấu thập phân sang kiểu Việt Nam, giữ mọi chữ số), lưu `companyReports/{id}/reviews/{sectionId}` kèm nguồn trang và câu trích. Lệch ký hiệu/đơn vị không tự sửa; số không có nguồn giữ nguyên, tô đỏ nghiêng. Hoàn tác/áp dụng lại từng thay đổi (`set-review-finding`); nhật ký `company.report.extract-facts`, `company.report.review`.
4. **Tab Đối chiếu:** `components/report-review-panel.tsx` — trích số liệu theo hạng mục (chọn lại file PDF), xem số liệu đã trích, đối chiếu từng mục hoặc các mục sẵn sàng, xem văn bản sau đối chiếu và bảng thay đổi.
5. **Dọn dữ liệu liên quan:** xóa bộ bản vẽ thì xóa số liệu của bộ đó; lưu đề cương thì xóa kết quả đối chiếu của mục không còn.

### Kết quả kiểm chứng
- `npm test`: Pass (**12/12 file, 63/63 test**); `npm run lint`: Pass; `npm run build`: Pass.
- Chạy thật trên bộ Đập Côi + thuyết minh TĐC Yên Trung (`gemini-3.5-flash-lite`): mục 5.1 San nền khớp cao độ +2,80 và +3,20 (tr. 2); diện tích 23.348,57m2, ô lưới 10x10, K90, K85 đánh dấu chưa có nguồn (bản vẽ không ghi tổng diện tích). Đối chiếu các mục Giao thông chưa chạy xong (đang trích số liệu 56 trang).
- Chưa kiểm thử giao diện tab Đối chiếu trên trình duyệt và chưa thử với Firestore emulator.

---

## 2026-12-29 — Nhóm 6: THIẾT KẾ → Khu dân cư - Thuyết minh (giai đoạn 1: đề cương, parse bản vẽ, phân đoạn hạng mục)

### Thay đổi chính
1. **Menu & khung trang:** Thêm mục **Khu dân cư - Thuyết minh** (`khu-dan-cu-thuyet-minh`) dưới **Đường cao tốc - Thuyết minh TKKT** (trang cao tốc vẫn để trống). Trang gồm danh sách hồ sơ riêng của người dùng, thông tin dự án (tên, tỉnh/huyện/xã, ghi chú) và 3 tab **Đề cương**, **Hạng mục**, **Bản vẽ & phân đoạn**.
2. **Mô hình dữ liệu & API:** `features/company/data/report-schema.ts` (Zod), `report-access.ts`, `services/report-store.ts` (Firestore `companyReports` + subcollection `drawings`, ghi nhật ký kiểm toán `company.report.*`), route `app/api/company/reports` và client `report-client.ts`.
3. **Chuyển mã tiếng Việt:** `data/vietnamese-encoding.ts` chuyển TCVN3 (kể cả font chữ hoa .VnTimeH) và VNI-Windows sang Unicode NFC; tự nhận diện bảng mã bằng số ký tự lạ và kiểm tra cấu trúc âm tiết; khôi phục chữ “ư” TCVN3 mà pdf.js đọc thành dấu “-”.
4. **Parse bản vẽ PDF trên trình duyệt:** `services/drawing-pdf.ts` + worker `services/pdf-worker.ts` (`pdfjs-dist`), `data/drawing-text.ts` (nhận diện bảng mã theo font, tóm tắt trang, chữ tiêu đề cỡ lớn), `data/drawing-segmentation.ts` (đề xuất trang phân cách, kế thừa hạng mục, điều chỉnh thủ công từng trang).
5. **Nhập đề cương từ Word mẫu:** `services/outline-docx.ts` (`mammoth`) + `data/outline-import.ts`.
6. **Hiệu chỉnh trên bộ bản vẽ thật** (`_input/20261226_BVTC_DAP_COI_FINAL_da_sua_khung_ten.pdf`, 200 trang): loại chữ khung tên lặp lại; trang phân cách theo tỉ lệ cỡ chữ tiêu đề; hạng mục khớp theo từ khóa dài nhất; thêm hạng mục **Đảm bảo giao thông**; so khớp bỏ chữ “ư” cho trang TCVN3 vì pdf.js bỏ ký tự U+00AD. Đề cương Word: nhận diện bảng mã theo từng đoạn, xử lý đánh số La Mã lồng trong mục thập phân.
7. **Agent router (Gemini):** `services/gemini.ts` (REST `generateContent`, JSON schema, temperature 0, ánh xạ lỗi hạn mức), `data/drawing-vision.ts`, route `app/api/company/reports/vision` (`maxDuration = 60`), `services/vision-client.ts` (lô 3 trang, tự thử lại khi 429), `components/drawing-vision-bar.tsx`, lệnh `save-page-vision`, script `npm run gemini:models`. Biến môi trường mới `GEMINI_API_KEY`, `GEMINI_MODEL`.
8. **Agent router — phân loại theo tiêu đề** (hiệu chỉnh trên bộ TDP6 Nam Hồng, 108 trang, trang phân cách nhóm theo loại bản vẽ): `data/page-classifier.ts`, route `app/api/company/reports/classify`, lệnh `save-page-router`, nút **Phân loại trang** trên thanh agent router. Tiêu đề riêng của trang được ưu tiên hơn hạng mục của trang phân cách; trang phân cách chỉ nhận hạng mục khi quá nửa các trang sau thuộc hạng mục đó. Thêm hạng mục mặc định **Hào kỹ thuật**. Model mặc định khuyến nghị: `gemini-3.5-flash-lite`; tự chờ và gửi lại khi Gemini báo 429/503.
9. **Thư viện mới:** `pdfjs-dist`, `mammoth`.

### Kết quả kiểm chứng
- `npm test`: Pass (**11/11 file, 54/54 test**), gồm 4 file test mới cho chuyển mã, phân đoạn, nhập đề cương và agent router.
- `npm run lint`: Pass.
- `npm run build`: Pass.
- Phân đoạn bộ bản vẽ thật (200 trang), với tiêu đề 8 trang phân cách dạng ảnh nhập tay thay cho kết quả AI, cho đúng 8 đoạn hạng mục. Đề cương Word mẫu nhập được 109 mục, đúng cấp.
- Gemini (`gemini-3.5-flash-lite`, gói miễn phí): đọc đúng nguyên văn 8/8 tiêu đề trang phân cách dạng ảnh của bộ Đập Cối; phân loại 49 trang theo tiêu đề của bộ TDP6 Nam Hồng (kết quả cần người dùng kiểm tra, xem ghi chú hào kỹ thuật).
- Chưa kiểm thử với Firestore emulator (máy chưa có Java).

---

## 2026-12-22 — Nhóm 5: Module THIẾT KẾ (Thông số kỹ thuật đường cao tốc) & Biểu đồ dòng tiền FREELANCE

### Mục tiêu
Chuyển đổi nhóm `COMPANY` thành nhóm `THIẾT KẾ` phục vụ thiết kế công trình giao thông/HTKT (căn cứ trực tiếp từ hồ sơ quy chuẩn, tiêu chuẩn trong `_input/`), đồng thời bổ sung biểu đồ dòng tiền theo tháng cho trang **FREELANCE → Tổng quan**.

### Thay đổi chính
1. **Đổi tên & tái cấu trúc nhóm `THIẾT KẾ` (`features/company/`)**
   - `features/company/data/navigation.ts` & `features/system/components/admin-panel.tsx`: Đổi tên hiển thị nhóm `COMPANY` → `THIẾT KẾ` (giữ mã phạm vi nội bộ `company` để tương thích ngược phân quyền), thay danh sách mục cũ bằng 2 mục: **Đường cao tốc - Thông số kỹ thuật** (`duong-cao-toc-thong-so-ky-thuat`) và **Đường cao tốc - Thuyết minh TKKT** (`duong-cao-toc-thuyet-minh-tkkt`).
   - `_input/`: Lưu hồ sơ căn cứ thiết kế gốc (`QCVN 117:2024/BGTVT`, `TCVN 5729:2012` bản đầy đủ và 2 file Excel bảng tra/nội suy).

2. **Xây dựng module `Đường cao tốc - Thông số kỹ thuật`**
   - `features/company/data/expressway-standards.ts`: Chuẩn hóa dữ liệu gốc ưu tiên `QCVN 117:2024/BGTVT` (ghi chú đối chiếu 4 điểm khác biệt với `TCVN 5729:2012`), công thức nội suy tuyến chính (siêu cao bậc nhất theo `1/R` làm tròn `0,5%`, chiều dài Clôtôít theo `R`, kiểm tra `A`, `Kmin`, cảnh báo thoát nước khi `|isc| < 1%` và `< 2%`) và đường nhánh (nội suy bậc nhất theo tốc độ `30–80 km/h` gồm cả `70 km/h` theo chú thích dưới Bảng 17, tính `L_cl`, `L_sc`, `L chọn = max(L_cl, L_sc)`, độ mở rộng Bảng 16, Bảng 15 tại `i = 0%`).
   - `features/company/components/numeric-input.tsx`: Ô nhập số mượt (loại bỏ spinner tăng/giảm), tự động bôi đen toàn bộ khi chọn ô và gắn thuộc tính hạn chế popup dịch/AI của trình duyệt.
   - `features/company/components/expressway-diagrams.tsx`: Sơ đồ SVG kỹ thuật động theo kết quả tra cứu:
     - Mặt bằng đường cong & Clôtôít với mũi tên và nhãn chiều dài cong uốn theo tuyến (`<textPath>`), thể hiện dải mở rộng `ΔB` phía bụng đường cong cho đường nhánh.
     - Mặt cắt ngang siêu cao nghiêng động, mũi tên độ dốc tách riêng theo phần mặt đường kèm trị số đặt song song phía trên, hiển thị điểm trục xoay đường nhánh và đầy đủ đường kích thước **Tổng mặt đường** & **B nền** (Bảng 1 & Mục 6.14 TCVN 5729:2012).
   - `features/company/components/expressway-specs-workspace.tsx`, `expressway-mainline-panel.tsx`, `expressway-ramp-panel.tsx`, `company-module.tsx`: Tổ chức 4 tab rõ ràng (**Tuyến chính cao tốc**, **Đường nhánh nút giao**, **Tiêu chuẩn tuyến chính**, **Tiêu chuẩn đường nhánh**), tối ưu `React.memo` + `useDeferredValue` loại bỏ độ trễ khi nhập liệu và ghi chú minh bạch 2 lỗi in gốc của Bảng 13 TCVN 5729:2012.

3. **Bổ sung Biểu đồ dòng tiền theo tháng cho `FREELANCE → Tổng quan`**
   - `features/freelance/data/freelance-calculations.ts`: Thêm `monthlyCashflow`, `formatMonthShort`, `formatMonthLong`, `formatCompactDong` tổng hợp dòng tiền theo tháng (`YYYY-MM`), điền liên tục các tháng trống và tuân thủ quyền `uid` / `showOwnerShare`.
   - `features/freelance/components/freelance-cashflow-chart.tsx` & `freelance-projects.tsx`: Biểu đồ `AreaChart` (Recharts + shadcn/ui Chart) hiển thị dòng tiền **Của cả đội** (màu xanh) và **Của tôi** (màu đỏ) theo tháng, kèm bộ lọc khoảng thời gian (`Tất cả`, `12 tháng`, `6 tháng`, `3 tháng`) và trạng thái (`Đã nhận` / `Gồm cả dự kiến`).

4. **Kiểm thử & Tài liệu**
   - `tests/expressway-standards.test.ts`: 6 test kiểm chứng toàn bộ công thức nội suy tuyến chính, đường nhánh, ưu tiên QCVN 117:2024, cảnh báo thoát nước và nội suy `70 km/h`.
   - `tests/freelance-calculations.test.ts`: Bổ sung test `monthlyCashflow` và hàm định dạng tháng/tiền tệ rút gọn.
   - Cập nhật `README.md`, `CLAUDE.md`, `CHANGELOG.md`.

### Kết quả kiểm chứng
- `npm test`: Pass (**6/6 file, 25/25 test**).
- `npm run lint`: Pass (0 lỗi, 0 cảnh báo).
- `npm run build`: Pass (TypeScript strict + Next.js 16 production build thành công).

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
