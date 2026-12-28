/**
 * File mã từ app Nhắc việc (Tạo - Quét QR): kiểu dữ liệu, đọc dữ liệu máy chủ trả về, ghép, tìm và xuất.
 * Thuần dữ liệu, không đụng giao diện hay mạng, để kiểm thử được.
 */

/** Đang mở màn Danh sách thì hỏi file mới mỗi phút */
export const FILE_CODE_SYNC_EVERY = 60_000;
/** Giờ lưu lấy theo đồng hồ điện thoại nên có thể lệch: mỗi lần hỏi file mới thì lùi lại khoảng này để không sót */
export const FILE_CODE_OVERLAP_MS = 15 * 60_000;

export interface CodeFile {
    id: string;
    name: string;
    /** scan: quét vào danh sách; gen: lưu khi tạo mã QR / Barcode */
    source: 'scan' | 'gen';
    /** Số mã khác nhau và tổng số lượng */
    codes: number;
    qty: number;
    /** Người lưu: họ tên, và bộ phận / Quản lý / PG kèm hãng */
    ownerName: string;
    ownerNote: string;
    createdAt: number;
    updatedAt: number;
}

export interface CodeItem {
    code: string;
    qty: number;
    at: number;
}

export interface CodeFileDetail extends CodeFile {
    items: CodeItem[];
}

export interface CodeFilePage {
    files: CodeFile[];
    /** Máy chủ chỉ gửi tối đa chừng này file mới nhất */
    limit: number;
    /** Giờ máy chủ lúc đọc, dùng để hỏi tiếp file đổi sau đó */
    now: number;
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === 'object' ? (value as Record<string, unknown>) : null);
const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const num = (value: unknown): number => (Number.isFinite(Number(value)) ? Number(value) : 0);

const parseInfo = (value: unknown): CodeFile | null => {
    const d = record(value);
    if (!d || !text(d.id)) return null;
    return {
        id: text(d.id),
        name: text(d.name) || 'File không tên',
        source: d.source === 'gen' ? 'gen' : 'scan',
        codes: num(d.codes),
        qty: num(d.qty),
        ownerName: text(d.ownerName) || 'Không rõ',
        ownerNote: text(d.ownerNote),
        createdAt: num(d.createdAt),
        updatedAt: num(d.updatedAt),
    };
};

export const parseFilePage = (data: unknown): CodeFilePage | null => {
    const d = record(data);
    if (!d || !Array.isArray(d.files)) return null;
    return { files: d.files.map(parseInfo).filter((file): file is CodeFile => file !== null), limit: num(d.limit) || 200, now: num(d.now) };
};

export const parseFileDetail = (data: unknown): CodeFileDetail | null => {
    const raw = record(record(data)?.file);
    const info = parseInfo(raw);
    if (!info || !Array.isArray(raw?.items)) return null;
    const items = raw.items.map(record).filter(item => item !== null && text(item.code) !== '')
        .map(item => ({ code: text(item!.code), qty: num(item!.qty) || 1, at: num(item!.at) }));
    return { ...info, items };
};

/** Ghép file vừa đổi vào danh sách đang có, mới nhất đứng đầu */
export const mergeFiles = (current: CodeFile[], changed: CodeFile[], limit: number): CodeFile[] => {
    const byId = new Map(current.map(file => [file.id, file]));
    for (const file of changed) byId.set(file.id, file);
    return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, limit);
};

const noMarks = (value: string): string => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
const plain = (value: string): string => noMarks(value).toLowerCase();

/** Tìm theo tên file hoặc người lưu, không cần gõ dấu */
export const searchFiles = (files: CodeFile[], query: string): CodeFile[] => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) return files;
    return files.filter(file => {
        const hay = plain(`${file.name} ${file.ownerName} ${file.ownerNote}`);
        return words.every(word => hay.includes(word));
    });
};

/** Mỗi dòng một mã, dán thẳng được vào Tạo mã › Nhập nhiều dòng */
export const codesText = (items: CodeItem[]): string => items.map(item => item.code).join('\n');

/** Hai cột giống file Excel xuất từ điện thoại */
export const excelRows = (items: CodeItem[]): (string | number)[][] => [['CODE', 'SỐ LƯỢNG'], ...items.map(item => [item.code, item.qty])];

/** Tên file không dấu, giống file Excel xuất từ điện thoại, để gửi đi máy nào cũng mở được */
export const excelFileName = (file: CodeFile): string => {
    const base = noMarks(file.name).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'khong_ten';
    return `File_Code_${base}.xlsx`;
};

/** Lý do không đọc được file, nói theo cách người dùng xử lý được */
export const failText = (status: number, message: string): string => {
    if (status === 401) return 'Máy đã bị thu hồi trong app Nhắc việc. Ghép nối lại bằng mã mới.';
    if (status === 404) return 'App Nhắc việc trên máy chủ chưa có tính năng Danh sách. Báo người quản trị cập nhật máy chủ.';
    return message;
};
