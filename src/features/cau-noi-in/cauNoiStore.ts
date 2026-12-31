import { useEffect, useSyncExternalStore } from 'react';
import type { CauNoiView } from '../../../electron/contract';

const REOPEN_MS = 5000;

/** Trạng thái phần in phiếu do main process giữ. Chỉ đọc, không khởi động gì. */
let state: CauNoiView | null = null;
let started = false;
const listeners = new Set<() => void>();

const receive = (next: CauNoiView): void => {
    state = next;
    listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (!started) {
        started = true;
        window.stickerDesktop.cauNoi.onState(receive);
        void window.stickerDesktop.cauNoi.getState().then(current => { if (!state) receive(current); });
    }
    return () => {
        listeners.delete(listener);
    };
};

/** null trong tích tắc đầu, trước khi nhận được trạng thái */
export const useCauNoi = (): CauNoiView | null => useSyncExternalStore(subscribe, () => state);

/** Đang xem phần Phiếu: khởi động phần chạy nền nếu chưa chạy, và dò lại máy in vừa cắm hay vừa rút */
export const useCauNoiEngine = (active: boolean, phase: CauNoiView['phase'] | undefined): void => {
    const off = phase === undefined || phase === 'off';
    useEffect(() => {
        if (!active || !off) return undefined;
        const open = () => void window.stickerDesktop.cauNoi.open().then(receive);
        open();
        // Phần chạy nền vừa bị sập thì gọi lại sau ít giây
        const timer = window.setInterval(open, REOPEN_MS);
        return () => window.clearInterval(timer);
    }, [active, off]);
    useEffect(() => {
        if (active) void window.stickerDesktop.cauNoi.send({ type: 'refresh' });
    }, [active]);
};
