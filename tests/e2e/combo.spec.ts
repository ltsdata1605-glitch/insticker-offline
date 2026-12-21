import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { XLSX, chooseMode, closePreview, downloadedFiles, evalInPrintDoc, newDirs, openApp, printSummary, rowWith, waitForDownloads, writeWorkbook } from './helpers';

test('Tab Combo: nhập file combo, chọn mẫu, ẩn hiện QR, khuyến mãi, thời gian; in mỗi combo một trang A4 đứng; xuất file', async () => {
  const dirs = newDirs();
  const s = await openApp(dirs);
  const { win } = s;
  await chooseMode(win, 'Combo');
  const preview = win.frameLocator('[data-testid="combo-preview"]');

  // Nhập file: cột STT COMBO chia hai combo
  await win.getByTestId('combo-file').setInputFiles(writeWorkbook(dirs, 'combo.xlsx', [
    ['STT COMBO', 'CODE', 'TÊN SẢN PHẨM', 'GIÁ GỐC', 'GIÁ GIẢM', 'KHUYẾN MÃI', 'THỜI GIAN ÁP DỤNG'],
    [1, '0131491', 'Tivi Samsung 43"', 8990000, 7490000, 'Tặng gói bảo hành 2 năm', '19/12/2026 – 31/12/2026'],
    [1, '0225087', 'Loa thanh Sony', 2490000, 1990000, '', ''],
    [1, '0098812', 'Giá treo tivi', 590000, 0, '', ''],
    [2, '0201133', 'Tủ lạnh Samsung 236 lít', 6990000, 5990000, 'Giảm thêm 5%', '20/12 – 25/12'],
  ]));
  await expect(win.getByText('Danh sách combo (2)')).toBeVisible();
  await expect(win.getByTestId('combo-print')).toHaveText(/Bấm để in \(2\)/);

  // Xem trước combo 1: tổng, tiết kiệm, mã QR, khuyến mãi, thời gian
  await expect(preview.locator('.cb')).toContainText('12.070.000đ');
  await expect(preview.locator('.cb')).toContainText('9.480.000đ');
  await expect(preview.locator('.cb')).toContainText('2.590.000đ');
  await expect(preview.locator('.cb .q svg')).toHaveCount(3);
  await expect(preview.locator('.cb')).toContainText('Tặng gói bảo hành 2 năm');
  await expect(preview.locator('.cb')).toContainText('19/12/2026 – 31/12/2026');

  // Mỗi mẫu dựng được
  for (const [label, id] of [['Mẫu 1', 'm4'], ['Mẫu 2', 'm5'], ['Mẫu 3', 'm6'], ['Mẫu 4', 'm7']]) {
    await win.getByRole('button', { name: label, exact: true }).click();
    await expect(win.getByRole('button', { name: label, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(preview.locator(`.cb.${id}`)).toBeVisible();
    await expect(preview.locator('.cb')).toContainText('2.590.000');
  }
  await win.screenshot({ path: process.env.COMBO_SHOT ?? path.join(dirs.root, 'combo-tab.png') });

  // Ô khuyến mãi: Enter xuống dòng, bản xem trước cũng xuống dòng
  const promo = win.getByPlaceholder('Tặng gói bảo hành 2 năm, trả góp 0%');
  await promo.fill('Tặng gói bảo hành 2 năm');
  await promo.press('End');
  await promo.press('Enter');
  await promo.pressSequentially('Trả góp 0%');
  await expect(promo).toHaveValue('Tặng gói bảo hành 2 năm\nTrả góp 0%');
  await expect(preview.locator('.cb .nt br')).not.toHaveCount(0);
  await expect(preview.locator('.cb')).toContainText('Trả góp 0%');

  // Ẩn mã QR, khuyến mãi, thời gian
  await win.getByTestId('combo-show-qr').click();
  await win.getByTestId('combo-show-promotion').click();
  await win.getByTestId('combo-show-period').click();
  await expect(preview.locator('.cb .q svg')).toHaveCount(0);
  await expect(preview.locator('.cb')).not.toContainText('Tặng gói bảo hành 2 năm');
  await expect(preview.locator('.cb')).not.toContainText('19/12/2026 – 31/12/2026');
  await win.getByTestId('combo-show-qr').click();

  // In: mỗi combo một trang
  await win.getByTestId('combo-print').click();
  expect(await printSummary(win)).toMatch(/A4/);
  expect(await evalInPrintDoc<number>(s, `document.querySelectorAll('.cb-page').length`)).toBe(2);
  expect(await evalInPrintDoc<number>(s, `document.querySelectorAll('.cb .q svg').length`)).toBe(4);
  expect(await evalInPrintDoc<boolean>(s, `document.fonts.check("700 20px 'UTM Avo'")`)).toBe(true);
  await closePreview(win);

  // Xuất file cùng định dạng
  await win.getByRole('button', { name: 'Xuất file' }).click();
  await waitForDownloads(s, 1);
  const file = downloadedFiles(dirs).find((name) => name.endsWith('.xlsx'))!;
  const rows = XLSX.utils.sheet_to_json<unknown[]>(XLSX.read(fs.readFileSync(path.join(dirs.downloads, file))).Sheets.Combo, { header: 1, defval: '' });
  expect(rows[0]).toEqual(['STT COMBO', 'CODE', 'TÊN SẢN PHẨM', 'GIÁ GỐC', 'GIÁ GIẢM', 'KHUYẾN MÃI', 'THỜI GIAN ÁP DỤNG']);
  expect(rows.slice(1).map((row) => row.slice(0, 2))).toEqual([[1, '0131491'], [1, '0225087'], [1, '0098812'], [2, '0201133']]);
  await s.app.close();
});

test('Tab Combo: nhập nhiều file bảng giá ERP một lần, chọn sản phẩm từ nhiều nhóm; lưu, sửa, mở lại, xoá combo', async () => {
  const dirs = newDirs();
  const erp = (name: string, goc: number, giam: number, msp: string) =>
    rowWith({ 0: name, 4: goc, 5: giam, 30: 'Ngày in: 21/12/2026', 31: '40A', 32: msp });
  const tivi = writeWorkbook(dirs, 'tivi.xlsx', [
    erp('Tivi Samsung 43', 8990000, 7490000, '0131491'),
    ...Array.from({ length: 12 }, (_, i) => erp(`Tivi mẫu ${i + 1}`, 5000000, 4000000, `02000${10 + i}`)),
  ]);
  const loa = writeWorkbook(dirs, 'loa.xlsx', [erp('Loa thanh Sony', 2490000, 1990000, '0225087')]);

  let s = await openApp(dirs);
  await chooseMode(s.win, 'Combo');
  await s.win.getByTestId('combo-file').setInputFiles([tivi, loa]);
  const picker = s.win.getByRole('dialog', { name: 'Chọn sản phẩm từ bảng giá' });
  await expect(picker.getByRole('button', { name: 'Tất cả (14)' })).toBeVisible();
  await picker.getByLabel('Tìm trong bảng giá').fill('samsung');
  await picker.getByRole('checkbox', { name: /Tivi Samsung 43/ }).check();
  await picker.getByLabel('Tìm trong bảng giá').fill('');
  await picker.getByRole('button', { name: 'loa.xlsx (1)', exact: true }).click();
  await picker.getByRole('checkbox', { name: /Loa thanh Sony/ }).check();
  await picker.getByRole('button', { name: /Tất cả/ }).click();
  await s.win.waitForTimeout(300);
  await s.win.screenshot({ path: path.join(process.env.COMBO_SHOTS ?? dirs.root, 'combo-chon-gia.png') });
  await picker.getByRole('button', { name: 'Tạo combo mới' }).click();
  await expect(picker).toHaveCount(0);
  const preview = s.win.frameLocator('[data-testid="combo-preview"]');
  await expect(preview.locator('.cb')).toContainText('11.480.000đ');
  await expect(preview.locator('.cb')).toContainText('9.480.000đ');

  // Thêm một sản phẩm nữa vào chính combo này
  await s.win.getByRole('button', { name: 'Chọn sản phẩm' }).click();
  await picker.getByRole('checkbox', { name: /Tivi mẫu 12/ }).check();
  await picker.getByRole('button', { name: 'Thêm vào combo 1' }).click();
  await expect(s.win.getByLabel('Code dòng 3')).toHaveValue('0200021');

  // Lưu, sửa, lưu đè
  await s.win.getByLabel('Tên combo').fill('Combo phòng khách');
  await s.win.getByRole('button', { name: 'Lưu combo', exact: true }).click();
  await expect(s.win.getByTestId('combo-saved-status')).toHaveText('Đã lưu');
  await s.win.getByLabel('Xoá dòng 3').click();
  await expect(s.win.getByTestId('combo-saved-status')).toHaveText('Có thay đổi chưa lưu');
  await s.win.getByRole('button', { name: 'Lưu thay đổi' }).click();
  await expect(s.win.getByTestId('combo-saved-status')).toHaveText('Đã lưu');
  await s.win.waitForTimeout(400);
  await s.win.screenshot({ path: path.join(process.env.COMBO_SHOTS ?? dirs.root, 'combo-luu.png') });

  // Xoá hết danh sách, tắt app, mở lại: combo đã lưu và bảng giá vẫn còn
  await s.win.getByRole('button', { name: 'Xoá hết' }).click();
  await s.win.getByRole('dialog').getByRole('button', { name: 'Xoá hết' }).click();
  await s.win.waitForTimeout(600);
  await s.close();
  s = await openApp(dirs);
  await chooseMode(s.win, 'Combo');
  await expect(s.win.getByTestId('combo-price-summary')).toContainText('2 file, 14 sản phẩm');
  await s.win.getByRole('button', { name: 'Combo đã lưu (1)' }).click();
  await s.win.screenshot({ path: path.join(process.env.COMBO_SHOTS ?? dirs.root, 'combo-thu-vien.png') });
  await s.win.getByRole('button', { name: 'Mở combo Combo phòng khách' }).click();
  await expect(s.win.getByLabel('Code dòng 2')).toHaveValue('0225087');
  await expect(s.win.getByLabel('Code dòng 3')).toHaveCount(0);

  // Xoá khỏi Combo đã lưu, combo đang mở vẫn còn
  await s.win.getByRole('button', { name: 'Combo đã lưu (1)' }).click();
  await s.win.getByRole('button', { name: 'Xoá combo đã lưu Combo phòng khách' }).click();
  await s.win.getByRole('button', { name: 'Xoá', exact: true }).click();
  await expect(s.win.getByText('Chưa lưu combo nào.')).toBeVisible();
  await s.win.keyboard.press('Escape');
  await expect(s.win.getByLabel('Code dòng 2')).toHaveValue('0225087');
  await s.close();
});
