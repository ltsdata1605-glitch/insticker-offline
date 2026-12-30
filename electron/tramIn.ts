import { nativeImage } from 'electron';
import type { BrowserWindow, Session } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import type {
  TramInDone, TramInJob, TramInLink, TramInPaper, TramInPreview, TramInPreviewImage, TramInPrinter, TramInQuality, TramInQualityKind,
  TramInResult, TramInSettings, TramInState,
} from './contract';
import { PrinterQuality } from './printerQuality';
import { TramInApi, TramInApiError } from './tramInApi';
import {
  JOB_ID, TRAM_IN_PAPERS, buildPrintHtml, buildTestHtml, expiredJobs, imageType, isTramInPaper, isVirtualPrinter, orderQueue,
  paperLabel, paperOf, parseQueue, pickNext, placeImage,
} from './tramInModel';
import type { JobLayout, QueuedJob } from './tramInModel';
import { NO_PRINTER, SystemPrinter } from './tramInPrinter';
import type { PrintDevice } from './tramInPrinter';
import { TramInStore } from './tramInStore';
import type { PrintedJob } from './tramInStore';

interface TramInOptions {
  origin: string;
  dataDir: string;
  getPrintSession: () => Session;
  getMainWindow: () => BrowserWindow | null;
  onState: (state: TramInState) => void;
  notify: (title: string, body: string) => void;
  /** Bài kiểm thử: không in ra máy in thật, máy chủ có thể là địa chỉ 127.0.0.1 */
  isTest: boolean;
}

const TICK_MS = 60_000;
const PING_MS = 20_000;
const SILENT_MS = 50_000;
const MAX_RETRY_MS = 20_000;
const PRINTERS_FRESH_MS = 20_000;
/** Tải lâu hơn mức này thì giữ bản in thêm một lượt, kẻo hết 3 phút máy khác lấy mất */
const RECLAIM_AFTER_MS = 60_000;
const STATE_DELAY_MS = 60;
/** Trong lúc máy in bận, tải sẵn chừng này bản kế tiếp */
const PREFETCH_JOBS = 2;
const THUMB_WIDTH = 240;

const TEST_ID = 'in-thu';
// Bản in là ảnh của khách, không có gì khác. Không cho chạy script hay tải từ nơi khác.
const DOC_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'";

const NO_PRINTER_FOUND = 'Máy này chưa cài máy in nào. Cài máy in trong hệ điều hành rồi quay lại đây.';
const PICK_PRINTER = 'Máy này có nhiều máy in. Chọn máy in ảnh ở mục Máy in.';
const PRINTER_MISSING = 'Không thấy máy in đã chọn. Kiểm tra máy in đã bật và cắm dây, hoặc chọn máy khác.';
const PRINTER_VIRTUAL = 'Đây là máy in ảo, không ra giấy. Chọn máy in khác.';
const PRINT_REFUSED = 'Máy in không nhận bản in. Kiểm tra máy in đã bật và cắm dây.';
const OFFLINE = 'Chưa nối được máy chủ. Kiểm tra mạng rồi thử lại.';

/** Lỗi có câu báo dành cho người dùng */
class StationError extends Error {}
/** Chưa có máy in để in: mọi bản cùng kẹt vì một lý do nên chỉ báo một lần */
class NoPrinterError extends StationError {}

const customer = (name: string): string => name || 'Khách';
const seconds = (from: number): number => (Date.now() - from) / 1000;
const statusOf = (error: unknown): number | null => (error instanceof TramInApiError ? error.status : null);

interface CurrentJob {
  id: string;
  status: 'downloading' | 'printing';
  percent?: number;
}

/**
 * Trạm in: nhận bản in từ điện thoại qua máy chủ, in lần lượt ra máy in của máy này. Chạy trong main process nên vẫn in khi cửa sổ
 * đang ẩn. Chưa nhập mã nhân viên thì không nối đi đâu cả.
 */
export class TramIn {
  /** Máy in đang dùng. Bài kiểm thử gán máy in giả vào đây. */
  device: PrintDevice;
  readonly systemPrinter: SystemPrinter;

  private readonly store: TramInStore;
  private readonly api: TramInApi;
  private readonly quality: PrinterQuality;

  private link: TramInLink = 'off';
  private socket: WebSocket | null = null;
  /** Tăng mỗi lần ngắt: kết quả của lần nối cũ về muộn thì bỏ */
  private linkTurn = 0;
  private connecting = false;
  private retries = 0;
  private retryTimer: NodeJS.Timeout | null = null;

