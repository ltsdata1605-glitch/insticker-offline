# Hướng dẫn sử dụng Tools

Tools (trước đây tên In Sticker) gồm các chức năng In Sticker, Kiểm hàng, Kiểm quỹ, Nhắc việc, Tạo mã, In nhãn, Trạm in, Danh sách. Từ bản 1.6.0 app đổi tên và icon (hộp đồ nghề); máy đã cài tự cập nhật, dữ liệu giữ nguyên.

Dùng và in không cần mạng, không cần đăng nhập. App chỉ vào mạng để kiểm tra và tải bản cập nhật, để lấy việc và file mã từ app Nhắc việc, và để nhận bản in khi bạn bật **Trạm in**. Dữ liệu nằm trên từng máy.

## Cài đặt

**Mac (macOS Ventura trở lên):** giải nén rồi kéo `Tools.app` vào thư mục Applications (máy còn `In Sticker.app` từ bản cũ thì xoá bản cũ đi, dữ liệu không mất). Từ bản 1.7.3 chỉ còn tệp `Tools-…-mac-….zip`: Mac còn In Sticker 1.5 không tự cập nhật được nữa, cài tay bản Tools như trên. In Sticker cũ còn chạy nền mà mở Tools thì Tools tự tắt bản cũ rồi mở lên. Chọn bản đúng chip: `arm64` cho Mac M1 trở lên, `x64` cho Mac Intel. Lần đầu máy sẽ chặn vì app chưa ký số: vào System Settings > Privacy & Security, kéo xuống và bấm **Open Anyway**. Không mở app ngay trong thư mục Google Drive (hay OneDrive, iCloud): ổ đồng bộ gắn thêm dữ liệu vào bên trong app làm hỏng chữ ký, máy báo app "is damaged and can't be opened". Lưu và chia sẻ bằng tệp zip, giải nén ra máy rồi mới mở.

**Windows 10/11 64-bit, không cần cài đặt:** giải nén tệp `Tools-…-win-x64.zip` vào một thư mục cố định (ví dụ `D:\Tools`, không để trong `C:\Program Files`) rồi chạy `Tools.exe`. Nếu hiện cảnh báo SmartScreen: bấm **More info**, rồi **Run anyway**. Có bản mới thì app tự tải và tự thay, không phải tải lại; dữ liệu lưu riêng trong hồ sơ người dùng nên không mất. Muốn có lối tắt và mục gỡ cài đặt thì dùng tệp `.exe`, cũng tự cập nhật.

## Tám chức năng

Thanh bên trái, ngay dưới logo, chọn chức năng theo thứ tự: **Nhắc việc** (nhắc việc có chuông, checklist và báo cáo), **Kiểm quỹ** (đếm tiền theo mệnh giá, đối chiếu sổ, lưu lịch sử), **Kiểm hàng** (đối chiếu hàng nhận với file phiếu chuyển kho), **Tạo mã** (mã QR, mã vạch có tiêu đề, in nhiều mã trên một trang), **In nhãn** (tem Tomy A5 tròn 117, vuông 105), **In sticker** (sáu chế độ bên dưới), **Trạm in** (nhận bản in gửi từ điện thoại: ảnh từ app PhotoGif 910, phiếu từ app Nhắc việc) và **Danh sách** (file mã nhân viên quét, tạo trên điện thoại). Mở app là vào **Nhắc việc**. Tiêu đề và icon trên thanh trên cùng đổi theo chức năng đang mở. Chuyển qua lại không mất việc đang làm dở ở chức năng kia. Số đỏ trên biểu tượng Nhắc việc là số việc đang quá hạn.

## Sáu chế độ

| Tab | Dùng để | Nguồn dữ liệu |
|---|---|---|
| **Giá Sốc** | Tem A4 giá sốc | File mẫu, hoặc gõ trực tiếp trên tem |
| **Giờ Vàng** | Tem A4 giờ vàng, có thời gian và số suất | Như Giá Sốc |
| **Sticker** | Tem giá như Event, chọn kiểu tem và bố cục (1 đến 24 tem mỗi trang hoặc máy in bill K80) lúc bấm in | Như Giá Sốc, dùng chung danh sách với Giá Sốc |
| **Phiếu** | Phiếu rút thăm, 4 phiếu mỗi trang, tự nhảy số | Gõ trực tiếp vào phiếu 1, các phiếu còn lại tự theo |
| **Combo** | Bảng "COMBO GIÁ SỐC" A4 đứng, in trắng đen, mỗi combo một trang | File combo, bảng giá ERP mẫu 81 (nhiều file), hoặc gõ vào bảng sửa |
| **Event** | Tem giá 1 đến 24 tem mỗi trang hoặc máy in bill K80 (trước bản 1.2.0 tab này tên là Sticker). Mặc định ẩn; nhờ người quản lý bật nếu cần | Bảng giá ERP mẫu 81, nhập tay, quét mã |

## In

Bấm in sẽ mở màn xem trước. App tự đặt khổ giấy, không lề và có in nền, không cần chỉnh như khi in trên Chrome.

- **In ngay:** in thẳng ra máy in đã chọn. App nhớ máy in dùng lần trước.
- **Mở hộp thoại in của hệ thống:** dùng khi cần chỉnh thêm, hoặc khi In ngay ra sai khổ trên một máy in nào đó.
- **Lưu PDF:** lưu đủ tất cả các trang ra tệp PDF.

Lô lớn như 4.000 phiếu cần vài chục giây để dựng. Khung xem trước chỉ hiện 3 trang đầu cho nhanh, còn bản in và PDF vẫn đủ trang.

## Tab Combo: bảng combo giá sốc

Mỗi combo in một trang A4 đứng, trắng đen. Trang gồm danh sách sản phẩm (mã QR, tên, giá niêm yết, giá giảm), dòng khuyến mãi, thời gian áp dụng và ba dòng tổng: tổng giá niêm yết, giá giảm, tiết kiệm. App tự cộng tổng và tính phần trăm giảm.

- **Mẫu 1 đến Mẫu 4:** băng rôn đen có tem tròn, flash sale sọc chéo, voucher có cuống phiếu, tối giản. Tiêu đề sửa được ở ô Tiêu đề.
- **Mã QR, Khuyến mãi, Thời gian:** ba công tắc bật tắt phần đó trên bảng. Mã QR dựng từ cột Code, quét ra đúng mã sản phẩm.
- **File mẫu, Nhập file, Xuất file:** cột theo thứ tự STT combo | Code | Tên sản phẩm | Giá gốc | Giá giảm | Khuyến mãi | Thời gian áp dụng. Các dòng cùng STT combo là một combo (1, 1, 1, 2, 2…), không cần nằm liền nhau, nên lọc hay sắp xếp trong Excel không làm lẫn combo. Khuyến mãi và thời gian chỉ cần ghi ở dòng đầu mỗi combo. File cũ không có cột STT combo vẫn nhập được: khi đó dòng trống ngăn cách hai combo. Xuất file ra đúng định dạng này để sửa rồi nhập lại.
- **Nhập file bảng giá ERP:** nút **Nhập file** cũng nhận file bảng giá ERP mẫu 81 như tab Sticker, chọn được nhiều file một lần (mỗi nhóm hàng một file). Nhập xong hiện hộp **Chọn sản phẩm từ bảng giá**: tìm theo tên không dấu hoặc mã, lọc theo từng file, tick sản phẩm ở các nhóm khác nhau rồi bấm **Tạo combo mới** hoặc **Thêm vào combo** đang sửa. Các file chỉ có tối đa 10 sản phẩm thì app tick sẵn hết. Bảng giá được giữ lại cho lần sau, mở bằng nút **Chọn sản phẩm**. Trùng mã thì lấy giá của file nhập sau; combo đã ghép không tự đổi giá, muốn lấy giá mới thì chọn lại sản phẩm đó và thêm vào combo. Khuyến mãi trong bảng giá không đưa vào combo, tự ghi ở ô Khuyến mãi.
- **Lưu combo:** đặt tên (không in) rồi bấm **Lưu combo**. Mở lại ở **Combo đã lưu**, thêm, sửa, xoá sản phẩm rồi bấm **Lưu thay đổi**, hoặc **Lưu bản mới** để giữ cả bản cũ. Xoá hết danh sách đang soạn thì combo đã lưu vẫn còn. Combo đang soạn, combo đã lưu và bảng giá combo đều nằm trong file sao lưu.
- Mỗi combo tối đa 10 sản phẩm; bảng luôn có ít nhất 4 dòng, thiếu thì để dòng trống viết tay. Bỏ dấu tick ở danh sách combo thì combo đó không in.

