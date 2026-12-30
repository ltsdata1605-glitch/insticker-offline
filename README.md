# Tools (In Sticker offline)

App Tools (tên cũ In Sticker, đổi tên ở 1.6.0) cho macOS và Windows: In Sticker, Kiểm hàng, Kiểm quỹ, Nhắc việc, Tạo mã, Trạm in, Cầu nối in, dùng và in không cần mạng (chỉ vào mạng để cập nhật, nhận việc, xem Danh sách và nhận lệnh in phiếu từ app Nhắc việc, nhận bản in của Trạm in). Giao diện và mẫu tem lấy từ chức năng In Sticker của dự án dashboard.

## Yêu cầu

- Máy chạy app: macOS Ventura trở lên hoặc Windows 10/11 64-bit.
- Máy phát triển: Node 22.12 trở lên. Với Node 22.11, bước cài Electron sẽ lỗi; khi đó tải Electron bằng lệnh:
  `NODE_OPTIONS=--experimental-require-module node node_modules/electron/install.js`

## Lệnh thường dùng

| Lệnh | Việc làm |
|---|---|
| `npm start` | Build rồi chạy app |
| `npm test` | Chạy test đơn vị |
| `npm run typecheck` | Kiểm tra kiểu |
| `npm run pack:mac` | Tạo app Mac tại `release/mac-arm64/` |
| `npm run pack:mac:zip` | Tạo tệp zip Mac cho chip Apple và Intel |
| `npm run pack:win` | Tạo tệp zip Windows trong `release/` |
| `npm run test:e2e` | Chạy toàn bộ test trên app Electron thật |
| `npm run test:cap-nhat` | Thử cập nhật thật từ bản cũ lên bản mới |
| `npm run test:parity` | In từng chế độ ra PDF và so với bản web (macOS) |
| `node scripts/kiem-tra-dong-goi.mjs "<tệp chạy>"` | Chạy thử bản đã đóng gói (macOS) |

## Cấu trúc

- `electron/`: cửa sổ app, địa chỉ nội bộ `app://sticker`, chặn mạng (trừ cập nhật, máy chủ app Nhắc việc và máy chủ trạm in, mỗi việc qua phiên riêng), luồng in (`printJobs.ts`), nhắc việc chạy nền (`reminders.ts`), trạm in (`tramIn*.ts`), cầu nối in (`cauNoi/`).
- `cau-noi-in/`: cửa sổ ẩn của chức năng Cầu nối in, bản dựng riêng (`scripts/build-main.mjs`), không nằm trong giao diện chính.
- `src/features/sticker-event/`, `src/components/shared/`: code chép từ dashboard, sửa ít nhất có thể.
- `src/platform/`: phần riêng của app, gồm tài liệu in và màn xem trước.
- `public/`: ảnh nền tem và phông chữ. Phông Google chép bằng `npm run fonts`.
- `tests/baseline/`: ảnh bản in của web, tạo từ Google Chrome thật bằng `npm run baseline:web` (cần dev server dashboard chạy ở cổng 5173).

## Nguồn code và những chỗ khác bản web

Chép từ dashboard tại commit `37ee99b`. Khi web có bản sửa mới, so với commit này rồi chuyển phần cần sang đây.

Những file đã thay hoặc sửa:

