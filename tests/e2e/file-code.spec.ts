import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { downloadedFiles, newDirs, openApp, waitForDownloads, XLSX } from './helpers';

const rail = (win: Page) => win.getByRole('navigation', { name: 'Chức năng' });
const TOKEN = 'T'.repeat(43);

interface MockFile { id: string; name: string; source: string; ownerName: string; ownerNote: string; createdAt: number; updatedAt: number; items: { code: string; qty: number; at: number }[] }

/** Máy chủ app Nhắc việc giả: ghép nối, danh sách file mã, một file */
const startMock = async (files: MockFile[]) => {
  const calls: string[] = [];
  const state = { files, revoked: false };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    calls.push(`${req.method} ${url.pathname.replace('/toolsApi', '')}${url.search}`);
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const info = ({ items, ...file }: MockFile) => ({ ...file, codes: items.length, qty: items.reduce((sum, item) => sum + item.qty, 0) });
    const route = url.pathname.replace('/toolsApi', '');
    if (route === '/pair') return send(200, { token: TOKEN, storeCode: '910' });
    if (state.revoked || req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { error: 'unauthorized' });
    if (route === '/tasks') return send(200, { tasks: [], now: Date.now() });
    if (route === '/files') return send(200, { files: state.files.map(info), limit: 200, now: Date.now() });
    const file = state.files.find(item => item.id === url.searchParams.get('id'));
    return file ? send(200, { file: { ...info(file), items: file.items } }) : send(404, { error: 'File này đã bị xoá' });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/toolsApi`;
  return { base, calls, state, stop: () => new Promise(resolve => server.close(resolve)) };
};

const at = new Date(2026, 11, 28, 9, 5).getTime();
const sampleFiles = (): MockFile[] => [
  { id: 'f2', name: 'Mã tạo 28/12 10:20', source: 'gen', ownerName: 'Lê Thị Hoa', ownerNote: 'PG Samsung', createdAt: at + 75 * 60_000, updatedAt: at + 75 * 60_000, items: [{ code: 'SP-0001', qty: 1, at: at + 75 * 60_000 }] },
  { id: 'f1', name: 'Kiểm kho tủ lạnh sáng 28/12', source: 'scan', ownerName: 'Nguyễn Văn An', ownerNote: 'Kho', createdAt: at, updatedAt: at + 60_000, items: [{ code: '0201133', qty: 3, at }, { code: '8934588012345', qty: 1, at: at - 60_000 }] },
];

test('Danh sách: chưa ghép nối thì chỉ đường; ghép nối rồi xem file kèm người lưu, tìm, chép, xuất Excel, file xoá trên điện thoại, máy bị thu hồi', async () => {
  const mock = await startMock(sampleFiles());
  const dirs = newDirs();
  const s = await openApp(dirs, [], { STICKER_NHACVIEC_BASE: mock.base }, { startScreen: true });
  const { win } = s;

  await rail(win).getByRole('button', { name: 'Danh sách' }).click();
  await expect(win.getByRole('heading', { level: 1 })).toHaveText('Danh sách');
  await expect(win.getByText('Máy chưa ghép nối với app Nhắc việc')).toBeVisible();
  await win.getByRole('button', { name: 'Mở Nhắc việc' }).click();
  await win.getByRole('button', { name: 'Cài đặt', exact: true }).click();
  await win.getByLabel('Mã ghép nối').fill('K7P2-9QXM');
  await win.getByRole('button', { name: 'Ghép nối', exact: true }).click();
  await expect(win.getByText('với kho 910')).toBeVisible();
  await win.keyboard.press('Escape');

  // Danh sách: tên file, người lưu, số mã
  await rail(win).getByRole('button', { name: 'Danh sách' }).click();
  const rows = win.getByTestId('dong-file');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('Kiểm kho tủ lạnh sáng 28/12');
  await expect(rows.nth(1)).toContainText('Nguyễn Văn An · Kho');
  await expect(rows.nth(1)).toContainText('Quét · 2 mã · SL 4');

  // Tìm không dấu theo người lưu
  await win.getByLabel('Tìm file').fill('van an');
  await expect(rows).toHaveCount(1);
  await rows.first().click();
  const detail = win.getByRole('region', { name: 'Nội dung file' });
  await expect(detail.getByTestId('nguoi-luu')).toHaveText('Nguyễn Văn An · Kho');
  await expect(detail.getByRole('row')).toHaveCount(3);
  await expect(detail.getByRole('row').nth(1)).toContainText('0201133');
  await win.getByLabel('Tìm file').fill('');
  await win.screenshot({ path: 'tests/output/file-code.png' });

  // Xuất Excel: mã giữ số 0 đầu
  await detail.getByRole('button', { name: 'Xuất Excel' }).click();
  await waitForDownloads(s, 1);
  const [name] = downloadedFiles(dirs);
  expect(name).toBe('File_Code_Kiem_kho_tu_lanh_sang_28_12.xlsx');
  const wb = XLSX.readFile(path.join(dirs.downloads, name));
  expect(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })).toEqual([['CODE', 'SỐ LƯỢNG'], ['0201133', 3], ['8934588012345', 1]]);

  await detail.getByRole('button', { name: 'Chép mã' }).click();
  await expect(win.getByText('Đã chép 2 mã')).toBeVisible();

  // Điện thoại quét thêm: Làm mới thì cả danh sách và file đang mở đổi theo
  mock.state.files[1].items.unshift({ code: 'MOI-1', qty: 2, at: at + 120_000 });
  mock.state.files[1].updatedAt = at + 120 * 60_000;
  await win.getByRole('button', { name: 'Làm mới' }).click();
  await expect(rows.first()).toContainText('3 mã · SL 6');
  await expect(detail.getByRole('row').nth(1)).toContainText('MOI-1');

  // File xoá trên điện thoại sau lần đọc danh sách
  mock.state.files = mock.state.files.filter(file => file.id !== 'f2');
  await rows.nth(1).click();
  await expect(win.getByText('File “Mã tạo 28/12 10:20” đã bị xoá trên điện thoại')).toBeVisible();
  await expect(rows).toHaveCount(1);

  // Quản lý thu hồi máy
  mock.state.revoked = true;
  await win.getByRole('button', { name: 'Làm mới' }).click();
  await expect(win.getByRole('alert').filter({ hasText: 'Máy đã bị thu hồi' })).toBeVisible();

  expect(mock.calls.filter(call => call.startsWith('GET /files')).every(call => call === 'GET /files')).toBe(true);
  // Giao diện không tự ra mạng: mọi lượt đọc đi qua main process
  expect(await s.app.evaluate(() => (globalThis as { __blockedRequests?: string[] }).__blockedRequests ?? [])).toEqual([]);
  expect(s.errors).toEqual([]);
  await s.close();
  await mock.stop();
});
