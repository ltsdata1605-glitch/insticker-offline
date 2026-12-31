// Cầu nối in: nhận lệnh in phiếu từ app Nhắc việc, mở mã, in ra máy in nhiệt nối với máy này.
// Chép cách làm của app "Nhắc việc – Cầu nối in" (repo appnhacviec, thư mục bridge) để bỏ được app riêng.
// File này không đụng Firebase, Electron hay giao diện nên kiểm thử được riêng; phần nối máy chủ ở firebaseBackend.ts.
// Không ghi tài khoản, mật khẩu của khách ra đĩa hay nhật ký.
import type { CauNoiCommand, CauNoiLogEntry, CauNoiPairing, CauNoiState, PrinterSummary } from '../electron/contract';
import { isVirtualPrinter } from '../electron/tramInModel';
import { keyFingerprint, newPrinterKeys, sealContext, unseal, type PublicJwk } from './shared/printCrypto';
import { SLIP_PAPER_MM, decodePrint, slipHtml, withSlipFonts, type AccountSlip } from './shared/slip';
import type { PrintJob } from './shared/types';

/** Báo với app Nhắc việc là máy in đang bật; điện thoại coi quá 2,5 phút không báo là đã tắt */
export const HEARTBEAT_MS = 60_000;
/** Laptop nhận lệnh trễ quá mức này (khách đã đi) thì không in nữa */
export const MAX_AGE_MS = 5 * 60_000;
const PRINTER_SCAN_MS = 5 * 60_000;
const LOG_LIMIT = 30;
const SHIFT_LIMIT_MM = 8;

export const TOO_LATE = 'Laptop nhận lệnh quá trễ nên không in nữa. Hãy bấm In lại.';
const NO_PRINTER = 'Laptop chưa chọn máy in hoặc máy in chưa cắm. Mở app Tools trên laptop, vào Trạm in, phần Phiếu để kiểm tra.';
const BAD_KEY = 'Không mở được lệnh in (khoá không khớp). Quản lý cần ghép nối lại máy in.';
const KIND_LABEL: Record<string, string> = {
  accountSlip: 'Phiếu tài khoản',
  salesReport: 'Báo cáo khai thác',
  cashCount: 'Phiếu kiểm quỹ',
  installment: 'Phiếu trả góp',
  contact: 'Thông tin liên hệ',
};

export interface PairInput {
  code: string;
  publicKey: PublicJwk;
  deviceName: string;
  platform: string;
  appVersion: string;
}

export interface PairResult {
  token: string;
  printerId: string;
  storeCode: string;
  storeName: string;
  printerName: string;
}

export interface BackendUser {
  /** Mã máy in ghi trong vé đăng nhập */
  printerClaim(): Promise<unknown>;
}

export interface JobResult {
  ok: boolean;
  error?: string;
}

/** Máy chủ Nhắc việc, chỉ những việc cầu nối cần */
export interface Backend {
  pair(input: PairInput): Promise<PairResult>;
  signIn(token: string): Promise<void>;
  signOut(): Promise<void>;
  onUser(listener: (user: BackendUser | null) => void): void;
  /** `failed`: đường nghe bị máy chủ cắt vì lý do khác mất quyền, phải nghe lại từ đầu */
  watchPrinter(printerId: string, on: { change(printer: { name: string } | null, fromCache: boolean): void; denied(): void; failed(): void }): () => void;
  /** Lệnh đang chờ in của máy in: `added` là các lệnh vừa tới */
  watchQueue(printerId: string, on: (pending: string[], added: string[]) => void, failed: () => void): () => void;
  /**
   * Nhận một lệnh trong giao dịch để không in trùng. `refuse` trả về lý do thì lệnh bị báo lỗi và không in.
   * Trả null khi lệnh không còn chờ; ném lỗi khi mất mạng.
   */
  claimJob(jobId: string, refuse: (job: PrintJob) => string | null): Promise<PrintJob | null>;
  finishJob(jobId: string, result: JobResult): Promise<void>;
  reportAlive(printerId: string, fields: Record<string, string | number | boolean | string[]>): Promise<void>;
}

