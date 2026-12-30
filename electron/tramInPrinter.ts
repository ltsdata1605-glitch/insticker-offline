import { BrowserWindow } from 'electron';
import type { Session, WebContentsPrintOptions } from 'electron';
import type { PrinterSummary } from './contract';

/** Máy in của trạm. Bài kiểm thử thay bằng máy in giả, để không bao giờ in ra giấy thật. */
export interface PrintDevice {
  list(): Promise<PrinterSummary[]>;
  /** `ok` là hệ điều hành đã nhận bản in; `timeout` là không trả lời, chưa chắc đã ra giấy hay chưa */
  print(request: PrintRequest): Promise<{ result: 'ok' | 'failed' | 'timeout'; reason?: string }>;
}

export interface PrintRequest {
  url: string;
  printer: string;
  /** Khổ giấy (mm), null là theo cài đặt của máy in */
  paper: readonly [number, number] | null;
}

export const NO_PRINTER: PrintDevice = {
  list: async () => [],
  print: async () => ({ result: 'failed' }),
};

const PRINT_TIMEOUT_MS = 180_000;
const LOAD_TIMEOUT_MS = 60_000;
/** Chrome còn chuyển nốt dữ liệu sang hàng đợi in sau khi báo xong */
const CLOSE_DELAY_MS = 3000;

// Ảnh phải giải nén xong mới in, thiếu một ảnh là hỏng cả tờ giấy ảnh
const READY_SCRIPT = `Promise.all([...document.images].map((image) => image.decode())).then(() => true, () => false)`;

const timeout = <T>(ms: number, value: T) => new Promise<T>((resolve) => { setTimeout(() => resolve(value), ms); });

export class SystemPrinter implements PrintDevice {
  constructor(
    private readonly getPrintSession: () => Session,
    private readonly getOwner: () => BrowserWindow | null,
  ) {}

  private hiddenWindow(): BrowserWindow {
    const win = new BrowserWindow({
      show: false,
      width: 1000,
      height: 800,
      webPreferences: { session: this.getPrintSession(), sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    return win;
  }

  async list(): Promise<PrinterSummary[]> {
    const owner = this.getOwner();
    const win = owner ?? this.hiddenWindow();
    try {
      return (await win.webContents.getPrintersAsync()).map((printer) => ({ name: printer.name, displayName: printer.displayName || printer.name }));
    } finally {
      if (!owner) win.destroy();
    }
  }

  async print({ url, printer, paper }: PrintRequest): ReturnType<PrintDevice['print']> {
    const win = this.hiddenWindow();
    let sent = false;
    try {
      const ready = await Promise.race([
        win.loadURL(url).then(() => win.webContents.executeJavaScript(READY_SCRIPT) as Promise<boolean>),
        timeout(LOAD_TIMEOUT_MS, false),
      ]);
      if (!ready) return { result: 'failed', reason: 'Không mở được ảnh của bản in.' };
      const options: WebContentsPrintOptions = {
        silent: true,
        printBackground: true,
        color: true,
        margins: { marginType: 'none' },
        deviceName: printer,
        ...(paper ? { pageSize: { width: Math.round(paper[0] * 1000), height: Math.round(paper[1] * 1000) } } : { usePrinterDefaultPageSize: true }),
      };
      sent = true;
      return await Promise.race([
        new Promise<{ result: 'ok' | 'failed'; reason?: string }>((resolve) => {
          win.webContents.print(options, (ok, failure) => resolve(ok ? { result: 'ok' } : { result: 'failed', reason: failure }));
        }),
        timeout(PRINT_TIMEOUT_MS, { result: 'timeout' as const }),
      ]);
    } finally {
      setTimeout(() => { if (!win.isDestroyed()) win.destroy(); }, sent ? CLOSE_DELAY_MS : 0);
    }
  }
}