## Tab Sticker: tem giá, chọn kiểu và bố cục

Tab Sticker nằm giữa Giờ Vàng và Phiếu. Cách nhập giống tab Giá Sốc: bấm **Thêm**, hoặc nhập file mẫu, hoặc nhập file bảng giá ERP (xem dưới). Ở tab này nút **Thêm** nằm ngay trên các ô sửa, dưới tem xem trước. Thêm xong thì các ô (tên, mã QR, giá cũ, giá mới, khuyến mãi) để trống và con trỏ về ô tên để soạn sticker tiếp theo; các ô đều trống thì không thêm. Danh sách dùng chung với Giá Sốc, nên sticker thêm ở tab này cũng thấy ở tab Giá Sốc và ngược lại.

**Nhập file bảng giá ERP:** nút **Nhập file** ở tab Giá Sốc, Giờ Vàng và Sticker nhận cả file bảng giá ERP mẫu 81 dùng cho tab Event (cách xuất xem mục Nạp dữ liệu cho tab Event), chọn được nhiều file một lần. Khác tab Event phải tìm từng sản phẩm, ở đây **mọi sản phẩm trong file thành sticker** ngay: tên, mã (in QR), giá gốc là giá cũ (chỉ khi cao hơn giá bán), giá bán là giá mới, khuyến mãi. Mã đã có sticker trong danh sách thì sticker đó được cập nhật tên, giá, khuyến mãi, giữ số bản in; mã trùng trong file lấy dòng sau cùng. Bảng giá không có tiêu đề: sticker mới lấy tiêu đề đang soạn (Giờ Vàng: thời gian áp dụng và số suất đang soạn).

**Tìm sticker đã thêm:** khi danh sách có sticker, ô tìm hiện cạnh chữ Kiểu sticker. Gõ tên (không cần dấu) hoặc mã, kể cả vài số cuối: ảnh bên trái chỉ còn các sticker khớp, số thứ tự vẫn theo danh sách, góc ô ghi số khớp trên tổng. **Enter** mở sticker khớp đầu tiên để sửa, **Esc** xoá ô tìm.

Khác Giá Sốc ở khung xem trước và lúc in:

- **Khung xem trước** hiện đúng tem giá sẽ in, không có nền Giá Sốc. Chọn một trong bốn kiểu ở đầu khung. Mặc định là **Kiểu hiện đại**; app nhớ kiểu đã chọn, riêng cho tab Sticker (tab Event chọn kiểu riêng, cũng có đủ bốn kiểu). Khung cao hết cửa sổ và rộng hơn khung bên phải, tem to theo cửa sổ; mã QR trên tem sắc nét, đưa điện thoại quét ngay trên màn hình được để kiểm tra mã trước khi in.

| Kiểu | Trông thế nào |
|---|---|
| **Kiểu có sẵn**, **Kiểu hiện đại** | Hai kiểu cũ. Giá bán to hết chỗ trống của bố cục mà không tràn ngang. Kiểu có sẵn để dòng khuyến mãi sát cạnh dưới; Kiểu hiện đại có chân tem (khuyến mãi, QR) gọn |
| **Kiểu giá to** | Giá mới chiếm gần hết tem; tên, giá gốc và % giảm gọn ở hàng trên |
| **Kiểu phiếu giảm giá** | Viền nét đứt có hình kéo cắt, cuống phiếu ghi % giảm và giá gốc, thân phiếu ghi giá ưu đãi |

Kiểu giá to và Kiểu phiếu giảm giá chỉ dùng chữ và đường viền trên nền trắng, không có nền đen, nên in trắng đen ít tốn mực. Ai đang chọn một mẫu thử đã bỏ ở các bản trước thì app về Kiểu có sẵn.

Trang in (A4, 1 đến 24 tem mỗi trang) có **đường cắt** nét đứt màu xám chạy giữa khe giữa các tem và quanh khối tem; cắt theo đường là tách được từng tem. Trang cuối ít tem thì đường cắt chỉ chạy quanh các tem có in. Máy in bill không có đường cắt. Cả sáu dùng được ở mọi bố cục và máy in bill; không có giá gốc thì tem chỉ in giá bán. Tem hiện theo bố cục lần in trước.
- **Sửa nội dung** ở các ô dưới tem: Tên sản phẩm, Mã QR, Giá cũ, Giá mới (nghìn đồng, như Giá Sốc) và Khuyến mãi. Gõ giá mới đủ số (từ 100.000) thì app tự đổi ra nghìn đồng. Khung đủ rộng thì các ô xếp hai hàng để tem xem trước cao thêm.
- **Bấm để in** (có danh sách thì **In tất cả** hoặc **In đã chọn**) hiện hộp **Chọn Kiểu & Bố Cục In**: đổi kiểu nếu cần, rồi chọn 1, 2, 4, 8, 16 hoặc 24 sticker mỗi trang A4, hoặc **Máy in bill (80mm)**. Chọn xong là mở màn xem trước bản in. Đóng hộp thì không in.
- Tem luôn có ngày giờ in cạnh mã QR (bên trái QR), kèm người in nếu đã nhập. Ở Kiểu hiện đại, Kiểu giá to và Kiểu phiếu giảm giá, QR cao gần bằng chân tem cho dễ quét, kể cả khi in 16 hay 24 tem mỗi trang.

Mỗi sticker in thành một tem giá như tab Event: tên sản phẩm, giá cũ là giá gạch, giá mới là giá bán, dòng khuyến mãi. Sticker có mã thì tem luôn có mã QR; xoá trống ô Mã QR nếu không muốn in QR. Tem không in thưởng. **Người in** nhập ở ô cạnh Kiểu sticker, riêng với tab Event; để trống thì tem chỉ in giờ in.

**Gạch ngang giá gốc:** công tắc **Gạch ngang** cạnh ô Giá cũ bật tắt đường kẻ ngang trên giá gốc. Áp dụng cho mọi sticker, cả bốn kiểu tem và bản in; app nhớ lựa chọn này.

Khung xem trước dùng đúng phông và cỡ chữ của bản in nên thấy sao in ra vậy. Ô nào chưa nhập thì phần đó trên tem hiện mờ bằng nội dung mẫu để vẫn thấy bố cục; phần mờ không được in.

## Nạp dữ liệu cho tab Event

