import { useSyncExternalStore } from 'react';
import type { TramInState } from '../../../electron/contract';

/** Trạng thái trạm in do main process giữ. Giao diện chỉ hiển thị và gửi lệnh. */
let state: TramInState | null = null;
let started = false;
const listeners = new Set<() => void>();

const receive = (next: TramInState): void => {
    state = next;
    listeners.forEach(listener => listener());
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (!started) {
        started = true;
        window.stickerDesktop.tramIn.onState(receive);
        void window.stickerDesktop.tramIn.getState().then(current => { if (!state) receive(current); });
    }
    return () => {
        listeners.delete(listener);
    };
};

/** null trong tích tắc đầu, trước khi nhận được trạng thái */
export const useTramIn = (): TramInState | null => useSyncExternalStore(subscribe, () => state);
