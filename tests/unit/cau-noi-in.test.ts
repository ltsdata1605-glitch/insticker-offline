import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HEARTBEAT_MS, MAX_AGE_MS, PrintBridge, TOO_LATE, pairErrorText, pickReceiptPrinter } from '../../cau-noi-in/bridge';
import type { Backend, BackendUser, JobResult, PairInput, SlipPrintInput } from '../../cau-noi-in/bridge';
import { PRODUCTION } from '../../cau-noi-in/firebaseBackend';
import { seal, sealContext } from '../../cau-noi-in/shared/printCrypto';
import { encodeDoc, encodeSlip } from '../../cau-noi-in/shared/slip';
import type { PrintJob } from '../../cau-noi-in/shared/types';
import type { CauNoiState, PrinterSummary } from '../../electron/contract';
import { ENGINE_HOSTS, engineCsp, isAllowedEngineUrl, parseCommand } from '../../electron/cauNoi/policy';
import { bridgeStatus, formatPairCode, isPairCodeComplete, printerOptions, shiftText } from '../../src/features/cau-noi-in/cauNoiModel';

const EPSON: PrinterSummary = { name: 'EPSON TM-T82 Receipt', displayName: 'EPSON TM-T82 Receipt' };
const A4: PrinterSummary = { name: 'EPSON L3110 Series', displayName: 'EPSON L3110 Series' };
const PASSWORD = 'MatKhauKhach@1';

/** Máy chủ Nhắc việc giả: giữ hàng chờ lệnh in như Firestore */
class FakeBackend implements Backend {
  jobs = new Map<string, PrintJob>();
  finished = new Map<string, JobResult>();
  refused = new Map<string, string>();
  alive: Record<string, unknown>[] = [];
  pairInput: PairInput | null = null;
  pairError: unknown = null;
  signInError: unknown = null;
  claim: unknown = 'p1';
  offline = false;
  user: ((user: BackendUser | null) => void) | null = null;
  printer: Parameters<Backend['watchPrinter']>[1] | null = null;
  queue: ((pending: string[], added: string[]) => void) | null = null;
  queueFailed: (() => void) | null = null;
  /** Máy chủ trả thông tin máy in chậm */
  slowPrinter = false;

  async pair(input: PairInput) {
    this.pairInput = input;
    if (this.pairError) throw this.pairError;
    return { token: 've-dang-nhap', printerId: 'p1', storeCode: '910', storeName: 'Kho kiểm thử', printerName: 'Quầy thu ngân' };
  }
  async signIn() {
    if (this.signInError) throw this.signInError;
    this.user?.({ printerClaim: async () => this.claim });
  }
  async signOut() { this.user?.(null); }
  onUser(listener: (user: BackendUser | null) => void) { this.user = listener; listener(null); }
  watchPrinter(_id: string, on: Parameters<Backend['watchPrinter']>[1]) { this.printer = on; if (!this.slowPrinter) on.change({ name: 'Quầy thu ngân' }, false); return () => { this.printer = null; }; }
  watchQueue(_id: string, on: (pending: string[], added: string[]) => void, failed: () => void) { this.queue = on; this.queueFailed = failed; return () => { this.queue = null; }; }
  async claimJob(id: string, refuse: (job: PrintJob) => string | null) {
    if (this.offline) throw new Error('mất mạng');
    const job = this.jobs.get(id);
    if (!job || job.status !== 'queued') return null;
    const reason = refuse(job);
    if (reason) { job.status = 'error'; this.refused.set(id, reason); return null; }
    job.status = 'printing';
    return { ...job };
  }
  async finishJob(id: string, result: JobResult) { this.finished.set(id, result); }
  async reportAlive(_id: string, fields: Record<string, unknown>) { this.alive.push(fields); }