1. Vào ERP > In bảng giá. Chọn ngành hàng, nhóm hàng **Tất cả**, vị trí trưng bày **2 - Kệ trưng bày**.
2. Chọn mẫu in **81**, bấm In rồi xuất **Excel Workbook Data-only (*.xlsx)**. Mỗi lần chỉ xuất được một ngành hàng.
3. Bấm ô **Bảng Giá** trong app và chọn các file vừa xuất. App gộp vào bảng giá đang có: mã trùng thì cập nhật giá mới, mã chưa có thì thêm vào, giá cũ vẫn giữ. Sản phẩm đang có trong danh sách in cũng được cập nhật giá, giữ nguyên số tem.
4. Tìm theo mã, tên hoặc quét mã để thêm sản phẩm vào danh sách, chỉnh số tem rồi in.

### Lịch sử nhập và quản lý file

Cạnh ô **Bảng Giá** có hai nút:

- **Lịch sử nhập** (hình đồng hồ): mỗi lần nhập gồm những file nào, bao nhiêu sản phẩm mới, cập nhật giá, không đổi. Bấm vào một lần nhập để xem chi tiết sản phẩm thêm mới và giá cũ, giá mới của sản phẩm được cập nhật. App giữ 30 lần nhập gần nhất.
- **Quản lý file** (hình danh sách): mỗi file đã nhập một dòng, kèm số sản phẩm của file. Bấm thùng rác để xoá riêng file đó. Sản phẩm chỉ có trong file đó không còn tìm được; sản phẩm có trong file khác vẫn còn và lấy giá của file nhập gần nhất còn lại. Danh sách đang in không đổi. File mà mọi sản phẩm đã có giá ở file nhập sau có thể dọn một lần bằng nút **Dọn**.

### Tìm sản phẩm bằng bàn phím

Gõ mã hoặc tên vào ô tìm kiếm, dùng phím mũi tên lên, xuống để chọn trong danh sách gợi ý rồi bấm **Enter** để thêm vào danh sách. Gợi ý đầu tiên được chọn sẵn, mã gõ đúng hoàn toàn luôn đứng đầu. Sau khi thêm, con trỏ trở về ô tìm kiếm để tìm tiếp. Bấm **Esc** để xoá ô tìm kiếm.

## Danh sách sticker ở Giá Sốc, Giờ Vàng và Sticker

Ở tab Sticker, ảnh nhỏ là tem giá theo kiểu đang chọn.


- Hàng nút file giống tab Combo: **File mẫu** (tải file mẫu để điền), **Nhập file** (file mẫu hoặc bảng giá ERP, chọn được nhiều file) và **Xuất file** (ghi danh sách sticker đang có ra Excel, đúng cột của file mẫu, nhập lại là ra đúng danh sách; danh sách trống thì xuất sticker đang soạn). Nút **Đặt lại** nằm ở dòng trên hàng nút: xoá dữ liệu đã nhập, về mẫu ban đầu.
- **Nhập file**: mọi sản phẩm hiện thành ảnh nhỏ bên trái bản xem trước. Bấm vào ảnh để mở sticker đó lên và sửa; thay đổi được lưu ngay và in đúng theo đó.
- Nút **x** ở góc trên bên phải mỗi ảnh xoá ngay sticker đó khỏi danh sách.
- **Số bản in:** mỗi sticker có ô số bản ở góc dưới bên phải ảnh nhỏ và ở cuối mỗi dòng tab D.Sách (bấm − / + hoặc gõ số, tối đa 500). Ở tab Sticker còn có ô **Số bản in** cạnh ô Khuyến mãi: đang mở sticker nào thì là số bản của sticker đó, đang soạn sticker mới thì áp dụng khi bấm Thêm. Bấm in thì mỗi sticker in đúng số bản của nó; nút in đếm tổng số bản. File mẫu có thêm cột **SỐ BẢN IN** (để trống là 1 bản; file mẫu cũ không có cột này vẫn nhập được).
- Ở Giá Sốc và Giờ Vàng, bấm vào dòng mã vạch trên đầu sticker để gõ hoặc sửa mã, Enter để xong, Esc để thôi. Sticker chưa có mã có chỗ "Bấm để nhập mã vạch"; chỗ này không in ra.
- Ở Giá Sốc và Giờ Vàng, sticker có mã luôn hiện và in mã vạch ở đầu sticker, không còn nút bật tắt. Mã lấy từ cột **CODE** của file mẫu.
- **Thêm**: đưa sticker đang hiện trên bản xem trước vào danh sách, sau đó soạn tiếp sticker mới mà không làm đổi sticker vừa thêm. Dòng chữ dưới bản xem trước cho biết bạn đang sửa sticker nào trong danh sách hay đang soạn sticker mới.
- Khi danh sách có sticker, nút in tách làm hai: **In tất cả (n)** in mọi sticker trong danh sách; **In đã chọn (n)** chỉ in sticker có dấu tick. Ô tick nằm dưới góc trái mỗi ảnh nhỏ (và đầu mỗi dòng tab D.Sách); sticker bỏ tick thì ảnh mờ đi. Ô **Chọn hết** trên cùng dải ảnh chọn hoặc bỏ chọn mọi sticker đang hiện. Muốn in vài sticker lẻ trong danh sách dài: bỏ tick Chọn hết, gõ tên hoặc mã ở ô tìm (tab Sticker), tick sticker cần in, rồi bấm **In đã chọn**. Sticker đang soạn chưa bấm Thêm thì không được in.

## In nhiều sticker trên 1 trang A4 (Giá Sốc, Giờ Vàng)

**Bấm để in** hiện hộp **Chọn số sticker trên 1 trang A4**: chọn số sticker mỗi trang (không phải đặt tên danh sách):

| Chọn | Khổ giấy | Cỡ mỗi sticker |
|---|---|---|
| 1 sticker / trang | A4 dọc | 20 x 28,2 cm, như trước nay |
| 2 sticker / trang | A4 ngang | 13,8 x 20 cm |
| 4 sticker / trang | A4 dọc | 9,8 x 14,2 cm |
| 8 sticker / trang | A4 ngang | 6,8 x 9,8 cm |
| 16 sticker / trang | A4 dọc | 4,7 x 6,8 cm |

- Mỗi lựa chọn ghi sẵn số trang sẽ in. Sticker giữ đúng tỉ lệ, chữ thu nhỏ theo sticker.
- Lựa chọn lần in trước được chọn sẵn, bấm Enter là in luôn. Giá Sốc và Giờ Vàng dùng chung lựa chọn này.
- Đóng hộp thì không in. Tab Phiếu vẫn in 4 phiếu mỗi trang như cũ.

## Lịch sử in (Giá Sốc, Giờ Vàng, Sticker)

- Mỗi lần in, danh sách **tự lưu** vào tab **Lịch sử**, không phải gõ tên. Tên tự đặt theo sản phẩm (ví dụ "Quạt đứng, Nồi cơm và 3 sản phẩm khác"), kèm giờ in, số trang và nơi in (Giá Sốc, Giờ Vàng hay Sticker). Chỉ in sticker đang soạn thì sticker đó cũng được lưu.
- In lại đúng danh sách đã có trong Lịch sử thì **không lưu thêm**: mục cũ được đưa lên đầu.
- Ô **Tìm theo tên danh sách** ở đầu tab Lịch sử tìm theo tên sản phẩm, không cần dấu, không phân biệt chữ hoa. Bấm **Khôi phục** để đưa danh sách đã in về lại.

## Chỉnh cỡ chữ

Ở Giá Sốc, Giờ Vàng và Phiếu, bôi đen chữ trên bản xem trước để hiện thanh định dạng:

