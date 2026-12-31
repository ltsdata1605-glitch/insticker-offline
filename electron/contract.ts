import type { NhacViecCallResult } from './nhacViecApp';
// Hợp đồng dùng chung giữa main process và giao diện. Chỉ chứa kiểu, không chứa code chạy.

/** A4 theo hướng giấy, hoặc giấy cuộn (K80): chiều cao đo từ nội dung lúc dựng bản in. */
export type PrintPaper =
  | { kind: 'a4'; landscape: boolean }
  /** Tờ nhãn khổ A5 (Tomy) */
  | { kind: 'a5'; landscape: boolean }
  | { kind: 'roll'; widthMm: number };

export interface PrintJobRequest {
  /** Tài liệu HTML đầy đủ do các hàm in tạo ra. */
  html: string;
  title: string;
  paper: PrintPaper;
}

export interface PrintJobInfo {
  jobId: string;
  /** Địa chỉ PDF xem trước, phục vụ qua app://. */
  previewUrl: string;
  totalPages: number;
  /** Số trang có trong PDF xem trước (lô lớn chỉ dựng vài trang đầu để mở nhanh). */
  previewPages: number;
  paperLabel: string;
  buildMs: number;
}

export interface PrinterSummary {
  /** Tên hệ thống, dùng làm deviceName khi in. */
  name: string;
  displayName: string;
}

export interface PrintSendRequest {
  jobId: string;
  /** Bỏ trống hoặc `useSystemDialog: true` thì mở hộp thoại in của hệ điều hành. */
  deviceName?: string;
  copies: number;
  useSystemDialog: boolean;
}

export interface PrintSendResult {
  ok: boolean;
  reason?: string;
}

export interface SavePdfRequest {
  jobId: string;
  suggestedName: string;
}

export interface SavePdfResult {
  saved: boolean;
  path?: string;
  buildMs?: number;
  error?: string;
}

