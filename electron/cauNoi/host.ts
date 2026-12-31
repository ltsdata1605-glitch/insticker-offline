import { BrowserWindow, app, ipcMain, powerMonitor, powerSaveBlocker, session } from 'electron';
import type { IpcMainEvent, IpcMainInvokeEvent, Session } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CauNoiCommand, CauNoiState, CauNoiView, PrinterSummary, SlipPrintRequest } from '../contract';
import { engineCsp, isAllowedEngineUrl, parseCommand } from './policy';
import { SlipPrinter } from './slipPrinter';

/**
 * Cầu nối in chạy trong một cửa sổ ẩn riêng (mã ở cau-noi-in/): giữ kết nối với máy chủ app Nhắc việc, nhận lệnh in phiếu, mở mã rồi in.
 * Cửa sổ này có phiên mạng riêng, chỉ tới được đúng các máy chủ trong policy.ts; giao diện chính vẫn bị chặn mạng như cũ và chỉ
 * nhận trạng thái, gửi lệnh qua main process. Khoá riêng của máy in nằm trong phiên này, không xuất ra được.
 * Máy chưa ghép nối máy in thì không tạo cửa sổ, không ra mạng. Tắt chức năng Trạm in thì ngừng nhận lệnh nhưng vẫn giữ ghép nối.
 */
const SCHEME = 'app';
const HOST = 'cau-noi-in';
const ORIGIN = `${SCHEME}://${HOST}`;
const PARTITION = 'persist:cau-noi-in';
const RESTART_DELAY_MS = 5000;
/** Tắt chức năng lúc đang in: chờ in xong phiếu đó, nhiều nhất chừng này */
const DISABLE_WAIT_MS = 30_000;
const TEST_PRINTER: PrinterSummary = { name: 'PDF (kiểm thử)', displayName: 'PDF (kiểm thử)' };

const OFF: CauNoiState = {
  phase: 'off', pairing: null, online: true, printers: [], osPrinter: '', printerReady: false, shiftMm: 0, longPage: true, printing: false, testing: false, log: [], error: '', notice: '',
};

interface HostOptions {
  /** Địa chỉ giao diện chính, chỉ nơi này được gửi lệnh */
  mainOrigin: string;
  getMainWindow: () => BrowserWindow | null;
  /** Thư mục chứa index.html, engine.js của cửa sổ ẩn */
  engineDir: string;
  preload: string;
  /** Tệp ghi máy này có đang làm cầu nối in không, để mở app lên là nhận lệnh ngay */
  settingsFile: string;
  /** Bài kiểm thử: phiếu ghi ra PDF trong thư mục này, không gửi ra máy in */
  testPrintDir?: string;
}

export class PrintBridgeHost {
  private win: BrowserWindow | null = null;
  private state: CauNoiState = OFF;
  private paired: boolean;
  private enabled: boolean;
  private stopped = false;
  private sessionReady = false;
  private awake: number | null = null;
  private readonly printer: SlipPrinter;
  /** Bài kiểm thử chỉ nối máy chủ giả lập trên chính máy này, không bao giờ tới máy chủ thật */
  private readonly emulator: boolean;

  constructor(private readonly options: HostOptions) {
    this.printer = new SlipPrinter(ORIGIN, options.testPrintDir);
    this.emulator = Boolean(options.testPrintDir);
    const saved = this.readSettings();
    this.paired = saved.paired === true;
    this.enabled = saved.enabled !== false;
  }

  private readSettings(): { paired?: unknown; enabled?: unknown } {
    try {
      return JSON.parse(fs.readFileSync(this.options.settingsFile, 'utf8')) ?? {};
    } catch {
      return {};
    }
  }

  private saveSettings(): void {
    try {
      fs.writeFileSync(this.options.settingsFile, JSON.stringify({ paired: this.paired, enabled: this.enabled }));
    } catch (error) {
      console.error('[Cầu nối in] Không lưu được trạng thái ghép nối', error);
    }
    this.applyAwake();
  }

  private setPaired(paired: boolean): void {
    if (paired === this.paired) return;
    this.paired = paired;
    this.saveSettings();
  }

  private setEnabled(enabled: boolean): void {
    if (enabled === this.enabled) return;
    this.enabled = enabled;
    this.saveSettings();
    if (enabled) {
      if (this.paired) this.start();
    } else {
      void this.whenIdle(DISABLE_WAIT_MS).then(() => {
        if (!this.enabled) this.win?.destroy();
      });
    }
  }

  /** Máy ngủ thì không nhận được lệnh in: đang làm cầu nối thì giữ máy thức (màn hình vẫn tắt được) */
  private applyAwake(): void {
    const want = this.paired && this.enabled && !this.stopped && !this.options.testPrintDir;
    if (want && this.awake === null) {
      this.awake = powerSaveBlocker.start('prevent-app-suspension');
    } else if (!want && this.awake !== null) {
      powerSaveBlocker.stop(this.awake);
      this.awake = null;
    }
  }