- Nút `-` và `+` đổi cỡ chữ, ô số ở giữa là cỡ chữ hiện tại và gõ trực tiếp được. Khoảng dòng chỉnh ở nhóm kế bên.
- Bôi đen hết một ô thì đổi cả ô; bôi đen một phần thì chỉ đổi phần đó.
- Nút khôi phục trên thanh định dạng đưa ô đang chọn về cỡ chữ và khoảng dòng mặc định.
- Nút **Cỡ chữ gốc** ở khung bên phải đưa mọi ô của chế độ đang mở về mặc định. Nội dung giữ nguyên.

## Nhập và xuất danh sách

Ở tab Event, mục Thao tác danh sách:

- **Xuất**: tải file Excel gồm 2 cột `CODE` và `SỐ LƯỢNG`. Đang có danh sách thì điền sẵn danh sách đó, danh sách trống thì ra file mẫu chưa có dòng nào.
- **Nhập**: chọn file Excel theo mẫu, hoặc dán từ bảng tính, mỗi dòng gồm mã và số lượng:

  ```
  2714133000100	1
  4844099000052	2
  ```

  Màn nhập cho biết số sản phẩm tìm thấy, các mã không có trong bảng giá và các dòng lỗi trước khi bạn xác nhận. Cần nạp Bảng Giá trước.
- Không ghi số lượng thì tính là 1. Mã trùng nhau được cộng số lượng, tối đa 500 tem mỗi sản phẩm.
- **Thêm vào danh sách**: giữ danh sách đang có; mã đã có thì cộng thêm số lượng. **Thay danh sách**: chỉ còn các sản phẩm vừa nhập.
- Nếu Excel hiện mã dạng `2,71E+12`, hãy đổi cột mã sang dạng Text rồi chép lại. File mẫu đã để sẵn dạng này.

## File tải về

Mọi file app tạo ra (file Excel, ảnh xuất, file sao lưu) tự lưu vào thư mục Tải về của máy, không ghi đè tệp cũ. Thông báo góc màn hình có nút **Mở thư mục**.

## Cập nhật

Khi có mạng, app tự kiểm tra bản mới lúc mở và 4 giờ một lần.

- **Có bản mới:** phải cập nhật mới dùng tiếp được. App tự tải, tự cài rồi mở lại; bảng giá, danh sách và cài đặt giữ nguyên. Nếu đang mở màn in, app chờ bạn in xong mới khoá.
- **Không có mạng:** app vẫn dùng bình thường.
- **Máy đang nhận in phiếu:** app in xong phiếu đang in rồi mới cài; cài xong tự mở lại và nhận lệnh in tiếp, không phải ghép nối lại.
- **Tải hoặc cài bị lỗi:** có nút **Thử lại** và **Dùng tiếp lần này**, để sự cố cập nhật không chặn việc in. Lần mở sau app nhắc lại.
- **Xem phiên bản và kiểm tra thủ công:** số phiên bản đang dùng (ví dụ **v1.1.2**) hiện ở góc phải thanh trên cùng. Bấm vào đó rồi bấm **Kiểm tra bản mới**; bảng này cũng cho biết lần kiểm tra gần nhất và cho bật tắt **Tự động tải và cài**. Tắt thì app báo có bản mới và chờ bạn bấm **Cập nhật ngay**.
- **Trên Mac:** cần để app trong thư mục Applications, nếu không app sẽ báo cần chuyển vào đó. Sau khi cập nhật, macOS có thể hỏi lại quyền camera. Máy đã cập nhật từ In Sticker 1.5 lên (trước bản 1.7.3) thì app vẫn nằm trong `In Sticker.app` (đã là Tools bên trong); lần cập nhật kế tiếp tự đổi tên thành `Tools.app`. Mac còn In Sticker 1.5 thì từ 1.7.3 phải cài tay bản Tools.
- **Trên Windows:** cả bản giải nén từ file zip lẫn bản cài bằng file `.exe` đều tự cập nhật (bản giải nén: từ bản 1.14.0; máy đang dùng bản giải nén cũ hơn thì giải nén đè bản mới một lần này). Bản giải nén chỉ thay tệp của app, tệp khác bạn để chung thư mục còn nguyên; thay không được thì app giữ bản cũ và mở lại. App báo không ghi được vào thư mục thì chuyển cả thư mục Tools ra chỗ khác, ví dụ ổ D.

## Chuyển dữ liệu sang máy khác

Bấm nút hình trụ ở góc trên bên phải (Sao lưu và khôi phục):

1. Trên máy cũ, bấm **Sao lưu ra file**.
2. Chép file `in-sticker-sao-luu-….json` sang máy mới.
3. Trên máy mới, bấm **Khôi phục từ file**. Thao tác này thay toàn bộ dữ liệu đang có trên máy mới.

File gồm bảng giá và từng file đã nhập, lịch sử nhập, sản phẩm nhập tay, danh sách đã lưu, lịch sử in, các phiên kiểm hàng, nhắc việc, checklist (kèm ảnh) và cài đặt.

## Kiểm hàng

Dùng khi nhận kiện hàng kèm file Excel phiếu chuyển kho: đối chiếu số thực nhận với số trên file.

1. **Nhập file:** bấm **Chọn file Excel** hoặc kéo thả file vào màn. Chọn được nhiều file cùng lúc, gồm cả file chi tiết sản phẩm lẫn file phiếu (file có Số hóa đơn). App tự nhận loại file và ghép theo mã phiếu chuyển, không cần đặt tên file đúng. Chỉ có file chi tiết thì hoá đơn hiện bằng mã phiếu chuyển; nhập thêm file phiếu sẽ có số hoá đơn. File đã nhập rồi thì bỏ qua, không nhân đôi.
2. **Người kiểm:** gõ tên vào ô **Người kiểm** ở cột phải (viền vàng là chưa nhập). Tên này có trong báo cáo. Phiên mới tự lấy tên của lần kiểm trước, sửa được bất cứ lúc nào.
3. **Quét:** bắn mã bằng súng quét, gõ mã rồi bấm Enter, hoặc bấm **Camera**. Súng quét dùng được ngay cả khi con trỏ đang ở chỗ khác trên màn. Viền ô quét màu xanh lá là đang sẵn sàng.
   - **Mã có trong file:** cộng 1, báo xanh kèm tiếng bíp. Thẻ kết quả ghi mã to hơn tên, 6 số cuối màu đỏ để dò nhanh với tem trên hộp; số đã nhận / theo file ở bên phải to gần bằng cả thẻ để nhìn từ xa. Các dòng của mã vừa quét lên đầu danh sách. Dòng vừa cộng có nhãn **Vừa quét**, nền và viền tô màu theo kết quả: vàng cam là còn thiếu, xanh lá là đủ, hồng là thừa. Mã có ở nhiều hoá đơn thì cộng đủ hoá đơn đầu rồi mới sang hoá đơn sau.
   - **Hàng nhiều cái:** gõ số vào ô **SL** trước khi quét. Ô SL tự về 1 sau mỗi lần.
   - **Sản phẩm có IMEI trong file:** quét mã thì app chờ quét IMEI. Quét thẳng IMEI cũng được. IMEI không có trong hoá đơn thì báo đỏ; IMEI quét rồi thì báo trùng. Bấm Esc để thôi chờ IMEI.
   - **Mã không có trong file (mã lạ) hoặc IMEI lạ:** hiện bảng báo đỏ che màn, mã đó được ghi vào **Mã lạ**. Để riêng sản phẩm đó ra rồi **tự nhấn Enter** (hoặc bấm **Đã để riêng, quét tiếp**) mới quét tiếp được. Bắn tiếp mã khác khi chưa xác nhận thì mã đó không được tính, bảng báo nhắc xác nhận rồi quét lại. Bắn nhầm mã vạch khác trên hộp thì bấm **Quét nhầm, bỏ mã này**.
   - **Quét quá số lượng:** báo vàng, tính là thừa.
   - **Hoàn tác** (hoặc Ctrl+Z) huỷ lần quét vừa rồi. Có thể sửa tay số thực nhận bằng nút − và + trên từng dòng.
