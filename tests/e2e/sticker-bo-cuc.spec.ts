import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { chooseMode, chooseStickersPerPage, chooseSubTab, closePreview, evalInPrintDoc, newDirs, openApp, printSummary, rowWith, writeWorkbook } from './helpers';

/**
 * Tab Sticker: danh sách và cách nhập như Giá Sốc, nhưng khung xem trước là tem giá (kiểu có sẵn hoặc hiện đại, không có nền
 * Giá Sốc) và bấm in thì chọn kiểu tem và bố cục trang.
 */
const layoutDialog = (win: Page) => win.getByRole('dialog', { name: 'Chọn Kiểu & Bố Cục In' });
const tagPreview = (win: Page) => win.getByTestId('tag-preview');
const printButton = (win: Page) => win.getByRole('button', { name: /Bấm để in|In đã chọn/ }).first();
/** Bấm in. Tab Sticker bắt buộc có Người in, nên điền trước nếu còn trống. */
const pressPrint = async (win: Page) => {
  const employee = tagPreview(win).getByLabel('Người in');
  if (await employee.count() && !(await employee.inputValue())) await employee.fill('21707');
  await printButton(win).click();
};
// Tem xem trước nằm trong shadow DOM; bộ chọn CSS của Playwright đi xuyên qua được
const previewTags = (win: Page) => tagPreview(win).getByTestId('tag-render').locator('.price-tag');

test('Tab Sticker: đứng trước Phiếu, xem trước là tem giá theo kiểu chọn, sửa ở các ô, bấm in chọn bố cục; danh sách dùng chung với Giá Sốc', async () => {
  const s = await openApp();
  const { win } = s;
  const modes = await win.locator('#global-header-actions').getByRole('button').allInnerTexts();
  // Tab Event mặc định tắt
  expect(modes.map((text) => text.trim()).filter((text) => ['Giá Sốc', 'Giờ Vàng', 'Sticker', 'Phiếu', 'Event'].includes(text)))
    .toEqual(['Giá Sốc', 'Giờ Vàng', 'Sticker', 'Phiếu']);
  await chooseMode(win, 'Sticker');
  // Chưa chọn kiểu lần nào thì tab Sticker mở Kiểu hiện đại; các bước sau dùng Kiểu có sẵn
  await expect(tagPreview(win).getByRole('button', { name: 'Kiểu hiện đại' })).toHaveAttribute('aria-pressed', 'true');
  await tagPreview(win).getByRole('button', { name: 'Kiểu có sẵn' }).click();

  // Không còn sticker nền Giá Sốc, chỉ có tem giá
  await expect(tagPreview(win)).toBeVisible();
  await expect(win.locator('#print-section')).toHaveCount(0);
  await expect(previewTags(win)).toHaveCount(1);
  await expect(previewTags(win).locator('.product-name')).toHaveText('Quạt điều hoà Daikiosan DMI03');
  await expect(win.getByRole('button', { name: 'Cỡ chữ gốc' })).toHaveCount(0);

  // Sửa ở các ô thì tem đổi theo
  await win.getByLabel('Giá mới (nghìn đồng)').fill('2745');
  await expect(previewTags(win).locator('.final-price')).toHaveText('2.745');
  await expect(previewTags(win).locator('.original-price')).toHaveText('5.490');

  // Chọn kiểu ngay trên khung xem trước
  await tagPreview(win).getByRole('button', { name: 'Kiểu hiện đại' }).click();
  await expect(tagPreview(win).getByTestId('tag-render').locator('.price-tag.modern')).toHaveCount(1);
  await tagPreview(win).getByRole('button', { name: 'Kiểu có sẵn' }).click();
  await expect(tagPreview(win).getByTestId('tag-render').locator('.price-tag.modern')).toHaveCount(0);

  // Mã QR luôn in khi có mã; xoá mã thì chỗ QR chỉ còn khung mờ, không in
  await expect(previewTags(win).locator('img.qr-code:not(.tag-ghost)')).toHaveCount(1);
  await win.getByLabel('Mã QR').fill('');
  await expect(previewTags(win).locator('img.qr-code.tag-ghost')).toHaveCount(1);
  await expect(previewTags(win).locator('img.qr-code:not(.tag-ghost)')).toHaveCount(0);
  await expect(tagPreview(win).getByText(/Phần mờ là chỗ chưa nhập/)).toBeVisible();

  // Nút Thêm nằm ở khung xem trước, không còn ở khung bên phải
  await expect(win.getByRole('button', { name: 'Thêm', exact: true })).toHaveCount(1);
  await tagPreview(win).getByRole('button', { name: 'Thêm', exact: true }).click();
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(1);
  // Không có nút bật tắt mã vạch
  await chooseSubTab(win, /D\.Sách/);
  await expect(win.getByTitle(/Mã Vạch:/)).toHaveCount(0);
  await expect(win.getByTestId('sticker-thumbnail').getByTestId('tag-render').locator('.price-tag')).toHaveCount(1);

  // Hộp chọn kiểu và bố cục như tab Event, mở sẵn kiểu đang chọn; đóng hộp thì không in
  await pressPrint(win);
  const dialog = layoutDialog(win);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Kiểu có sẵn' })).toHaveAttribute('aria-pressed', 'true');
  for (const label of ['Kiểu hiện đại', '1 Sticker / Trang', '24 Sticker / Trang', 'Máy in bill (80mm)']) {
    await expect(dialog.getByText(label, { exact: true })).toBeVisible();
  }
  await win.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(win.getByTestId('print-preview')).toHaveCount(0);

  await pressPrint(win);
  // Không phải đặt tên danh sách: bấm bố cục là in, danh sách tự lưu vào Lịch sử
  await expect(layoutDialog(win).getByLabel('Tên danh sách')).toHaveCount(0);
  await layoutDialog(win).getByRole('button', { name: /^8 Sticker \/ Trang/ }).click();
  expect(await printSummary(win)).toContain('A4 dọc');
  const tag = await evalInPrintDoc<{ count: number; name: string; price: string; old: string; qr: number }>(s, `(() => {
    const tags = document.querySelectorAll('.price-tag');
    return {
      count: tags.length,
      name: tags[0].querySelector('.product-name').textContent.trim(),
      price: tags[0].querySelector('.final-price').textContent.trim(),
      old: tags[0].querySelector('.original-price')?.textContent.trim() ?? '',
      qr: document.querySelectorAll('img.qr-code').length,
    };
  })()`);
  // Giá mới 2745 (nghìn đồng) in thành 2.745.000, rút gọn trên tem là 2.745; sticker đã xoá mã nên không có ô QR
  expect(tag).toEqual({ count: 1, name: 'Quạt điều hoà Daikiosan DMI03', price: '2.745', old: '5.490', qr: 0 });
  await closePreview(win);
  // Khung xem trước theo bố cục vừa in
  await expect(tagPreview(win).getByText('8 sticker / trang', { exact: false })).toBeVisible();

  // Giá Sốc thấy cùng danh sách, vẫn là sticker nền Giá Sốc; bấm in chỉ hỏi số sticker mỗi trang A4, không hỏi kiểu tem
  await chooseMode(win, 'Giá Sốc');
  await expect(win.locator('#print-section .sticker-container')).toBeVisible();
  await chooseSubTab(win, /D\.Sách/);
  await expect(win.getByText('Số lượng: 1')).toBeVisible();
  await expect(win.getByTitle(/Mã Vạch:/)).toHaveCount(0);
  await pressPrint(win);
  await expect(layoutDialog(win)).toHaveCount(0);
  await chooseStickersPerPage(win);
  expect(await printSummary(win)).toContain('A4 dọc');
  expect(await evalInPrintDoc<number>(s, `document.querySelectorAll('.price-tag').length`)).toBe(0);
  expect(await evalInPrintDoc<number>(s, `document.querySelectorAll('.sticker-container').length`)).toBe(1);
  await closePreview(win);
  await s.close();
});