  private queue: QueuedJob[] = [];
  /** Tăng mỗi khi có bản mới báo thẳng qua kênh: danh sách hỏi từ trước đó thiếu bản này nên phải hỏi lại */
  private queueTurn = 0;
  private done: PrintedJob[] = [];
  private pinned: string[] = [];
  private readonly forced = new Set<string>();
  private readonly errors = new Map<string, string>();
  private readonly told = new Set<string>();
  private current: CurrentJob | null = null;

  private printers: TramInPrinter[] = [];
  private printersAt = 0;
  private printersLoading: Promise<void> | null = null;
  private qualityFailed = false;

  /** Mỗi lúc chỉ một việc dùng máy in: in từ danh sách, in lại, in thử */
  private lock: Promise<unknown> = Promise.resolve();
  private lockHolders = 0;
  private looping = false;
  private loopAgain = false;
  private paused = false;
  private readonly downloads = new Map<string, Promise<void>>();
  private stateTimer: NodeJS.Timeout | null = null;
  private testTray: TramInPaper = 'A4';

  constructor(private readonly options: TramInOptions) {
    this.store = new TramInStore(options.dataDir);
    this.api = new TramInApi(options.isTest);
    this.api.code = this.settings.code;
    this.api.machine = this.settings.machine;
    this.quality = new PrinterQuality(this.settings.quality, () => this.store.saveSettings());
    this.systemPrinter = new SystemPrinter(options.getPrintSession, options.getMainWindow);
    this.device = options.isTest ? NO_PRINTER : this.systemPrinter;
  }

  private get settings() {
    return this.store.settings;
  }

  private get active(): boolean {
    return Boolean(this.settings.code) && this.settings.enabled && this.link !== 'bad-code';
  }

  start(): void {
    this.done = this.store.loadJobs();
    this.purgeOld();
    this.store.saveSettings(); // giữ mã riêng của máy từ lần chạy đầu
    setInterval(() => this.tick(), TICK_MS);
    if (this.active) void this.refreshPrinters();
    this.connect();
  }

  /** Máy vừa thức dậy hoặc vừa có mạng lại: nối ngay, không chờ hết giờ thử lại */
  wake(): void {
    if (!this.active) return;
    this.disconnect();
    this.connect();
  }

  /** Cửa sổ chính được mở ra trước: người dùng có thể vừa cắm máy in */
  focus(): void {
    if (this.active) void this.refreshPrinters().then(() => this.run());
  }

  // ---------- Trạng thái cho giao diện ----------

  getState(): TramInState {
    const { settings } = this;
    return {
      link: this.link,
      hasCode: Boolean(settings.code),
      tray: settings.tray,
      printer: settings.printer,
      printers: this.printers,
      printerProblem: this.printerProblem(),
      pageSize: settings.pageSize,
      queue: orderQueue(this.queue, this.pinned).map((job) => this.describeJob(job)),
      done: this.done.filter((job) => job.id !== this.current?.id).map((job) => this.describeDone(job)),
      busy: this.lockHolders > 0,
      qualityAvailable: this.quality.available,
      qualityFailed: this.qualityFailed,
    };
  }

  private describeJob(job: QueuedJob): TramInJob {
    const now = this.current?.id === job.id ? this.current : null;
    const problem = this.errors.get(job.id);
    const paper = paperOf(job.bo.giay);
    const status = now ? now.status
      : job.ban ? 'other-machine'
        : problem ? 'error'
          : paper === this.settings.tray || this.forced.has(job.id) ? 'waiting' : 'wrong-paper';
    return {
      id: job.id,
      name: job.ten,
      kind: job.bo.loai,
      createdAt: job.tao,
      paper,
      paperLabel: paperLabel(job.bo.giay),
      sheets: job.bo.trang.length,
      bytes: job.dai,
      status,
      percent: now?.percent,
      message: status === 'error' ? problem : undefined,
    };
  }

  private describeDone(job: PrintedJob): TramInDone {
    return {
      id: job.id,
      name: job.ten,
      kind: job.bo.loai,
      at: job.luc,
      paperLabel: paperLabel(job.bo.giay),
      sheets: job.bo.trang.length,
      printer: job.printer,
      downloadSeconds: job.downloadSeconds,
      printSeconds: job.printSeconds,
      interrupted: job.unsure,
      paper: job.bo.giay,
      border: job.bo.vien,
      firstPage: this.pageImages(job.id, job.bo, 0, 'nho-'),
    };
  }