  /** Điện thoại bấm In: khoá nội dung bằng khoá công khai của máy in */
  async phonePrints(id: string, text: string, extra: Partial<PrintJob> = {}, context = sealContext('p1', id)) {
    this.jobs.set(id, { id, printerId: 'p1', kind: 'accountSlip', createdByName: 'Nguyễn Thị Hoa', createdAt: Date.now(), status: 'queued', enc: await seal(this.pairInput!.publicKey, text, context), ...extra });
    this.queue?.([...this.jobs.values()].filter((j) => j.status === 'queued').map((j) => j.id), [id]);
  }
}

const setup = (options: { printers?: PrinterSummary[]; print?: (input: SlipPrintInput) => Promise<JobResult> } = {}) => {
  const backend = new FakeBackend();
  const disk = new Map<string, unknown>();
  const printed: SlipPrintInput[] = [];
  const box = { state: null as CauNoiState | null, keys: null as CryptoKeyPair | null, printers: options.printers ?? [A4, EPSON] };
  const create = () => new PrintBridge({
    backend,
    keys: { get: async () => box.keys, set: async (keys) => { box.keys = keys; } },
    store: {
      get: <T,>(key: string) => (disk.has(key) ? structuredClone(disk.get(key)) as T : null),
      set: (key, value) => { if (value === null) disk.delete(key); else disk.set(key, structuredClone(value)); },
    },
    listPrinters: async () => box.printers,
    print: async (input) => { printed.push(input); return options.print ? options.print(input) : { ok: true }; },
    onState: (state) => { box.state = state; },
    info: { appVersion: '1.14.0', deviceName: 'QUAY-01', platform: 'win32' },
    fontCss: '/*phong*/',
  });
  return { backend, disk, printed, box, create, bridge: create() };
};

const paired = async (options?: Parameters<typeof setup>[0]) => {
  const env = setup(options);
  await env.bridge.start();
  await env.bridge.command({ type: 'pair', code: 'k7p2-9qxm' });
  expect(env.box.state?.phase).toBe('paired');
  return env;
};

const slip = (email = 'khach.hang') => encodeSlip({ email, password: PASSWORD, fbUser: '', fbPass: '', zaloUser: '', zaloPass: '' }, 'Hoa', 1);

beforeEach(() => { vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] }); });
afterEach(() => { vi.useRealTimers(); });