test('Tab Sticker: nhập file mẫu thành tem từng sản phẩm, in kiểu hiện đại trên máy in bill, nhớ kiểu đã chọn sau khi mở lại', async () => {
  const dirs = newDirs();
  let s = await openApp(dirs);
  let { win } = s;
  await chooseMode(win, 'Sticker');
  await tagPreview(win).getByRole('button', { name: 'Kiểu có sẵn' }).click();
  await expect(win.getByText('File giá ĐSD - TBBM')).toHaveCount(0);

  await win.locator('label:has-text("Nhập file") input[type="file"]').setInputFiles(writeWorkbook(dirs, 'mau.xlsx', [
    ['TIÊU ĐỀ', 'CODE', 'TÊN SẢN PHẨM', 'GIÁ GỐC', 'GIÁ GIẢM', 'KHUYẾN MÃI'],
    ['QUẠT', 'A1', 'Quạt điều hoà Daikiosan', '5490000', '3490000', 'Tặng quạt mini'],
    ['NỒI', 'A2', 'Nồi cơm Sharp', '1290000', '990000', ''],
  ]));
  // Mỗi sản phẩm một ảnh tem bên trái, khung xem trước mở sản phẩm đầu để sửa
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(2);
  await expect(previewTags(win).locator('.product-name')).toHaveText('Quạt điều hoà Daikiosan');
  await expect(previewTags(win).locator('.final-price')).toHaveText('3.490');
  await expect(win.getByLabel('Mã QR')).toHaveValue('A1');

  await pressPrint(win);
  const dialog = layoutDialog(win);
  await dialog.getByRole('button', { name: 'Kiểu hiện đại' }).click();
  await dialog.getByRole('button', { name: /Máy in bill/ }).click();
  expect(await printSummary(win)).toContain('Giấy cuộn 80 mm');
  expect(await evalInPrintDoc<number>(s, `document.querySelectorAll('.price-tag.modern').length`)).toBe(2);
  // Mã của từng sản phẩm in thành QR
  expect(await evalInPrintDoc<number>(s, `document.querySelectorAll('.price-tag.modern img[alt="QR"]').length`)).toBe(2);
  expect(await evalInPrintDoc<string>(s, `document.body.textContent`)).toContain('Nồi cơm Sharp');
  await closePreview(win);
  await expect(tagPreview(win).getByRole('button', { name: 'Kiểu hiện đại' })).toHaveAttribute('aria-pressed', 'true');

  await win.waitForTimeout(800);
  await s.close();
  s = await openApp(dirs);
  ({ win } = s);
  await chooseMode(win, 'Sticker');
  await expect(tagPreview(win).getByRole('button', { name: 'Kiểu hiện đại' })).toHaveAttribute('aria-pressed', 'true');
  await pressPrint(win);
  await expect(layoutDialog(win).getByRole('button', { name: 'Kiểu hiện đại' })).toHaveAttribute('aria-pressed', 'true');
  await win.keyboard.press('Escape');
  await expect(layoutDialog(win)).toHaveCount(0);
  await s.close();
});

