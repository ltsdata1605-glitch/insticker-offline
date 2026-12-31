import { expect, test } from '@playwright/test';
import type { ElectronApplication, Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { newDirs, openApp } from './helpers';
import type { AppSession, Dirs } from './helpers';
import { CODE, makeJob, startRelay } from './tram-in-may-chu';

const A4: [number, number] = [210, 297];
const P1015: [number, number] = [101.6, 152.4];
const P1318: [number, number] = [127, 177.8];
const RED: [number, number, number] = [220, 80, 80];
const BLUE: [number, number, number] = [80, 140, 220];

type Relay = Awaited<ReturnType<typeof startRelay>>;

const rail = (win: Page) => win.getByRole('navigation', { name: 'Chức năng' });
const part = (win: Page, name: 'Ảnh' | 'Phiếu') => win.getByRole('group', { name: 'Loại bản in' }).getByRole('button', { name });
/** Máy chưa dùng phần nào thì app hỏi in gì; đã có mã nhân viên thì vào thẳng phần Ảnh */
const openStation = async (win: Page) => {
  await rail(win).getByRole('button', { name: 'Trạm in' }).click();
  const choice = win.getByRole('button', { name: 'In ảnh PhotoGif' });
  await expect(choice.or(part(win, 'Ảnh'))).toBeVisible();
  if (await choice.isVisible()) await choice.click();
};
const waiting = (win: Page) => win.getByTestId('ban-cho');
const done = (win: Page) => win.getByTestId('ban-xong');
const printerBox = (win: Page) => win.getByRole('combobox', { name: 'Máy in', exact: true });
const status = (win: Page) => win.getByTestId('trang-thai-anh');

interface Printed { url: string; printer: string; paper: readonly [number, number] | null; images: number[]; pages: number; box: string }
type PrintMode = 'ok' | 'failed' | 'timeout' | 'hang';
interface FakeHolder { __printed: Printed[]; __printMode: PrintMode; __printers: { name: string; displayName: string }[]; __letGo?: () => void }

/** Máy in giả: dựng đúng tài liệu in trong cửa sổ ẩn rồi ghi lại, không in ra máy in của máy đang chạy test */
const useFakePrinter = (app: ElectronApplication, printers = [{ name: 'g570', displayName: 'Canon G570' }, { name: 'pdf', displayName: 'Microsoft Print to PDF' }]) =>
  app.evaluate(({ BrowserWindow, session }, list) => {
    const holder = globalThis as unknown as FakeHolder & { __tramIn: { device: unknown } };
    holder.__printed ??= [];
    holder.__printMode ??= 'ok';
    holder.__printers = list;
    holder.__tramIn.device = {
      list: async () => holder.__printers,
      print: async ({ url, printer, paper }: { url: string; printer: string; paper: readonly [number, number] | null }) => {
        if (holder.__printMode === 'failed') return { result: 'failed' };
        const win = new BrowserWindow({ show: false, webPreferences: { session: session.fromPartition('in-sticker-ban-in'), sandbox: true } });
        await win.loadURL(url);
        const images = await win.webContents.executeJavaScript('Promise.all([...document.images].map((i) => i.decode().then(() => i.naturalWidth)))');
        const pdf = (await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true })).toString('latin1');
        win.destroy();
        holder.__printed.push({ url, printer, paper, images, pages: pdf.match(/\/Type\s*\/Page\b/g)?.length ?? 0, box: pdf.match(/\/MediaBox\s*\[([^\]]+)\]/)?.[1] ?? '' });
        if (holder.__printMode === 'hang') await new Promise<void>((resolve) => { holder.__letGo = resolve; });
        return { result: holder.__printMode === 'timeout' ? 'timeout' : 'ok' };
      },
    };
  }, printers);

const printed = (app: ElectronApplication) => app.evaluate(() => (globalThis as unknown as FakeHolder).__printed);
const setPrintMode = (app: ElectronApplication, mode: PrintMode) => app.evaluate((_electron, value) => { (globalThis as unknown as FakeHolder).__printMode = value; }, mode);
const setPrinters = (app: ElectronApplication, printers: FakeHolder['__printers']) => app.evaluate((_electron, value) => { (globalThis as unknown as FakeHolder).__printers = value; }, printers);

