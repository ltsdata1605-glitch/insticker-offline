import { session } from 'electron';

/**
 * Cầu nối với app Nhắc việc (máy chủ Firebase): ghép nối máy bằng mã của quản lý, lấy việc được giao cho kho, báo đã xong
 * và đọc các file mã nhân viên của kho đã lưu (Tạo - Quét QR).
 * Chỉ đi tới đúng địa chỉ HTTPS của hàm toolsApi, qua phiên mạng riêng trong main process (giao diện vẫn bị chặn mạng).
 * Bài kiểm thử đặt STICKER_NHACVIEC_BASE (http://127.0.0.1:...) để không ra mạng.
 */
export const NHAC_VIEC_BASE = 'https://asia-southeast1-nhac-viec-90eb7.cloudfunctions.net/toolsApi';
const PARTITION = 'nhac-viec-app-link';
const MAX_BYTES = 1024 * 1024;

export type NhacViecCallResult =
  | { ok: true; data: unknown }
  /** status 0: không kết nối được; 401: mã thiết bị không còn hiệu lực (bị thu hồi) */
  | { ok: false; status: number; message: string };

const baseUrl = (isTest: boolean): string | null => {
  const mock = process.env.STICKER_NHACVIEC_BASE;
  if (isTest && mock && /^http:\/\/127\.0\.0\.1:\d+\//.test(mock)) return mock.replace(/\/?$/, '');
  return NHAC_VIEC_BASE;
};

const call = async (
  method: 'GET' | 'POST',
  path: string,
  isTest: boolean,
  options: { body?: unknown; token?: string } = {},
): Promise<NhacViecCallResult> => {
  const base = baseUrl(isTest);
  if (!base) return { ok: false, status: 0, message: 'Chưa cấu hình địa chỉ app Nhắc việc' };
  const url = `${base}${path}`;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  try {
    const response = await session.fromPartition(PARTITION).fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(20_000),
      cache: 'no-store',
    });
    const host = new URL(response.url || url).hostname;
    const expected = new URL(base).hostname;
    if (host !== expected) return { ok: false, status: 0, message: `Chuyển hướng lạ: ${host}` };
    const text = await response.text();
    if (text.length > MAX_BYTES) return { ok: false, status: response.status, message: 'Dữ liệu quá lớn' };
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (response.ok) return { ok: true, data: json };
    const error = (json as { error?: unknown } | null)?.error;
    return { ok: false, status: response.status, message: typeof error === 'string' ? error : `Mã ${response.status}` };
  } catch {
    return { ok: false, status: 0, message: 'Không kết nối được app Nhắc việc. Kiểm tra mạng rồi thử lại.' };
  }
};

/** Đổi mã ghép nối (8 ký tự, quản lý tạo trong app Nhắc việc) lấy mã thiết bị của máy này */
export const pairNhacViec = (code: string, deviceName: string, isTest: boolean) =>
  call('POST', '/pair', isTest, { body: { code, deviceName } });

/** Việc đang giao cho kho của máy (đang mở, và vừa đổi trong 3 ngày) */
export const fetchNhacViecTasks = (token: string, isTest: boolean) => call('GET', '/tasks', isTest, { token });

/** Báo máy đã xong một việc */
export const reportNhacViecDone = (token: string, body: { id: string; by: string; at: number }, isTest: boolean) =>
  call('POST', '/done', isTest, { token, body });

/** Các file mã mới nhất của kho (tên, số mã, người lưu). Có `since` thì chỉ lấy file đổi từ lúc đó (giờ máy chủ, ms) */
export const fetchNhacViecFiles = (token: string, since: number | undefined, isTest: boolean) =>
  call('GET', since ? `/files?since=${Math.floor(since)}` : '/files', isTest, { token });

/** Một file mã kèm đầy đủ các mã */
export const fetchNhacViecFile = (token: string, id: string, isTest: boolean) =>
  call('GET', `/file?id=${encodeURIComponent(id)}`, isTest, { token });
