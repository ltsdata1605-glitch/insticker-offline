import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { XLSX, chooseMode, closePreview, downloadedFiles, evalInPrintDoc, newDirs, openApp, printSummary, waitForDownloads, writeWorkbook } from './helpers';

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
