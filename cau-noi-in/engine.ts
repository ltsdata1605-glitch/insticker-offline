// Điểm vào của cửa sổ ẩn "Cầu nối in": nối bridge.ts với máy chủ Nhắc việc và với main process của Tools.
import type { CauNoiCommand, CauNoiEngineApi } from '../electron/contract';
import { PrintBridge } from './bridge';
import { createFirebaseBackend } from './firebaseBackend';
import { slipFontCss, type SlipFontFile } from './shared/slip';
import barlowLatin from './fonts/barlow-condensed-latin-700-normal.woff2';
import barlowLatinExt from './fonts/barlow-condensed-latin-ext-700-normal.woff2';
import barlowVietnamese from './fonts/barlow-condensed-vietnamese-700-normal.woff2';
import monoLatin from './fonts/jetbrains-mono-latin-700-normal.woff2';
import monoLatinExt from './fonts/jetbrains-mono-latin-ext-700-normal.woff2';

const { cauNoiEngine: host } = window as unknown as { cauNoiEngine: CauNoiEngineApi };

// Phông của phiếu nằm sẵn trong app (esbuild nhúng dạng data:), in được cả khi mạng chập chờn
const FONTS: Record<SlipFontFile, string> = {
  'barlow-condensed-latin-700-normal.woff2': barlowLatin,
  'barlow-condensed-latin-ext-700-normal.woff2': barlowLatinExt,
  'barlow-condensed-vietnamese-700-normal.woff2': barlowVietnamese,
  'jetbrains-mono-latin-700-normal.woff2': monoLatin,
  'jetbrains-mono-latin-ext-700-normal.woff2': monoLatinExt,
};

const store = {
  get: <T,>(key: string): T | null => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
    } catch {
      return null;
    }
  },
  set: (key: string, value: unknown) => {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  },
};

/** Khoá riêng của máy in: CryptoKey không xuất ra được, cất nguyên đối tượng trong IndexedDB */
const openKeyDb = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open('cau-noi-in', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('kv');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
const keys = {
  get: async (): Promise<CryptoKeyPair | null> => {
    const db = await openKeyDb();
    return new Promise((resolve, reject) => {
      const request = db.transaction('kv').objectStore('kv').get('keys');
      request.onsuccess = () => resolve((request.result as CryptoKeyPair | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  },
  set: async (value: CryptoKeyPair | null): Promise<void> => {
    const db = await openKeyDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('kv', 'readwrite');
      if (value) tx.objectStore('kv').put(value, 'keys');
      else tx.objectStore('kv').delete('keys');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};

const boot = async (): Promise<void> => {
  const { emulator, ...info } = await host.info();
  const bridge = new PrintBridge({
    backend: createFirebaseBackend(emulator),
    keys,
    store,
    listPrinters: host.listPrinters,
    print: host.print,
    onState: host.postState,
    info,
    fontCss: slipFontCss((file) => FONTS[file]),
  });
  window.addEventListener('online', () => bridge.setOnline(true));
  window.addEventListener('offline', () => bridge.setOnline(false));
  host.onResume(() => void bridge.resume());
  host.onCommand((command: CauNoiCommand) => void bridge.command(command));
  await bridge.start();
};

void boot();