4. **Theo dõi:** các ô Theo file, Đã kiểm, Còn thiếu, Thừa, Mã lạ cập nhật ngay; Còn thiếu, Thừa, Mã lạ có số thì cả ô tô màu. **Bấm một ô để lọc danh sách** theo ô đó (bấm lại để bỏ lọc); ô Mã lạ đổi bảng thành danh sách mã lạ (mã, số lần quét, lúc quét). Các nút lọc Đã kiểm, Chưa đủ, Đủ, Thừa, Có IMEI, Mã lạ làm việc giống vậy; Chưa đủ (cam), Thừa (hồng), Mã lạ (đỏ) luôn có nền màu, có số thì nền đậm hơn. Lọc thêm theo **nhóm hàng**, hoặc bấm một hoá đơn ở cột phải để chỉ xem hoá đơn đó. Thẻ hoá đơn ghi đủ MYC, ngày tạo, kho chuyển và người chuyển.
5. **Báo cáo:** bấm **Báo cáo** ở góc ô Đang kiểm. Báo cáo cho biết từng MYC đã đủ hay chưa, thiếu bao nhiêu sản phẩm thuộc bao nhiêu nhóm hàng, danh sách cụ thể theo nhóm, kho chuyển, kho nhận, người chuyển và người kiểm (sửa tên ngay trong báo cáo được).
   - **Sao chép để gửi:** chép báo cáo thành tin nhắn, dán vào Zalo gửi người chuyển. Tiêu đề cách phần nội dung một dòng trống. Tin nhắn luôn ghi đủ các MYC: mặc định các MYC đủ hàng gộp vào một dòng `[ĐỦ] 3 MYC: …`, MYC chưa đủ có danh sách chi tiết; bỏ chọn **Gộp MYC đủ hàng vào một dòng** để mỗi MYC đủ một dòng kèm số lượng.
   - **Xuất Excel:** file có trang **Báo cáo** ở đầu, sau đó là Tổng hợp (theo hoá đơn), Chi tiết (đủ các cột của file kèm số thực nhận, chênh lệch, kết quả), Thiếu thừa, Mã lạ và Nhật ký quét.
6. **Kết thúc:** hiện báo cáo để gửi trước, bấm **Kết thúc và lưu** thì phiên vào **Lịch sử**. Trong Lịch sử có thể xem lại báo cáo, xuất Excel, mở lại để kiểm tiếp hoặc xoá.

Kết quả tự lưu sau mỗi lần quét: lỡ đóng app thì mở lại kiểm tiếp được. Dữ liệu kiểm hàng có trong file sao lưu.

## Kiểm quỹ

Đếm tiền trong két theo mệnh giá, đối chiếu với số theo sổ và lưu lại từng lần kiểm. Bảng mệnh giá luôn vừa màn hình, không có thanh cuộn: màn càng cao thì hàng, chữ và nút càng to.

1. Ghi **Tên lần kiểm** (ví dụ "Ca sáng: 62864 - Phùng Minh Lâm": ca, mã và tên người kiểm). Phải có tên mới lưu được.
2. Gõ **số tờ** từng mệnh giá (500.000 đến 500 đồng), bấm Enter là sang mệnh giá kế tiếp; hoặc bấm **+**, **−** để cộng trừ từng tờ. Thành tiền từng dòng và **Tổng tiền thực tế** (kèm số tờ và số tiền bằng chữ) tự tính. Tiền xu, tiền lẻ ngoài bảng ghi ở **Tiền khác**.
3. Muốn đối chiếu thì gõ **Số tiền theo sổ / hệ thống**: app báo **Khớp sổ**, **Thừa** hoặc **Thiếu** bao nhiêu. Ghi lý do vào **Ghi chú**.
4. **Lưu vào lịch sử.** Lưu xong màn trở về lần kiểm mới trống.
5. **Sao chép để gửi** (dán Zalo) hoặc **Xuất ảnh** biên bản kiểm quỹ, cho lần đang đếm hoặc lần đã lưu.

Lần đang đếm được giữ ngay sau mỗi lần gõ: tắt app hay mất điện giữa chừng, mở lại vẫn còn đủ số đã nhập dù chưa bấm Lưu. Ô trạng thái cạnh tên ghi "Chưa lưu" hay "Đã lưu lúc …".

**Lịch sử kiểm quỹ** ở bên phải: mỗi lần có tên, giờ, tổng tiền và thừa thiếu. Bấm vào để xem biên bản, sao chép, xuất ảnh, **Mở lại để sửa** (lưu lại thì thay đúng lần đó, không thêm dòng mới) hoặc **Xoá**. Lịch sử có trong file sao lưu.

## Nhắc việc

### Tạo nhắc việc

Bấm **Tạo nhắc việc**, điền:

- **Tiêu đề**, **nội dung** và **hạn hoàn tất** (ngày, giờ).
- **Nhắc trước hạn:** chọn được nhiều mốc: đúng hạn, trước 5, 15, 30 phút, 1 giờ, 1 ngày.
- **Lặp lại:** không lặp, mỗi ngày, theo thứ trong tuần, mỗi tháng.
- **Mức độ:** Thường, Quan trọng, Khẩn. Việc khẩn quá hạn mà chưa bấm Đã xong thì nhắc lại mỗi 10 phút, tối đa 3 giờ.
- **Âm thanh:** 5 chuông có sẵn, **đọc chữ thành tiếng** (để trống thì đọc tiêu đề và hạn, hoặc gõ câu riêng), **file âm thanh** (mp3, wav, m4a, tối đa 5 MB) hoặc **ghi âm bằng micro**. Bấm **Nghe thử** trước khi lưu.
- **Checklist liên kết:** nút trên cửa sổ nhắc mở thẳng checklist đó.
- **Bộ phận:** Chung (máy nào cũng nhắc) hoặc Kho, Thu ngân, Quản lý… (chỉ máy của bộ phận đó nhắc, xem mục Bộ phận của máy). Tạo việc ở máy Kho thì mặc định là Kho.
- **Khi xong cần:** Không cần gì, Ghi chú, Ảnh, hoặc Ảnh + ghi chú. Chọn thì bấm Xong phải kèm đủ mới xong được.

**Nhân bản:** việc nào hay lặp lại mà khác chút ít (khác giờ, khác người, khác nội dung), bấm nút **Nhân bản** (hai tờ giấy chồng nhau) trên dòng việc đó. Form mở ra điền sẵn mọi ô; việc đã qua hạn thì hạn tự dời sang cùng giờ hôm nay hoặc ngày mai. Sửa chỗ cần đổi rồi bấm **Tạo nhắc việc**. Việc gốc giữ nguyên.

**Xoá:** bấm nút **thùng rác** cuối dòng việc, app hỏi lại rồi mới xoá (việc lặp lại thì xoá luôn các lần sau).

### Bộ phận của máy

Trong **Cài đặt** của Nhắc việc, mục **Bộ phận của máy này** chọn **Mọi việc** (như trước), **Kho**, **Thu ngân** hay **Quản lý**. Đổi bộ phận cần **mật khẩu quản lý**, nhân viên không tự đổi được. Máy đã chọn bộ phận có nhãn **Máy: Kho** cạnh nút Cài đặt.