- Viết lại gọn: `contexts/LayoutContext.tsx`, `utils/dataUtils.ts`, `utils/localDbScope.ts`, `services/dbService.ts`, `components/layout/HeaderSystemGroup.tsx`, `components/shared/ui/googleFonts.ts`.
- `features/sticker-event/hooks/useStickerPrinterData.ts`: bỏ Firebase, in qua `openPrintPreview`, sticker có mã luôn in mã vạch (đã bỏ nút bật tắt).
- `features/sticker-event/services/printService.ts`: bỏ nhánh điện thoại và iframe, in qua `openPrintPreview`, dùng phông trong app.
- `features/sticker-event/stickerprinter/pageHtmlUtils.ts`: sửa lệch ô số tiền giảm giữa xem trước và bản in.
- `features/sticker-event/stickerprinter/StickerPrintControls.tsx`: đổi hướng dẫn in.
- `features/sticker-event/StickerPrinterView.tsx`: bỏ đăng nhập app gốc, nạp tab Sticker trực tiếp.
- `features/sticker-event/StickerEventApp.tsx`, `hooks/useStickerEventDb.ts`, `hooks/useStickerEventFile.ts`, `hooks/useStickerEventState.ts`, `hooks/useStickerEventPrint.ts`, `services/fileParser.ts`, `SavedListsModal.tsx`, `ManualInputModal.tsx`, `ControlPanel.tsx`, `UserGuideModal.tsx`: bỏ Firebase, đăng nhập và phân quyền, lưu trên máy.
- Bỏ theo yêu cầu: nạp tồn kho, link lấy file tồn, file mẫu theo ngành hàng, bộ lọc ngành/nhóm hàng, số tem và sắp xếp theo tồn. `InventoryToolbar.tsx` đổi thành `ProductToolbar.tsx`, `FilterModal.tsx` chỉ còn sắp xếp.
- Mới: `services/localDataService.ts`, thư mục `platform/` (xem trước bản in, sao lưu, thông báo tệp tải về).
- Bảng giá ghép từ nhiều file (`services/priceSources.ts`): mỗi file đã nhập lưu riêng ở khoá `priceSources`, `products` là bản đã ghép, file nhập sau ghi đè giá khi trùng mã. Bản web nhập file mới là thay cả bảng. Lịch sử nhập ở khoá `priceImportHistory`. Màn mới: `PriceSourcesModal.tsx`, `PriceImportHistoryModal.tsx`.
- Nút xoá bảng giá (bản web là nút "Xóa DL" trong `ControlPanel.tsx`) chuyển lên cụm nút cuối thanh trên, chỉ có biểu tượng thùng rác, chỉ hiện ở tab Event. Màn Event đặt nút vào chỗ trống của cụm qua `platform/HeaderSlot.tsx`.
- Tab Sticker của web đổi tên thành **Event**. Tab **Sticker** mới (chỉ có ở app, nằm giữa Giờ Vàng và Phiếu) dùng danh sách và các nút nhập của Giá Sốc (`stickerMode === 'tag'`, `stickerType` là `gia_soc`). Khung xem trước là `stickerprinter/TagPreviewPanel.tsx`: tem giá dựng bằng chính HTML và CSS bản in (`buildPriceTagPreview` trong `services/printService.ts`, hiện trong shadow DOM qua `stickerprinter/TagRender.tsx`), chọn kiểu tem và sửa nội dung ở các ô. Bấm in thì `stickerprinter/TagPrintDialog.tsx` mở hộp chọn kiểu và bố cục của tab Event rồi in bằng `printPriceTags`; mỗi sticker đổi sang một tem qua `stickerprinter/tagProducts.ts`. Kiểu tem và bố cục lần in trước lưu ở `printSettings`, dùng chung với Event (`stickerprinter/useTagPrintSettings.ts`).
- Chức năng **Kiểm hàng** (chỉ có ở app) nằm ở `src/features/kiem-hang/`: đọc file phiếu chuyển kho và tính toán ở `kiemHangData.ts` (không đụng giao diện, có test ở `tests/unit/kiem-hang.test.ts`), báo cáo theo MYC (nhóm thiếu, kho, người chuyển, đoạn chữ để gửi Zalo) ở `kiemHangReport.ts`, xuất Excel ở `kiemHangExport.ts`, lưu phiên đang kiểm và lịch sử ở khoá `kiemHangCurrent`, `kiemHangHistory` (`kiemHangStore.ts`, có trong file sao lưu). File chi tiết không có số hoá đơn nên ghép với file phiếu theo `STORECHANGEID` = Mã phiếu chuyển. Thanh chức năng bên trái là `components/layout/ModuleRail.tsx`; chức năng đang mở lưu trong `contexts/LayoutContext.tsx`. Chức năng không mở vẫn giữ trong cây nhưng trong suốt và `inert` (`ModuleLayer` trong `App.tsx`).
- **Đổi tên In Sticker → Tools (1.6.0):** `productName` là Tools, tệp cài `Tools-<phiên bản>-…`, icon hộp đồ nghề (`scripts/tao-icon.mjs`; logo chức năng In Sticker trên thanh trên cùng là `public/in-sticker.svg`). Giữ nguyên: `appId` (vn.insticker.offline), thư mục dữ liệu `In Sticker` (đặt cứng trong `electron/main.ts`, không thì mất dữ liệu), mã định dạng file sao lưu. Trình cập nhật nhận cả `Tools.app` lẫn `In Sticker.app`, cả hai tên trình gỡ trên Windows; Windows bỏ mục khởi động cùng máy cũ trỏ tới `In Sticker.exe`. Bản In Sticker 1.5.0 trên Windows tự cập nhật lên Tools (CI thử thật bằng `BAN_CU=1.5.0 node scripts/thu-cap-nhat.mjs`); trên Mac, 1.5.0 chỉ nhận tệp có `In Sticker.app` nên không tự cập nhật được, phải tải Tools về cài tay.
- Tab **Combo** nằm ở `src/features/combo/`. `comboModel.ts`: dữ liệu, file combo và bốn mẫu in. `comboPrices.ts`: bảng giá ERP mẫu 81 ghép từ nhiều file, chọn sản phẩm ở `ComboPricePicker.tsx`; lưu ở khoá `comboPriceSources`, riêng với bảng giá tab Event. `comboLibrary.ts`, `ComboLibraryDialog.tsx`: combo đã lưu, khoá `comboLibrary`. Danh sách đang soạn ở khoá `comboState`. Cả ba khoá có trong file sao lưu.
- Chức năng **In nhãn** (tờ nhãn Tomy A5) nằm ở `src/features/in-nhan/`. `nhanModel.ts` (có test ở `tests/unit/in-nhan.test.ts`): mẫu Tomy 117 (tròn Ø23, 8 x 6) và 105 (37 x 24, 5 x 6) trên A5 ngang; không có số đo lề công khai, nên mỗi tem nằm giữa một ô chia đều tờ, người dùng chỉnh lệch bằng Căn chỉnh (dịch, nới khoảng cách; lưu theo mẫu). Tem chữ, QR, mã vạch dùng chung `qrSvg`, `barcodeSvg` của Tạo mã; tạo nhanh FIFO, mã tự tăng, Excel; in bằng khổ giấy `a5` (thêm vào `PrintPaper`). Lưu ở khoá `inNhanState` (có trong file sao lưu).
- Chức năng **Kiểm quỹ** nằm ở `src/features/kiem-quy/`. `kiemQuyModel.ts` (không đụng giao diện, có test ở `tests/unit/kiem-quy.test.ts`): mệnh giá, tổng, chênh lệch với số theo sổ, số tiền bằng chữ, báo cáo dạng chữ. Lần đang đếm ghi vào khoá `kiemQuyCurrent` sau mỗi lần sửa (tắt app vẫn còn), lịch sử ở `kiemQuyHistory` (`kiemQuyStore.ts` ghi lần lượt; cả hai có trong file sao lưu).
- Chức năng **Tạo mã** nằm ở `src/features/tao-ma/`. `maCode.ts` (không đụng giao diện, có test ở `tests/unit/tao-ma.test.ts`): mã vạch Code 128 tự viết (tự chuyển bộ B và C, số kiểm tra), mã QR qua thư viện `qrcode`, cả hai ra SVG; chia lưới A4 theo số mã mỗi trang và loại mã; một hàm dựng HTML trang dùng chung cho xem trước, ảnh theo trang và in (`printDocument`, mỗi trang có lớp `print-page` để màn in đếm trang). Phông Roboto Condensed của trang mã đặt `!important` vì bộ chọn phông của app ép phông lên mọi thẻ div. `maImage.ts`: ảnh từng mã vẽ thẳng lên canvas, ảnh theo trang chụp bằng `exportElementAsImage`. Danh sách và cài đặt lưu ở khoá `taoMaItems`, `taoMaSettings` (có trong file sao lưu).
- Chức năng **Danh sách** (tên ban đầu File Code; mã nguồn và mã tab vẫn là `file-code`) nằm ở `src/features/file-code/`: xem file mã nhân viên lưu ở app Nhắc việc (Tạo - Quét QR), kèm người lưu, chỉ đọc. Dùng chung mã thiết bị ghép nối của Nhắc việc (`nhacViecState.nhacViec`), gọi `toolsApi` `/files` và `/file` qua main process (`electron/nhacViecApp.ts`). `fileCodeModel.ts` không đụng giao diện (test ở `tests/unit/file-code.test.ts`). `useCodeFiles.ts`: mở màn hoặc bấm Làm mới thì đọc lại tất cả, đang mở thì mỗi phút chỉ hỏi file đổi sau lần trước (`since`, lùi 15 phút vì giờ lưu theo đồng hồ điện thoại) để ít tốn lượt đọc Firestore. Không lưu xuống máy.
- Chức năng **Trạm in** nhận bản in từ app PhotoGif 910 (repo Checkinphotobook, máy chủ `may-chu-in/`), thay cho app Electron `tram-in-app/` ở repo đó. Trạm chạy trong main process nên đóng cửa sổ vẫn in: `electron/tramIn.ts` (vòng nhận và in), `tramInApi.ts` (máy chủ, WebSocket), `tramInStore.ts` (`tram-in.json` và thư mục `tram-in/<mã bản in>/` trong thư mục dữ liệu, không nằm trong file sao lưu), `tramInPrinter.ts` (in qua Electron), `tramInModel.ts` (tính toán, dùng chung với giao diện ở `src/features/tram-in/`). Không bao giờ tự in trùng: bản in được ghi "chưa chắc" xuống ổ đĩa trước khi gửi máy in, mã bản đã xong nằm trong `settled` tới khi máy chủ xoá xong. Loại giấy, chất lượng trên Windows: `printerQuality.ts`, `printSchema.ts`, `windowsPrinter.ts` gọi driver qua `koffi` (thư viện gốc duy nhất, chỉ đóng gói cho Windows; đóng gói bản Windows từ máy Mac thì thiếu tệp `koffi-win32-x64`, app vẫn in nhưng không chọn được loại giấy, nên bản phát hành phải lấy từ CI). Test: `tests/unit/tram-in.test.ts`, `tests/unit/may-in-windows.test.ts` (chỉ chạy trên Windows), `tests/e2e/tram-in.spec.ts` với máy chủ giả và máy in giả; bài kiểm thử không bao giờ in ra máy in thật.
- Chức năng **Cầu nối in** (thay app Cầu nối in riêng ở repo appnhacviec, thư mục `bridge/`): nhận lệnh in phiếu từ app Nhắc việc, in im lặng ra máy in nhiệt.
  - `cau-noi-in/` chạy trong cửa sổ ẩn `app://cau-noi-in`, phiên `persist:cau-noi-in`: Firebase, khoá riêng của máy in (IndexedDB, không xuất ra được), mở mã lệnh in. `bridge.ts` không đụng Firebase hay Electron (test ở `tests/unit/cau-noi-in.test.ts`). Phiên này chỉ tới được các máy chủ trong `electron/cauNoi/policy.ts`; giao diện chính vẫn bị chặn mạng, chỉ nhận trạng thái và gửi lệnh qua main process.
  - `electron/cauNoi/host.ts` giữ cửa sổ ẩn: chỉ tạo khi máy đã ghép nối (`cau-noi-in.json` trong thư mục dữ liệu) hoặc khi mở màn Cầu nối in; sập thì tự mở lại; đang in thì chờ in xong mới cài bản mới. `slipPrinter.ts` in phiếu.
  - `cau-noi-in/shared/printCrypto.ts`, `slip.ts` và `fonts/` chép nguyên văn từ appnhacviec (`src/lib/`, `src/assets/slip-fonts/`). Bên đó đổi mẫu phiếu hay cách khoá thì phải chép sang và phát hành Tools, nếu không điện thoại và máy in không hiểu nhau.
  - Bài kiểm thử (`STICKER_USER_DATA`) chỉ nối Firebase Emulator trên máy và ghi phiếu ra PDF trong `phieu-in-thu/`. Cách chạy với máy chủ giả lập ghi trong `tests/e2e/cau-noi-in.spec.ts`.
