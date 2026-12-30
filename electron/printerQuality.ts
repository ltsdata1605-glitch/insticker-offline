import type { TramInOption, TramInPaper, TramInQuality, TramInQualityKind } from './contract';
import { bestQuality, optionId, readOptions } from './printSchema';
import type { PrintFeature, SchemaOption } from './printSchema';

/** Phần nói chuyện với driver, tách ra để bài kiểm thử thay được */
export interface PrinterDriver {
  readDevMode(printer: string): Buffer;
  applyDevMode(printer: string, devMode: Buffer): Buffer;
  describePrinter(printer: string, devMode: Buffer): { capabilities: string; ticket: string };
  changeDevMode(printer: string, devMode: Buffer, feature: PrintFeature, option: Pick<SchemaOption, 'ns' | 'name'>): Buffer;
  openPreferences(printer: string): Promise<Buffer>;
}

/** Tên máy in → khổ giấy trong khay (hoặc '*' là lần đặt gần nhất) → khối cài đặt của driver, dạng base64 */
export type SavedQuality = Record<string, Record<string, string>>;

const FEATURES: Record<TramInQualityKind, PrintFeature> = { media: 'PageMediaType', quality: 'PageOutputQuality' };
const LAST_USED = '*';
const ALREADY_BEST = /^(High|Photographic)$/;

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/**
 * Loại giấy và chất lượng in của trạm. App giữ riêng cho từng máy in và từng khổ giấy trong khay, nạp lại trước mỗi lần in.
 * Khổ chưa đặt riêng thì dùng bản đặt gần nhất. Chỉ có trên Windows; máy khác thì in theo cài đặt của hệ điều hành.
 */
export class PrinterQuality {
  private driver: PrinterDriver | null = null;
  private loading: Promise<void> | null = null;
  private dialogOpen = false;

  constructor(
    private readonly saved: SavedQuality,
    private readonly save: () => void,
    private readonly loadDriver: (() => Promise<PrinterDriver>) | null = process.platform === 'win32' ? () => import('./windowsPrinter') : null,
  ) {}

  get available(): boolean {
    return this.loadDriver !== null;
  }

  get(printer: string, tray: TramInPaper): Promise<TramInQuality> {
    return this.run(printer, (driver) => {
      const kept = this.find(printer, tray);
      if (kept) return kept;
      // Lần đầu với máy in này: đặt sẵn chất lượng cao nhất rồi giữ lại
      const current = driver.readDevMode(printer);
      const { capabilities, ticket } = driver.describePrinter(printer, current);
      const best = bestQuality(readOptions(capabilities, 'PageOutputQuality'));
      const now = readOptions(ticket, 'PageOutputQuality')[0]?.name ?? '';
      if (!best || ALREADY_BEST.test(now)) return this.keep(printer, tray, current);
      try {
        return this.keep(printer, tray, driver.changeDevMode(printer, current, 'PageOutputQuality', best));
      } catch {
        return this.keep(printer, tray, current); // driver không cho đổi: giữ đúng cài đặt đang có
      }
    });
  }

  set(printer: string, tray: TramInPaper, kind: TramInQualityKind, id: string): Promise<TramInQuality> {
    return this.run(printer, (driver) => {
      const base = this.find(printer, tray) ?? driver.readDevMode(printer);
      const option = readOptions(driver.describePrinter(printer, base).capabilities, FEATURES[kind]).find((item) => optionId(item) === id);
      if (!option) throw new Error('máy in không còn lựa chọn này');
      return this.keep(printer, tray, driver.changeDevMode(printer, base, FEATURES[kind], option));
    });
  }

  openDialog(printer: string, tray: TramInPaper): Promise<TramInQuality> {
    return this.run(printer, async (driver) => {
      if (this.dialogOpen) throw new Error('bảng cài đặt đang mở');
      this.dialogOpen = true;
      try {
        const kept = this.find(printer, tray);
        if (kept) driver.applyDevMode(printer, kept);
        return this.keep(printer, tray, await driver.openPreferences(printer));
      } finally {
        this.dialogOpen = false;
      }
    });
  }

  /**
   * Nạp cài đặt đang giữ ngay trước khi in; máy in chưa có cài đặt nào thì đặt sẵn chất lượng cao nhất. Không nạp được thì vẫn in,
   * trạm sẽ báo để chọn lại.
   */
  async applyBeforePrint(printer: string, tray: TramInPaper): Promise<'none' | 'ok' | 'failed'> {
    if (!this.loadDriver) return 'none';
    if (!this.find(printer, tray)) await this.get(printer, tray);
    const kept = this.find(printer, tray);
    if (!kept) return 'none';
    try {
      (await this.load()).applyDevMode(printer, kept);
      return 'ok';
    } catch (error) {
      console.error('[Trạm in] Không nạp được cài đặt máy in đã lưu', error);
      return 'failed';
    }
  }

  private find(printer: string, tray: TramInPaper): Buffer | null {
    const own = Object.hasOwn(this.saved, printer) ? this.saved[printer] : undefined;
    const value = own?.[tray] ?? own?.[LAST_USED];
    return typeof value === 'string' ? Buffer.from(value, 'base64') : null;
  }

  private keep(printer: string, tray: TramInPaper, devMode: Buffer): Buffer {
    const value = devMode.toString('base64');
    this.saved[printer] = { ...(Object.hasOwn(this.saved, printer) ? this.saved[printer] : {}), [tray]: value, [LAST_USED]: value };
    this.save();
    return devMode;
  }

  private async load(): Promise<PrinterDriver> {
    if (!this.loadDriver) throw new Error('máy này không hỗ trợ');
    this.loading ??= this.loadDriver().then((driver) => { this.driver = driver; });
    await this.loading;
    return this.driver as PrinterDriver;
  }

  private async run(printer: string, work: (driver: PrinterDriver) => Buffer | Promise<Buffer>): Promise<TramInQuality> {
    if (!printer) return { ok: false, message: 'Chưa chọn máy in.' };
    try {
      const driver = await this.load();
      const devMode = await work(driver);
      const { capabilities, ticket } = driver.describePrinter(printer, devMode);
      const read = (feature: PrintFeature): { options: TramInOption[]; current: string } => {
        const options = readOptions(capabilities, feature).map((option) => ({ id: optionId(option), label: option.label }));
        const [now] = readOptions(ticket, feature);
        const current = now ? optionId(now) : '';
        return { options, current: options.some((option) => option.id === current) ? current : '' };
      };
      const media = read('PageMediaType');
      const quality = read('PageOutputQuality');
      return { ok: true, media: media.options, mediaId: media.current, quality: quality.options, qualityId: quality.current };
    } catch (error) {
      return { ok: false, message: `Chưa đọc được cài đặt của máy in (${message(error)}). Trạm vẫn in theo cài đặt trong Windows.` };
    }
  }
}
