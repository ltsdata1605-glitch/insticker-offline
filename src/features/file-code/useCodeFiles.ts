import { useCallback, useEffect, useRef, useState } from 'react';
import { FILE_CODE_OVERLAP_MS, FILE_CODE_SYNC_EVERY, failText, mergeFiles, parseFilePage, type CodeFile } from './fileCodeModel';

export interface CodeFilesState {
    /** null: chưa đọc được lần nào */
    files: CodeFile[] | null;
    limit: number;
    loading: boolean;
    /** Lần đọc gần nhất có lỗi (danh sách cũ vẫn giữ) */
    error: string;
    lastAt: number;
}

const EMPTY: CodeFilesState = { files: null, limit: 200, loading: false, error: '', lastAt: 0 };

/**
 * Danh sách file mã của kho máy đã ghép nối. Mở màn hoặc bấm Làm mới thì đọc lại tất cả (thấy cả file đã xoá);
 * đang mở thì mỗi phút chỉ hỏi file mới đổi. Không lưu xuống máy: ngắt kết nối hoặc bị thu hồi là không còn gì để xem.
 */
export const useCodeFiles = (token: string | undefined, active: boolean) => {
    const [state, setState] = useState<CodeFilesState>(EMPTY);
    const serverNow = useRef(0);
    const running = useRef(0);
    const latest = useRef(0);

    const load = useCallback(async (full: boolean) => {
        const api = window.stickerDesktop?.reminders;
        // Đang có lượt đọc thì lượt tự động bỏ qua, lượt người dùng bấm vẫn chạy và thay lượt cũ
        if (!api || !token || (!full && running.current > 0)) return;
        const turn = ++latest.current;
        running.current += 1;
        if (full) setState(s => ({ ...s, loading: true }));
        try {
            const since = full || !serverNow.current ? undefined : serverNow.current - FILE_CODE_OVERLAP_MS;
            const res = await api.nhacViecFiles(token, since);
            if (turn !== latest.current) return;
            const page = res.ok ? parseFilePage(res.data) : null;
            if (!page) {
                setState(s => ({ ...s, loading: false, error: res.ok ? 'Máy chủ trả về dữ liệu lạ, thử lại sau.' : failText(res.status, res.message) }));
                return;
            }
            serverNow.current = page.now;
            setState(s => ({
                files: since === undefined ? mergeFiles([], page.files, page.limit) : mergeFiles(s.files ?? [], page.files, page.limit),
                limit: page.limit,
                loading: false,
                error: '',
                lastAt: Date.now(),
            }));
        } catch (error) {
            console.error('[File Code] Không đọc được danh sách file', error);
            if (turn === latest.current) setState(s => ({ ...s, loading: false, error: 'Không đọc được danh sách file, thử lại sau.' }));
        } finally {
            running.current -= 1;
        }
    }, [token]);

    // Đổi kho (ghép nối lại) hoặc ngắt kết nối: bỏ danh sách cũ, bỏ cả lượt đọc còn dở
    useEffect(() => () => {
        latest.current += 1;
        serverNow.current = 0;
        setState(EMPTY);
    }, [token]);

    useEffect(() => {
        if (!active || !token) return;
        void load(true);
        const timer = window.setInterval(() => void load(false), FILE_CODE_SYNC_EVERY);
        return () => window.clearInterval(timer);
    }, [active, token, load]);

    const refresh = useCallback(() => load(true), [load]);
    const drop = useCallback((id: string) => setState(s => ({ ...s, files: s.files?.filter(file => file.id !== id) ?? null })), []);
    return { ...state, refresh, drop };
};