- **Máy Kho** (hay Thu ngân) chỉ nhắc và chỉ hiện việc của bộ phận mình, việc chung và việc giao đích danh cho tên đặt ở máy. Việc của bộ phận khác không làm phiền. Checklist cũng vậy.
- **Máy Quản lý** thấy việc mọi bộ phận, lọc theo bộ phận ở tab Nhắc việc; chỉ kêu chuông việc của Quản lý và việc chung.

### Xong kèm ghi chú, ảnh

Nút máy ảnh cạnh nút Xong mở khung ghi chú, **Chụp ảnh** hoặc **Chọn ảnh** (tối đa 5 ảnh). Việc có **Khi xong cần** thì bấm Xong là mở khung này luôn. Ghi chú và ảnh lưu trên máy này.

### Khi đến giờ

- **Bảng nhắc** bật lên ở góc phải màn hình, luôn nằm trên mọi ứng dụng, kèm chuông kêu lặp lại đến khi bấm (tối đa 5 phút, sau đó tắt tiếng nhưng bảng vẫn còn).
- **Nhiều nhắc cùng lúc** (hoặc nhắc mới đến khi bảng đang mở) nằm chung **một bảng**, mỗi việc một thẻ có nút riêng; việc khẩn nằm trên, nhắc vừa đến có nhãn **Mới**. Chỉ một tiếng chuông: của nhắc vừa đến. Bấm hết các thẻ thì bảng đóng; bấm × là đóng cả bảng.
- **Đã xong:** thôi nhắc lần này (việc cần kèm ghi chú, ảnh thì mở app để ghi). **5′, 10′, 30′:** hoãn, nhắc lại sau số phút đó. **Mở trong app:** mở danh sách hoặc checklist liên kết.
- Lúc chuông kêu, loa của máy được **bật tiếng và mở to hết**; bảng đóng hoặc bấm **Tắt tiếng** thì trả lại mức cũ (nếu bạn chưa tự chỉnh trong lúc đó).
- App tắt hoặc máy ngủ lúc đến giờ: lần mở sau, bảng nhắc báo gộp các nhắc việc bị lỡ.

### Chạy nền

Đóng cửa sổ thì app **vẫn chạy nền** để nhắc việc và nhận bản in; biểu tượng Tools (hộp đồ nghề) nằm ở khay hệ thống (góc phải thanh tác vụ trên Windows, thanh menu trên Mac). Muốn tắt hẳn: bấm biểu tượng đó, chọn **Thoát hẳn**. Trong **Cài đặt** của Nhắc việc:

- **Chạy nền khi đóng cửa sổ** (bật sẵn).
- **Khởi động cùng máy** (bản đã cài, bật sẵn từ lần mở đầu tiên): bật máy là app tự chạy nền. Dưới công tắc ghi máy đã nhận chưa. Mac báo "đang chờ cho phép" thì bấm **Mở Mục đăng nhập** và bật Tools; Windows báo "đang tắt" thì bấm **Mở Ứng dụng khởi động** và bật Tools.
- **Giữ máy thức để nhắc đúng giờ** (bật sẵn): máy không tự ngủ khi app đang chạy, màn hình vẫn tắt được. Gập máy xách tay hoặc bấm Ngủ thì máy vẫn ngủ; mở lại, app báo các nhắc bị lỡ. Máy xách tay cần tiết kiệm pin thì tắt.
- **Mở to hết âm lượng khi nhắc** (bật sẵn): tắt nếu không muốn app chỉnh loa.
- Chọn giọng đọc tiếng Việt (máy có nhiều giọng thì chọn được), bấm **Nghe thử giọng** và thử chuông.
- Máy chưa có giọng tiếng Việt: Windows vào Settings > Time & language > Speech > Add voices, chọn Tiếng Việt; Mac vào Cài đặt hệ thống > Trợ năng > Nội dung được đọc > Giọng hệ thống > Quản lý giọng, chọn Tiếng Việt (Linh).

### Checklist

1. **Tạo mẫu** một lần ở tab **Checklist**, ví dụ "Mở ca sáng" gồm 10 việc. Mỗi việc có hướng dẫn, và đánh dấu được **Bắt buộc**, **Cần ảnh**, **Cần ghi chú**. Bật **Làm theo lịch** để chọn ngày, giờ bắt đầu và hạn: app nhắc lúc bắt đầu, 15 phút trước hạn và lúc hạn nếu chưa hoàn tất. Cần mẫu gần giống (ví dụ Mở ca chiều): bấm **Nhân bản** trên mẫu có sẵn, đổi tên và sửa vài việc.
2. **Bấm vào dòng mẫu** (hoặc nút **Bắt đầu**) để làm lượt hôm nay. Ghi **Người làm**. Đang làm dở thì bấm vào dòng là làm tiếp.
3. Mỗi việc chọn **Hoàn tất**, **Có vấn đề** hoặc **Không áp dụng**; ghi chú và **Chụp ảnh** (camera) hoặc **Chọn ảnh**. App ghi giờ và người làm từng việc.
4. **Hoàn tất checklist.** Còn việc bắt buộc chưa làm, hoặc thiếu ảnh, ghi chú, thì app hỏi lại; hãy ghi lý do vào **Ghi chú chung**.
5. **Báo cáo:** **Sao chép để gửi** (dán Zalo), **Xuất ảnh**, **Xuất Excel**. Báo cáo ghi nổi bật **Người làm**, có từng việc, trạng thái, giờ, ghi chú, ảnh và đúng hạn hay trễ.
6. Làm xong trong ngày, dòng mẫu có dấu xanh **Đã xong hôm nay** (giờ xong, số việc) và nút **Xem**: bấm vào là mở lại lượt đã làm, không làm lại từ đầu. Cần làm thêm một lượt nữa trong ngày thì mở lượt đã xong, bấm **Làm lượt mới**. Dòng mẫu cũng ghi **Đang làm**, **Đến giờ làm** hoặc **Quá hạn, chưa làm** theo lịch.
7. **Sửa mẫu ngay khi đang làm:** trong màn làm checklist, bấm **Sửa mẫu** (cạnh ô Người làm) để sửa tên, việc, lịch, bộ phận. Lượt hôm nay đang làm nhận ngay thay đổi: việc mới thêm là chưa làm, việc đã đánh giữ nguyên kết quả, ghi chú và ảnh. Lượt đã hoàn tất giữ nguyên như đã báo cáo.
8. **Cột bên phải tab Checklist:** **Đang làm hôm nay** chỉ gồm các lượt chưa hoàn tất của hôm nay. Lượt bắt đầu ở ngày trước mà quên bấm Hoàn tất (hoặc của mẫu đã xoá, đổi tên) nằm riêng trong mục **Ngày trước chưa hoàn tất**, bấm để mở ra: làm nốt, hoặc bấm **Xoá hết**. Mỗi lượt có nút thùng rác để xoá; app hỏi lại trước khi xoá, lượt đã xoá cùng ghi chú và ảnh không lấy lại được.

Tab **Hôm nay** gom việc quá hạn, việc trong ngày và checklist theo lịch hôm nay. Tab **Thống kê** (7 hoặc 30 ngày) cho biết số lượt hoàn tất, tỉ lệ đúng hạn, trễ hạn, việc hay có vấn đề, nhắc việc đã xong và bị lỡ, và bảng **Theo người**: mỗi người có bao nhiêu lần hạn, xong đúng hạn, xong trễ, chưa xong (việc không giao đích danh tính cho người bấm Xong, chưa ai xong thì tính cho bộ phận).