describe('Ghép nối', () => {
  it('chưa ghép nối thì chờ mã; mã đúng thì kết nối, báo thông tin máy, nhớ cho lần mở sau', async () => {
    const env = setup();
    await env.bridge.start();
    expect(env.box.state).toMatchObject({ phase: 'unpaired', osPrinter: EPSON.name, printerReady: true, shiftMm: -2.5, longPage: true });
    await env.bridge.command({ type: 'pair', code: 'k7p2-9qxm' });
    expect(env.backend.pairInput).toMatchObject({ code: 'K7P29QXM', deviceName: 'QUAY-01', platform: 'win32', appVersion: '1.14.0' });
    expect(env.box.state).toMatchObject({ phase: 'paired', online: true, pairing: { printerId: 'p1', storeCode: '910', printerName: 'Quầy thu ngân' } });
    expect(env.box.state?.pairing?.fingerprint).toMatch(/^[0-9A-F]{6}$/);
    expect(env.box.keys?.privateKey.extractable).toBe(false);
    expect(env.backend.alive[0]).toMatchObject({ osPrinter: EPSON.name, osPrinters: [A4.name, EPSON.name], printerReady: true, appVersion: '1.14.0' });

    // Mở lại app: vé đăng nhập còn thì nhận lệnh tiếp, không phải nhập mã
    const again = env.create();
    env.backend.onUser = (listener) => { env.backend.user = listener; listener({ printerClaim: async () => 'p1' }); };
    await again.start();
    expect(env.box.state?.phase).toBe('paired');
  });

  it('mã thiếu ký tự, sai, hết hạn hoặc mất mạng thì báo rõ và vẫn ở màn ghép nối', async () => {
    const env = setup();
    await env.bridge.start();
    await env.bridge.command({ type: 'pair', code: 'K7P2' });
    expect(env.box.state?.error).toContain('8 ký tự');
    expect(env.backend.pairInput).toBeNull();
    env.backend.pairError = { code: 'functions/not-found', message: 'Mã ghép nối không đúng hoặc đã hết hạn.' };
    await env.bridge.command({ type: 'pair', code: 'ZZZZZZZZ' });
    expect(env.box.state).toMatchObject({ phase: 'unpaired', pairing: null, error: 'Mã ghép nối không đúng hoặc đã hết hạn.' });
    expect(pairErrorText({ code: 'functions/internal' }, true)).toContain('Không kết nối được máy chủ');
    expect(pairErrorText(new Error('lạ'), true)).toBe('Chưa kết nối được: lạ');
  });

  it('máy chủ đã nhận mã mà đăng nhập lỗi thì xoá sạch, bảo lấy mã mới', async () => {
    const env = setup();
    await env.bridge.start();
    env.backend.signInError = new Error('mất mạng');
    await env.bridge.command({ type: 'pair', code: 'K7P29QXM' });
    expect(env.box.state).toMatchObject({ phase: 'unpaired', pairing: null });
    expect(env.box.state?.error).toContain('lấy mã mới');
    expect(env.box.keys).toBeNull();
    expect(env.disk.has('pairing')).toBe(false);
  });

  it('quản lý ngắt kết nối, xoá máy in, hoặc vé không khớp: về màn ghép nối kèm lý do, thôi nghe lệnh', async () => {
    const a = await paired();
    a.backend.printer!.denied();
    await vi.waitFor(() => expect(a.box.state?.phase).toBe('unpaired'));
    expect(a.box.state?.error).toContain('Quản lý đã ngắt kết nối');
    expect(a.box.keys).toBeNull();
    expect(a.backend.queue).toBeNull();

    const b = await paired();
    b.backend.printer!.change(null, true); // chưa chắc: mới đọc từ bộ nhớ đệm
    expect(b.box.state?.phase).toBe('paired');
    b.backend.printer!.change(null, false);
    await vi.waitFor(() => expect(b.box.state?.error).toContain('đã bị xoá'));

    const c = setup();
    await c.bridge.start();
    c.backend.claim = 'may-khac';
    await c.bridge.command({ type: 'pair', code: 'K7P29QXM' });
    await vi.waitFor(() => expect(c.box.state?.phase).toBe('unpaired'));
  });

  it('mở app mà vé đăng nhập không còn thì xoá ghép nối cũ và báo', async () => {
    const env = await paired();
    const again = env.create();
    await again.start();
    await vi.waitFor(() => expect(env.box.state?.phase).toBe('unpaired'));
    expect(env.box.state?.error).toContain('không còn được nối');
  });

  it('tự ngắt kết nối thì không báo lỗi', async () => {
    const env = await paired();
    await env.bridge.command({ type: 'unpair' });
    expect(env.box.state).toMatchObject({ phase: 'unpaired', pairing: null, error: '' });
  });
});

