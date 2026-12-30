import { BrowserWindow, Menu, Notification, app, ipcMain, net, powerMonitor, protocol, session, shell, systemPreferences } from 'electron';
import type { IpcMainInvokeEvent, MenuItemConstructorOptions, Session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PrintJobRequest, PrintSendRequest, PrinterSummary, SavePdfRequest, TramInQualityKind, TramInSettings } from './contract';
import { PrintJobs } from './printJobs';
import { Updater } from './updater';
import { ReminderHost } from './reminders';
import { stopOlderInstance } from './takeover';
import { TramIn } from './tramIn';
import { PrintBridgeHost } from './cauNoi/host';

const SCHEME = 'app';
const HOST = 'sticker';
const ORIGIN = `${SCHEME}://${HOST}`;
/** Thư mục dữ liệu riêng cho bài kiểm thử tự động, để không đụng dữ liệu thật. */
const TEST_USER_DATA = process.env.STICKER_USER_DATA;
const TEST_DOWNLOAD_DIR = process.env.STICKER_DOWNLOAD_DIR;

// Địa chỉ cố định app://sticker: code dùng đường dẫn /frame/... và IndexedDB gắn với địa chỉ này,
// nên dữ liệu không mất khi cập nhật hay chuyển thư mục cài đặt.
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);

// App đổi tên từ In Sticker thành Tools ở bản 1.6.0. Thư mục dữ liệu theo tên app, nên giữ thư mục cũ "In Sticker" để không mất
// dữ liệu (IndexedDB, cài đặt chạy nền, cập nhật) của máy đã cài trước đó.
const DATA_DIR_NAME = 'In Sticker';
app.setPath('userData', TEST_USER_DATA ?? path.join(app.getPath('appData'), DATA_DIR_NAME));

let mainWindow: BrowserWindow | null = null;
let reminderHost: ReminderHost | null = null;
let tramIn: TramIn | null = null;
/** Cầu nối in: nhận lệnh in phiếu từ app Nhắc việc, chỉ chạy khi máy này đã ghép nối máy in */
let printBridge: PrintBridgeHost | null = null;
/** Lần tạo cửa sổ đầu tiên lúc app tự mở khi bật máy: chạy nền, không hiện cửa sổ */
let startHidden = false;
const PRINT_PARTITION = 'in-sticker-ban-in';
/** Đang in phiếu thì chờ in xong mới cài bản mới, tối đa chừng này */
const BRIDGE_IDLE_WAIT_MS = 60_000;
const printJobs = new PrintJobs(ORIGIN, () => mainWindow, () => session.fromPartition(PRINT_PARTITION));
const blockedRequests: string[] = [];
const savedDownloads = new Set<string>();
const reservedDownloadPaths = new Set<string>();