test('Tab Sticker: nhập file bảng giá ERP của tab Event thì mọi sản phẩm thành sticker; nhập lại thì cập nhật giá; ô tìm lọc sticker đã thêm', async () => {
  const dirs = newDirs();
  const s = await openApp(dirs);
  const { win } = s;
  await chooseMode(win, 'Sticker');
  await tagPreview(win).getByRole('button', { name: 'Kiểu có sẵn' }).click();
  // Chưa có sticker thì chưa có ô tìm
  await expect(win.getByLabel('Tìm sticker trong danh sách')).toHaveCount(0);

  const erpRow = (msp: string, name: string, goc: string, giam: string, km = '') =>
    rowWith({ 0: name, 1: '', 4: goc, 5: giam, 7: km, 30: 'Ngày in: 04/11/2026', 31: '40A', 32: msp });
  const input = win.locator('label:has-text("Nhập file") input[type="file"]');
  await input.setInputFiles(writeWorkbook(dirs, 'gia-dsd.xlsx', [
    ['BẢNG GIÁ SẢN PHẨM'],
    erpRow('1751099000213', 'Máy giặt Aqua AW11-BP4657M B', '9490000', '3000000', 'DUY NHẤT CHỈ CÓ 1 SUẤT'),
    erpRow('3001002', 'Nồi chiên không dầu Sunhouse', '2900000', '2390000'),
    erpRow('3001003', 'Ấm siêu tốc Philips', '690000', '690000'),
  ]));
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(3);
  await expect(win.getByText('Bảng giá: tạo 3 sticker')).toBeVisible();
  // Sticker đầu mở lên để sửa: tên, giá, khuyến mãi, mã lấy từ bảng giá
  await expect(win.getByLabel('Tên sản phẩm')).toHaveValue('Máy giặt Aqua AW11-BP4657M B');
  await expect(win.getByLabel('Giá cũ')).toHaveValue('9.490.000');
  await expect(win.getByLabel('Giá mới (nghìn đồng)')).toHaveValue('3.000');
  await expect(win.getByLabel('Khuyến mãi')).toHaveValue('DUY NHẤT CHỈ CÓ 1 SUẤT');
  await expect(win.getByLabel('Mã QR')).toHaveValue('1751099000213');
  await expect(previewTags(win).locator('.final-price')).toHaveText('3.000');

  // In đủ ba tem; sản phẩm không giảm thì không gạch giá cũ
  await pressPrint(win);
  await layoutDialog(win).getByRole('button', { name: /^4 Sticker/ }).click();
  expect(await evalInPrintDoc<number>(s, `document.querySelectorAll('.price-tag').length`)).toBe(3);
  expect(await evalInPrintDoc<string>(s, `document.body.textContent`)).toContain('Ấm siêu tốc Philips');
  await closePreview(win);

  // Ô tìm: không dấu, theo tên hoặc mã; ảnh bên trái chỉ còn sticker khớp, số thứ tự vẫn theo danh sách
  const search = win.getByLabel('Tìm sticker trong danh sách');
  await search.fill('noi chien');
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(1);
  await expect(win.getByTestId('sticker-thumbnail')).toHaveAttribute('aria-label', 'Mở sticker 2: Nồi chiên không dầu Sunhouse');
  await expect(win.getByTestId('sticker-search-count')).toHaveText('1/3');
  await search.press('Enter');
  await expect(win.getByLabel('Tên sản phẩm')).toHaveValue('Nồi chiên không dầu Sunhouse');
  await expect(win.getByTestId('sticker-editing-note')).toContainText('Đang sửa sticker 2/3');
  await search.fill('000213');
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(1);
  await search.fill('tu lanh');
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(0);
  await expect(win.getByText('Không có sticker nào khớp ô tìm')).toBeVisible();
  await search.press('Escape');
  await expect(search).toHaveValue('');
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(3);

  // Nhập file giá mới: mã đã có thì cập nhật giá, giữ số bản in; mã mới thì thêm
  await win.getByRole('button', { name: 'Mở sticker 2: Nồi chiên không dầu Sunhouse' }).click();
  await win.getByTestId('tag-editor').getByRole('button', { name: 'Thêm một bản' }).click();
  await expect(win.getByRole('button', { name: /In đã chọn \(4\)/ })).toBeVisible();
  // Nhập xong thì khung phải sang tab D.Sách; nút nhập ở tab Dữ liệu
  await chooseSubTab(win, /Dữ liệu/);
  await input.setInputFiles(writeWorkbook(dirs, 'gia-moi.xlsx', [
    erpRow('3001002', 'Nồi chiên không dầu Sunhouse', '2900000', '1990000'),
    erpRow('3001004', 'Máy xay sinh tố Sunhouse', '890000', '690000'),
  ]));
  await expect(win.getByText('Bảng giá: tạo 1 sticker, cập nhật giá 1 sticker đã có')).toBeVisible();
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(4);
  await expect(win.getByRole('button', { name: /In đã chọn \(5\)/ })).toBeVisible();
  await win.getByRole('button', { name: 'Mở sticker 2: Nồi chiên không dầu Sunhouse' }).click();
  await expect(win.getByLabel('Giá mới (nghìn đồng)')).toHaveValue('1.990');
  // Nhập lại chỉ đổi giá sticker đang mở: các ô sửa hiện ngay giá mới
  await chooseSubTab(win, /Dữ liệu/);
  await input.setInputFiles(writeWorkbook(dirs, 'gia-moi-2.xlsx', [erpRow('3001002', 'Nồi chiên không dầu Sunhouse', '2900000', '1790000')]));
  await expect(win.getByText('Bảng giá: cập nhật giá 1 sticker đã có')).toBeVisible();
  await expect(win.getByLabel('Giá mới (nghìn đồng)')).toHaveValue('1.790');
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(4);

  // Tab Giá Sốc cũng nhận file bảng giá: mọi sản phẩm thành sticker Giá Sốc, dùng tiêu đề đang soạn, in được
  await chooseMode(win, 'Giá Sốc');
  await chooseSubTab(win, /Dữ liệu/);
  await input.setInputFiles(writeWorkbook(dirs, 'gia-gs.xlsx', [erpRow('9', 'Quạt đứng Senko', '1000000', '790000')]));
  await expect(win.getByText('Bảng giá: tạo 1 sticker', { exact: true })).toBeVisible();
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(5);
  await expect(win.locator('#print-section .name')).toHaveText('Quạt đứng Senko');
  await expect(win.locator('#print-section .extra2')).toContainText('790');
  await s.close();
});

test('Tab Sticker: ô tick dưới mỗi ảnh và Chọn hết; tìm rồi tick sticker lẻ; In đã chọn chỉ in sticker có tick, In tất cả in cả danh sách', async () => {
  const dirs = newDirs();
  const s = await openApp(dirs);
  const { win } = s;
  await chooseMode(win, 'Sticker');
  const erpRow = (msp: string, name: string, goc: string, giam: string) =>
    rowWith({ 0: name, 1: '', 4: goc, 5: giam, 30: 'Ngày in: 04/11/2026', 31: '40A', 32: msp });
  await win.locator('label:has-text("Nhập file") input[type="file"]').setInputFiles(writeWorkbook(dirs, 'gia-chon.xlsx', [
    ['BẢNG GIÁ SẢN PHẨM'],
    erpRow('1751099000213', 'Máy giặt Aqua AW11', '9490000', '3000000'),
    erpRow('3001002', 'Nồi chiên Sunhouse', '2900000', '2390000'),
    erpRow('3001003', 'Ấm siêu tốc Philips', '890000', '690000'),
  ]));
  const thumbs = win.getByTestId('sticker-thumbnail');
  await expect(thumbs).toHaveCount(3);
  const printAll = win.getByRole('button', { name: /^In tất cả/ });
  const printChosen = win.getByRole('button', { name: /^In đã chọn/ });
  await expect(printAll).toHaveText(/In tất cả \(3\)/);
  await expect(printChosen).toHaveText(/In đã chọn \(3\)/);
  const chosenCount = win.getByTestId('sticker-strip-chosen');
  await expect(chosenCount).toHaveText('3/3');

  // Bỏ tick một sticker: ảnh mờ đi, In đã chọn bớt một, In tất cả giữ nguyên
  await win.getByLabel('Chọn in sticker 2: Nồi chiên Sunhouse').uncheck();
  await expect(printChosen).toHaveText(/\(2\)/);
  await expect(printAll).toHaveText(/\(3\)/);
  await expect(chosenCount).toHaveText('2/3');
  await expect(thumbs.nth(1)).toHaveClass(/opacity-50/);

  // Chọn hết: chưa chọn hết thì bấm là chọn hết, bấm lần nữa là bỏ chọn hết
  const all = win.getByRole('checkbox', { name: 'Chọn hết' });
  await all.click();
  await expect(printChosen).toHaveText(/\(3\)/);
  await all.click();
  await expect(printChosen).toHaveText(/\(0\)/);
  await expect(printChosen).toBeDisabled();

  // Tìm sticker rồi tick sticker cần in
  const search = win.getByLabel('Tìm sticker trong danh sách');
  await search.fill('am sieu toc');
  await expect(thumbs).toHaveCount(1);
  await win.getByLabel('Chọn in sticker 3: Ấm siêu tốc Philips').check();
  await search.press('Escape');
  await expect(thumbs).toHaveCount(3);
  await expect(printChosen).toHaveText(/\(1\)/);

  // In đã chọn: chỉ sticker có tick
  await tagPreview(win).getByLabel('Người in').fill('21707');
  await printChosen.click();
  await layoutDialog(win).getByRole('button', { name: /^4 Sticker/ }).click();
  expect(await evalInPrintDoc<number>(s, `document.querySelectorAll('.price-tag').length`)).toBe(1);
  const chosenText = await evalInPrintDoc<string>(s, `document.body.textContent`);
  expect(chosenText).toContain('Ấm siêu tốc Philips');
  expect(chosenText).not.toContain('Máy giặt Aqua');
  await closePreview(win);

  // In tất cả: đủ ba tem, ô tick giữ nguyên
  await printAll.click();
  await layoutDialog(win).getByRole('button', { name: /^4 Sticker/ }).click();
  expect(await evalInPrintDoc<number>(s, `document.querySelectorAll('.price-tag').length`)).toBe(3);
  await closePreview(win);
  await expect(printChosen).toHaveText(/\(1\)/);

  // Đang lọc bằng ô tìm thì Chọn hết chỉ chọn các sticker khớp
  await search.fill('sunhouse');
  await expect(thumbs).toHaveCount(1);
  await all.click();
  await search.press('Escape');
  await expect(printChosen).toHaveText(/\(2\)/);
  await expect(chosenCount).toHaveText('2/3');
  await expect(win.getByLabel('Chọn in sticker 1: Máy giặt Aqua AW11')).not.toBeChecked();
  await s.close();
});

