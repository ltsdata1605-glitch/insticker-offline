import { BrowserWindow } from 'electron';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { SlipPrintRequest, SlipPrintResult } from '../contract';

// In phiếu im lặng (không hộp thoại) ra máy in nhiệt khổ 80 mm. Dựng trang trong cửa sổ ẩn (phiên riêng, không ra mạng), chờ phông, đo
// chiều cao thật rồi đặt khổ giấy để máy cắt ngay sau phiếu. Khác printJobs.ts: không có xem trước, không giữ lại bản in nào.

const PX_PER_MM = 96 / 25.4;
/** Chừa thêm chút chiều cao để phần cuối phiếu không bị đẩy sang trang sau */
const SLACK_MM = 2;
const FONT_WAIT_MS = 8000;
const PRINT_TIMEOUT_MS = 45_000;
const MAX_SHIFT_MM = 10;
/** Phiếu do điện thoại gửi tới: không cho chạy script, không nạp gì ngoài phông và ảnh nhúng sẵn */
const DOC_CSP = "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'";

const errorText = (reason: string): string => {
  if (/cancel/i.test(reason)) return 'Lệnh in bị huỷ trên laptop';
  if (/invalid deviceName|no printer/i.test(reason)) return 'Không tìm thấy máy in đã chọn trên laptop';
  return `Máy in báo lỗi: ${reason || 'không rõ'}`;
};

export class SlipPrinter {
  static readonly PARTITION = 'cau-noi-in-ban-in';
  private readonly docs = new Map<string, string>();
  private queue: Promise<unknown> = Promise.resolve();

  /** testDir: bài kiểm thử ghi phiếu ra PDF thay vì máy in */
  constructor(private readonly origin: string, private readonly testDir?: string) {}

  respond(pathname: string): Response | null {
    const id = pathname.match(/^\/__print\/([0-9a-f-]+)\.html$/)?.[1];
    if (!id) return null;
    const html = this.docs.get(id);
    // Nạp một lần rồi xoá ngay: thông tin khách không nằm lại trong bộ nhớ app
    this.docs.delete(id);
    if (html === undefined) return new Response(null, { status: 404 });
    return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': DOC_CSP, 'cache-control': 'no-store' } });
  }

  /** Mỗi lần in một phiếu, phiếu sau chờ phiếu trước */
  print(request: SlipPrintRequest): Promise<SlipPrintResult> {
    const result = this.queue.then(() => this.printOne(request));
    this.queue = result.catch(() => undefined);
    return result;
  }

  private async printOne(request: SlipPrintRequest): Promise<SlipPrintResult> {
    const id = randomUUID();
    const win = new BrowserWindow({
      show: false,
      width: 600,
      height: 900,
      webPreferences: { partition: SlipPrinter.PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    });
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    // Phải chèn vào chính tài liệu: quy tắc @page chèn bằng insertCSS không có tác dụng khi in
    const addStyle = (css: string) =>
      win.webContents.executeJavaScript(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(css)}; document.head.appendChild(s); })()`);
    try {
      this.docs.set(id, String(request.html));
      await win.loadURL(`${this.origin}/__print/${id}.html`);
      const shift = Math.max(-MAX_SHIFT_MM, Math.min(MAX_SHIFT_MM, Number(request.shiftMm) || 0));
      if (shift) await addStyle(`.slip { margin-left: ${shift}mm !important; }`);
      const heightPx = (await win.webContents.executeJavaScript(`(async () => {
        await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, ${FONT_WAIT_MS}))]);
        return (document.querySelector('.slip') || document.body).getBoundingClientRect().height;
      })()`)) as number;
      const fitMm = Math.ceil(heightPx / PX_PER_MM) + SLACK_MM;
      const heightMm = Math.max(Number(request.pageHeightMm) || 0, fitMm);
      const widthMm = Number(request.widthMm) || 80;
      await addStyle(`@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`);

      if (this.testDir) {
        const pdf = await win.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
        fs.mkdirSync(this.testDir, { recursive: true });
        fs.writeFileSync(path.join(this.testDir, `${Date.now()}-${id.slice(0, 8)}.pdf`), pdf);
        return { ok: true };
      }

      if (!request.deviceName) return { ok: false, error: 'Chưa chọn máy in trên laptop' };
      return await new Promise<SlipPrintResult>((resolve) => {
        const timer = setTimeout(() => resolve({ ok: false, error: 'Máy in không phản hồi' }), PRINT_TIMEOUT_MS);
        win.webContents.print(
          {
            silent: true,
            deviceName: request.deviceName,
            printBackground: true,
            copies: 1,
            margins: { marginType: 'none' },
            pageSize: { width: widthMm * 1000, height: heightMm * 1000 },
          },
          (success, reason) => {
            clearTimeout(timer);
            resolve(success ? { ok: true } : { ok: false, error: errorText(reason) });
          },
        );
      });
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) };
    } finally {
      this.docs.delete(id);
      if (!win.isDestroyed()) win.destroy();
    }
  }
}