const open = async (relay: Relay, dirs: Dirs = newDirs(), printers?: FakeHolder['__printers']): Promise<AppSession> => {
  const s = await openApp(dirs, [], { STICKER_TRAMIN_BASE: relay.base }, { startScreen: true });
  await useFakePrinter(s.app, printers);
  await openStation(s.win);
  return s;
};

const enterCode = async (win: Page, code = CODE) => {
  await win.getByLabel('Mã nhân viên').fill(code);
  await win.getByRole('button', { name: 'Bắt đầu nhận bản in' }).click();
};

test('Trạm in: nhập mã, tự in đúng khổ, khổ khác nằm chờ tới khi đổi giấy, xem trước, xếp thứ tự, xoá, in lại, mở lại app vẫn còn', async () => {
  const relay = await startRelay();
  const dirs = newDirs();
  let s = await open(relay, dirs);
  let { win, app } = s;

  // Chưa nhập mã thì không nối đi đâu cả
  await expect(win.getByRole('heading', { level: 1 })).toHaveText('Trạm in');
  expect(relay.calls).toEqual([]);
  await enterCode(win, 'sai');
  await expect(win.getByRole('alert')).toHaveText('Mã nhân viên chưa đúng.');
  await enterCode(win);

  // Có đúng một máy in thật thì tự chọn, máy in ảo xếp riêng
  await expect(status(win)).toHaveText('Sẵn sàng in ra Canon G570');
  await expect(printerBox(win).locator('optgroup')).toHaveCount(2);

  // Phần Phiếu chưa dùng: mở ra xem được cách ghép nối, quay lại phần Ảnh vẫn như cũ
  await expect(win.getByTestId('trang-thai-phieu')).toHaveText('Chưa dùng trên máy này');
  await part(win, 'Phiếu').click();
  await expect(win.getByRole('region', { name: 'Ghép nối với kho' })).toBeVisible();
  await expect(status(win)).toHaveText('Sẵn sàng in ra Canon G570');
  await part(win, 'Ảnh').click();
  await expect(printerBox(win)).toBeVisible();

  // Chạy nền chỉ cài một chỗ cho cả hai phần
  await expect(win.getByRole('switch', { name: /Chạy nền/ })).toHaveCount(0);
  await win.getByRole('button', { name: /Chạy nền/ }).click();
  const background = win.getByRole('dialog', { name: 'Luôn sẵn sàng in' });
  await background.getByRole('switch', { name: /Chạy nền khi đóng cửa sổ/ }).click();
  await expect(win.getByTestId('trang-thai-chay-nen')).toHaveText('Đang tắt: đóng cửa sổ là ngừng in');
  await background.getByRole('switch', { name: /Chạy nền khi đóng cửa sổ/ }).click();
  await expect(win.getByTestId('trang-thai-chay-nen')).not.toContainText('Đang tắt');
  await win.keyboard.press('Escape');
  await expect(background).toHaveCount(0);

  // Bản A4 hai tờ: tự in, xoá trên máy chủ, vào danh sách đã gửi máy in
  relay.add(makeJob('Chị Lan', A4, [RED, BLUE], 'Photobook'));
  await expect(done(win)).toHaveCount(1);
  await expect(done(win)).toContainText('Chị Lan');
  await expect(done(win)).toContainText('Photobook · 2 tờ A4');
  await expect.poll(() => relay.jobs.length).toBe(0);
  let out = await printed(app);
  expect(out).toHaveLength(1);
  expect(out[0]).toMatchObject({ printer: 'g570', paper: A4, images: [120, 120], pages: 2 });
  expect(out[0].box.split(' ').map(Number).map(Math.round)).toEqual([0, 0, 595, 842]);

  // Khổ khác giấy trong khay: nằm chờ, số bản chờ hiện trên thanh bên trái
  relay.add(makeJob('Anh Minh', P1015, [RED]));
  const second = relay.add(makeJob('Bé Na', P1015, [BLUE]));
  const third = relay.add(makeJob('', P1318, [BLUE]));
  await expect(waiting(win)).toHaveCount(3);
  await expect(waiting(win).nth(0)).toContainText('Cần giấy 10 × 15, trong khay đang là A4.');
  await expect(waiting(win).nth(2)).toContainText('Khách');
  await expect(win.getByTestId('so-do-tools-tram-in')).toHaveText('3');
  await expect(win.getByTestId('dang-cho-anh')).toHaveText('3');
  await expect(win.getByRole('button', { name: 'In tất cả' })).toBeDisabled();

  // Xem trước tải bản in về máy, lúc in không tải lại
  await waiting(win).nth(1).getByRole('button', { name: 'Xem' }).click();
  const preview = win.getByRole('dialog', { name: 'Bé Na' });
  await expect(preview.getByTestId('to-in')).toHaveCount(1);
  await expect.poll(() => preview.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(120);
  await win.screenshot({ path: 'tests/output/tram-in-xem-truoc.png' });
  await win.keyboard.press('Escape');
  await expect(preview).toHaveCount(0);
  const downloads = relay.state.downloads;
  expect(downloads).toBeGreaterThan(0);

  // Đưa lên đầu, rồi đổi giấy: hai bản 10 × 15 in theo đúng thứ tự mới
  await waiting(win).nth(1).getByRole('button', { name: 'Đưa lên đầu' }).click();
  await expect(waiting(win).nth(0)).toContainText('Bé Na');
  await win.getByRole('group', { name: 'Giấy trong khay' }).getByRole('button', { name: '10 × 15' }).click();
  await expect(done(win)).toHaveCount(3);
  await expect(waiting(win)).toHaveCount(1);
  out = await printed(app);
  expect(out[1].url).toContain(second.id);
  expect(out.slice(1).every((item) => item.paper?.[0] === P1015[0] && item.pages === 1)).toBe(true);
  expect(relay.calls.filter((call) => call === `GET /viec/${second.id}/0`)).toHaveLength(1);

  // Bấm In bản khác khổ phải xác nhận đã thay giấy
  await waiting(win).getByRole('button', { name: 'In', exact: true }).click();
  await expect(win.getByText('Bản của Khách cần giấy 13 × 18, trong khay đang là 10 × 15.', { exact: false })).toBeVisible();
  await win.getByRole('button', { name: 'Huỷ' }).click();
  expect(await printed(app)).toHaveLength(3);
  await waiting(win).getByRole('button', { name: 'In', exact: true }).click();
  await win.getByRole('button', { name: 'Đã thay giấy, in ngay' }).click();
  await expect(done(win)).toHaveCount(4);
  expect((await printed(app))[3]).toMatchObject({ url: expect.stringContaining(third.id), paper: P1318 });

  // Luôn tự in, không có công tắc tắt
  await expect(win.getByRole('switch', { name: /Tự in/ })).toHaveCount(0);

  // Máy in lỗi nên ba bản nằm lại: xoá một bản, điện thoại huỷ một bản, sửa máy in rồi In tất cả in phần còn lại
  await setPrintMode(app, 'failed');
  const [one, two] = [relay.add(makeJob('Một', P1015, [RED])), relay.add(makeJob('Hai', P1015, [RED]))];
  relay.add(makeJob('Ba', P1015, [RED]));
  await expect(waiting(win)).toHaveCount(3);
  await waiting(win).filter({ hasText: 'Một' }).getByRole('button', { name: 'Xoá, không in' }).click();
  await win.getByRole('button', { name: 'Xoá, không in' }).last().click();
  await expect(waiting(win)).toHaveCount(2);
  await expect.poll(() => relay.jobs.some((job) => job.id === one.id)).toBe(false);
  relay.cancel(two.id);
  await expect(waiting(win)).toHaveCount(1);
  await win.screenshot({ path: 'tests/output/tram-in.png' });
  await setPrintMode(app, 'ok');
  await win.getByRole('button', { name: 'In tất cả' }).click();
  await expect(done(win)).toHaveCount(5);
  await expect(done(win).first()).toContainText('Ba');

  // In lại từ máy, không cần máy chủ
  const calls = relay.calls.length;
  await done(win).filter({ hasText: 'Chị Lan' }).getByRole('button', { name: 'In lại' }).click();
  await expect(win.getByText('Đã gửi in lại: Chị Lan')).toBeVisible();
  out = await printed(app);
  expect(out.at(-1)).toMatchObject({ paper: A4, pages: 2 });
  expect(relay.calls.slice(calls).filter((call) => /viec\/.+\/\d/.test(call))).toEqual([]);

  // In theo cài đặt của máy in, in thử
  await win.getByLabel('Khổ giấy khi in').selectOption('printer');
  await win.getByRole('button', { name: 'In thử một tờ 10 × 15' }).click();
  await expect(win.getByText('Đã gửi tờ in thử ra máy in')).toBeVisible();
  expect((await printed(app)).at(-1)).toMatchObject({ url: expect.stringContaining('in-thu'), paper: null, pages: 1 });

  // Mở lại app: mã, cấu hình và danh sách đã in còn nguyên, tự nối lại
  await s.close();
  s = await open(relay, dirs);
  ({ win, app } = s);
  await expect(done(win)).toHaveCount(5);
  await expect(win.getByRole('group', { name: 'Giấy trong khay' }).getByRole('button', { name: '10 × 15' })).toHaveAttribute('aria-pressed', 'true');
  await expect(win.getByLabel('Khổ giấy khi in')).toHaveValue('printer');
  await expect(status(win)).toContainText('Sẵn sàng in ra Canon G570');

  // Xoá danh sách đã in thì ảnh của khách không còn trên máy
  await win.getByRole('button', { name: 'Xoá danh sách' }).click();
  await win.getByRole('button', { name: 'Xoá danh sách' }).last().click();
  await expect(done(win)).toHaveCount(0);
  await expect.poll(() => fs.readdirSync(path.join(dirs.userData, 'tram-in'))).toEqual([]);

  // Xoá mã: ngừng nhận, trở lại màn nhập mã
  await win.getByRole('button', { name: 'Đổi mã hoặc ngừng nhận ảnh' }).click();
  await win.getByRole('button', { name: 'Xoá mã' }).click();
  await expect(win.getByLabel('Mã nhân viên')).toBeVisible();
  await expect.poll(() => relay.sockets.size).toBe(0);
  expect(JSON.parse(fs.readFileSync(path.join(dirs.userData, 'tram-in.json'), 'utf8')).code).toBe('');
  await s.close();
  await relay.stop();
});

test('Trạm in khi có sự cố: máy in lỗi, máy in treo, app tắt giữa lúc in, máy chủ chưa xoá được, mất mạng, mã bị đổi; không bao giờ in trùng', async () => {
  const relay = await startRelay();
  const dirs = newDirs();
  let s = await open(relay, dirs, []);
  let { win, app } = s;
  await enterCode(win);

  // Chưa có máy in: bản in không mất, có máy in thì in
  await expect(status(win)).toContainText('Máy này chưa cài máy in nào');
  relay.add(makeJob('Lan', A4, [RED]));
  await expect(waiting(win)).toContainText('Máy này chưa cài máy in nào');
  await setPrinters(app, [{ name: 'a', displayName: 'Canon G570' }, { name: 'b', displayName: 'HP Laser' }]);
  await win.getByRole('button', { name: 'Làm mới' }).click();
  await expect(status(win)).toContainText('Máy này có nhiều máy in');
  await setPrintMode(app, 'failed');
  await printerBox(win).selectOption('a');
  await expect(waiting(win)).toContainText('Máy in không nhận bản in');
  expect(relay.jobs).toHaveLength(1);
  await setPrintMode(app, 'ok');
  await waiting(win).getByRole('button', { name: 'In', exact: true }).click();
  await expect(done(win)).toHaveCount(1);

  // Máy in không trả lời: không tự in lại, nhắc xem máy in
  await setPrintMode(app, 'timeout');
  relay.add(makeJob('Treo', A4, [RED]));
  await expect(done(win)).toHaveCount(2);
  await expect(done(win).first()).toContainText('Chưa chắc đã ra giấy');
  await expect.poll(() => relay.jobs.length).toBe(0);
  await setPrintMode(app, 'ok');

  // Mất kênh báo tin thì tự nối lại
  relay.dropSockets();
  await expect.poll(() => relay.sockets.size).toBe(1);
  await expect(status(win)).toHaveText('Sẵn sàng in ra Canon G570');

  // In xong mà máy chủ chưa xoá được: app nhớ, không in lại, kể cả sau khi xoá danh sách đã in và mở lại app
  relay.state.failDelete = true;
  const stuck = relay.add(makeJob('Kẹt', A4, [RED]));
  await expect(done(win)).toHaveCount(3);
  const before = (await printed(app)).length;
  await win.getByRole('button', { name: 'Xoá danh sách' }).click();
  await win.getByRole('button', { name: 'Xoá danh sách' }).last().click();
  await win.getByRole('button', { name: 'Làm mới' }).click();
  await expect(done(win)).toHaveCount(0);
  expect(await printed(app)).toHaveLength(before);

  // App tắt giữa lúc in: mở lại thấy bản đó ghi chưa chắc đã ra giấy và không tự in lần nữa
  await setPrintMode(app, 'hang');
  relay.add(makeJob('Dở', A4, [RED]));
  await expect.poll(async () => (await printed(app)).length).toBe(before + 1);
  await expect(status(win)).toHaveText('Đang gửi máy in: Dở');
  await s.close();
  relay.state.failDelete = false;
  s = await open(relay, dirs, [{ name: 'a', displayName: 'Canon G570' }]);
  ({ win, app } = s);
  await expect(done(win)).toHaveCount(1);
  await expect(done(win)).toContainText('Chưa chắc đã ra giấy');
  await expect.poll(() => relay.jobs.length).toBe(0);
  expect(relay.calls.filter((call) => call === `POST /viec/${stuck.id}/nhan`)).toHaveLength(1);
  await win.waitForTimeout(500);
  expect(await printed(app)).toHaveLength(0);

  // Máy chủ ngừng rồi có lại
  relay.state.down = true;
  relay.dropSockets();
  await expect(status(win)).toHaveText('Mất kết nối máy chủ, đang nối lại');
  relay.state.down = false;
  await expect(status(win)).toHaveText('Sẵn sàng in ra Canon G570', { timeout: 30_000 });

  // Cập nhật app: chờ bản đang in xong rồi mới cài, trong lúc đó không in thêm bản nào
  await setPrintMode(app, 'hang');
  relay.add(makeJob('Đang in', A4, [RED]));
  relay.add(makeJob('Kế tiếp', A4, [RED]));
  await expect(status(win)).toHaveText('Đang gửi máy in: Đang in');
  await app.evaluate(() => {
    const holder = globalThis as unknown as { __tramIn: { holdForUpdate(ms: number): Promise<void> }; __held?: boolean };
    void holder.__tramIn.holdForUpdate(60_000).then(() => { holder.__held = true; });
  });
  const held = () => app.evaluate(() => Boolean((globalThis as { __held?: boolean }).__held));
  await win.waitForTimeout(300);
  expect(await held()).toBe(false);
  await app.evaluate(() => (globalThis as unknown as FakeHolder).__letGo?.());
  await expect.poll(held).toBe(true);
  await win.waitForTimeout(300);
  expect(await printed(app)).toHaveLength(1);
  await setPrintMode(app, 'ok');
  await app.evaluate(() => (globalThis as unknown as { __tramIn: { release(): void } }).__tramIn.release());
  await expect.poll(async () => (await printed(app)).length).toBe(2);

  // Mã nhân viên bị đổi trên máy chủ: ngừng nhận và hỏi lại mã
  relay.state.code = 'ma-moi';
  relay.dropSockets();
  await expect(win.getByRole('alert')).toHaveText('Mã nhân viên đã lưu không còn đúng. Nhập lại mã.');
  await enterCode(win, 'ma-moi');
  await expect(status(win)).toHaveText('Sẵn sàng in ra Canon G570');

  // Tắt chức năng trong bảng bật tắt tab thì ngừng nhận bản in
  await win.evaluate(() => localStorage.setItem('tabAccess.hidden', JSON.stringify(['event', 'tram-in'])));
  await win.reload();
  await expect(rail(win).getByRole('button', { name: 'Danh sách' })).toBeVisible();
  await expect(rail(win).getByRole('button', { name: 'Trạm in' })).toHaveCount(0);
  await expect.poll(() => relay.sockets.size).toBe(0);
  await s.close();
  await relay.stop();
});

test('Trạm in nhận nhanh: tải ảnh trong lúc điện thoại còn gửi, bấm In là in luôn; chưa bấm In thì không in, huỷ thì bỏ', async () => {
  const relay = await startRelay();
  const dirs = newDirs();
  const s = await open(relay, dirs);
  const { win, app } = s;
  await enterCode(win);
  await expect(status(win)).toContainText('Sẵn sàng in ra Canon G570');
  const partCalls = (id: string) => relay.calls.filter((call) => call.startsWith(`GET /viec/${id}/`)).length;

  // Ảnh lên tới đâu Tools tải tới đó, nhưng chưa bấm In thì chưa hiện, chưa in
  const early = makeJob('Lan', A4, [RED, RED]);
  const total = relay.sendEarly(early);
  expect(total).toBeGreaterThan(1);
  await expect.poll(() => partCalls(early.id)).toBe(total);
  await expect(waiting(win)).toHaveCount(0);
  expect(await printed(app)).toHaveLength(0);

  // Bấm In: không hỏi lại danh sách, không tải lại phần nào
  const before = relay.calls.length;
  relay.press(early);
  await expect(done(win)).toHaveCount(1);
  await expect.poll(() => relay.jobs).toHaveLength(0);
  expect(relay.calls.slice(before)).toEqual([`POST /viec/${early.id}/nhan`, `DELETE /viec/${early.id}`]);
  expect((await printed(app))[0]).toMatchObject({ url: expect.stringContaining(early.id), paper: A4, pages: 2 });

  // Lỡ tin báo của vài phần thì tải nốt lúc in
  const partial = makeJob('Minh', A4, [RED, RED]);
  relay.sendEarly(partial, 1);
  await expect.poll(() => partCalls(partial.id)).toBe(1);
  relay.press(partial);
  await expect(done(win)).toHaveCount(2);
  expect(partCalls(partial.id)).toBe(total);

  // Khác khổ trong khay: tải sẵn xuống máy, đổi giấy là in ngay
  const other = makeJob('Khách', P1015, [RED]);
  relay.add(other);
  await expect(waiting(win)).toHaveCount(1);
  await expect.poll(() => fs.existsSync(path.join(dirs.userData, 'tram-in', other.id))).toBe(true);
  expect(await printed(app)).toHaveLength(2);
  relay.cancel(other.id);
  await expect(waiting(win)).toHaveCount(0);
  await expect.poll(() => fs.existsSync(path.join(dirs.userData, 'tram-in', other.id))).toBe(false);

  // Đóng màn trên điện thoại, không in nữa
  const dropped = makeJob('Bỏ', A4, [RED]);
  relay.sendEarly(dropped);
  await expect.poll(() => partCalls(dropped.id)).toBeGreaterThan(0);
  relay.cancel(dropped.id);
  await expect(waiting(win)).toHaveCount(0);
  expect(await printed(app)).toHaveLength(2);
  await s.close();
  await relay.stop();
});