Nhắc việc, checklist, ảnh và âm thanh tự nhập đều có trong file sao lưu.

## Tạo mã

Tạo mã QR, mã vạch từ nội dung bất kỳ (mã sản phẩm, đường link, Wi-Fi, vị trí kệ…), mỗi mã có tiêu đề in to phía trên.

1. **Nhập mã:** chỉ cần gõ **Nội dung** (ô đầu mỗi dòng) là có mã. Cuối danh sách luôn có sẵn một dòng trống: gõ xong bấm Enter là xuống dòng đó gõ tiếp. **Tiêu đề** không bắt buộc, có thì in to phía trên mã. Ô **×** là số bản in của mã đó (ví dụ in 24 tem giống nhau).
2. **Nhập nhiều dòng:** dán nhiều mã một lần, mỗi dòng một mã. Có tiêu đề thì ghi `Tiêu đề | Nội dung`, hoặc chép hai cột từ Excel (cột A tiêu đề, cột B nội dung). Chọn **Thêm** vào danh sách hoặc **Thay cả danh sách**.
3. **Loại mã:** **Mã QR** (nhận cả tiếng Việt có dấu, đường link dài), **Mã vạch** (Code 128, chỉ nhận chữ không dấu, số và ký hiệu) hoặc **QR + mã vạch**. Dòng không tạo được mã có viền đỏ và lý do, không in, không xuất. Mã vạch dài in trong ô nhỏ thì vạch quá mảnh, máy quét khó đọc: app báo màu vàng, nên chọn ít mã mỗi trang hơn hoặc dùng mã QR.
4. **Số mã mỗi trang:** chọn từ 1 đến 70 mã trên một trang A4; app tự chia cột, hàng (ghi trong ngoặc) và cỡ chữ theo cỡ ô. Chọn khổ **Dọc** hoặc **Ngang**, bật tắt **Ghi nội dung dưới mã** và **Viền nét đứt để cắt**.
5. **Xem trước** bên phải đúng như bản in; nhiều trang thì bấm mũi tên để xem từng trang. Cuộn khung bên phải thì phần đầu Xem trước (số trang, mã đang chọn) dính ở trên cùng, chỉ trang mã chạy bên dưới. **Quét thử trên màn hình:** rê chuột vào mã nào thì chỉ mã đó hiện ra (các mã khác ẩn đi để máy quét không đọc nhầm). Bấm vào mã để **chọn**: chuột đi chỗ khác vẫn chỉ hiện mã đó; bấm phím **↓** (hoặc →) sang mã sau, **↑** (hoặc ←) về mã trước, hết trang thì tự sang trang kế. Bấm lại vào mã, bấm **Esc** hoặc **Bỏ chọn** để hiện lại tất cả.
6. **In N mã:** mở màn xem trước bản in như các chức năng khác (chọn máy in, số bản, lưu PDF).
7. **Ảnh từng mã:** mỗi mã một ảnh PNG (tiêu đề, mã, nội dung), tên file theo số dòng và tiêu đề. **Ảnh theo trang:** mỗi trang A4 một ảnh, giống bản in. Ảnh lưu vào thư mục Tải về.

Danh sách mã và cách in được giữ lại khi đóng app, và có trong file sao lưu. **Xoá hết** để làm danh sách mới.

## Trạm in

Bấm in trên điện thoại là ra giấy ở máy này, không cần mở trình duyệt hay cài thêm app nào. Trạm in có hai phần:

- **Ảnh:** ảnh khách gửi từ app PhotoGif 910, ra máy in ảnh.
- **Phiếu:** phiếu nhân viên bấm In trong app Nhắc việc, ra máy in nhiệt.

Lần đầu mở Trạm in, app hỏi máy này in gì, chọn phần cần dùng rồi làm theo hướng dẫn. Một máy dùng được cả hai, cài thêm phần kia lúc nào cũng được bằng cách bấm tab của phần đó.

- Mỗi phần có mã kết nối và máy in riêng, phần này lỗi thì phần kia vẫn in. Chọn trùng một máy in cho cả hai phần thì app nhắc.
- Dưới tên mỗi tab luôn ghi phần đó đang sẵn sàng hay đang lỗi vì sao.
- **Chạy nền** (góc trên bên phải của Trạm in) dùng chung cho cả hai phần và Nhắc việc: **Chạy nền khi đóng cửa sổ** thì đóng Tools vẫn in, **Khởi động cùng máy** thì bật máy là nhận bản in.
- Tắt Trạm in trong bảng bật tắt các tab thì máy ngừng nhận cả ảnh lẫn phiếu; bật lại là nhận tiếp, không phải nhập lại mã.

### Phần Ảnh: bật trạm

1. Mở **Trạm in**, chọn **In ảnh PhotoGif** (hoặc tab **Ảnh**), nhập **mã nhân viên** (mã đang dùng trong app trên điện thoại) rồi bấm **Bắt đầu nhận bản in**. Chưa nhập mã thì app không kết nối đi đâu.
2. Chọn **Máy in** và **khổ giấy đang có trong khay** (A4, 10 × 15, 13 × 18, A5, A6). App chỉ in ra đúng máy đã chọn, kể cả khi máy tính đổi máy in mặc định.
3. Bấm **In thử một tờ** để kiểm tra khổ giấy và mực. Vạch trên tờ in phải dài đúng số cm ghi trên tờ.

Mỗi mã chỉ nên mở trạm ở một máy có máy in. Đang dùng app Trạm in cũ hoặc trang trạm in trên trình duyệt thì tắt đi.

### Phần Ảnh: danh sách đợi in

- Bản đúng khổ giấy trong khay thì **luôn tự in** theo thứ tự gửi, không phải bấm gì. Bản khác khổ nằm chờ, app báo cần giấy gì; thay giấy rồi chọn lại khổ trong khay thì app in tiếp.
- **Nhận nhanh:** ảnh được tải sẵn trong lúc điện thoại đang gửi, nên bấm In trên điện thoại là máy in chạy gần như ngay. Chưa bấm In thì app không in và không hiện bản đó.
- Mỗi bản có nút **Xem** (xem trước từng tờ), **In** (in ngay, không chờ tới lượt), đưa lên đầu và xoá. **In tất cả** in lại ngay các bản đúng khổ bị lỗi mà không chờ app tự thử lại.
- Số đỏ trên biểu tượng Trạm in là số ảnh đang chờ.
- **Đã gửi máy in:** giữ 12 giờ để in lại, không phải gửi lại từ điện thoại.

### Phần Ảnh: loại giấy và chất lượng (Windows)

Chọn **Loại giấy** và **Chất lượng** ngay trong app; mỗi khổ giấy nhớ riêng, nạp lại trước mỗi lần in nên người khác đổi cài đặt máy in cũng không ảnh hưởng. Lần đầu app đặt sẵn chất lượng cao nhất. Cần chỉnh thêm (in không viền...) thì mở bảng cài đặt của hãng ngay từ đó. Trên Mac, app in theo cài đặt máy in của macOS.

### Phần Ảnh: khi có sự cố

- **Mất mạng, tắt máy:** bản in vẫn nằm trên máy chủ, có mạng hoặc mở app lại là in tiếp.
- **Máy in lỗi:** bản in nằm lại trong danh sách kèm lý do, app tự thử lại mỗi phút.
- **Chưa chắc đã in xong** (máy in treo, app tắt giữa chừng): app không tự in lại để khỏi tốn giấy ảnh. Xem ở **Đã gửi máy in**, thiếu thì bấm **In lại**.
- Đóng cửa sổ thì trạm vẫn nhận bản in. **Thoát hẳn** thì ngừng nhận.