  private pageImages(id: string, bo: JobLayout, page: number, prefix = ''): TramInPreviewImage[] {
    return bo.trang[page].map((q) => ({ src: `${this.options.origin}/__tram/${id}/${prefix}${q.x}`, ...placeImage(q, bo.giay) }));
  }

  /** Gộp các thay đổi sát nhau thành một lần gửi */
  private changed(): void {
    this.stateTimer ??= setTimeout(() => {
      this.stateTimer = null;
      this.options.onState(this.getState());
    }, STATE_DELAY_MS);
  }

  private setLink(link: TramInLink): void {
    if (this.link === link) return;
    this.link = link;
    this.changed();
  }

  /** Báo một lần cho mỗi việc, để không lặp lại mỗi phút */
  private tellOnce(key: string, title: string, body: string): void {
    if (this.told.has(key)) return;
    this.told.add(key);
    this.options.notify(title, body);
  }

  // ---------- Nối máy chủ ----------

  private connect(): void {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    if (!this.active || this.socket || this.connecting) return;
    if (this.link === 'off') this.setLink('connecting');
    const turn = this.linkTurn;
    this.connecting = true;
    this.api.openSocket().then(
      (socket) => {
        if (turn !== this.linkTurn) {
          socket.close();
          return;
        }
        this.connecting = false;
        this.listen(socket, turn);
      },
      (error) => {
        if (turn !== this.linkTurn) return;
        this.connecting = false;
        if (statusOf(error) === 401) this.rejectCode();
        else this.lost(turn);
      },
    );
  }

  private listen(socket: WebSocket, turn: number): void {
    this.socket = socket;
    let lastHeard = Date.now();
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      clearInterval(ping);
      if (this.socket === socket) this.socket = null;
      try {
        socket.close();
      } catch {
        // Kênh đã đóng
      }
      this.lost(turn);
    };
    const ping = setInterval(() => {
      if (Date.now() - lastHeard > SILENT_MS) end();
      else if (socket.readyState === WebSocket.OPEN) socket.send('ping');
    }, PING_MS);
    socket.addEventListener('open', () => {
      this.retries = 0;
      this.errors.clear();
      this.setLink('online');
      void this.loadQueue();
    });
    socket.addEventListener('message', (event) => {
      lastHeard = Date.now();
      if (event.data === 'pong' || turn !== this.linkTurn) return;
      let news: { moi?: unknown; viec?: unknown; xoa?: unknown; co?: unknown };
      try {
        news = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (news?.moi) {
        if (!this.receive(news.viec)) void this.loadQueue();
      } else if (Array.isArray(news?.co)) {
        this.api.fetchEarly(news.co[0], news.co[1]);
        void this.refreshPrinters(); // hỏi máy in trước, tới lúc in khỏi chờ
      } else if (typeof news?.xoa === 'string') {
        if (news.xoa !== this.current?.id) this.dropFromQueue(news.xoa);
      }
    });
    socket.addEventListener('close', end);
    socket.addEventListener('error', end);
  }