describe('Nhận lệnh in', () => {
  it('mở mã, in đúng trang điện thoại đã xem trước kèm phông, báo đã in; nhật ký không có nội dung phiếu', async () => {
    const { backend, printed, box, disk } = await paired();
    await backend.phonePrints('j1', slip());
    await vi.waitFor(() => expect(backend.finished.get('j1')).toEqual({ ok: true }));
    expect(printed).toHaveLength(1);
    expect(printed[0]).toMatchObject({ deviceName: EPSON.name, widthMm: 80, pageHeightMm: 297, shiftMm: -2.5 });
    expect(printed[0].html).toContain('khach.hang@gmail.com');
    expect(printed[0].html).toContain('/*phong*/');
    expect(box.state).toMatchObject({ printing: false, log: [{ by: 'Nguyễn Thị Hoa · Phiếu tài khoản', ok: true }] });
    expect(JSON.stringify([box.state, [...disk]])).not.toMatch(/MatKhauKhach|khach\.hang/);
  });

  it('phiếu khác (kiểm quỹ, khai thác) ghi đúng tên phiếu; điện thoại chọn máy in nào thì in máy đó', async () => {
    const { backend, printed, box } = await paired();
    await backend.phonePrints('j1', encodeDoc('cashCount', 'Phiếu kiểm quỹ', '<style></style><div class="slip">TỔNG</div>', 'Hoa', 1), { kind: 'cashCount', osPrinter: A4.name });
    await vi.waitFor(() => expect(backend.finished.size).toBe(1));
    expect(printed[0].deviceName).toBe(A4.name);
    expect(box.state?.log[0].by).toBe('Nguyễn Thị Hoa · Phiếu kiểm quỹ');
    await backend.phonePrints('j2', slip(), { osPrinter: 'Máy đã rút dây' });
    await vi.waitFor(() => expect(backend.finished.size).toBe(2));
    expect(printed[1].deviceName).toBe(EPSON.name);
  });

  it('mỗi lệnh chỉ in một lần dù báo tới nhiều lần, nhiều lệnh thì in lần lượt', async () => {
    let running = 0;
    let most = 0;
    const { backend, printed } = await paired({
      print: async () => { running += 1; most = Math.max(most, running); await new Promise((r) => setTimeout(r, 5)); running -= 1; return { ok: true }; },
    });
    await Promise.all([backend.phonePrints('j1', slip('a')), backend.phonePrints('j2', slip('b')), backend.phonePrints('j3', slip('c'))]);
    backend.queue!(['j1', 'j2', 'j3'], ['j1', 'j2', 'j3']);
    await vi.waitFor(() => expect(backend.finished.size).toBe(3));
    expect(printed).toHaveLength(3);
    expect(most).toBe(1);
  });

  it('lệnh quá 5 phút thì không in nữa', async () => {
    const { backend, printed } = await paired();
    await backend.phonePrints('j1', slip(), { createdAt: Date.now() - MAX_AGE_MS - 1 });
    await vi.waitFor(() => expect(backend.refused.get('j1')).toBe(TOO_LATE));
    expect(printed).toHaveLength(0);
  });

  it('mất mạng lúc nhận lệnh thì lệnh vẫn chờ và được in ở lần thử sau', async () => {
    const { backend, printed } = await paired();
    backend.offline = true;
    await backend.phonePrints('j1', slip());
    await vi.advanceTimersByTimeAsync(10);
    expect(printed).toHaveLength(0);
    backend.offline = false;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS / 2);
    await vi.waitFor(() => expect(printed).toHaveLength(1));
  });

  it('không có máy in, khoá không khớp, máy in báo lỗi: báo lý do về điện thoại', async () => {
    const none = await paired({ printers: [] });
    await none.backend.phonePrints('j1', slip());
    await vi.waitFor(() => expect(none.backend.finished.get('j1')?.error).toContain('chưa chọn máy in'));

    const wrong = await paired();
    // Lệnh chép từ máy in khác sang: ngữ cảnh khác nên không mở được
    await wrong.backend.phonePrints('j1', slip(), {}, sealContext('p2', 'j1'));
    await vi.waitFor(() => expect(wrong.backend.finished.get('j1')?.error).toContain('khoá không khớp'));
    expect(wrong.printed).toHaveLength(0);

    const jam = await paired({ print: async () => ({ ok: false, error: 'Máy in không phản hồi' }) });
    await jam.backend.phonePrints('j1', slip());
    await vi.waitFor(() => expect(jam.backend.finished.get('j1')).toEqual({ ok: false, error: 'Máy in không phản hồi' }));
    expect(jam.box.state?.log[0]).toMatchObject({ ok: false, error: 'Máy in không phản hồi' });
  });

  it('chỉ báo đang bật sau khi máy chủ đã trả về thông tin máy in (báo sớm hơn thì Firestore tưởng máy in không tồn tại)', async () => {
    const env = setup();
    env.backend.slowPrinter = true;
    await env.bridge.start();
    await env.bridge.command({ type: 'pair', code: 'K7P29QXM' });
    env.backend.printer!.change({ name: 'Quầy thu ngân' }, true);
    await env.bridge.command({ type: 'refresh' });
    expect(env.backend.alive).toHaveLength(0);
    env.backend.printer!.change({ name: 'Quầy thu ngân' }, false);
    expect(env.backend.alive).toHaveLength(1);
  });

  it('máy chủ cắt đường nhận lệnh thì tự nghe lại, không im lặng bỏ lệnh', async () => {
    const { backend, printed } = await paired();
    const first = backend.queue;
    backend.queueFailed!();
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS / 2);
    expect(backend.queue).not.toBe(first);
    await backend.phonePrints('j1', slip());
    await vi.waitFor(() => expect(printed).toHaveLength(1));
  });

  it('báo đang bật mỗi phút để điện thoại hiện Sẵn sàng', async () => {
    const { backend } = await paired();
    const before = backend.alive.length;
    await vi.advanceTimersByTimeAsync(HEARTBEAT_MS * 3);
    expect(backend.alive.length - before).toBe(3);
  });
});

