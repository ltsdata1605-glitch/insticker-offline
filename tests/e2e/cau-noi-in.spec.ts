import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { seal, sealContext, type PublicJwk } from '../../cau-noi-in/shared/printCrypto';
import { encodeSlip } from '../../cau-noi-in/shared/slip';
import { newDirs, openApp } from './helpers';
import type { AppSession, Dirs } from './helpers';

const rail = (win: Page) => win.getByRole('navigation', { name: 'Chức năng' });
/** Phần Phiếu của Trạm in. Máy chưa dùng phần nào thì app hỏi in gì; đã ghép nối thì vào thẳng */
const openBridge = async (win: Page) => {
  await rail(win).getByRole('button', { name: 'Trạm in' }).click();
  const choice = win.getByRole('button', { name: 'In phiếu Nhắc việc' });
  const tab = win.getByRole('group', { name: 'Loại bản in' }).getByRole('button', { name: 'Phiếu' });
  await expect(choice.or(tab)).toBeVisible();
  if (await choice.isVisible()) await choice.click();
  await expect(tab).toHaveAttribute('aria-pressed', 'true');
};
/** Tắt, bật chức năng Trạm in như trong bảng bật tắt tab */
const setHidden = async (win: Page, hidden: boolean) => {
  await win.evaluate((value) => localStorage.setItem('tabAccess.hidden', JSON.stringify(value)), hidden ? ['event', 'tram-in'] : ['event']);
  await win.reload();
  await expect(rail(win).getByRole('button', { name: 'Trạm in' })).toHaveCount(hidden ? 0 : 1);
};
const engineWindows = ({ app }: AppSession) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter((w) => w.webContents.getURL().startsWith('app://cau-noi-in/')).map((w) => w.isVisible()));

test('Trạm in, phần Phiếu: máy chưa ghép nối thì không chạy nền; mở màn mới khởi động; không có mạng thì báo rõ; đóng cửa sổ vẫn thoát được app', async () => {
  const s = await openApp(newDirs(), [], {}, { startScreen: true });
  const { win } = s;
  expect(await engineWindows(s)).toEqual([]);

  // Máy chưa dùng phần nào: hỏi in ảnh hay in phiếu, chưa chạy gì
  await rail(win).getByRole('button', { name: 'Trạm in' }).click();
  await expect(win.getByRole('heading', { level: 1 })).toHaveText('Trạm in');
  await expect(win.getByRole('heading', { name: 'Máy này in gì?' })).toBeVisible();
  await win.screenshot({ path: 'tests/output/tram-in-chon.png' });
  expect(await engineWindows(s)).toEqual([]);

  await openBridge(win);
  await expect(win.getByRole('region', { name: 'Ghép nối với kho' })).toBeVisible();
  expect(await engineWindows(s), 'cửa sổ chạy nền luôn ẩn').toEqual([false]);
  await win.screenshot({ path: 'tests/output/cau-noi-in-ghep-noi.png' });

  // Mã gõ thường tự thành chữ hoa có gạch; đủ 8 ký tự mới bấm được
  const code = win.getByLabel('Mã ghép nối máy in');
  await code.fill('k7p29q');
  await expect(win.getByRole('button', { name: 'Kết nối', exact: true })).toBeDisabled();
  await code.fill('k7p29qxm');
  await expect(code).toHaveValue('K7P2-9QXM');
  if (!process.env.NHACVIEC_EMULATOR) {
    await win.getByRole('button', { name: 'Kết nối', exact: true }).click();
    await expect(win.getByText('Không kết nối được máy chủ Nhắc việc')).toBeVisible({ timeout: 40_000 });
  }

  // Cửa sổ thấp nhất vẫn bấm được chức năng cuối trên thanh bên trái
  await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.isVisible())?.setSize(1100, 680));
  await rail(win).getByRole('button', { name: 'Danh sách' }).click();
  await openBridge(win);
  await win.screenshot({ path: 'tests/output/cau-noi-in-cua-so-thap.png' });

  // Tắt chức năng Trạm in thì phần chạy nền đóng theo; bật lại, mở phần Phiếu thì chạy lại
  await setHidden(win, true);
  await expect.poll(() => engineWindows(s)).toEqual([]);
  await setHidden(win, false);
  await openBridge(win);
  await expect.poll(() => engineWindows(s)).toEqual([false]);

  // Cửa sổ ẩn không được giữ app chạy khi người dùng đã tắt chạy nền rồi đóng cửa sổ chính
  if (process.platform !== 'darwin') {
    await win.evaluate(() => window.stickerDesktop.reminders.setBackground({ runInBackground: false }));
    const closed = s.app.waitForEvent('close', { timeout: 15_000 });
    await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.isVisible())?.close());
    await closed;
  }
});