### Phần Phiếu: ghép nối

Nhân viên bấm **In** trên điện thoại (app Nhắc việc), phiếu ra máy in nhiệt cắm vào máy này: phiếu tài khoản, kiểm quỹ, trả chậm, khai thác khách hàng, báo cáo. Thay cho app **Nhắc việc – Cầu nối in** riêng: không phải cài thêm gì, có bản mới thì Tools tự cập nhật. Cần mạng. Ghép nối một lần:

1. Cắm máy in nhiệt khổ 80 mm (ví dụ Epson TM-T82), cài driver của máy in.
2. Quản lý mở app Nhắc việc trên điện thoại: **Nhân sự** › **Máy in phiếu**, bấm **+** để thêm máy in, hoặc chạm máy in đã có rồi lấy mã ghép nối.
3. Trên Tools vào **Trạm in**, chọn **In phiếu Nhắc việc** (hoặc tab **Phiếu**), nhập mã 8 ký tự, bấm **Kết nối**. Mã này khác mã ghép nối ở **Nhắc việc** › **Cài đặt**.
4. Chọn đúng máy in nhiệt, bấm **In thử**.

**Máy đang dùng app Cầu nối in cũ:** trên điện thoại chạm máy in đó, chọn **Ghép nối laptop khác**, nhập mã mới vào Tools. App cũ mất kết nối ngay, sau đó gỡ đi. Từng chỉnh lề ở app cũ thì chỉnh lại ở Tools.

### Phần Phiếu: khi dùng

**Để luôn in được:** máy phải bật và có mạng, hai mục trong **Chạy nền** nên bật cả. Đã ghép nối thì Tools giữ máy không tự ngủ, nhưng gập máy xách tay thì máy vẫn ngủ. Lệnh in chờ quá 5 phút thì không in nữa, điện thoại báo để bấm In lại.

**Căn chỉnh:** lề phải sát mép giấy thì dịch sang trái, lề trái sát thì dịch sang phải, mỗi lần 0,5 mm. **Trang dài 297 mm** nên bật với máy in Epson; máy in ra cả đoạn giấy trắng dài thì tắt.

Nội dung phiếu được khoá ngay trên điện thoại, chỉ máy này mở được, và không lưu lại ở máy; mục **Đã in gần đây** chỉ ghi giờ, người in và loại phiếu. **Ngắt kết nối máy này** để thôi nhận lệnh in. Thông tin ghép nối không có trong file sao lưu: sang máy khác thì ghép nối lại.

## Danh sách

Xem các file mã nhân viên của kho đã quét hoặc đã tạo trên điện thoại, trong app Nhắc việc › **Tạo - Quét QR**. Cần mạng, và máy phải ghép nối với app Nhắc việc một lần: vào **Nhắc việc** › **Cài đặt**, nhập mã ghép nối do quản lý tạo.

1. **Danh sách bên trái:** mỗi file có tên, **người lưu** (họ tên, bộ phận hoặc hãng), quét hay tạo mã, số mã, tổng số lượng và giờ sửa gần nhất. File mới nhất ở trên, tối đa 200 file. Ô tìm nhận tên file hoặc tên người lưu, không cần gõ dấu.
2. **Bấm vào file** để xem người lưu, giờ lưu và từng mã kèm số lượng.
3. **Chép mã:** chép mọi mã, mỗi dòng một mã; dán được vào **Tạo mã** › **Nhập nhiều dòng** để in. **Xuất Excel:** hai cột CODE, SỐ LƯỢNG, lưu vào thư mục Tải về.
4. Đang mở màn này thì file mới tự hiện sau khoảng 1 phút; bấm **Làm mới** để lấy ngay. File xoá trên điện thoại thì mất khỏi danh sách sau khi Làm mới.

Trên app Tools chỉ xem, không sửa hay xoá được file. File không lưu xuống máy và không có trong file sao lưu.

## In nhãn (Tomy A5)

In lên tờ nhãn Tomy khổ A5: **Tròn 117** (48 tem tròn đường kính 23 mm, 8 x 6) hoặc **Vuông 105** (30 tem 25 x 37 mm, 5 x 6). Mỗi mẫu giữ danh sách tem riêng.

- **Nhập tay:** bấm vào tem trên tờ để sửa, chọn loại **Chữ** (ba dòng, dòng 1 chữ to như ngày 22/11), **Mã QR** hoặc **Mã vạch** (nội dung mã và tên sản phẩm). Tem mã in tên sản phẩm, mã và dòng chữ của mã. Gõ xong bấm Enter là sang tem kế tiếp. **Chép tem này vào các ô trống của tờ** để in nhiều tem giống nhau.
- **Tạo nhanh nhiều tem** (bắt đầu từ ô **In từ vị trí**, để in tiếp trên tờ đã dùng dở):
  - **FIFO theo màu:** ngày tháng, mỗi màu ghi số lượng và ghi chú (ví dụ 1020 hay 8/128), bấm **Tạo … tem FIFO**.
  - **Mã tự tăng:** đầu mã, số bắt đầu, số tem (ví dụ SP001 đến SP030), chọn mã QR, mã vạch hoặc chữ, có thể in kèm tên sản phẩm.
  - **Nhập Excel:** file có cột Tên sản phẩm, Mã, Số tem (bấm **Tải file mẫu**), chọn in thành mã QR, mã vạch hoặc chữ. Nhiều tem hơn một tờ thì sang tờ tiếp theo.
- Tem lỗi (mã vạch có dấu, mã QR quá dài) tô đỏ và không in. Mã vạch quá dài so với tem báo màu vàng.
- **In:** khi in chọn khổ giấy **A5**, tỉ lệ **100%**, đặt tờ nhãn đúng chiều.
- **Căn chỉnh vị trí in:** lần đầu bấm **In thử khung** ra giấy thường, áp lên tờ nhãn soi đèn; khung lệch bao nhiêu thì chỉnh **Dịch sang phải**, **Dịch xuống dưới** (mm), lệch dần theo cột, hàng thì chỉnh **Nới khoảng cách cột/hàng**. Mỗi mẫu tem nhớ căn chỉnh riêng.

Tem đang soạn, căn chỉnh và danh sách màu FIFO được giữ khi tắt app, và có trong file sao lưu.

## Quét mã

Bấm nút quét cạnh ô tìm kiếm. Lần đầu máy sẽ hỏi quyền camera; nếu đã từ chối, bật lại trong phần cài đặt quyền riêng tư của máy. Máy quét mã USB hoạt động như bàn phím: bấm vào ô tìm kiếm rồi quét. Máy quét tự bấm Enter sau mã thì sản phẩm có đúng mã đó được thêm ngay; mã không có trong bảng giá thì app hiện gợi ý để chọn.

## Khác với bản web

- Không có đăng nhập, phân quyền, kho và đồng bộ Cloud. Danh sách đã lưu không tự sang máy khác, hãy dùng Sao lưu.
- Ai dùng máy cũng nạp được bảng giá và xoá được bảng giá bằng nút thùng rác trên thanh trên cùng (chỉ hiện ở tab Event).
- Có thêm tab Sticker: nhập như Giá Sốc, xem trước và in ra tem giá theo kiểu và bố cục chọn lúc in.
- Không có nạp tồn kho, nên cũng không có bộ lọc ngành hàng, nhóm hàng và số tem theo tồn.
- Không có giao diện điện thoại.