describe('Máy in và căn chỉnh', () => {
  it('ưu tiên TM-T82, không nhầm sang máy in Epson A4; không có máy in nhiệt thì lấy máy đầu tiên', () => {
    expect(pickReceiptPrinter([A4, EPSON])).toBe(EPSON);
    const bill = { name: 'POS-80', displayName: 'POS-80' };
    expect(pickReceiptPrinter([A4, bill])).toBe(bill);
    expect(pickReceiptPrinter([A4])).toBe(A4);
    const xprinter = { name: 'XP-80C', displayName: 'XP-80C' };
    expect(pickReceiptPrinter([A4, xprinter])).toBe(xprinter);
    expect(pickReceiptPrinter([])).toBeUndefined();

    // Không nhận ra máy in nhiệt: có đúng một máy in thật mới tự chọn, kẻo phiếu ra máy in ảnh
    const canon = { name: 'Canon G570', displayName: 'Canon G570' };
    const pdf = { name: 'Microsoft Print to PDF', displayName: 'Microsoft Print to PDF' };
    expect(pickReceiptPrinter([canon, A4])).toBeUndefined();
    expect(pickReceiptPrinter([{ name: 'EPSON XP-800', displayName: 'EPSON XP-800' }, canon])).toBeUndefined();
    expect(pickReceiptPrinter([pdf, A4])).toBe(A4);
  });

  it('đổi máy in và căn lề thì lưu lại; số lẻ tròn về 0,5 mm, tối đa 8 mm; máy in lạ bị bỏ qua', async () => {
    const { bridge, box, disk } = await paired();
    await bridge.command({ type: 'set-printer', name: A4.name });
    await bridge.command({ type: 'set-printer', name: 'khong co' });
    await bridge.command({ type: 'set-calib', shiftMm: -3.3 });
    expect(box.state).toMatchObject({ osPrinter: A4.name, shiftMm: -3.5, longPage: true });
    await bridge.command({ type: 'set-calib', shiftMm: 99 });
    await bridge.command({ type: 'set-calib', longPage: false });
    expect(disk.get('calib')).toEqual({ shiftMm: 8, longPage: false });
    expect(disk.get('osPrinter')).toBe(A4.name);
  });

  it('in thử: dùng căn chỉnh đang chọn; máy in đã rút thì báo', async () => {
    const { bridge, box, printed } = await paired();
    await bridge.command({ type: 'set-calib', longPage: false });
    await bridge.command({ type: 'test-print' });
    expect(printed[0]).toMatchObject({ pageHeightMm: 0, deviceName: EPSON.name });
    expect(box.state?.notice).toContain('Đã gửi bản in thử');
    box.printers = [];
    await bridge.command({ type: 'test-print' });
    expect(box.state).toMatchObject({ testing: false, printerReady: false });
    expect(box.state?.error).toContain('Chưa có máy in');
  });
});