- Chức năng **Nhắc việc** (chỉ có ở app) nằm ở `src/features/nhac-viec/`. Lịch nhắc tính ở `nhacViecModel.ts` (lặp ngày, tuần, tháng; nhắc trước hạn; hoãn; việc khẩn nhắc lại mỗi 10 phút; nhắc bị lỡ; checklist; thống kê; có test ở `tests/unit/nhac-viec.test.ts`). `NhacViecProvider.tsx` bọc cả app, kiểm tra nhắc mỗi 5 giây kể cả khi cửa sổ ẩn (`backgroundThrottling: false`), lưu ở các khoá `nhacViec*` (có trong file sao lưu). Mọi nhắc nằm chung **một** bảng nhắc: cửa sổ riêng luôn nằm trên cùng (`electron/reminders.ts` giữ danh sách nhắc, đẩy qua `reminder:popup-items`), mở cùng bản dựng với địa chỉ `?popup=nhac-viec` (`ReminderPopup.tsx`, báo chiều cao nội dung để cửa sổ co giãn). Bảng đang kêu thì `electron/volume.ts` bật tiếng và mở to loa (Mac: AppleScript; Windows: Core Audio qua `am-luong.ps1` ghi vào thư mục dữ liệu), im hoặc đóng thì trả mức cũ; bài kiểm thử chỉ ghi lại lệnh ở `__reminderHost.volume.calls`. Đóng cửa sổ chính thì ẩn và chạy nền ở khay hệ thống; `powerSaveBlocker('prevent-app-suspension')` giữ máy không tự ngủ, Mac thêm `NSAppSleepDisabled`. Cài đặt chạy nền, khởi động cùng máy (bật sẵn, mỗi lần mở app đăng ký lại theo đường dẫn hiện tại), giữ máy thức, mở to âm lượng lưu ở `chay-nen.json` trong thư mục dữ liệu, không có trong file sao lưu. Âm thanh ở `sounds.ts`: 5 chuông tự tạo bằng Web Audio, đọc chữ bằng giọng có sẵn trong máy (app chặn mạng), file nhập vào và ghi âm. Bài test dời đồng hồ bằng `window.__nhacViecOffset` rồi gọi `window.__nhacViecTick()`. Giọng đọc: danh sách giọng nạp chậm lúc cửa sổ mới mở, `loadVoices()` chờ đến khi có giọng tiếng Việt (tối đa 8 giây), nếu không máy đọc bằng giọng mặc định tiếng Anh.
- Đồng bộ nhắc việc với Google Sheet (đọc file, cầu nối Apps Script hai chiều, Đã nhận, Cần hỗ trợ) đã bỏ: việc giao cho máy nay lấy từ app Nhắc việc (`nhacViecApp.ts`). Lần mở đầu sau khi cập nhật, `NhacViecProvider` xoá kết nối cũ (`sheet`, `outbox` trong `nhacViecState`) cùng việc, checklist có `source.kind = 'sheet'`; việc, checklist tự tạo trên máy giữ nguyên.
- `SearchBar.tsx`: chọn gợi ý bằng phím mũi tên, Enter để thêm, con trỏ về lại ô tìm kiếm sau khi thêm; mã khớp đúng đứng đầu gợi ý.
- Không chép: `Login.tsx`, `UserManagementModal.tsx`, `SuperAdminModal.tsx`, `ChangePasswordModal.tsx`, `PdfPreviewModal.tsx`, `firebase.ts`, `services/firebaseService.ts`, `services/sessionService.ts`, `services/adminUserService.ts`, `services/sessionSyncPolicy.ts`, `hooks/useStickerEventAuth.ts`.

