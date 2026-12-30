import { useEffect, useState } from 'react';
import type { BackgroundChange, BackgroundSettings, CauNoiState } from '../../../electron/contract';

const REOPEN_MS = 5000;

/** Trạng thái cầu nối in từ main process. Mở màn lần đầu mới khởi động phần chạy nền. */
export const useCauNoi = (active: boolean): CauNoiState | null => {
    const [state, setState] = useState<CauNoiState | null>(null);
    useEffect(() => window.stickerDesktop.cauNoi.onState(setState), []);
    const off = !state || state.phase === 'off';
    useEffect(() => {
        if (!active || !off) return undefined;
        const open = () => void window.stickerDesktop.cauNoi.open().then(setState);
        open();
        // Phần chạy nền vừa bị sập thì gọi lại sau ít giây
        const timer = window.setInterval(open, REOPEN_MS);
        return () => window.clearInterval(timer);
    }, [active, off]);
    // Vào màn thì dò lại máy in: vừa cắm hay vừa rút
    useEffect(() => {
        if (active) void window.stickerDesktop.cauNoi.send({ type: 'refresh' });
    }, [active]);
    return state;
};

/** Cài đặt chạy nền, khởi động cùng máy của Tools (dùng chung với Nhắc việc) */
export const useBackground = (active: boolean) => {
    const [settings, setSettings] = useState<BackgroundSettings | null>(null);
    useEffect(() => {
        if (active) void window.stickerDesktop.reminders.getBackground().then(setSettings);
    }, [active]);
    const change = (next: BackgroundChange) => void window.stickerDesktop.reminders.setBackground(next).then(setSettings);
    return { settings, change };
};