export interface SlipPrintInput {
  html: string;
  deviceName: string;
  widthMm: number;
  pageHeightMm: number;
  shiftMm: number;
}

export interface BridgeDeps {
  backend: Backend;
  /** Khoá riêng của máy in: CryptoKey không xuất ra được */
  keys: { get(): Promise<CryptoKeyPair | null>; set(keys: CryptoKeyPair | null): Promise<void> };
  store: { get<T>(key: string): T | null; set(key: string, value: unknown): void };
  listPrinters(): Promise<PrinterSummary[]>;
  print(input: SlipPrintInput): Promise<JobResult>;
  onState(state: CauNoiState): void;
  info: { appVersion: string; deviceName: string; platform: string };
  fontCss: string;
}

/**
 * Căn lề mặc định theo hai lần in thử trên Epson TM-T82: máy in lệch phải khoảng 2,5 mm. Trang dài 297 mm khớp khổ cuộn của
 * driver Epson để phiếu nằm sát mép trên.
 */
interface Calib {
  shiftMm: number;
  longPage: boolean;
}
const CALIB_DEFAULT: Calib = { shiftMm: -2.5, longPage: true };

/** Tự chọn máy in nhiệt: dòng TM của Epson trước, rồi máy in bill khác */
export const pickReceiptPrinter = (printers: readonly PrinterSummary[]): PrinterSummary | undefined => {
  const match = (pattern: RegExp) => printers.find((p) => pattern.test(`${p.name} ${p.displayName}`));
  const receipt = match(/\bTM-?[TUM]\d/i) ?? match(/RECEIPT|\bPOS|80 ?MM|THERMAL|XPRINTER|\bXP-?(58|80)(?!\d)/i);
  if (receipt) return receipt;
  // Không nhận ra máy in nhiệt thì chỉ tự chọn khi có đúng một máy in. Có nhiều máy in thì để người dùng chọn, kẻo phiếu ra máy in ảnh
  const real = printers.filter((p) => !isVirtualPrinter(p));
  if (real.length === 1) return real[0];
  return printers.length === 1 ? printers[0] : undefined;
};

const cleanCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, '');

export class PrintBridge {
  private readonly state: CauNoiState;
  private keys: CryptoKeyPair | null = null;
  private readonly queue: string[] = [];
  /** Lệnh đang chờ theo lần cập nhật gần nhất: nhận lệnh lỗi (mất mạng giữa chừng) thì thử lại */
  private pending: string[] = [];
  private working = false;
  private listening = false;
  /**
   * Máy chủ đã trả về thông tin máy in. Trước đó không báo "đang bật": ghi trước khi đọc xong thì thư viện Firestore tạm coi máy in
   * là không tồn tại, cầu nối sẽ tưởng quản lý đã xoá máy in rồi tự ngắt.
   */
  private confirmed = false;
  /** Đường nghe bị cắt: nghe lại ở nhịp kế tiếp */
  private broken = false;
  /** Đang xoá ghép nối: đăng xuất cũng báo về userChanged, bỏ qua để lý do ngắt kết nối hiện cùng lúc với màn ghép nối */
  private forgetting = false;
  private stops: (() => void)[] = [];
  private beat: ReturnType<typeof setInterval> | undefined;

  constructor(private readonly deps: BridgeDeps) {
    const calib = { ...CALIB_DEFAULT, ...deps.store.get<Calib>('calib') };
    this.state = {
      phase: 'starting',
      pairing: deps.store.get<CauNoiPairing>('pairing'),
      online: true,
      printers: [],
      osPrinter: deps.store.get<string>('osPrinter') ?? '',
      printerReady: false,
      shiftMm: calib.shiftMm,
      longPage: calib.longPage,
      printing: false,
      testing: false,
      log: deps.store.get<CauNoiLogEntry[]>('log') ?? [],
      error: '',
      notice: '',
    };
  }

  async start(): Promise<void> {
    this.push();
    this.keys = await this.deps.keys.get().catch(() => null);
    await this.scanPrinters();
    setInterval(() => void this.scanPrinters(), PRINTER_SCAN_MS);
    this.deps.backend.onUser((user) => void this.userChanged(user));
  }