  private prepareSessions(): void {
    if (this.sessionReady) return;
    this.sessionReady = true;
    const lock = (target: Session, allow: (url: string) => boolean) => {
      target.protocol.handle(SCHEME, (request) => this.respond(request));
      target.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (details, callback) => {
        const ok = allow(details.url);
        if (!ok) console.warn('[Cầu nối in] Chặn yêu cầu ra mạng', new URL(details.url).host);
        callback({ cancel: !ok });
      });
      target.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
      target.setPermissionCheckHandler(() => false);
    };
    lock(session.fromPartition(PARTITION), (url) => isAllowedEngineUrl(url, this.emulator));
    lock(session.fromPartition(SlipPrinter.PARTITION), () => false);
  }

  private async respond(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const notFound = () => new Response('Không tìm thấy', { status: 404 });
    if (url.host !== HOST) return notFound();
    const printDoc = this.printer.respond(url.pathname);
    if (printDoc) return printDoc;
    const file = { '/': 'index.html', '/engine.js': 'engine.js' }[url.pathname];
    if (!file) return notFound();
    const body = await fs.promises.readFile(path.join(this.options.engineDir, file), 'utf8');
    return new Response(body, {
      headers: {
        'content-type': file.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/html; charset=utf-8',
        'content-security-policy': engineCsp(this.emulator),
      },
    });
  }

  /** Khởi động phần chạy nền (nếu chưa chạy) */
  start(): void {
    if (this.win || this.stopped || !this.enabled) return;
    this.prepareSessions();
    this.setState({ ...OFF, phase: 'starting' });
    const win = new BrowserWindow({
      show: false,
      width: 400,
      height: 300,
      title: 'Tools: Cầu nối in (chạy nền)',
      skipTaskbar: true,
      webPreferences: {
        partition: PARTITION,
        preload: this.options.preload,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        spellcheck: false,
        // Cửa sổ ẩn vẫn phải nhận lệnh in ngay
        backgroundThrottling: false,
      },
    });
    this.win = win;
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    // Phần chạy nền bị sập: tự mở lại, kẻo máy in im lặng ngừng nhận lệnh mà không ai biết
    win.webContents.on('render-process-gone', (_event, details) => {
      console.error(`[Cầu nối in] Phần chạy nền bị sập (${details.reason}), sẽ mở lại`);
      if (!win.isDestroyed()) win.destroy();
    });
    win.on('closed', () => {
      if (this.win !== win) return;
      this.win = null;
      this.setState(OFF);
      if (this.paired && this.enabled && !this.stopped) setTimeout(() => this.start(), RESTART_DELAY_MS);
    });
    void win.loadURL(`${ORIGIN}/`);
  }

  /** Cửa sổ chính đã đóng hẳn hoặc app sắp thoát: cửa sổ ẩn không được giữ app chạy tiếp */
  stop(): void {
    this.stopped = true;
    this.applyAwake();
    const { win } = this;
    this.win = null;
    if (win && !win.isDestroyed()) win.destroy();
  }

  /** Chờ in xong phiếu đang in rồi mới cài bản mới. Quá hạn thì thôi chờ, để lỗi máy in không chặn cập nhật. */
  async whenIdle(timeoutMs: number): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while ((this.state.printing || this.state.testing) && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 200));
  }

  private setState(state: CauNoiState): void {
    this.state = state;
    if (state.phase === 'paired') this.setPaired(true);
    if (state.phase === 'unpaired') this.setPaired(false);
    this.options.getMainWindow()?.webContents.send('caunoi:state', this.view());
  }

  private view(): CauNoiView {
    return { ...this.state, paired: this.paired };
  }

  private assertMain(event: IpcMainInvokeEvent): void {
    if (event.sender !== this.options.getMainWindow()?.webContents || !(event.senderFrame?.url ?? '').startsWith(`${this.options.mainOrigin}/`)) {
      throw new Error('Nguồn gọi không hợp lệ');
    }
  }

  private isEngine(event: IpcMainInvokeEvent | IpcMainEvent): boolean {
    return Boolean(this.win) && event.sender === this.win?.webContents && (event.senderFrame?.url ?? '').startsWith(`${ORIGIN}/`);
  }

  private assertEngine(event: IpcMainInvokeEvent): void {
    if (!this.isEngine(event)) throw new Error('Nguồn gọi không hợp lệ');
  }

  register(): void {
    ipcMain.handle('caunoi:get-state', (event) => {
      this.assertMain(event);
      return this.view();
    });
    ipcMain.handle('caunoi:open', (event) => {
      this.assertMain(event);
      this.start();
      return this.view();
    });
    ipcMain.handle('caunoi:set-enabled', (event, enabled: unknown) => {
      this.assertMain(event);
      if (typeof enabled === 'boolean') this.setEnabled(enabled);
    });
    ipcMain.handle('caunoi:send', (event, raw: unknown) => {
      this.assertMain(event);
      const command: CauNoiCommand | null = parseCommand(raw);
      if (command) this.win?.webContents.send('caunoi-engine:command', command);
    });

    ipcMain.handle('caunoi-engine:info', (event) => {
      this.assertEngine(event);
      return { appVersion: app.getVersion(), deviceName: os.hostname().replace(/\.local$/, '').slice(0, 60), platform: process.platform, emulator: this.emulator };
    });
    ipcMain.handle('caunoi-engine:printers', async (event): Promise<PrinterSummary[]> => {
      this.assertEngine(event);
      if (this.options.testPrintDir) return [TEST_PRINTER];
      return (await event.sender.getPrintersAsync()).map((p) => ({ name: p.name, displayName: p.displayName || p.name }));
    });
    ipcMain.handle('caunoi-engine:print', (event, request: SlipPrintRequest) => {
      this.assertEngine(event);
      return this.printer.print(request);
    });
    ipcMain.on('caunoi-engine:state', (event, state: CauNoiState) => {
      if (this.isEngine(event)) this.setState(state);
    });

    powerMonitor.on('resume', () => this.win?.webContents.send('caunoi-engine:resume'));
    app.on('before-quit', () => {
      this.stopped = true;
    });
    this.applyAwake();
    if (this.paired) this.start();
  }
}