test('Tab Sticker: bấm Thêm thì các ô để trống cho sticker sau; ô trống thì không thêm; khuyến mãi của sticker sau không lẫn sang sticker trước', async () => {
  const s = await openApp();
  const { win } = s;
  await chooseMode(win, 'Sticker');
  await tagPreview(win).getByRole('button', { name: 'Kiểu có sẵn' }).click();
  const add = tagPreview(win).getByRole('button', { name: 'Thêm', exact: true });
  const fields = ['Tên sản phẩm', 'Mã QR', 'Giá cũ', 'Giá mới (nghìn đồng)', 'Khuyến mãi'];
  const thumbnails = win.getByTestId('sticker-thumbnail');
  const thumbTag = (i: number) => thumbnails.nth(i).getByTestId('tag-render').locator('.price-tag');

  await win.getByLabel('Mã QR').fill('A1');
  await add.click();
  await expect(thumbnails).toHaveCount(1);
  for (const label of fields) await expect(win.getByLabel(label), label).toHaveValue('');
  await expect(win.getByLabel('Tên sản phẩm')).toBeFocused();
  // Tem đang soạn không trống trơn: còn khung xương mờ của tên, giá, khuyến mãi và QR
  const editing = tagPreview(win).getByTestId('tag-render').locator('.price-tag');
  for (const part of ['.product-name', '.final-price', '.original-price', 'img.qr-code']) {
    await expect(editing.locator(`${part}.tag-ghost`), part).toHaveCount(1);
  }
  await expect(editing.locator('.final-price')).toHaveText('3.490');
  // Gõ tên thì tên hết mờ, các phần khác vẫn mờ
  await win.getByLabel('Tên sản phẩm').fill('Bếp từ');
  await expect(editing.locator('.product-name')).toHaveText('Bếp từ');
  await expect(editing.locator('.product-name.tag-ghost')).toHaveCount(0);
  await expect(editing.locator('.final-price.tag-ghost')).toHaveCount(1);
  await win.getByLabel('Tên sản phẩm').fill('');
  // Sticker vừa thêm giữ đủ nội dung
  await expect(thumbTag(0).locator('.product-name')).toHaveText('Quạt điều hoà Daikiosan DMI03');
  await expect(thumbTag(0)).toContainText('Khuyến mãi áp dụng đến hết ngày 3/5/2026');
  await expect(thumbTag(0).locator('img.qr-code')).toHaveCount(1);

  // Các ô đều trống thì không thêm
  await add.click();
  await expect(win.getByText('Nhập tên sản phẩm hoặc giá trước khi thêm')).toBeVisible();
  await expect(thumbnails).toHaveCount(1);

  // Sticker thứ hai không có khuyến mãi, không có mã
  await win.getByLabel('Tên sản phẩm').fill('Nồi cơm Sharp');
  await win.getByLabel('Giá mới (nghìn đồng)').fill('990');
  await add.click();
  await expect(thumbnails).toHaveCount(2);
  await expect(thumbTag(1).locator('.product-name')).toHaveText('Nồi cơm Sharp');
  await expect(thumbTag(1).locator('img.qr-code')).toHaveCount(0);

  // Gõ khuyến mãi cho sticker đang soạn: hai sticker đã thêm không đổi
  await win.getByLabel('Khuyến mãi').fill('Tặng quạt mini');
  await expect(tagPreview(win).getByTestId('tag-render').locator('.price-tag')).toContainText('Tặng quạt mini');
  await expect(thumbTag(1)).not.toContainText('Tặng quạt mini');
  await expect(thumbTag(0)).not.toContainText('Tặng quạt mini');

  // Bản in là hai sticker đã thêm, sticker đang soạn chưa bấm Thêm thì không in
  await pressPrint(win);
  await layoutDialog(win).getByRole('button', { name: /^4 Sticker \/ Trang/ }).click();
  await printSummary(win);
  const printed = await evalInPrintDoc<string[]>(s, `[...document.querySelectorAll('.price-tag')].map((tag) => tag.textContent)`);
  expect(printed).toHaveLength(2);
  expect(printed[1]).toContain('Nồi cơm Sharp');
  expect(printed.join(' ')).not.toContain('Tặng quạt mini');
  await closePreview(win);
  await s.close();
});