## Bật tắt tab (dành cho người quản lý)

- Bấm 7 lần liên tiếp vào logo (mỗi lần cách nhau dưới 1,5 giây), nhập mật khẩu để mở bảng bật tắt các tab Giá Sốc, Giờ Vàng, Sticker, Phiếu, Combo, Event và các chức năng Kiểm hàng, Nhắc việc, Trạm in... (tắt Nhắc việc thì app không nhắc nữa, tắt Trạm in thì ngừng nhận bản in). Tab Event mặc định tắt; luôn phải còn ít nhất một tab. Chỉ còn một chức năng bật thì thanh bên trái ẩn đi. Mật khẩu mặc định `12345`, đổi được ngay trong bảng.
- Mã ở `src/features/sticker-event/tabAccess.ts` và `TabAccessDialog.tsx`. Tab bị tắt và mật khẩu (chỉ lưu dạng băm SHA-256 có muối) nằm trong localStorage, tức thư mục dữ liệu của app. Hai mục này cố ý không có trong file sao lưu, nên khôi phục file sao lưu không mở lại được tab.
- Quên mật khẩu thì không lấy lại được. Chỉ xoá app thôi chưa đủ vì dữ liệu nằm riêng trong hồ sơ người dùng: phải xoá cả thư mục dữ liệu (Mac: `~/Library/Application Support/In Sticker`, Windows: `%APPDATA%\In Sticker`; app đã đổi tên thành Tools nhưng vẫn giữ thư mục này) rồi cài lại. Thao tác này xoá luôn bảng giá, danh sách và lịch sử; khôi phục lại bằng file sao lưu nếu có. Mật khẩu về `12345`, các tab về mặc định (Event tắt).
- Cố ý không ghi vào HUONG_DAN_SU_DUNG.md để nhân viên không biết cách mở.