/** Không ghi đè tệp có sẵn: thêm (1), (2) như trình duyệt. */
const uniqueDownloadPath = (dir: string, rawName: string): string => {
  const name = path.basename(rawName).replace(/[/\\?%*:|"<>]/g, '-') || 'tep-tai-ve';
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let candidate = path.join(dir, name);
  for (let i = 1; fs.existsSync(candidate) || reservedDownloadPaths.has(candidate); i += 1) {
    candidate = path.join(dir, `${stem} (${i})${ext}`);
  }
  return candidate;
};

/**
 * Lưu thẳng vào thư mục Tải về, giống Chrome trên bản web. Nếu để Electron mặc định thì mỗi tệp hiện một
 * hộp thoại, rất phiền khi xuất nhiều ảnh hoặc nhiều file mẫu theo ngành hàng.
 */
const setupDownloads = (): void => {
  session.defaultSession.on('will-download', (_event, item) => {
    const target = uniqueDownloadPath(TEST_DOWNLOAD_DIR ?? app.getPath('downloads'), item.getFilename());
    reservedDownloadPaths.add(target);
    item.setSavePath(target);
    item.once('done', (_doneEvent, state) => {
      reservedDownloadPaths.delete(target);
      const ok = state === 'completed';
      if (ok) savedDownloads.add(target);
      mainWindow?.webContents.send('download:done', { fileName: path.basename(target), path: target, ok });
    });
  });
};

const distDir = (): string => path.join(app.getAppPath(), 'dist');

const handleAppRequest = async (request: Request): Promise<Response> => {
  const url = new URL(request.url);
  if (url.host !== HOST) return new Response('Không tìm thấy', { status: 404 });

  let pathname: string;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return new Response('Đường dẫn không hợp lệ', { status: 400 });
  }

  if (pathname.startsWith('/__print/')) {
    return printJobs.respond(pathname) ?? new Response('Không tìm thấy', { status: 404 });
  }

  if (pathname.startsWith('/__tram/')) {
    return await tramIn?.respond(pathname) ?? new Response('Không tìm thấy', { status: 404 });
  }

  const root = distDir();
  const file = path.normalize(path.join(root, pathname === '/' ? 'index.html' : pathname.slice(1)));
  if (!file.startsWith(root + path.sep)) return new Response('Không được phép', { status: 403 });

  try {
    return await net.fetch(pathToFileURL(file).toString());
  } catch {
    return new Response('Không tìm thấy', { status: 404 });
  }
};

/** Chỉ nhận lệnh từ đúng trang giao diện chính của app. */
const assertTrustedSender = (event: IpcMainInvokeEvent): void => {
  const frameUrl = event.senderFrame?.url ?? '';
  if (event.sender !== mainWindow?.webContents || !frameUrl.startsWith(`${ORIGIN}/`)) {
    throw new Error('Nguồn gọi không hợp lệ');
  }
};

/** Máy in treo cũng không được chặn việc cập nhật quá lâu */
const STATION_FINISH_LIMIT_MS = 3 * 60 * 1000;

const registerTramIn = (station: TramIn): void => {
  const handle = <Args extends unknown[]>(channel: string, action: (...args: Args) => unknown): void => {
    ipcMain.handle(`tram-in:${channel}`, (event, ...args) => {
      assertTrustedSender(event);
      return action(...args as Args);
    });
  };
  const ids = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
  handle('get-state', () => station.getState());
  handle('set-enabled', (enabled: unknown) => station.setEnabled(enabled === true));
  handle('set-code', (code: unknown) => station.setCode(String(code ?? '')));
  handle('clear-code', () => station.clearCode());
  handle('set-settings', (settings: TramInSettings) => station.setSettings(settings ?? {}));
  handle('refresh', () => station.refresh());
  handle('print', (list: unknown) => station.print(ids(list)));
  handle('move-to-top', (id: unknown) => station.moveToTop(String(id)));
  handle('remove', (list: unknown) => station.remove(ids(list)));
  handle('reprint', (id: unknown) => station.reprint(String(id)));
  handle('clear-done', () => station.clearDone());
  handle('preview', (id: unknown) => station.preview(String(id)));
  handle('print-test', () => station.printTest());
  handle('get-quality', () => station.getQuality());
  handle('set-quality', (kind: TramInQualityKind, optionId: unknown) => station.setQuality(kind === 'media' ? 'media' : 'quality', String(optionId)));
  handle('open-printer-dialog', () => station.openPrinterDialog());
};

/** Thông báo của trạm in. Bấm vào thì mở app đúng chức năng Trạm in. */
const notifyTramIn = (title: string, body: string): void => {
  if (TEST_USER_DATA || !Notification.isSupported()) return;
  const notification = new Notification({ title, body, icon: path.join(distDir(), 'icon.png') });
  notification.on('click', () => {
    showMainWindow();
    mainWindow?.webContents.send('tram-in:open');
  });
  notification.show();
};

const registerIpc = (updater: Updater, station: TramIn): void => {
  ipcMain.handle('print:create', (event, request: PrintJobRequest) => {
    assertTrustedSender(event);
    return printJobs.create(request);
  });
  ipcMain.handle('print:list-printers', async (event): Promise<PrinterSummary[]> => {
    assertTrustedSender(event);
    const printers = await event.sender.getPrintersAsync();
    return printers.map((p) => ({ name: p.name, displayName: p.displayName || p.name }));
  });
  ipcMain.handle('print:send', (event, request: PrintSendRequest) => {
    assertTrustedSender(event);
    return printJobs.send(request);
  });
  ipcMain.handle('print:save-pdf', (event, request: SavePdfRequest) => {
    assertTrustedSender(event);
    return printJobs.savePdf(request);
  });
  ipcMain.handle('print:close', (event, jobId: string) => {
    assertTrustedSender(event);
    printJobs.close(jobId);
  });
  ipcMain.handle('shell:show-in-folder', (event, filePath: string) => {
    assertTrustedSender(event);
    if (savedDownloads.has(filePath)) shell.showItemInFolder(filePath);
  });

  ipcMain.handle('update:get-state', (event) => {
    assertTrustedSender(event);
    return updater.getState();
  });
  ipcMain.handle('update:check', (event) => {
    assertTrustedSender(event);
    return updater.check({ manual: true });
  });
  ipcMain.handle('update:download', (event) => {
    assertTrustedSender(event);
    return updater.download();
  });
  ipcMain.handle('update:install', async (event) => {
    assertTrustedSender(event);
    // Đang in dở mà thoát app thì không biết tờ giấy đã ra chưa: chờ in xong bản đó rồi mới cài
    await station.holdForUpdate(STATION_FINISH_LIMIT_MS);
    await printBridge?.whenIdle(BRIDGE_IDLE_WAIT_MS);
    await updater.install();
    if (updater.getState().phase !== 'installing') station.release();
  });
  ipcMain.handle('update:continue', (event) => {
    assertTrustedSender(event);
    updater.continueWithoutUpdate();
  });
  ipcMain.handle('update:set-auto-download', (event, enabled: boolean) => {
    assertTrustedSender(event);
    return updater.setAutoDownload(enabled === true);
  });
  ipcMain.handle('update:open-download-page', (event) => {
    assertTrustedSender(event);
    return updater.openDownloadPage();
  });
};

const buildMenu = (): void => {
  const template: MenuItemConstructorOptions[] = [
    ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
    { role: 'editMenu' },
    {
      label: 'Xem',
      submenu: [
        { role: 'resetZoom', label: 'Cỡ gốc' },
        { role: 'zoomIn', label: 'Phóng to' },
        { role: 'zoomOut', label: 'Thu nhỏ' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Toàn màn hình' },
        ...(app.isPackaged ? [] : [{ type: 'separator' as const }, { role: 'toggleDevTools' as const }]),
      ],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
};

const createMainWindow = (): void => {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    // Dưới 1024 px giao diện chuyển sang bố cục điện thoại, app máy tính không dùng bố cục đó.
    minWidth: 1100,
    minHeight: 680,
    show: false,
    title: 'Tools',
    backgroundColor: '#f8fafc',
    autoHideMenuBar: true,
    icon: path.join(distDir(), 'icon.png'), // Windows: biểu tượng cửa sổ và thanh tác vụ
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      plugins: true, // bật trình xem PDF cho màn xem trước bản in
      spellcheck: false,
      // Cửa sổ ẩn (chạy nền) vẫn phải tính giờ nhắc việc đúng lúc
      backgroundThrottling: false,
    },
  });

  const hidden = startHidden;
  startHidden = false;
  mainWindow.once('ready-to-show', () => {
    if (!hidden) mainWindow?.show();
  });
  // Chạy nền: đóng cửa sổ thì chỉ ẩn, để vẫn nhắc việc. Thoát hẳn bằng menu ở khay hệ thống hoặc Cmd+Q.
  mainWindow.on('close', (event) => {
    if (reminderHost?.hideOnClose()) {
      event.preventDefault();
      mainWindow?.hide();
    }
  });
  // Giao diện không mở địa chỉ nào ngoài chính nó
  mainWindow.webContents.on('will-navigate', (event, target) => {
    if (!target.startsWith(`${ORIGIN}/`)) event.preventDefault();
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.on('closed', () => {
    mainWindow = null;
    printJobs.closeAll(); // cửa sổ in ẩn không được giữ app chạy sau khi đã đóng cửa sổ chính
    // Windows: đóng hẳn cửa sổ chính là thoát app. Mac: app còn chạy ở Dock nên vẫn nhận lệnh in tiếp.
    if (process.platform !== 'darwin') printBridge?.stop();
  });

  void mainWindow.loadURL(`${ORIGIN}/`);
};

/**
 * Chặn mọi yêu cầu ra mạng từ cả giao diện lẫn cửa sổ in. Chỉ việc cập nhật, app Nhắc việc và cầu nối in ra mạng, mỗi việc qua
 * phiên riêng của nó.
 */
const blockNetwork = (target: Session): void => {
  target.webRequest.onBeforeRequest(
    { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (details, callback) => {
      blockedRequests.push(details.url);
      callback({ cancel: true });
    },
  );
};

const startApp = (): void => {
  // Bản đóng gói lấy icon từ file .icns. Bản chạy thử (npm start) chạy bằng Electron gốc nên Dock hiện icon Electron: đặt lại icon của app.
  if (process.platform === 'darwin' && !app.isPackaged) {
    app.dock?.setIcon(path.join(app.getAppPath(), 'build', 'icon-mac.png'));
  }
  protocol.handle(SCHEME, handleAppRequest);
  blockNetwork(session.defaultSession);

  const printSession = session.fromPartition(PRINT_PARTITION);
  printSession.protocol.handle(SCHEME, handleAppRequest);
  blockNetwork(printSession);
  printSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
  (globalThis as { __blockedRequests?: string[] }).__blockedRequests = blockedRequests;

  // Giao diện chỉ cần camera (quét mã, chụp ảnh checklist) và micro (ghi âm làm chuông nhắc việc). Trên Mac phải xin thêm
  // quyền của hệ điều hành.
  session.defaultSession.setPermissionRequestHandler((_wc, permission, callback, details) => {
    if (permission !== 'media' || !details.requestingUrl.startsWith(`${ORIGIN}/`)) {
      callback(false);
      return;
    }
    // Bài kiểm thử dùng camera giả, không được hiện hộp thoại xin quyền của hệ điều hành.
    if (process.platform === 'darwin' && !TEST_USER_DATA) {
      const types = (details as { mediaTypes?: string[] }).mediaTypes ?? ['video'];
      const asks = [
        ...(types.includes('video') ? [systemPreferences.askForMediaAccess('camera')] : []),
        ...(types.includes('audio') ? [systemPreferences.askForMediaAccess('microphone')] : []),
      ];
      Promise.all(asks).then((granted) => callback(granted.every(Boolean))).catch(() => callback(false));
      return;
    }
    callback(true);
  });
  session.defaultSession.setPermissionCheckHandler((_wc, permission, requestingOrigin) =>
    permission === 'media' && requestingOrigin.startsWith(ORIGIN));

  setupDownloads();

  reminderHost = new ReminderHost({
    origin: ORIGIN,
    preload: path.join(__dirname, 'preload.cjs'),
    iconPath: path.join(distDir(), 'icon.png'),
    trayIconPath: path.join(distDir(), 'tray.png'),
    settingsFile: path.join(app.getPath('userData'), 'chay-nen.json'),
    getMainWindow: () => mainWindow,
    showMainWindow,
    isTest: Boolean(TEST_USER_DATA),
  });
  reminderHost.register();
  (globalThis as { __reminderHost?: ReminderHost }).__reminderHost = reminderHost;
  startHidden = reminderHost.openedAtLogin;

  const updater = new Updater((state) => mainWindow?.webContents.send('update:state', state));
  (globalThis as { __updater?: Updater }).__updater = updater;
  const station = new TramIn({
    origin: ORIGIN,
    dataDir: app.getPath('userData'),
    getPrintSession: () => printSession,
    getMainWindow: () => mainWindow,
    onState: (state) => mainWindow?.webContents.send('tram-in:state', state),
    notify: notifyTramIn,
    isTest: Boolean(TEST_USER_DATA),
  });
  tramIn = station;
  (globalThis as { __tramIn?: TramIn }).__tramIn = station;
  registerIpc(updater, station);
  registerTramIn(station);
  buildMenu();
  createMainWindow();
  station.start();
  powerMonitor.on('resume', () => station.wake());
  app.on('browser-window-focus', () => station.focus());
  void updater.start();

  const userData = app.getPath('userData');
  printBridge = new PrintBridgeHost({
    mainOrigin: ORIGIN,
    getMainWindow: () => mainWindow,
    engineDir: path.join(__dirname, 'cau-noi-in'),
    preload: path.join(__dirname, 'cau-noi-in-preload.cjs'),
    settingsFile: path.join(userData, 'cau-noi-in.json'),
    testPrintDir: TEST_USER_DATA ? path.join(userData, 'phieu-in-thu') : undefined,
  });
  printBridge.register();

  // Bấm biểu tượng trên Dock: hiện lại cửa sổ chính, kể cả khi đang chạy nền (cửa sổ ẩn)
  app.on('activate', showMainWindow);
};

/** Người dùng bấm mở app lần nữa: đưa cửa sổ đang có ra trước, trên Mac có thể đã đóng cửa sổ nhưng app còn chạy. */
const showMainWindow = (): void => {
  if (process.platform === 'darwin') app.focus({ steal: true });
  if (!mainWindow) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
};

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Mỗi thư mục dữ liệu chỉ chạy một bản app. Kho dữ liệu chỉ cho một tiến trình mở, bản thứ hai sẽ trống dữ liệu và không lưu được gì.
const takeLock = () => {
  if (app.requestSingleInstanceLock()) {
    app.on('second-instance', showMainWindow);
    void app.whenReady().then(startApp);
  } else {
    app.quit();
  }
};
// Mac: bản cũ hơn (In Sticker chạy nền) đang giữ dữ liệu thì tắt nó trước, kẻo mở bản mới chỉ hiện cửa sổ bản cũ
if (process.platform === 'darwin' && app.isPackaged) {
  void stopOlderInstance(app.getPath('userData'), app.getVersion(), (message) => console.log(`[Mở app] ${message}`)).finally(takeLock);
} else {
  takeLock();
}