  /** Mất kênh nhận tin: hẹn nối lại, trong lúc đó vẫn hỏi danh sách qua đường thường (có mạng chặn WebSocket) */
  private lost(turn: number): void {
    if (turn !== this.linkTurn || !this.active) return;
    this.retries += 1;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.connect(), Math.min(MAX_RETRY_MS, 1000 * 2 ** (this.retries - 1)));
    void this.loadQueue();
  }

  private disconnect(): void {
    this.linkTurn += 1;
    this.connecting = false;
    this.retries = 0;
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const { socket } = this;
    this.socket = null;
    socket?.close();
  }

  private stopLink(link: 'off' | 'bad-code'): void {
    this.disconnect();
    this.api.dropAllEarly();
    this.queue = [];
    this.setLink(link);
    this.changed();
  }

  private rejectCode(): void {
    this.stopLink('bad-code');
    this.tellOnce('ma', 'Trạm in đã ngừng', 'Mã nhân viên không còn đúng. Mở Tools, vào Trạm in và nhập lại mã.');
  }

  /** Bản mới báo kèm đủ thông tin thì vào danh sách ngay, khỏi hỏi lại máy chủ */
  private receive(raw: unknown): boolean {
    const [job] = parseQueue({ viec: [raw] }) ?? [];
    if (!job) return false;
    this.queueTurn += 1;
    const known = this.settings.settled.includes(job.id) || [...this.queue, ...this.done].some((item) => item.id === job.id);
    if (known) return true;
    this.queue = [...this.queue, job];
    this.tellAboutWaiting();
    this.changed();
    void this.run();
    return true;
  }

  private async loadQueue(): Promise<boolean> {
    if (!this.active) return false;
    const turn = this.linkTurn;
    const { queueTurn } = this;
    let list: QueuedJob[];
    try {
      list = await this.api.queue();
    } catch (error) {
      if (turn !== this.linkTurn) return false;
      if (statusOf(error) === 401) this.rejectCode();
      else if (!this.socket) this.setLink('offline');
      return false;
    }
    if (turn !== this.linkTurn) return false;
    if (queueTurn !== this.queueTurn) return this.loadQueue();
    // Bản đã in (kể cả in dở lúc app tắt) mà còn trên máy chủ thì xoá, không in lần nữa
    for (const job of list) {
      if (job.id !== this.current?.id && this.done.some((printed) => printed.id === job.id)) this.settle(job.id);
    }
    const waiting = list.filter((job) => !this.settings.settled.includes(job.id));
    for (const old of this.queue) {
      if (!waiting.some((job) => job.id === old.id)) this.cleanUpJob(old.id);
    }
    this.queue = waiting;
    this.pinned = this.pinned.filter((id) => waiting.some((job) => job.id === id));
    this.settings.settled.filter((id) => !list.some((job) => job.id === id)).forEach((id) => this.unsettle(id));
    for (const id of this.settings.settled) void this.removeFromServer(id);
    this.setLink('online');
    this.tellAboutWaiting();
    this.changed();
    void this.run();
    return true;
  }

  private dropFromQueue(id: string): void {
    this.api.dropEarly(id);
    if (!this.queue.some((job) => job.id === id)) return;
    this.queue = this.queue.filter((job) => job.id !== id);
    this.cleanUpJob(id);
    this.changed();
  }

  /** Bản không còn chờ nữa: bỏ các dấu của nó và ảnh đã tải để xem trước */
  private cleanUpJob(id: string): void {
    this.api.dropEarly(id);
    this.pinned = this.pinned.filter((item) => item !== id);
    this.forced.delete(id);
    this.errors.delete(id);
    if (this.current?.id !== id && !this.done.some((job) => job.id === id)) void this.store.removeJob(id);
  }

  /** Ghi nhớ là bản này xong rồi, trước khi xoá trên máy chủ: mất mạng hay tắt app cũng không in lại */
  private settle(id: string): void {
    if (this.settings.settled.includes(id)) return;
    this.settings.settled.push(id);
    this.store.saveSettings();
  }

  private unsettle(id: string): void {
    this.settings.settled = this.settings.settled.filter((item) => item !== id);
    this.store.saveSettings();
  }

  private readonly removing = new Set<string>();
  private async removeFromServer(id: string): Promise<boolean> {
    if (this.removing.has(id)) return true;
    this.removing.add(id);
    try {
      await this.api.remove(id);
      return true;
    } catch {
      return false; // còn trong settled, lần lấy danh sách sau sẽ xoá tiếp
    } finally {
      this.removing.delete(id);
    }
  }

  private tellAboutWaiting(): void {
    const stuck = this.queue.filter((job) => {
      if (this.told.has(`cho:${job.id}`)) return false;
      return this.describeJob(job).status === 'wrong-paper';
    });
    stuck.forEach((job) => this.told.add(`cho:${job.id}`));
    if (stuck.length === 0) return;
    const [first] = stuck;
    const what = `${customer(first.ten)}: ${first.bo.trang.length} tờ ${paperLabel(first.bo.giay)}`;
    this.options.notify('Có bản in chờ đổi giấy', stuck.length === 1 ? `${what}. Đổi giấy trong khay rồi chọn lại khổ trong Trạm in.` : `${stuck.length} bản đang chờ trong Trạm in.`);
  }

  private tick(): void {
    this.purgeOld();
    if (!this.active) return;
    this.errors.clear(); // bản lỗi được thử lại mỗi phút
    void this.refreshPrinters(true).then(() => this.loadQueue());
  }

  private purgeOld(): void {
    this.api.dropOldEarly();
    const old = expiredJobs(this.done, Date.now());
    if (old.length === 0) return;
    this.done = this.done.filter((job) => !old.includes(job));
    old.forEach((job) => void this.store.removeJob(job.id));
    this.changed();
  }

  // ---------- Máy in ----------

  private refreshPrinters(force = false): Promise<void> {
    if (!force && Date.now() - this.printersAt < PRINTERS_FRESH_MS) return Promise.resolve();
    this.printersLoading ??= this.device.list().then((list) => {
      this.printers = list.map((printer) => ({ ...printer, virtual: isVirtualPrinter(printer) }));
      this.printersAt = Date.now();
      const real = this.printers.filter((printer) => !printer.virtual);
      if (!this.settings.printer && real.length === 1) {
        this.settings.printer = real[0].name;
        this.store.saveSettings();
      }
      this.changed();
    }).catch((error) => {
      console.error('[Trạm in] Không đọc được danh sách máy in', error);
    }).finally(() => {
      this.printersLoading = null;
    });
    return this.printersLoading;
  }

  private chosenPrinter(): TramInPrinter | undefined {
    return this.printers.find((printer) => printer.name === this.settings.printer);
  }

  private printerProblem(): string | undefined {
    if (!this.printersAt) return undefined; // chưa hỏi hệ điều hành
    if (!this.settings.printer) return this.printers.some((printer) => !printer.virtual) ? PICK_PRINTER : NO_PRINTER_FOUND;
    const printer = this.chosenPrinter();
    if (!printer) return PRINTER_MISSING;
    return printer.virtual ? PRINTER_VIRTUAL : undefined;
  }

  private async readyPrinter(): Promise<TramInPrinter> {
    await this.refreshPrinters();
    let printer = this.chosenPrinter();
    if (!printer) {
      await this.refreshPrinters(true); // máy in vừa bật lên
      printer = this.chosenPrinter();
    }
    if (!printer) throw new NoPrinterError(this.printerProblem() ?? PRINTER_MISSING);
    return printer;
  }

  /** Gửi một tài liệu ra máy in. Trả về false khi máy in không trả lời, chưa chắc đã ra giấy. */
  private async sendToPrinter(id: string, giay: readonly [number, number], printer: TramInPrinter): Promise<boolean> {
    if (!printer.virtual) {
      const applied = await this.quality.applyBeforePrint(printer.name, paperOf(giay) ?? this.settings.tray);
      if (applied === 'failed') {
        this.qualityFailed = true;
        this.tellOnce('chat-luong', 'Trạm in', 'Không nạp được loại giấy và chất lượng đã lưu. Mở Trạm in để chọn lại.');
      }
    }
    const { result, reason } = await this.device.print({
      url: `${this.options.origin}/__tram/${id}/doc.html`,
      printer: printer.name,
      paper: this.settings.pageSize === 'job' ? giay : null,
    });
    if (result === 'failed') {
      if (reason) console.error('[Trạm in] Máy in không nhận bản in:', reason);
      throw new StationError(PRINT_REFUSED);
    }
    return result === 'ok';
  }

  // ---------- In ----------

  private exclusive<T>(work: () => Promise<T>): Promise<T> {
    this.lockHolders += 1;
    const turn = this.lock.then(work);
    this.lock = turn.catch(() => undefined).then(() => {
      this.lockHolders -= 1;
      this.changed();
    });
    this.changed();
    return turn;
  }

  private pickNext(): QueuedJob | null {
    if (this.paused || !this.active) return null;
    return pickNext(orderQueue(this.queue, this.pinned), { tray: this.settings.tray, forced: this.forced, errors: this.errors });
  }

  private async run(): Promise<void> {
    this.loopAgain = true;
    if (this.looping) return;
    this.looping = true;
    while (this.loopAgain) {
      this.loopAgain = false;
      while (this.pickNext()) await this.exclusive(() => this.printNext());
      this.prefetch();
    }
    this.looping = false;
  }

  private async printNext(): Promise<void> {
    const job = this.pickNext();
    if (!job) return;
    this.current = { id: job.id, status: 'downloading', percent: 0 };
    this.changed();
    try {
      await this.printJob(job);
    } catch (error) {
      this.printFailed(job, error);
    } finally {
      this.current = null;
      this.changed();
    }
  }

  private printFailed(job: QueuedJob, error: unknown): void {
    const status = statusOf(error);
    if (status === 401) {
      this.rejectCode();
      return;
    }
    if (status === 404) {
      this.current = null;
      this.dropFromQueue(job.id); // điện thoại đã huỷ bản này
      this.cleanUpJob(job.id);
      return;
    }
    if (status === 409) {
      this.queue = this.queue.map((item) => (item.id === job.id ? { ...item, ban: true } : item));
      return;
    }
    if (!(error instanceof StationError) && status === null) console.error('[Trạm in] Lỗi khi in', error);
    const message = error instanceof StationError ? error.message : status === null ? 'Chưa in được bản này.' : 'Mạng yếu, chưa tải được bản in.';
    this.errors.set(job.id, message);
    if (error instanceof NoPrinterError) this.tellOnce('may-in', 'Trạm in chưa in được', message);
    else this.tellOnce(`loi:${job.id}`, `Chưa in được bản của ${customer(job.ten)}`, `${message} App tự thử lại mỗi phút.`);
  }

  private async printJob(job: QueuedJob): Promise<void> {
    const startedAt = Date.now();
    const files = this.fetchFiles(job, (percent) => {
      if (this.current?.id !== job.id) return;
      this.current.percent = percent;
      this.changed();
    });
    files.catch(() => undefined); // lỗi tải được báo ở dòng chờ bên dưới, trừ khi chưa có máy in
    const printer = await this.readyPrinter();
    await Promise.all([this.api.claim(job.id), files]);
    if (Date.now() - startedAt > RECLAIM_AFTER_MS) await this.api.claim(job.id);
    const downloadSeconds = seconds(startedAt);

    // Cất vào máy trước khi in: app tắt giữa chừng thì lần sau thấy đã in dở, không in trùng
    const printed: PrintedJob = { id: job.id, ten: job.ten, luc: Date.now(), bo: job.bo, dai: job.dai, printer: printer.displayName, downloadSeconds, unsure: true };
    this.store.saveJob(printed);
    this.done = [printed, ...this.done];
    this.current = { id: job.id, status: 'printing' };
    this.changed();
    this.prefetch();
    const sentAt = Date.now();
    let answered: boolean;
    try {
      answered = await this.sendToPrinter(job.id, job.bo.giay, printer);
    } catch (error) {
      this.done = this.done.filter((item) => item !== printed);
      this.store.forgetJob(job.id); // ảnh vẫn giữ để lần thử sau khỏi tải lại
      throw error;
    }
    printed.unsure = !answered;
    printed.luc = Date.now();
    printed.printSeconds = seconds(sentAt);
    this.settle(job.id);
    this.trySaveJob(printed);
    this.told.delete('may-in');
    if (!answered) this.tellOnce(`treo:${job.id}`, `Chưa chắc đã in bản của ${customer(job.ten)}`, 'Máy in không trả lời. Xem máy in đã ra bản này chưa, chưa ra thì mở Trạm in và bấm In lại.');
    this.queue = this.queue.filter((item) => item.id !== job.id);
    this.cleanUpJob(job.id);
    void this.removeFromServer(job.id);
  }

  /** Sau khi in: lỗi ghi đĩa không được làm app tưởng là chưa in */
  private trySaveJob(job: PrintedJob): void {
    try {
      this.store.saveJob(job);
    } catch (error) {
      console.error('[Trạm in] Không lưu được bản đã in', error);
    }
  }

  /** Tải sẵn mấy bản sắp in trong lúc máy in bận hoặc chờ đổi giấy, và cất xuống đĩa các phần đã tải trước */
  private prefetch(): void {
    if (!this.active) return;
    const next = orderQueue(this.queue, this.pinned).filter((job) => !job.ban && !this.errors.has(job.id) && job.id !== this.current?.id);
    next.filter((job, i) => i < PREFETCH_JOBS || this.api.hasEarly(job.id)).forEach((job) => void this.fetchFiles(job).catch(() => undefined));
  }

  /** Tải ảnh về máy, dùng lại nếu đã tải (xem trước, hoặc lần in trước bị lỗi) */
  private fetchFiles(job: QueuedJob, onPercent: (percent: number) => void = () => undefined): Promise<void> {
    if (this.store.hasFiles(job.id)) return Promise.resolve();
    const running = this.downloads.get(job.id);
    if (running) return running;
    const target = this.store.jobDir(job.id);
    const partial = `${target}.tam`;
    const download = (async () => {
      await fs.rm(partial, { recursive: true, force: true });
      await this.api.download(job, partial, (ratio) => onPercent(Math.round(ratio * 100)));
      await fs.rename(partial, target);
      // Bản đã bị huỷ trong lúc tải thì không giữ ảnh của khách lại
      if (this.current?.id !== job.id && ![...this.queue, ...this.done].some((item) => item.id === job.id)) await this.store.removeJob(job.id);
    })().finally(() => this.downloads.delete(job.id));
    this.downloads.set(job.id, download);
    return download;
  }

  // ---------- Lệnh từ giao diện ----------

  setEnabled(enabled: boolean): void {
    if (this.settings.enabled === enabled) return;
    this.settings.enabled = enabled;
    this.store.saveSettings();
    if (enabled) {
      this.link = 'off';
      this.connect();
    } else this.stopLink('off');
  }

  async setCode(raw: string): Promise<TramInResult> {
    const code = raw.trim().slice(0, 100);
    if (!code) return { ok: false, message: 'Nhập mã nhân viên.' };
    try {
      await this.api.checkCode(code);
    } catch (error) {
      return { ok: false, message: statusOf(error) === 401 ? 'Mã nhân viên chưa đúng.' : OFFLINE };
    }
    this.disconnect();
    this.settings.code = code;
    this.api.code = code;
    this.store.saveSettings();
    this.told.delete('ma');
    this.link = 'off';
    this.connect();
    this.changed();
    void this.refreshPrinters(true);
    return { ok: true };
  }

  clearCode(): void {
    this.settings.code = '';
    this.api.code = '';
    this.store.saveSettings();
    this.stopLink('off');
  }

  setSettings(next: TramInSettings): void {
    const { settings } = this;
    if (isTramInPaper(next.tray)) settings.tray = next.tray;
    if (next.pageSize === 'job' || next.pageSize === 'printer') settings.pageSize = next.pageSize;
    if (typeof next.printer === 'string' && next.printer !== settings.printer) {
      settings.printer = next.printer.slice(0, 300);
      this.qualityFailed = false;
      this.errors.clear();
    }
    this.store.saveSettings();
    this.changed();
    void this.run();
  }

  async refresh(): Promise<TramInResult> {
    await this.refreshPrinters(true);
    if (!this.active) return { ok: true };
    this.errors.clear();
    if (await this.loadQueue()) {
      if (!this.socket) this.connect();
      return { ok: true };
    }
    return { ok: false, message: OFFLINE };
  }

  print(ids: string[]): void {
    for (const id of ids) {
      if (!this.queue.some((job) => job.id === id)) continue;
      this.forced.add(id);
      this.errors.delete(id);
    }
    this.changed();
    void this.run();
  }

  moveToTop(id: string): void {
    if (!this.queue.some((job) => job.id === id)) return;
    this.pinned = [id, ...this.pinned.filter((item) => item !== id)];
    this.changed();
  }

  /** Bỏ hẳn: mất mạng thì máy này cũng không in các bản đó nữa, và xoá tiếp trên máy chủ khi có mạng lại */
  async remove(ids: string[]): Promise<{ failed: number }> {
    const results = await Promise.all(ids.map((id) => {
      if (this.current?.id === id || !this.queue.some((job) => job.id === id)) return true;
      this.settle(id);
      this.dropFromQueue(id);
      return this.removeFromServer(id);
    }));
    return { failed: results.filter((ok) => !ok).length };
  }

  async reprint(id: string): Promise<TramInResult> {
    const job = this.done.find((item) => item.id === id);
    if (!job) return { ok: false, message: 'Bản này đã được xoá khỏi máy.' };
    return this.exclusive(async () => {
      try {
        const printer = await this.readyPrinter();
        job.unsure = !(await this.sendToPrinter(id, job.bo.giay, printer));
        job.printer = printer.displayName;
        this.trySaveJob(job);
        return job.unsure ? { ok: false as const, message: 'Máy in không trả lời. Xem máy in đã ra bản này chưa.' } : { ok: true as const };
      } catch (error) {
        return { ok: false as const, message: error instanceof StationError ? error.message : 'Chưa in lại được. Thử lại lần nữa.' };
      }
    });
  }

  async clearDone(): Promise<void> {
    const old = this.done.filter((job) => job.id !== this.current?.id);
    this.done = this.done.filter((job) => !old.includes(job));
    this.changed();
    await Promise.all(old.map((job) => this.store.removeJob(job.id)));
  }

  async preview(id: string): Promise<TramInPreview> {
    const waiting = this.queue.find((job) => job.id === id);
    const bo = this.done.find((job) => job.id === id)?.bo ?? waiting?.bo;
    if (!bo) return { ok: false, message: 'Bản in này không còn nữa.' };
    if (waiting) {
      try {
        await this.fetchFiles(waiting);
      } catch (error) {
        return { ok: false, message: statusOf(error) === 404 ? 'Điện thoại đã huỷ bản in này.' : OFFLINE };
      }
    }
    return { ok: true, paper: bo.giay, border: bo.vien, pages: bo.trang.map((_page, index) => this.pageImages(id, bo, index)) };
  }

  printTest(): Promise<TramInResult> {
    return this.exclusive(async () => {
      try {
        const printer = await this.readyPrinter();
        this.testTray = this.settings.tray;
        const paper = TRAM_IN_PAPERS.find((item) => item.id === this.testTray) ?? TRAM_IN_PAPERS[0];
        const answered = await this.sendToPrinter(TEST_ID, paper.mm, printer);
        return answered ? { ok: true as const } : { ok: false as const, message: 'Máy in không trả lời.' };
      } catch (error) {
        return { ok: false as const, message: error instanceof StationError ? error.message : 'Chưa in thử được.' };
      }
    });
  }

  getQuality(): Promise<TramInQuality> {
    return this.quality.get(this.settings.printer, this.settings.tray);
  }

  async setQuality(kind: TramInQualityKind, optionId: string): Promise<TramInQuality> {
    return this.qualityChanged(await this.quality.set(this.settings.printer, this.settings.tray, kind, optionId));
  }

  async openPrinterDialog(): Promise<TramInQuality> {
    return this.qualityChanged(await this.quality.openDialog(this.settings.printer, this.settings.tray));
  }

  private qualityChanged(result: TramInQuality): TramInQuality {
    if (result.ok) {
      this.qualityFailed = false;
      this.told.delete('chat-luong');
      this.changed();
    }
    return result;
  }

  // ---------- Cập nhật app ----------

  /** Trước khi cài bản mới: không nhận thêm việc, chờ bản đang in xong (có hạn, để máy in treo không chặn cập nhật mãi) */
  async holdForUpdate(limitMs: number): Promise<void> {
    this.paused = true;
    await Promise.race([this.lock, new Promise((resolve) => { setTimeout(resolve, limitMs); })]);
  }

  release(): void {
    this.paused = false;
    void this.run();
  }

  // ---------- app://…/__tram/… ----------

  /** Tài liệu in và ảnh của các bản đã tải về máy. Giao diện dùng để xem trước, cửa sổ in dùng để in. */
  async respond(pathname: string): Promise<Response | null> {
    const [, id, file] = pathname.match(/^\/__tram\/([0-9a-z-]+)\/(doc\.html|(?:nho-)?\d{1,4})$/) ?? [];
    if (!id) return null;
    if (file === 'doc.html') {
      const bo = this.done.find((job) => job.id === id)?.bo;
      const html = id === TEST_ID ? buildTestHtml(this.testTray) : bo && buildPrintHtml(bo);
      return html ? new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': DOC_CSP } }) : null;
    }
    if (!JOB_ID.test(id)) return null;
    const dir = this.store.jobDir(id);
    const send = (data: Buffer) => new Response(new Uint8Array(data), { headers: { 'content-type': imageType(data) } });
    try {
      if (!file.startsWith('nho-')) return send(await fs.readFile(path.join(dir, file)));
      const small = path.join(dir, file);
      const cached = await fs.readFile(small).catch(() => null);
      if (cached) return send(cached);
      const full = await fs.readFile(path.join(dir, file.slice('nho-'.length)));
      const image = nativeImage.createFromBuffer(full);
      if (image.isEmpty()) return send(full);
      const thumb = image.resize({ width: THUMB_WIDTH, quality: 'good' }).toJPEG(80);
      await fs.writeFile(small, thumb).catch(() => undefined);
      return send(thumb);
    } catch {
      return null;
    }
  }
}
