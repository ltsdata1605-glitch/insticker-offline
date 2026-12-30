import type { CauNoiCommand } from '../contract';

// Cửa sổ ẩn Cầu nối in được tới đâu, nhận lệnh gì. Không phụ thuộc Electron để kiểm thử được riêng.

/** Đúng các máy chủ cần để ghép nối, đăng nhập và nhận lệnh in. Không dùng ký tự đại diện. */
export const ENGINE_HOSTS: readonly string[] = [
  'identitytoolkit.googleapis.com',
  'securetoken.googleapis.com',
  'firestore.googleapis.com',
  'asia-southeast1-nhac-viec-90eb7.cloudfunctions.net',
];
/** Firebase Emulator trên chính máy này: đăng nhập, dữ liệu, hàm máy chủ */
const EMULATOR_ORIGINS: readonly string[] = ['http://127.0.0.1:9099', 'http://127.0.0.1:8080', 'http://127.0.0.1:5001'];

const allowedOrigins = (emulator: boolean): readonly string[] => (emulator ? EMULATOR_ORIGINS : ENGINE_HOSTS.map((host) => `https://${host}`));

export const isAllowedEngineUrl = (url: string, emulator: boolean): boolean => {
  try {
    return allowedOrigins(emulator).includes(new URL(url).origin);
  } catch {
    return false;
  }
};

export const engineCsp = (emulator: boolean): string =>
  `default-src 'none'; script-src 'self'; connect-src ${allowedOrigins(emulator).join(' ')}; base-uri 'none'; form-action 'none'`;

/** Lệnh từ giao diện chính: chỉ nhận đúng các lệnh đã biết với đúng kiểu dữ liệu */
export const parseCommand = (raw: unknown): CauNoiCommand | null => {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  switch (value.type) {
    case 'pair':
      return typeof value.code === 'string' ? { type: 'pair', code: value.code.slice(0, 20) } : null;
    case 'set-printer':
      return typeof value.name === 'string' && value.name ? { type: 'set-printer', name: value.name } : null;
    case 'set-calib':
      return {
        type: 'set-calib',
        shiftMm: typeof value.shiftMm === 'number' && Number.isFinite(value.shiftMm) ? value.shiftMm : undefined,
        longPage: typeof value.longPage === 'boolean' ? value.longPage : undefined,
      };
    case 'unpair':
    case 'refresh':
    case 'test-print':
      return { type: value.type };
    default:
      return null;
  }
};