export interface DownloadDone {
  fileName: string;
  path: string;
  ok: boolean;
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  /** Có bản mới, đang chờ người dùng bấm cập nhật (khi tắt tự động tải). */
  | 'available'
  | 'downloading'
  /** Đã tải và kiểm tra xong tệp, chờ giao diện cho phép cài. */
  | 'ready'
  | 'installing'
  /** Tải hoặc cài lỗi. Người dùng được thử lại hoặc dùng tiếp lần này. */
  | 'failed'
  /** Máy này không tự cài được (bản zip, app nằm ở thư mục tạm...), phải tải về cài tay. */
  | 'manual';

export interface UpdateState {
  phase: UpdatePhase;
  currentVersion: string;
  /** Số phiên bản mới, khi đã tìm thấy. */
  version?: string;
  percent?: number;
  downloadedBytes?: number;
  totalBytes?: number;
  message?: string;
  lastCheckedAt?: number;
  autoDownload: boolean;
  /** Người dùng đã chọn dùng tiếp lần này sau khi cập nhật gặp sự cố. */
  bypassed: boolean;
  /** False với bản chạy từ mã nguồn hoặc khi kiểm thử không có địa chỉ giả. */
  enabled: boolean;
  /** Phiên bản trước đó, nếu lần mở này là ngay sau khi cập nhật. */
  justUpdatedFrom?: string;
}

/** Khổ giấy đang có trong khay của trạm in */
export type TramInPaper = 'A4' | '10x15' | '13x18' | 'A5' | 'A6';

/**
 * Nối với máy chủ trạm in. off: chưa nhập mã nhân viên hoặc chức năng đang tắt; bad-code: mã nhân viên không còn đúng, phải
 * nhập lại.
 */
export type TramInLink = 'off' | 'connecting' | 'online' | 'offline' | 'bad-code';

export type TramInJobStatus =
  /** Đến lượt là in */
  | 'waiting'
  /** Khác khổ giấy trong khay: nằm chờ tới khi đổi giấy hoặc bấm In */
  | 'wrong-paper'
  | 'downloading'
  | 'printing'
  /** In lỗi, app tự thử lại mỗi phút */
  | 'error'
  /** Máy khác ở cửa hàng đang in bản này */
  | 'other-machine';

export interface TramInJob {
  id: string;
  /** Tên khách ghi trên điện thoại, trống thì hiện "Khách" */
  name: string;
  kind: string;
  createdAt: number;
  paper: TramInPaper | null;
  paperLabel: string;
  sheets: number;
  bytes: number;
  status: TramInJobStatus;
  percent?: number;
  message?: string;
}

export interface TramInDone {
  id: string;
  name: string;
  kind: string;
  at: number;
  paperLabel: string;
  sheets: number;
  printer: string;
  /** Tải và gửi máy in mất bao nhiêu giây */
  downloadSeconds?: number;
  printSeconds?: number;
  /** App tắt giữa lúc in hoặc máy in không trả lời: chưa chắc đã ra giấy, nên không tự in lại */
  interrupted: boolean;
  /** Tờ đầu tiên, để nhận ra bản cần in lại */
  paper: [number, number];
  border: boolean;
  firstPage: TramInPreviewImage[];
}

export interface TramInPrinter extends PrinterSummary {
  /** Máy in ảo (PDF, WPS...): không ra giấy */
  virtual: boolean;
}

export interface TramInState {
  link: TramInLink;
  hasCode: boolean;
  tray: TramInPaper;
  /** Tên hệ thống của máy in đã chọn, trống là chưa chọn */
  printer: string;
  printers: TramInPrinter[];
  /** Vì sao chưa in được ra máy in đã chọn */
  printerProblem?: string;
  /** job: khổ giấy theo từng bản in; printer: theo cài đặt của máy in (để in không viền) */
  pageSize: 'job' | 'printer';
  queue: TramInJob[];
  done: TramInDone[];
  /** Đang in một bản, in lại hoặc in thử */
  busy: boolean;
  /** Máy này chọn được loại giấy và chất lượng trong app (Windows) */
  qualityAvailable: boolean;
  /** Lần in vừa rồi không nạp được loại giấy và chất lượng đã lưu */
  qualityFailed: boolean;
}

export type TramInSettings = Partial<Pick<TramInState, 'tray' | 'printer' | 'pageSize'>>;

export type TramInResult = { ok: true } | { ok: false; message: string };

/** Vị trí ảnh trên tờ giấy, tính bằng phần trăm; tâm ảnh đặt ở (left, top) */
export interface TramInPreviewImage {
  src: string;
  left: number;
  top: number;
  width: number;
  height: number;
  rotated: boolean;
}

export type TramInPreview =
  | { ok: true; paper: [number, number]; border: boolean; pages: TramInPreviewImage[][] }
  | { ok: false; message: string };

/** Một lựa chọn của máy in, `id` chỉ dùng để gửi lại cho app */
export interface TramInOption {
  id: string;
  label: string;
}

export type TramInQualityKind = 'media' | 'quality';

/** Loại giấy và chất lượng in đang giữ cho khổ giấy trong khay */
export type TramInQuality =
  | { ok: true; media: TramInOption[]; mediaId: string; quality: TramInOption[]; qualityId: string }
  | { ok: false; message: string };

/** Âm thanh của nhắc việc. Trùng cấu trúc với SoundSpec bên giao diện. */
export type ReminderSound =
  | { kind: 'preset'; preset: 'chuong' | 'coi' | 'bip' | 'chuong-cua' | 'nhac' }
  | { kind: 'tts'; text: string }
  | { kind: 'file'; mediaId: string; name: string };

/** Nội dung một cửa sổ nhắc việc bật lên. */
export interface ReminderPopupData {
  /** Khoá lần nhắc: mỗi khoá chỉ có một cửa sổ */
  key: string;
  /** alert: báo quản lý, người giao (việc quá hạn, nhân viên cần hỗ trợ), chỉ kêu một lượt */
  kind: 'reminder' | 'checklist' | 'missed' | 'new' | 'alert';
  title: string;
  content: string;
  /** Hạn của lần này (ms) */
  deadline?: number;
  /** Giờ lúc bật cửa sổ theo đồng hồ của lịch nhắc, để tính còn bao lâu */
  shownAt: number;
  priority: 'normal' | 'important' | 'urgent';
  sound: ReminderSound;
  /** Câu đọc khi chọn đọc chữ */
  speech: string;
  /** Có checklist để mở */
  hasChecklist?: boolean;
  /** Danh sách việc kèm theo, ví dụ các nhắc bị lỡ (kind = missed) */
  missed?: { title: string; at: number; note?: string }[];
  /** Người xử lý, người giao */
  assignee?: string;
  assigner?: string;
  /** Bộ phận nhận việc */
  department?: string;
  /** Bấm Đã xong phải kèm ghi chú, ảnh (mở app để ghi) */
  proof?: 'note' | 'photo' | 'both';
}

export interface ReminderAction {
  key: string;
  action: 'done' | 'snooze' | 'open' | 'dismiss';
  minutes?: number;
}

export interface BackgroundSettings {
  /** Đóng cửa sổ thì app vẫn chạy ở khay hệ thống để nhắc việc */
  runInBackground: boolean;
  /** Mở app khi bật máy */
  openAtLogin: boolean;
  /** Máy này đặt được khởi động cùng máy (chỉ bản đã cài) */
  loginItemAvailable: boolean;
  /**
   * Hệ điều hành có mở app lúc bật máy không: ok; needs-approval (macOS chờ bật trong Mục đăng nhập); blocked (Windows tắt trong
   * Ứng dụng khởi động); failed (chưa đặt được). Không có khi tắt hoặc không dùng được.
   */
  loginStatus?: 'ok' | 'needs-approval' | 'blocked' | 'failed';
  /** Không cho máy tự ngủ khi app đang chạy (màn hình vẫn tắt được), để nhắc đúng giờ */
  keepAwake: boolean;
  /** Mở to hết âm lượng loa khi cửa sổ nhắc kêu, xong trả lại mức cũ */
  maxVolume: boolean;
}

export type BackgroundChange = Partial<Pick<BackgroundSettings, 'runInBackground' | 'openAtLogin' | 'keepAwake' | 'maxVolume'>>;

/** Cầu nối in: máy này đang nối với máy in nào của kho */
export interface CauNoiPairing {
  printerId: string;
  storeCode: string;
  storeName: string;
  printerName: string;
  /** Dấu vân tay khoá, hiện cả trên điện thoại để đối chiếu đúng máy */
  fingerprint: string;
}

export interface CauNoiLogEntry {
  at: number;
  /** Người in và loại phiếu. Không có nội dung phiếu */
  by: string;
  ok: boolean;
  error?: string;
}

export interface CauNoiState {
  /** off: chưa khởi động (máy chưa ghép nối máy in thì phần này không chạy, không ra mạng) */
  phase: 'off' | 'starting' | 'unpaired' | 'pairing' | 'paired';
  pairing: CauNoiPairing | null;
  online: boolean;
  printers: PrinterSummary[];
  /** Máy in của hệ điều hành dùng để in phiếu */
  osPrinter: string;
  printerReady: boolean;
  /** Dịch nội dung phiếu sang trái (âm) hoặc phải (dương), mm */
  shiftMm: number;
  /** Trang dài 297 mm, khớp khổ cuộn của driver Epson */
  longPage: boolean;
  /** Đang in phiếu: chưa cài bản mới lúc này */
  printing: boolean;
  testing: boolean;
  log: CauNoiLogEntry[];
  error: string;
  notice: string;
}

/** Trạng thái gửi cho giao diện chính */
export interface CauNoiView extends CauNoiState {
  /** Máy này đã ghép nối, kể cả lúc phần chạy nền còn đang mở nên chưa có `pairing` */
  paired: boolean;
}

export type CauNoiCommand =
  | { type: 'pair'; code: string }
  | { type: 'unpair' }
  | { type: 'refresh' }
  | { type: 'set-printer'; name: string }
  | { type: 'set-calib'; shiftMm?: number; longPage?: boolean }
  | { type: 'test-print' };

/** In một phiếu ra máy in nhiệt, không hiện hộp thoại */
export interface SlipPrintRequest {
  html: string;
  deviceName: string;
  widthMm: number;
  /**
   * Chiều dài trang. Driver Epson TM-T82 dùng khổ cuộn 80 × 297 mm: trang ngắn hơn thì Chromium đặt phiếu vào giữa trang 297 mm và
   * máy chỉ cắt phần trắng phía dưới, để lại khoảng trắng lớn phía trên. Đặt đúng 297 mm thì phiếu nằm sát mép trên. 0: vừa phiếu.
   */
  pageHeightMm: number;
  shiftMm: number;
}

/** Cửa sổ ẩn của cầu nối in gọi main process (preload riêng, giao diện chính không có các hàm này) */
export interface CauNoiEngineApi {
  info(): Promise<{ appVersion: string; deviceName: string; platform: string; emulator: boolean }>;
  listPrinters(): Promise<PrinterSummary[]>;
  print(request: SlipPrintRequest): Promise<SlipPrintResult>;
  postState(state: CauNoiState): void;
  onCommand(listener: (command: CauNoiCommand) => void): void;
  onResume(listener: () => void): void;
}

export interface SlipPrintResult {
  ok: boolean;
  error?: string;
}

export interface DesktopApi {
  print: {
    createJob(request: PrintJobRequest): Promise<PrintJobInfo>;
    listPrinters(): Promise<PrinterSummary[]>;
    send(request: PrintSendRequest): Promise<PrintSendResult>;
    savePdf(request: SavePdfRequest): Promise<SavePdfResult>;
    closeJob(jobId: string): Promise<void>;
  };
  /** Báo khi một tệp đã lưu xong vào thư mục Tải về. Trả về hàm huỷ theo dõi. */
  onDownloadDone(listener: (item: DownloadDone) => void): () => void;
  showInFolder(filePath: string): Promise<void>;
  update: {
    getState(): Promise<UpdateState>;
    check(): Promise<UpdateState>;
    download(): Promise<void>;
    install(): Promise<void>;
    continueWithoutUpdate(): Promise<void>;
    setAutoDownload(enabled: boolean): Promise<void>;
    openDownloadPage(): Promise<void>;
    onStateChange(listener: (state: UpdateState) => void): () => void;
  };
  /** Trạm in: nhận bản in từ điện thoại (app PhotoGif 910) rồi in ra máy in của máy này */
  tramIn: {
    getState(): Promise<TramInState>;
    onState(listener: (state: TramInState) => void): () => void;
    /** Người dùng bấm vào thông báo của trạm in: mở đúng chức năng này */
    onOpen(listener: () => void): () => void;
    /** Chức năng bị tắt trong bảng bật tắt tab thì ngừng nhận bản in */
    setEnabled(enabled: boolean): Promise<void>;
    setCode(code: string): Promise<TramInResult>;
    clearCode(): Promise<void>;
    setSettings(settings: TramInSettings): Promise<void>;
    refresh(): Promise<TramInResult>;
    /** In ngay, kể cả khi khác khổ giấy trong khay */
    print(ids: string[]): Promise<void>;
    moveToTop(id: string): Promise<void>;
    /** Bỏ bản đang chờ, không in. `failed` là số bản chưa xoá được trên máy chủ, app xoá tiếp khi có mạng lại. */
    remove(ids: string[]): Promise<{ failed: number }>;
    reprint(id: string): Promise<TramInResult>;
    clearDone(): Promise<void>;
    preview(id: string): Promise<TramInPreview>;
    printTest(): Promise<TramInResult>;
    getQuality(): Promise<TramInQuality>;
    setQuality(kind: TramInQualityKind, optionId: string): Promise<TramInQuality>;
    /** Mở bảng cài đặt của hãng máy in, chờ đóng rồi đọc lại */
    openPrinterDialog(): Promise<TramInQuality>;
  };
  reminders: {
    /** Cửa sổ chính: thêm một nhắc vào bảng nhắc (mọi nhắc chung một cửa sổ, luôn nằm trên cùng) */
    showPopup(data: ReminderPopupData): Promise<void>;
    /** Bỏ một nhắc khỏi bảng; hết nhắc thì bảng đóng */
    closePopup(key: string): Promise<void>;
    /** Cửa sổ nhắc: các nhắc đang có trong bảng */
    getPopupData(): Promise<ReminderPopupData[]>;
    /** Cửa sổ nhắc: bảng có thêm, bớt hay đổi nhắc */
    onPopupItems(listener: (items: ReminderPopupData[]) => void): () => void;
    /** Cửa sổ nhắc: người dùng bấm nút của một nhắc, nhắc đó rời bảng */
    popupAction(action: ReminderAction): Promise<void>;
    /** Cửa sổ nhắc: chiều cao nội dung, để cửa sổ co giãn theo */
    popupResize(height: number): Promise<void>;
    /** Cửa sổ nhắc: đang kêu hay đã im (để mở to âm lượng rồi trả lại) */
    popupSound(playing: boolean): Promise<void>;
    /** Cửa sổ chính nhận nút đã bấm trên cửa sổ nhắc */
    onAction(listener: (action: ReminderAction) => void): () => void;
    /** Máy vừa thức dậy hoặc mở khoá: kiểm tra lại các nhắc đến giờ */
    onRecheck(listener: () => void): () => void;
    getBackground(): Promise<BackgroundSettings>;
    setBackground(settings: BackgroundChange): Promise<BackgroundSettings>;
    /** Mở trang cài đặt của hệ điều hành nơi cho phép app mở cùng máy */
    openLoginSettings(): Promise<void>;
    /** App Nhắc việc: đổi mã ghép nối lấy mã thiết bị (data: { token, storeCode }) */
    nhacViecPair(code: string, deviceName: string): Promise<NhacViecCallResult>;
    /** App Nhắc việc: lấy việc đang giao cho kho của máy (data: { tasks, now }) */
    nhacViecTasks(token: string): Promise<NhacViecCallResult>;
    /** App Nhắc việc: báo máy đã xong một việc */
    nhacViecDone(token: string, body: { id: string; by: string; at: number }): Promise<NhacViecCallResult>;
    /** App Nhắc việc: các file mã của kho (data: { files, limit, now }); có `since` thì chỉ file đổi từ lúc đó */
    nhacViecFiles(token: string, since?: number): Promise<NhacViecCallResult>;
    /** App Nhắc việc: một file mã kèm các mã (data: { file }) */
    nhacViecFile(token: string, id: string): Promise<NhacViecCallResult>;
  };
  /** Trạm in, phần Phiếu: nhận lệnh in phiếu từ app Nhắc việc, in ra máy in nhiệt của máy này */
  cauNoi: {
    /** Trạng thái đang có, không khởi động gì */
    getState(): Promise<CauNoiView>;
    onState(listener: (state: CauNoiView) => void): () => void;
    /** Mở phần Phiếu: khởi động phần chạy nền nếu chưa chạy */
    open(): Promise<CauNoiView>;
    send(command: CauNoiCommand): Promise<void>;
    /** Chức năng Trạm in bị tắt trong bảng bật tắt tab thì ngừng nhận lệnh in, bật lại thì nhận tiếp, không phải ghép nối lại */
    setEnabled(enabled: boolean): Promise<void>;
  };
}