// ---------------- Với máy chủ thật của app Nhắc việc chạy giả lập ----------------
// Cần repo appnhacviec. Trong thư mục đó chạy:
//   npm --prefix functions ci && npm --prefix functions run build
//   npx firebase-tools@13 emulators:start --only auth,firestore,functions --project demo-nhacviec
// rồi ở repo này chạy: NHACVIEC_EMULATOR=1 npx playwright test cau-noi-in
const DOCS = 'http://127.0.0.1:8080/v1/projects/demo-nhacviec/databases/(default)/documents';
const OWNER = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
type Value = string | number | boolean | { [key: string]: Value };
const encode = (value: Value): unknown =>
  typeof value === 'string' ? { stringValue: value }
    : typeof value === 'boolean' ? { booleanValue: value }
      : typeof value === 'number' ? { integerValue: String(value) }
        : { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([k, v]) => [k, encode(v)])) } };
const decode = (value: Record<string, unknown>): unknown => {
  if ('mapValue' in value) return Object.fromEntries(Object.entries((value.mapValue as { fields?: Record<string, Record<string, unknown>> }).fields ?? {}).map(([k, v]) => [k, decode(v)]));
  return 'integerValue' in value ? Number(value.integerValue) : Object.values(value)[0];
};
const put = async (doc: string, fields: Record<string, Value>, only?: string[]) => {
  const mask = only ? `?${only.map((f) => `updateMask.fieldPaths=${f}`).join('&')}` : '';
  const res = await fetch(`${DOCS}/${doc}${mask}`, { method: 'PATCH', headers: OWNER, body: JSON.stringify({ fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, encode(v)])) }) });
  if (!res.ok) throw new Error(`Không ghi được ${doc}: ${await res.text()}`);
};
const read = async (doc: string): Promise<Record<string, unknown>> => {
  const res = await fetch(`${DOCS}/${doc}`, { headers: OWNER });
  if (!res.ok) return {};
  return Object.fromEntries(Object.entries(((await res.json()) as { fields?: Record<string, Record<string, unknown>> }).fields ?? {}).map(([k, v]) => [k, decode(v)]));
};
const pdfs = (dirs: Dirs) => {
  const dir = path.join(dirs.userData, 'phieu-in-thu');
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.pdf')) : [];
};
/** Điện thoại bấm In: khoá nội dung bằng khoá công khai của máy in rồi đặt lệnh */
const phonePrints = async (printerId: string, jobId: string) => {
  const { publicKey } = await read(`printers/${printerId}`);
  const text = encodeSlip({ email: 'khach.hang', password: 'MatKhauKhach@1', fbUser: '', fbPass: '', zaloUser: '', zaloPass: '' }, 'Hoa', Date.now());
  const enc = await seal(publicKey as PublicJwk, text, sealContext(printerId, jobId));
  await put(`printJobs/${jobId}`, { id: jobId, storeCode: '910', printerId, kind: 'accountSlip', createdBy: 'u1', createdByName: 'Nguyễn Thị Hoa', createdAt: Date.now(), status: 'queued', enc: enc as unknown as Value });
};
const expectPrinted = async (jobId: string) => {
  await expect.poll(async () => (await read(`printJobs/${jobId}`)).status, { timeout: 30_000 }).toBe('done');
  expect(await read(`printJobs/${jobId}`), 'nội dung phiếu phải bị xoá khỏi máy chủ').not.toHaveProperty('enc');
};