  async command(command: CauNoiCommand): Promise<void> {
    if (command.type === 'pair') return this.pair(command.code);
    if (command.type === 'unpair') return this.unpairLocal('');
    if (command.type === 'refresh') {
      await this.scanPrinters();
      return this.reportAlive();
    }
    if (command.type === 'set-printer') {
      if (!this.hasPrinter(command.name)) return;
      this.deps.store.set('osPrinter', command.name);
      this.patch({ osPrinter: command.name, printerReady: true, error: '' });
      return this.reportAlive();
    }
    if (command.type === 'set-calib') {
      const shift = command.shiftMm ?? this.state.shiftMm;
      const calib: Calib = {
        shiftMm: Math.round(Math.max(-SHIFT_LIMIT_MM, Math.min(SHIFT_LIMIT_MM, shift)) * 2) / 2,
        longPage: command.longPage ?? this.state.longPage,
      };
      this.deps.store.set('calib', calib);
      this.patch(calib);
      return;
    }
    if (command.type === 'test-print') return this.testPrint();
  }

  setOnline(online: boolean): void {
    this.patch({ online });
    if (online) void this.reportAlive();
  }

  /** Máy vừa thức dậy: máy in có thể đã đổi, và app Nhắc việc đang tưởng laptop đã tắt */
  async resume(): Promise<void> {
    await this.scanPrinters();
    await this.reportAlive();
  }

  // ---------------- Trạng thái ----------------
  private push(): void {
    this.deps.onState({ ...this.state });
  }

  private patch(patch: Partial<CauNoiState>): void {
    Object.assign(this.state, patch);
    this.push();
  }

  private savePairing(pairing: CauNoiPairing | null): void {
    this.state.pairing = pairing;
    this.deps.store.set('pairing', pairing);
  }

  // ---------------- Máy in của laptop ----------------
  private hasPrinter(name: string | undefined): name is string {
    return Boolean(name) && this.state.printers.some((p) => p.name === name);
  }

  private async scanPrinters(): Promise<void> {
    const printers = await this.deps.listPrinters().catch(() => [] as PrinterSummary[]);
    this.state.printers = printers;
    if (!this.state.osPrinter) {
      this.state.osPrinter = pickReceiptPrinter(printers)?.name ?? '';
      if (this.state.osPrinter) this.deps.store.set('osPrinter', this.state.osPrinter);
    }
    this.patch({ printerReady: this.hasPrinter(this.state.osPrinter) });
  }

  // ---------------- Ghép nối ----------------
  private async pair(rawCode: string): Promise<void> {
    if (this.state.phase !== 'unpaired') return;
    const code = cleanCode(rawCode);
    if (code.length !== 8) {
      this.patch({ error: 'Mã ghép nối gồm 8 ký tự, ví dụ K7P2-9QXM' });
      return;
    }
    this.patch({ phase: 'pairing', error: '', notice: '' });
    let accepted = false;
    try {
      const { keys, publicJwk } = await newPrinterKeys();
      const { info } = this.deps;
      const result = await this.deps.backend.pair({ code, publicKey: publicJwk, deviceName: info.deviceName, platform: info.platform, appVersion: info.appVersion });
      accepted = true;
      await this.deps.keys.set(keys);
      this.keys = keys;
      this.savePairing({
        printerId: result.printerId,
        storeCode: result.storeCode,
        storeName: result.storeName,
        printerName: result.printerName,
        fingerprint: await keyFingerprint(publicJwk),
      });
      await this.deps.backend.signIn(result.token);
      this.patch({ notice: 'Đã kết nối. Từ giờ máy này tự in phiếu khi nhân viên bấm In trên app Nhắc việc.' });
    } catch (error) {
      // Mã chỉ dùng được một lần: máy chủ đã nhận mã mà bước sau lỗi thì phải lấy mã mới
      if (accepted) await this.forget();
      this.patch({
        phase: 'unpaired',
        error: accepted
          ? 'Mã đã dùng nhưng chưa kết nối xong. Kiểm tra mạng, lấy mã mới trên điện thoại rồi thử lại.'
          : pairErrorText(error, this.state.online),
      });
    }
  }