test('Tab Sticker: xem trước đúng phông và cỡ chữ bản in; người in nhập riêng ở tab Sticker, in ra tem, nhớ sau khi mở lại', async () => {
  const dirs = newDirs();
  let s = await openApp(dirs);
  let { win } = s;
  await chooseMode(win, 'Sticker');
  await tagPreview(win).getByRole('button', { name: 'Kiểu có sẵn' }).click();
  const render = () => tagPreview(win).getByTestId('tag-render');

  // Không lấy chất liệu của app: chữ dùng phông nét đậm như tài liệu in, tên dài vẫn một dòng, tem không tràn
  const fit = (selector: string) => render().evaluate((host, sel) => {
    const root = host.shadowRoot!;
    const tag = root.querySelector('.price-tag')!.getBoundingClientRect();
    const name = root.querySelector(sel)!;
    const inner = root.querySelector('.inner-border, .modern-outer-border')!.getBoundingClientRect();
    return {
      family: getComputedStyle(name).fontFamily,
      // Số dòng chữ thật sự hiện ra: đếm các hàng khác nhau của chữ (không phụ thuộc tỉ lệ thu nhỏ của khung xem trước)
      lines: (() => {
        const range = document.createRange();
        range.selectNodeContents(name);
        return new Set(Array.from(range.getClientRects()).filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
      })(),
      inside: inner.bottom <= tag.bottom + 0.5 && inner.right <= tag.right + 0.5,
    };
  }, selector);
  // Phông nét đậm của tem chỉ nạp khi kiểu tem cần tới lần đầu; đo lúc chưa nạp xong thì chữ còn ở phông dự phòng, rộng hơn
  // nên xuống hai dòng (máy CI chậm hay gặp). Chờ đến khi chữ một dòng, quá hạn mới là lỗi thật.
  const oneLine = (selector: string) => expect.poll(async () => (await fit(selector)).lines, { message: `${selector} một dòng` }).toBe(1);
  await oneLine('.product-name');
  const plain = await fit('.product-name');
  expect(plain.family).toContain('Tem Oswald');
  expect(plain.inside).toBe(true);
  await tagPreview(win).getByRole('button', { name: 'Kiểu hiện đại' }).click();
  await expect(render().locator('.price-tag.modern')).toHaveCount(1);
  await oneLine('.price-tag.modern h1');
  const modern = await fit('.price-tag.modern h1');
  expect(modern.family).toContain('Tem Roboto Condensed');
  expect(modern.inside).toBe(true);
  await tagPreview(win).getByRole('button', { name: 'Kiểu có sẵn' }).click();

  // Cột giữa không cuộn: tem thu nhỏ cho vừa, các ô sửa nằm gọn bên dưới
  const scroll = await tagPreview(win).evaluate((card) => card.parentElement!.scrollHeight - card.parentElement!.clientHeight);
  expect(scroll).toBeLessThanOrEqual(0);

  // Người in: mặc định trống, tem vẫn có ngày giờ in
  const employee = tagPreview(win).getByLabel('Người in');
  await expect(employee).toHaveValue('');
  await expect(render().locator('.print-time')).toHaveText(/^\d{2}:\d{2} \d{2}[-/]\d{2}$/);
  // Chưa nhập Người in thì không in được: báo lỗi, con trỏ về ô Người in; toàn dấu cách cũng tính là chưa nhập
  for (const blank of ['', '   ']) {
    await employee.fill(blank);
    await printButton(win).click();
    await expect(win.getByText('Nhập Người in (mã hoặc tên) trước khi in.').first()).toBeVisible();
    await expect(layoutDialog(win)).toHaveCount(0);
    await expect(employee).toBeFocused();
    await expect(employee).toHaveAttribute('aria-invalid', 'true');
  }
  await employee.fill('21707');
  await expect(employee).toHaveAttribute('aria-invalid', 'false');
  await expect(render().locator('.price-tag')).toContainText('21707');
  await pressPrint(win);
  await layoutDialog(win).getByRole('button', { name: /^1 Sticker \/ Trang/ }).click();
  await printSummary(win);
  expect(await evalInPrintDoc<string>(s, `document.body.textContent`)).toContain('21707');
  await closePreview(win);

  // Tab Event không dùng tên này
  await chooseMode(win, 'Event');
  await expect(win.getByText('21707', { exact: true })).toHaveCount(0);

  await win.waitForTimeout(800);
  await s.close();
  s = await openApp(dirs);
  ({ win } = s);
  await chooseMode(win, 'Sticker');
  await expect(tagPreview(win).getByLabel('Người in')).toHaveValue('21707');
  await s.close();
});

test('Mỗi lần in tự lưu danh sách vào Lịch sử, tên theo sản phẩm; in lại danh sách trùng thì không lưu thêm; tìm không dấu, mở lại được', async () => {
  const s = await openApp();
  const { win } = s;
  const printTag = async () => {
    await pressPrint(win);
    await layoutDialog(win).getByRole('button', { name: /^4 Sticker \/ Trang/ }).click();
    await printSummary(win);
    await closePreview(win);
  };
  await chooseMode(win, 'Sticker');
  await win.getByLabel('Tên sản phẩm').fill('Máy lọc nước Karofi');
  await printTag();
  // Danh sách khác: thêm một mục
  await win.getByLabel('Tên sản phẩm').fill('Nồi cơm Sharp');
  await printTag();
  // In lại đúng danh sách đó, ở tab Sticker hay Giá Sốc: không lưu thêm
  await printTag();
  await chooseMode(win, 'Giá Sốc');
  await pressPrint(win);
  await chooseStickersPerPage(win, 1);
  await printSummary(win);
  await closePreview(win);

  // Hai tab dùng chung Lịch sử; tên tự đặt theo sản phẩm, mới in gần nhất ở trên
  await chooseSubTab(win, /Lịch sử/);
  const rows = win.locator('div.group').filter({ has: win.getByRole('button', { name: 'Khôi phục' }) });
  await expect(rows).toHaveCount(2);
  await expect(rows.locator('p.font-bold')).toHaveText(['Nồi cơm Sharp', 'Máy lọc nước Karofi']);
  await expect(rows.nth(1)).toContainText('Sticker');

  // Tìm không cần dấu, không phân biệt chữ hoa
  const search = win.getByLabel('Tìm theo tên danh sách');
  await search.fill('MAY LOC');
  await expect(rows.locator('p.font-bold')).toHaveText(['Máy lọc nước Karofi']);
  await search.fill('tủ lạnh');
  await expect(win.getByText(/Không có danh sách nào tên giống/)).toBeVisible();
  await search.fill('may loc');

  // Mở lại danh sách đã in: sticker đã in vào lại danh sách
  await rows.first().getByRole('button', { name: 'Khôi phục' }).click();
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(1);
  await expect(win.getByTestId('sticker-thumbnail')).toHaveAttribute('aria-label', /Máy lọc nước Karofi/);
  await s.close();
});

test('Tab Sticker: thứ tự các kiểu, bấm thẳng vào tem để sửa, chọn ở khung xem trước hoặc hộp in, tem vừa khung ở mọi bố cục, nhớ sau khi mở lại', async () => {
  const dirs = newDirs();
  let s = await openApp(dirs);
  let { win } = s;
  await chooseMode(win, 'Sticker');
  const render = () => tagPreview(win).getByTestId('tag-render');
  const styles = await tagPreview(win).getByRole('group', { name: 'Kiểu sticker' }).getByRole('button').allInnerTexts();
  expect(styles).toEqual(['Kiểu hiện đại', 'Giá sốc cuối tuần', 'Kiểu giảm sốc', 'Kiểu có sẵn']);
  // Các kiểu nằm gọn trên một hàng
  const tops = await tagPreview(win).getByRole('group', { name: 'Kiểu sticker' }).getByRole('button')
    .evaluateAll((buttons) => buttons.map((b) => Math.round(b.getBoundingClientRect().top)));
  expect(new Set(tops).size).toBe(1);

  // Giá sốc cuối tuần: bấm thẳng vào tiêu đề, giá mới, khuyến mãi trên tem để sửa; Enter lưu, Esc bỏ
  await tagPreview(win).getByRole('button', { name: 'Giá sốc cuối tuần' }).click();
  const weekend = render().locator('.price-tag.style-weekend');
  await expect(weekend).toHaveCount(1);
  const inline = tagPreview(win).getByTestId('tag-inline-editor');
  await weekend.locator('.ctw-title').click();
  await expect(inline).toHaveValue('GIÁ SỐC CUỐI TUẦN');
  await inline.fill('Sale cuối năm');
  await inline.press('Enter');
  await expect(inline).toHaveCount(0);
  await expect(win.getByLabel('Tiêu đề')).toHaveValue('Sale cuối năm');
  await expect(weekend.locator('.ctw-t2')).toHaveText('CUỐI NĂM');
  await weekend.locator('.ctw-new').click();
  await inline.fill('2.990');
  await inline.press('Enter');
  await expect(win.getByLabel('Giá mới (nghìn đồng)')).toHaveValue('2.990');
  await expect(weekend.locator('.ctw-new')).toHaveText('2.990.000');
  await weekend.locator('.ctw-promo').click();
  await inline.fill('Không lưu');
  await inline.press('Escape');
  await expect(inline).toHaveCount(0);
  await expect(weekend.locator('.ctw-promo')).not.toContainText('Không lưu');
  await win.getByLabel('Giá mới (nghìn đồng)').fill('3.490');

  // Kiểu giảm sốc: nền là ảnh khung bát giác (tải được), giá có chữ đ, bấm vào tên trên tem để sửa
  await tagPreview(win).getByRole('button', { name: 'Kiểu giảm sốc' }).click();
  const octagon = render().locator('.price-tag.style-octagon');
  await expect(octagon).toHaveCount(1);
  await expect.poll(() => octagon.locator('.cto-frame').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBe(2001);
  await expect(octagon.locator('.cto-old')).toHaveText('5.490.000đ');
  await expect(octagon.locator('.cto-new')).toHaveText('3.490.000đ');
  await octagon.locator('.cto-name').click();
  await inline.fill('Quạt đứng');
  await inline.press('Enter');
  await expect(win.getByLabel('Tên sản phẩm')).toHaveValue('Quạt đứng');
  await expect(octagon.locator('.cto-name')).toHaveText('Quạt đứng');
  // Bấm vào ô trên tem có nút thu nhỏ, phóng to chữ như tab Giá Sốc; bấm nút không đóng ô sửa
  const promoPx = () => octagon.locator('.cto-promo p').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const promoBefore = await promoPx();
  await octagon.locator('.cto-promo').click();
  await win.getByRole('button', { name: 'Phóng to chữ' }).click();
  await win.getByRole('button', { name: 'Phóng to chữ' }).click();
  await expect(win.getByTestId('tag-font-size-value')).toHaveText('120%');
  await expect(inline).toBeVisible();
  await expect.poll(promoPx).toBeGreaterThan(promoBefore * 1.15);
  await win.getByTestId('tag-font-size').getByRole('button', { name: 'Mặc định' }).click();
  await expect.poll(promoPx).toBe(promoBefore);
  await inline.press('Escape');
  // Gõ giá kèm đơn vị: tem in đúng đơn vị, số tự thêm dấu chấm
  await win.getByLabel('Giá mới (nghìn đồng)').fill('990000đ');
  await win.getByLabel('Giá mới (nghìn đồng)').blur();
  await expect(win.getByLabel('Giá mới (nghìn đồng)')).toHaveValue('990.000đ');
  await expect(octagon.locator('.cto-new')).toHaveText('990.000đ');
  await octagon.locator('.cto-old').click();
  await inline.fill('5,49 Triệu');
  await inline.press('Enter');
  await expect(win.getByLabel('Giá cũ')).toHaveValue('5,49 Triệu');
  await expect(octagon.locator('.cto-old')).toHaveText('5,49 Triệu');
  expect(await octagon.locator('.cto-new span').evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Oswald');
  await win.getByLabel('Giá cũ').fill('5.490.000');
  await win.getByLabel('Giá mới (nghìn đồng)').fill('3.490');

  // Mọi kiểu đều bấm thẳng vào tem để sửa tên, có nút cỡ chữ; khuyến mãi có dấu không bị cắt mất phía trên
  await win.getByLabel('Khuyến mãi').fill('Duy nhất chỉ có 2 suất');
  for (const name of ['Kiểu có sẵn', 'Kiểu hiện đại']) {
    await tagPreview(win).getByRole('button', { name }).click();
    await expect(render().locator('.price-tag')).toHaveCount(1);
    await render().locator('.price-tag [data-edit="name"]').click();
    await inline.fill(`Quạt ${name}`);
    await inline.press('Enter');
    await expect(win.getByLabel('Tên sản phẩm'), name).toHaveValue(`Quạt ${name}`);
    const promo = render().locator('.price-tag [data-edit="promotion"]');
    const promoSize = () => promo.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().height;
    });
    const before = await promoSize();
    await promo.click();
    await win.getByRole('button', { name: 'Phóng to chữ' }).click();
    await expect(win.getByTestId('tag-font-size-value'), name).toHaveText('110%');
    await expect.poll(promoSize, name).toBeGreaterThan(before);
    await win.getByTestId('tag-font-size').getByRole('button', { name: 'Mặc định' }).click();
    await inline.press('Escape');
  }
  await tagPreview(win).getByRole('button', { name: 'Kiểu có sẵn' }).click();
  const promoFits = await render().evaluate((host) => {
    const el = host.shadowRoot!.querySelector<HTMLElement>('.promotion-info')!;
    const box = el.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(el);
    const text = range.getBoundingClientRect();
    // Chữ (kể cả dấu) nằm trong ô, không bị ô cắt
    return { inside: text.top >= box.top - 0.5, overflowY: el.scrollHeight <= el.clientHeight + 2 };
  });
  expect(promoFits).toEqual({ inside: true, overflowY: true });

  // Chọn kiểu Giá sốc cuối tuần ngay trong hộp in; mọi bố cục tem đều nằm gọn trong trang
  for (const [layout, label] of [[16, /^16 Sticker \/ Trang/], [80, /Máy in bill/]] as const) {
    await pressPrint(win);
    await layoutDialog(win).getByRole('button', { name: 'Giá sốc cuối tuần' }).click();
    await layoutDialog(win).getByRole('button', { name: label }).click();
    await printSummary(win);
    const fit = await evalInPrintDoc<{ count: number; inside: boolean; old: string; price: string }>(s, `(() => {
      const tag = document.querySelector('.price-tag.style-weekend');
      const box = tag.getBoundingClientRect();
      const inner = tag.querySelector('.ctw').getBoundingClientRect();
      return {
        count: document.querySelectorAll('.price-tag.style-weekend').length,
        inside: inner.left >= box.left - 0.5 && inner.right <= box.right + 0.5 && inner.top >= box.top - 0.5 && inner.bottom <= box.bottom + 0.5,
        old: tag.querySelector('.ctw-old').textContent.trim(),
        price: tag.querySelector('.ctw-new').textContent.trim(),
      };
    })()`);
    expect(fit, `bố cục ${layout}`).toEqual({ count: 1, inside: true, old: '5.490.000', price: '3.490.000' });
    await closePreview(win);
  }
  await expect(tagPreview(win).getByRole('button', { name: 'Giá sốc cuối tuần' })).toHaveAttribute('aria-pressed', 'true');

  await win.waitForTimeout(800);
  await s.close();
  s = await openApp(dirs);
  ({ win } = s);
  await chooseMode(win, 'Sticker');
  await expect(tagPreview(win).getByRole('button', { name: 'Giá sốc cuối tuần' })).toHaveAttribute('aria-pressed', 'true');
  await expect(render().locator('.price-tag.style-weekend')).toHaveCount(1);
  await s.close();
});

test('Tab Sticker: trang in có đường cắt nét đứt nằm giữa khe giữa các tem và quanh khối tem', async () => {
  const s = await openApp();
  const { win } = s;
  await chooseMode(win, 'Sticker');
  const qty = win.getByTestId('tag-editor').getByRole('group', { name: 'Số bản in' }).locator('input');
  await qty.fill('2');
  await qty.press('Enter');
  await pressPrint(win);
  await layoutDialog(win).getByRole('button', { name: /^8 Sticker \/ Trang/ }).click();
  await printSummary(win);
  const cut = await evalInPrintDoc<{ vertical: number; horizontal: number; middleBetween: boolean; aroundTags: boolean; dashed: string }>(s, `(() => {
    const tags = [...document.querySelectorAll('.price-tag')].map((t) => t.getBoundingClientRect());
    const v = [...document.querySelectorAll('.cut-v')].map((l) => l.getBoundingClientRect());
    const h = [...document.querySelectorAll('.cut-h')].map((l) => l.getBoundingClientRect());
    return {
      vertical: v.length,
      horizontal: h.length,
      middleBetween: v[1].left > tags[0].right && v[1].left < tags[1].left,
      aroundTags: v[0].left < tags[0].left && v[2].left > tags[1].right && h[0].top < tags[0].top && h[1].top > tags[0].bottom,
      dashed: getComputedStyle(document.querySelector('.cut-v')).borderLeftStyle,
    };
  })()`);
  expect(cut).toEqual({ vertical: 3, horizontal: 2, middleBetween: true, aroundTags: true, dashed: 'dashed' });
  await closePreview(win);
  await s.close();
});

test('Tab Sticker: tem in bung sát đường cắt ở mọi bố cục, không chừa lề trắng, không đè lên đường cắt', async () => {
  const s = await openApp();
  const { win } = s;
  await chooseMode(win, 'Sticker');
  for (const style of ['Kiểu hiện đại', 'Giá sốc cuối tuần', 'Kiểu có sẵn', 'Kiểu giảm sốc']) {
    await tagPreview(win).getByRole('button', { name: style }).click();
    for (const layout of [1, 2, 4, 8, 16, 24]) {
      await pressPrint(win);
      await layoutDialog(win).getByRole('button', { name: new RegExp(`^${layout} Sticker / Trang`) }).click();
      await printSummary(win);
      const gaps = await evalInPrintDoc<{ x: number[]; y: number[]; edge: number[] }>(s, `(() => {
        const mm = 96 / 25.4;
        const tag = document.querySelector('.price-tag');
        const box = (tag.querySelector('.modern-outer-border, .ct-tag, .inner-border')).getBoundingClientRect();
        const v = [...document.querySelectorAll('.cut-v')].map((l) => l.getBoundingClientRect().left);
        const h = [...document.querySelectorAll('.cut-h')].map((l) => l.getBoundingClientRect().top);
        const page = document.querySelector('.print-page').getBoundingClientRect();
        return { x: [(box.left - v[0]) / mm, (v[1] - box.right) / mm], y: [(box.top - h[0]) / mm, (h[1] - box.bottom) / mm], edge: [(v[0] - page.left) / mm, (h[0] - page.top) / mm] };
      })()`);
      // Lề giấy nhỏ nhất mà máy in laser còn in được (không in được khoảng 4,3 mm sát mép)
      expect(gaps.edge.every((edge) => edge >= 4.4 && edge <= 4.6), `${style}, ${layout} tem: ${JSON.stringify(gaps)}`).toBe(true);
      // Khung bát giác vuông nên chỉ sát trên dưới
      const sides = style === 'Kiểu giảm sốc' ? gaps.y : [...gaps.x, ...gaps.y];
      expect(sides.every((gap) => gap >= 0.3 && gap <= 1.4), `${style}, ${layout} tem: ${JSON.stringify(gaps)}`).toBe(true);
      await closePreview(win);
    }
  }
  await s.close();
});

test('Máy in bill 80mm: cả bốn kiểu tem nằm gọn giữa khổ giấy, không lệch, không cao quá khổ tem', async () => {
  const s = await openApp();
  const { win } = s;
  await chooseMode(win, 'Sticker');
  for (const style of ['Kiểu có sẵn', 'Kiểu hiện đại', 'Giá sốc cuối tuần', 'Kiểu giảm sốc']) {
    await tagPreview(win).getByRole('button', { name: style }).click();
    // Khung xem trước: nội dung tem nằm trong tem
    const previewFit = await tagPreview(win).getByTestId('tag-render').evaluate((host) => {
      const root = host.shadowRoot!;
      const tag = root.querySelector('.price-tag')!.getBoundingClientRect();
      const inner = (root.querySelector('.modern-wrapper, .ct-wrapper, .inner-border') ?? root.querySelector('.price-tag')!).getBoundingClientRect();
      return inner.left >= tag.left - 1 && inner.right <= tag.right + 1;
    });
    await pressPrint(win);
    await layoutDialog(win).getByRole('button', { name: /Máy in bill/ }).click();
    const summary = await printSummary(win);
    const rollMm = Number(/Giấy cuộn 80 mm × (\d+) mm/.exec(summary)?.[1]);
    const fit = await evalInPrintDoc<{ inside: boolean; centered: boolean }>(s, `(() => {
      const tag = document.querySelector('.price-tag');
      const box = tag.getBoundingClientRect();
      const inner = (tag.querySelector('.modern-wrapper, .ct-wrapper, .inner-border') || tag).getBoundingClientRect();
      return {
        inside: inner.left >= box.left - 1 && inner.right <= box.right + 1 && inner.top >= box.top - 1 && inner.bottom <= box.bottom + 1,
        centered: Math.abs((inner.left + inner.right) / 2 - (box.left + box.right) / 2) < 3,
      };
    })()`);
    expect({ style, previewFit, ...fit, rollOk: rollMm > 0 && rollMm <= 80 }).toEqual({ style, previewFit: true, inside: true, centered: true, rollOk: true });
    await closePreview(win);
  }
  await s.close();
});

test('Tab Sticker: khung xem trước to, mã QR trên tem đủ to và sắc nét để quét, tem không bị khung cắt', async () => {
  const s = await openApp();
  const { win } = s;
  // Vùng nhìn cố định để số đo không tuỳ màn hình của máy chạy test. Không đổi cỡ cửa sổ: máy CI Mac không cho cửa sổ cao
  // hơn màn hình (chỉ còn 648px), máy CI Windows màn 1024 x 768.
  await win.setViewportSize({ width: 1440, height: 860 });
  await expect.poll(() => win.evaluate(() => [innerWidth, innerHeight])).toEqual([1440, 860]);
  await chooseMode(win, 'Sticker');
  await win.getByLabel('Tên sản phẩm').fill('Máy giặt Aqua AW11-BP4657M B');
  await win.getByLabel('Mã QR').fill('1751099000213');
  await win.getByLabel('Giá cũ').fill('9.490.000');
  await win.getByLabel('Giá mới (nghìn đồng)').fill('3.000');
  await win.getByLabel('Khuyến mãi').fill('DUY NHẤT CHỈ CÓ 1 SUẤT');
  // Có sticker trong danh sách thì dải ảnh bên trái chiếm thêm chỗ: vẫn phải to
  await tagPreview(win).getByRole('button', { name: 'Thêm', exact: true }).click();
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(1);
  await win.getByTestId('sticker-thumbnail').click();
  await expect(win.getByLabel('Mã QR')).toHaveValue('1751099000213');

  const measure = () => tagPreview(win).getByTestId('tag-render').evaluate((host) => {
    const root = host.shadowRoot!;
    const box = host.getBoundingClientRect();
    const tag = root.querySelector('.price-tag')!.getBoundingClientRect();
    const qr = root.querySelector('img[alt^="QR"]') as HTMLImageElement;
    return {
      tagWidth: Math.round(tag.width),
      qr: Math.round(qr.getBoundingClientRect().width),
      inside: tag.top >= box.top - 1 && tag.bottom <= box.bottom + 1 && tag.left >= box.left - 1 && tag.right <= box.right + 1,
      svg: qr.src.startsWith('data:image/svg+xml'),
    };
  });
  // Cửa sổ 1440 x 860 có dải ảnh: tem rộng chừng 640px (trước 2026-11-26 khung tối đa 560px, tem chừng 350px), QR kiểu hiện
  // đại chừng 58px (trước chừng 25px, không quét được trên màn hình). Ngưỡng chừa chỗ cho phông chữ khác nhau giữa các máy.
  const minQr: Record<string, number> = { 'Kiểu có sẵn': 70, 'Kiểu hiện đại': 48 };
  for (const [style, qr] of Object.entries(minQr)) {
    await tagPreview(win).getByRole('button', { name: style }).click();
    await expect.poll(measure).toMatchObject({ inside: true, svg: true });
    const size = await measure();
    expect({ style, wide: size.tagWidth >= 560, qrBig: size.qr >= qr }, JSON.stringify(size)).toEqual({ style, wide: true, qrBig: true });
  }

  // Ô sửa xếp 2 hàng khi khung rộng: tên và mã QR cùng hàng, giá cũ, giá mới, khuyến mãi, số bản in cùng hàng
  const rowOf = (label: string) => win.getByTestId('tag-editor').getByLabel(label).evaluate((el) => Math.round(el.getBoundingClientRect().top));
  const nameRow = await rowOf('Tên sản phẩm');
  expect(await rowOf('Mã QR')).toBe(nameRow);
  const priceRow = await rowOf('Giá cũ');
  expect(priceRow).toBeGreaterThan(nameRow);
  expect([await rowOf('Giá mới (nghìn đồng)'), await rowOf('Khuyến mãi')]).toEqual([priceRow, priceRow]);
  await s.close();
});

test('Tab Giờ Vàng nhập file bảng giá ERP: mọi sản phẩm thành sticker Giờ Vàng, giữ thời gian và số suất đang soạn, in được', async () => {
  const dirs = newDirs();
  const s = await openApp(dirs);
  const { win } = s;
  await chooseMode(win, 'Giờ Vàng');
  const header = await win.locator('#print-section .header-text').innerText();
  const erpRow = (msp: string, name: string, goc: string, giam: string) =>
    rowWith({ 0: name, 1: '', 4: goc, 5: giam, 30: 'Ngày in: 04/11/2026', 31: '40A', 32: msp });
  await win.locator('label:has-text("Nhập file") input[type="file"]').setInputFiles(writeWorkbook(dirs, 'gia-gv.xlsx', [
    erpRow('5001', 'Nồi cơm điện Toshiba', '2490000', '1690000'),
    erpRow('5002', 'Bàn ủi Philips', '890000', '590000'),
  ]));
  await expect(win.getByText('Bảng giá: tạo 2 sticker')).toBeVisible();
  await expect(win.getByTestId('sticker-thumbnail')).toHaveCount(2);
  await expect(win.locator('#print-section .name')).toHaveText('Nồi cơm điện Toshiba');
  await expect(win.locator('#print-section .header-text')).toHaveText(header);
  await win.getByRole('button', { name: /Bấm để in|In đã chọn/ }).first().click();
  await chooseStickersPerPage(win, 1);
  expect(await printSummary(win)).toMatch(/Số trang \| 2/);
  await s.close();
});

test('Tab Sticker: bật tắt đường gạch ngang giá gốc ở cả bốn kiểu, bản in theo đúng xem trước, nhớ sau khi mở lại', async () => {
  const dirs = newDirs();
  let s = await openApp(dirs);
  // Có đường gạch khi phần tử giá gốc có nét gạch chữ hoặc lớp ::after đang hiện
  const STRUCK = `(root) => [['.original-price', true], ['.ctw-old-row', true], ['.cto-old span', true], ['.line-through', false]].flatMap(([sel, after]) =>
    [...root.querySelectorAll(sel)].map((el) => after ? getComputedStyle(el, '::after').display !== 'none' && getComputedStyle(el, '::after').content !== 'none' : getComputedStyle(el).textDecorationLine === 'line-through'))`;
  const previewStruck = () => tagPreview(s.win).getByTestId('tag-render').evaluate((host, code) => (0, eval)(code)(host.shadowRoot), STRUCK);
  const toggle = () => tagPreview(s.win).getByRole('switch', { name: 'Gạch ngang giá gốc' });
  const printed = async () => {
    await pressPrint(s.win);
    await layoutDialog(s.win).getByRole('button', { name: /^4 Sticker \/ Trang/ }).click();
    await printSummary(s.win);
    const result = await evalInPrintDoc<boolean[]>(s, `(${STRUCK})(document)`);
    await closePreview(s.win);
    return result;
  };
  await chooseMode(s.win, 'Sticker');
  await expect(toggle()).toBeChecked();
  for (const style of ['Kiểu hiện đại', 'Giá sốc cuối tuần', 'Kiểu giảm sốc', 'Kiểu có sẵn']) {
    await tagPreview(s.win).getByRole('button', { name: style }).click();
    if (!(await toggle().isChecked())) await toggle().click();
    await expect.poll(previewStruck, style).toEqual([true]);
    expect(await printed(), style).toEqual([true]);
    await toggle().click();
    await expect.poll(previewStruck, style).toEqual([false]);
    expect(await printed(), style).toEqual([false]);
    if (process.env.STRIKE_SHOTS) await s.win.screenshot({ path: `${process.env.STRIKE_SHOTS}/tat-${style}.png` });
  }
  await s.win.waitForTimeout(300);
  await s.close();
  s = await openApp(dirs);
  await chooseMode(s.win, 'Sticker');
  await expect(toggle()).not.toBeChecked();
  await expect.poll(previewStruck).toEqual([false]);
  await s.close();
});