describe('Cửa sổ ẩn chỉ tới đúng máy chủ', () => {
  it('cấu hình máy chủ thật không bị chép thiếu ký tự (thử với máy chủ giả lập không lộ ra)', () => {
    expect(PRODUCTION.apiKey).toMatch(/^AIza[\w-]{35}$/);
    expect(PRODUCTION.appId).toMatch(/^1:\d{12}:web:[0-9a-f]{22}$/);
    expect(ENGINE_HOSTS).toContain(`asia-southeast1-${PRODUCTION.projectId}.cloudfunctions.net`);
  });

  it('chỉ HTTPS tới các máy chủ của app Nhắc việc', () => {
    for (const host of ENGINE_HOSTS) expect(isAllowedEngineUrl(`https://${host}/x?y=1`, false)).toBe(true);
    for (const url of ['http://firestore.googleapis.com/', 'https://firestore.googleapis.com.evil.com/', 'https://evil.com/firestore.googleapis.com', 'https://storage.googleapis.com/', 'http://127.0.0.1:8080/', 'hỏng']) {
      expect(isAllowedEngineUrl(url, false), url).toBe(false);
    }
    expect(engineCsp(false)).not.toContain('127.0.0.1');
  });

  it('khi kiểm thử với máy chủ giả lập thì không tới được máy chủ thật', () => {
    expect(isAllowedEngineUrl('http://127.0.0.1:8080/v1', true)).toBe(true);
    expect(isAllowedEngineUrl('https://firestore.googleapis.com/', true)).toBe(false);
  });

  it('chỉ nhận lệnh đã biết, đúng kiểu dữ liệu', () => {
    expect(parseCommand({ type: 'pair', code: 'K7P2-9QXM', thua: 1 })).toEqual({ type: 'pair', code: 'K7P2-9QXM' });
    expect(parseCommand({ type: 'set-calib', shiftMm: 'x', longPage: true })).toEqual({ type: 'set-calib', shiftMm: undefined, longPage: true });
    expect(parseCommand({ type: 'unpair' })).toEqual({ type: 'unpair' });
    for (const bad of [null, 'pair', {}, { type: 'print' }, { type: 'pair' }, { type: 'set-printer', name: '' }]) expect(parseCommand(bad)).toBeNull();
  });
});

describe('Phần hiển thị', () => {
  it('mã ghép nối', () => {
    expect(formatPairCode('k7p29q')).toBe('K7P2-9Q');
    expect(formatPairCode('K7P2-9QXM-thua')).toBe('K7P2-9QXM');
    expect(isPairCodeComplete('K7P2-9QX')).toBe(false);
    expect(isPairCodeComplete('K7P2-9QXM')).toBe(true);
  });

  it('dòng trạng thái', () => {
    const base = { online: true, printerReady: true, printing: false, osPrinter: 'TM', printers: [{ name: 'TM', displayName: 'Máy in quầy' }] };
    expect(bridgeStatus(base)).toEqual({ tone: 'ok', text: 'Sẵn sàng in ra Máy in quầy' });
    expect(bridgeStatus({ ...base, printing: true }).tone).toBe('busy');
    expect(bridgeStatus({ ...base, online: false }).tone).toBe('danger');
    expect(bridgeStatus({ ...base, printerReady: false }).text).toContain('Không thấy máy in TM');
    expect(bridgeStatus({ ...base, printerReady: false, osPrinter: '' }).text).toBe('Chưa chọn máy in');
  });

  it('căn lề và danh sách máy in', () => {
    expect([shiftText(-2.5), shiftText(0), shiftText(1)]).toEqual(['-2,5 mm', '0,0 mm', '+1,0 mm']);
    expect(printerOptions({ printers: [], osPrinter: '' })).toEqual([{ value: '', label: 'Chưa thấy máy in nào' }]);
    expect(printerOptions({ printers: [A4], osPrinter: EPSON.name })[0].label).toBe('EPSON TM-T82 Receipt (không thấy)');
  });
});