  private async forget(): Promise<void> {
    this.stopListening();
    this.savePairing(null);
    this.keys = null;
    this.forgetting = true;
    await this.deps.backend.signOut().catch(() => undefined);
    await this.deps.keys.set(null).catch(() => undefined);
    this.forgetting = false;
  }

  private async unpairLocal(reason: string): Promise<void> {
    await this.forget();
    this.patch({ phase: 'unpaired', error: reason, notice: '' });
  }

  private async userChanged(user: BackendUser | null): Promise<void> {
    const { pairing } = this.state;
    if (user && pairing && this.keys) {
      if (!this.listening) this.startListening(pairing);
      this.patch({ phase: 'paired' });
      const claim = await user.printerClaim().catch(() => pairing.printerId);
      if (claim !== pairing.printerId) await this.unpairLocal('Vé đăng nhập không khớp máy in, hãy ghép nối lại.');
      return;
    }
    // Đang ghép nối dở thì để pair() tự xử lý
    if (this.forgetting || this.state.phase === 'pairing') return;
    if (pairing || user) await this.unpairLocal(pairing ? 'Máy này không còn được nối với máy in của kho. Lấy mã ghép nối mới để dùng lại.' : '');
    else if (this.state.phase !== 'unpaired') this.patch({ phase: 'unpaired' });
  }

  // ---------------- Nhận lệnh in ----------------
  private stopListening(): void {
    this.stops.forEach((stop) => stop());
    this.stops = [];
    clearInterval(this.beat);
    this.listening = false;
    this.confirmed = false;
    this.broken = false;
    this.pending = [];
    this.queue.length = 0;
  }

  private startListening(pairing: CauNoiPairing): void {
    this.stopListening();
    this.listening = true;
    const failed = () => { this.broken = true; };
    this.stops.push(
      this.deps.backend.watchPrinter(pairing.printerId, {
        change: (printer, fromCache) => {
          if (!printer) {
            if (!fromCache) void this.unpairLocal('Máy in đã bị xoá trên app Nhắc việc. Nhờ quản lý thêm lại và lấy mã mới.');
            return;
          }
          const current = this.state.pairing;
          if (current && printer.name && printer.name !== current.printerName) this.savePairing({ ...current, printerName: printer.name });
          this.patch({ online: !fromCache });
          if (!fromCache && !this.confirmed) {
            this.confirmed = true;
            void this.reportAlive();
          }
        },
        denied: () => void this.unpairLocal('Quản lý đã ngắt kết nối máy này hoặc đã ghép nối máy khác. Muốn dùng lại, lấy mã ghép nối mới.'),
        failed,
      }),
      this.deps.backend.watchQueue(pairing.printerId, (pending, added) => {
        this.pending = pending;
        this.enqueue(added);
      }, failed),
    );
    let tick = 0;
    this.beat = setInterval(() => {
      if (this.broken && this.state.pairing) {
        this.startListening(this.state.pairing);
        return;
      }
      tick += 1;
      if (tick % 2 === 0) void this.reportAlive();
      if (!this.working) this.enqueue(this.pending);
    }, HEARTBEAT_MS / 2);
  }

  private async reportAlive(): Promise<void> {
    const { pairing, osPrinter, printers, printerReady } = this.state;
    if (!pairing || !this.listening || !this.confirmed) return;
    const { info } = this.deps;
    await this.deps.backend.reportAlive(pairing.printerId, {
      lastSeen: Date.now(),
      osPrinter,
      // Điện thoại chọn được máy in nào của laptop sẽ in
      osPrinters: printers.map((p) => p.name.slice(0, 120)).slice(0, 20),
      printerReady,
      appVersion: info.appVersion,
      deviceName: info.deviceName,
      platform: info.platform,
    }).catch(() => undefined); // mất mạng: lần sau báo tiếp
  }

  private enqueue(ids: readonly string[]): void {
    for (const id of ids) if (!this.queue.includes(id)) this.queue.push(id);
    void this.drain();
  }