test('Trạm in, phần Phiếu với máy chủ Nhắc việc: ghép nối, in phiếu, in khi cửa sổ ẩn, tự nhận lệnh khi mở lại app, phần chạy nền sập tự mở lại, tắt chức năng thì ngừng nhận, quản lý ngắt kết nối', async () => {
  test.skip(!process.env.NHACVIEC_EMULATOR, 'Cần Firebase Emulator của repo appnhacviec');
  const id = `p${Date.now()}`;
  const now = Date.now();
  await put('stores/910', { id: '910', name: 'Kho kiểm thử' });
  await put(`printers/${id}`, { id, storeCode: '910', name: 'Quầy thu ngân', createdBy: 'ql', createdAt: now, paired: false });
  await put('printerPairings/K7P29QXM', { id: 'K7P29QXM', storeCode: '910', printerId: id, createdBy: 'ql', createdAt: now, expiresAt: now + 10 * 60_000 });

  const dirs = newDirs();
  let s = await openApp(dirs, [], {}, { startScreen: true });
  await openBridge(s.win);
  const code = s.win.getByLabel('Mã ghép nối máy in');
  await code.fill('ZZZZZZZZ');
  await s.win.getByRole('button', { name: 'Kết nối', exact: true }).click();
  await expect(s.win.getByText('không đúng hoặc đã hết hạn')).toBeVisible();
  await code.fill('k7p2-9qxm');
  await s.win.getByRole('button', { name: 'Kết nối', exact: true }).click();
  await expect(s.win.getByTestId('trang-thai-phieu')).toHaveText('Sẵn sàng in ra PDF (kiểm thử)', { timeout: 30_000 });
  await expect(s.win.getByText('Kho kiểm thử · Kho 910')).toBeVisible();
  await expect(s.win.getByTestId('dich-ngang')).toHaveText('-2,5 mm');
  await expect.poll(async () => await read(`printers/${id}`)).toMatchObject({ paired: true, printerReady: true, osPrinter: 'PDF (kiểm thử)' });
  expect(await read('printerPairings/K7P29QXM'), 'mã dùng một lần').toEqual({});

  // In phiếu, in thử
  await phonePrints(id, `${id}-1`);
  await expectPrinted(`${id}-1`);
  await expect(s.win.getByTestId('dong-da-in')).toHaveText(/Nguyễn Thị Hoa · Phiếu tài khoản.*Đã in/);
  expect(await s.win.content()).not.toContain('MatKhauKhach');
  await s.win.getByRole('button', { name: 'In thử' }).click();
  await expect(s.win.getByText('Đã gửi bản in thử')).toBeVisible();
  expect(pdfs(dirs)).toHaveLength(2);
  await s.win.screenshot({ path: 'tests/output/cau-noi-in.png' });

  // Đóng cửa sổ (chạy nền): vẫn in
  await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.isVisible())?.close());
  expect(await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible()))).toBe(false);
  await phonePrints(id, `${id}-2`);
  await expectPrinted(`${id}-2`);

  // Phần chạy nền sập: tự mở lại rồi in tiếp
  await s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().startsWith('app://cau-noi-in/'))?.webContents.forcefullyCrashRenderer());
  await phonePrints(id, `${id}-3`);
  await expectPrinted(`${id}-3`);
  await s.close();

  // Mở lại app: nhận lệnh ngay, không phải vào Trạm in hay nhập mã
  s = await openApp(dirs, [], {}, { startScreen: true });
  await phonePrints(id, `${id}-4`);
  await expectPrinted(`${id}-4`);
  expect(pdfs(dirs)).toHaveLength(5);

  // Tắt chức năng Trạm in: ngừng nhận lệnh nhưng còn ghép nối; bật lại thì in tiếp phiếu đang chờ
  await setHidden(s.win, true);
  await expect.poll(() => engineWindows(s)).toEqual([]);
  await phonePrints(id, `${id}-5`);
  await s.win.waitForTimeout(3000);
  expect((await read(`printJobs/${id}-5`)).status).toBe('queued');
  await setHidden(s.win, false);
  await expectPrinted(`${id}-5`);

  // Quản lý ngắt kết nối trên điện thoại: mất quyền ngay, lần sau mở app không chạy nền nữa
  await openBridge(s.win);
  await expect(s.win.getByTestId('trang-thai-phieu')).toHaveText('Sẵn sàng in ra PDF (kiểm thử)');
  await put(`printers/${id}`, { paired: false }, ['paired', 'pairGen', 'publicKey']);
  await expect(s.win.getByText('Quản lý đã ngắt kết nối máy này')).toBeVisible({ timeout: 20_000 });
  await expect(s.win.getByRole('region', { name: 'Ghép nối với kho' })).toBeVisible();
  await s.close();
  expect(JSON.parse(fs.readFileSync(path.join(dirs.userData, 'cau-noi-in.json'), 'utf8'))).toEqual({ paired: false, enabled: true });
});