## Cập nhật và phát hành

- `electron/updater.ts`: kiểm tra, tải, xác minh SHA-512 rồi cài. Windows chạy bộ cài NSIS im lặng; Mac thay app rồi mở lại, không dùng `electron-updater` vì cơ chế của nó từ chối app chưa có Apple Developer ID. Từng bước được ghi vào `cap-nhat.log` trong thư mục dữ liệu của app, xem tệp này đầu tiên khi cập nhật lỗi.
- Windows giải nén từ zip (không có trình gỡ cạnh `Tools.exe`): `electron/portableUpdate.ts` tải tệp zip, giải nén vào `.tools-cap-nhat` trong thư mục app, app thoát rồi script PowerShell thay từng mục có trong gói, lỗi thì trả lại bản cũ và mở lại. electron-builder không ghi tệp zip vào `latest.yml` nên CI chạy `scripts/them-zip-win.mjs`; `phat-hanh` từ chối nếu thiếu. CI thử thật bằng `GIAI_NEN=1 node scripts/thu-cap-nhat.mjs`.
- Nguồn tải là repo công khai `insticker-offline-releases`, chỉ chứa tệp cài. Repo mã nguồn `insticker-offline` cũng để công khai: để riêng tư thì GitHub Actions bị chặn vì tài khoản không có thanh toán, không build được.
- Bản phát hành đến thẳng mọi máy và **khoá app tới khi cập nhật**, nên chỉ phát hành khi build đã xanh: `npm run phat-hanh -- <thư mục bản Mac> <thư mục bản Windows>`. Script này kiểm tra đủ tệp và đúng phiên bản trước khi tạo release.
- Build và phát hành không cần máy riêng (từ 1.7.6): nâng `version` trong `package.json`, đưa lên `main`, chạy tay workflow `build` trên `main` với `ban_nhap` bật. Cả Windows và Mac xanh thì bộ cài nằm ở bản nháp `v<phiên bản>` và CI gắn tag `v<phiên bản>` vào commit vừa build. Sau đó chạy tay workflow `phat-hanh` trên tag đó: workflow kiểm tra lượt build của đúng commit xanh cả hai, tải bộ cài từ bản nháp rồi chạy `scripts/phat-hanh.mjs`. Workflow này cần secret `RELEASES_TOKEN` (token GitHub có quyền Contents: Read and write chỉ trên repo `insticker-offline-releases`); ai sửa được workflow của repo này là dùng được token đó, nên chỉ cấp quyền tối thiểu và đặt hạn cho token.
- Mac còn In Sticker 1.5.x: bộ cập nhật cũ lấy tệp zip đầu tiên đúng chip trong `latest-mac.yml` và chỉ nhận thư mục `In Sticker.app`. CI chạy `scripts/zip-ten-cu.mjs` để thêm bản zip `InSticker-…-mac-….zip` lên đầu danh sách; `phat-hanh` từ chối nếu thiếu. Bộ cập nhật của Tools 1.6.0 tới 1.7.0 cũng lấy tệp zip đầu tiên, nhưng ưu tiên `Tools.app` và đặt tên app theo thư mục trong zip, nên bản zip tên cũ chứa cả `In Sticker.app` và `Tools.app` (cùng một app, chữ ký không đổi khi đổi tên thư mục, zip nặng gấp đôi): máy 1.5.x giữ `In Sticker.app`, máy 1.6.0 tới 1.7.0 giữ `Tools.app`. App từ 1.7.1 chọn bản zip `Tools-…`, và lần cập nhật sau đổi thư mục `In Sticker.app` thành `Tools.app`. CI Mac thử cập nhật thật từ In Sticker 1.5.0 và Tools 1.6.0.
- Mac: mở bản mới hơn trong khi bản cũ (cùng thư mục dữ liệu) đang chạy nền thì bản mới tắt bản cũ rồi tự mở lại, không chỉ đưa cửa sổ bản cũ lên (`electron/takeover.ts`).
- Ai có quyền đưa file lên repo phát hành là có thể đưa code tới mọi máy, vì bản Mac và Windows chưa ký số. Hãy bật xác thực hai lớp cho tài khoản GitHub.

## Kiểm thử

- `npm run typecheck`, `npm test`: kiểu và test đơn vị.
- `npm run test:e2e`: chạy app Electron thật cho từng chức năng, dữ liệu tạm, không gửi gì ra máy in.
- `npm run test:parity`: in từng chế độ ra PDF và so với bản Chrome thật trong `tests/baseline/` (cần macOS vì dùng `sips`).
- `npm run test:cap-nhat`: đóng gói hai phiên bản, chạy bản cũ rồi để app tự tải và tự thay sang bản mới từ máy chủ cục bộ. Lỗi thỉnh thoảng mới xuất hiện thì lặp nhiều vòng: `LAP=12 CHO_GIAY=150 npm run test:cap-nhat`; vòng nào lỗi sẽ in nhật ký của app, tiến trình và chụp màn hình.
- `.github/workflows/build.yml`: chạy test và đóng gói trên máy thật. Chạy tay chỉ Windows (`gh workflow run build.yml`), đẩy tag `v*` thì cả Windows và Mac. Tệp cài nằm ở mục Artifacts của lượt chạy.

Hướng dẫn cho người dùng ở `HUONG_DAN_SU_DUNG.md`.