  private async drain(): Promise<void> {
    if (this.working || this.queue.length === 0) return;
    this.working = true;
    try {
      for (let id = this.queue.shift(); id !== undefined; id = this.queue.shift()) await this.handleJob(id);
    } finally {
      this.working = false;
      this.patch({ printing: false });
    }
  }

  private async handleJob(id: string): Promise<void> {
    const { pairing } = this.state;
    const { keys } = this;
    if (!pairing || !keys) return;
    let job: PrintJob | null;
    try {
      job = await this.deps.backend.claimJob(id, (j) => (Date.now() - j.createdAt > MAX_AGE_MS ? TOO_LATE : null));
    } catch {
      return; // máy khác đã nhận hoặc mất mạng: lệnh vẫn ở hàng chờ
    }
    if (!job) return;
    this.patch({ printing: true });

    let result: JobResult;
    let label = KIND_LABEL[job.kind] ?? 'Phiếu';
    // Người in chọn máy in trên điện thoại; không có trên laptop thì in máy in mặc định của laptop
    const device = this.hasPrinter(job.osPrinter) ? job.osPrinter : this.state.osPrinter;
    if (!this.hasPrinter(device)) {
      result = { ok: false, error: NO_PRINTER };
    } else {
      let html: string | null = null;
      try {
        const payload = decodePrint(await unseal(keys.privateKey, job.enc!, sealContext(pairing.printerId, job.id)));
        // In đúng trang điện thoại đã xem trước; điện thoại bản cũ thì dựng phiếu tài khoản bằng mẫu đi kèm app
        html = payload.html ? withSlipFonts(payload.html, this.deps.fontCss) : slipHtml(payload.slip!, this.deps.fontCss);
        label = payload.title;
      } catch {
        html = null;
      }
      result = html === null
        ? { ok: false, error: BAD_KEY }
        : await this.print(html, device);
    }
    this.addLog({ at: Date.now(), by: `${job.createdByName} · ${label}`, ok: result.ok, error: result.error });
    // Không báo được kết quả (mất mạng) thì người in thấy hết giờ chờ
    await this.deps.backend.finishJob(job.id, result).catch(() => undefined);
  }

  private print(html: string, deviceName: string): Promise<JobResult> {
    return this.deps
      .print({ html, deviceName, widthMm: SLIP_PAPER_MM, pageHeightMm: this.state.longPage ? 297 : 0, shiftMm: this.state.shiftMm })
      .catch((error: unknown) => ({ ok: false, error: error instanceof Error ? error.message : 'Máy in báo lỗi' }));
  }

  private addLog(entry: CauNoiLogEntry): void {
    const log = [entry, ...this.state.log].slice(0, LOG_LIMIT);
    this.deps.store.set('log', log);
    this.patch({ log });
  }

  private async testPrint(): Promise<void> {
    if (this.state.testing) return;
    this.patch({ testing: true, error: '', notice: '' });
    await this.scanPrinters();
    if (!this.state.printerReady) {
      this.patch({ testing: false, error: 'Chưa có máy in. Cắm máy in nhiệt, cài driver rồi bấm Làm mới.' });
      return;
    }
    const sample: AccountSlip = { email: 'in.thu.may.in', password: 'Il1O0o@2024', fbUser: '', fbPass: '', zaloUser: '0900000000', zaloPass: '' };
    const result = await this.print(slipHtml(sample, this.deps.fontCss), this.state.osPrinter);
    this.patch({
      testing: false,
      error: result.ok ? '' : result.error || 'Không in được',
      notice: result.ok ? 'Đã gửi bản in thử. Kiểm tra phiếu: chữ rõ, lề hai bên đều nhau, không có khoảng trắng lớn phía trên.' : '',
    });
    void this.reportAlive();
  }
}

export const pairErrorText = (error: unknown, online: boolean): string => {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  if (code === 'functions/not-found' || code === 'functions/invalid-argument') return message || 'Mã ghép nối không đúng';
  if (!online || code === 'functions/unavailable' || code === 'functions/internal' || code === 'functions/deadline-exceeded') {
    return 'Không kết nối được máy chủ Nhắc việc. Kiểm tra mạng của máy rồi thử lại.';
  }
  return `Chưa kết nối được: ${message || code || 'lỗi không rõ'}`;
};
