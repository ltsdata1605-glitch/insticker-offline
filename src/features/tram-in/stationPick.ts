import { useSyncExternalStore } from 'react';
import type { StationKind } from './stationModel';

/** Phần đang mở trong Trạm in (Ảnh hay Phiếu). Nằm ngoài màn hình vì bấm vào thông báo cũng phải mở đúng phần. */
const LAST_KEY = 'tramIn.phan';
let picked: StationKind | null = null;
const listeners = new Set<() => void>();

export const pickStation = (kind: StationKind): void => {
    picked = kind;
    try {
        localStorage.setItem(LAST_KEY, kind);
    } catch {
        // Không nhớ được thì lần sau vào phần Ảnh
    }
    listeners.forEach(listener => listener());
};

export const lastStation = (): StationKind | null => {
    try {
        const saved = localStorage.getItem(LAST_KEY);
        return saved === 'anh' || saved === 'phieu' ? saved : null;
    } catch {
        return null;
    }
};

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

/** null: từ lúc mở app chưa vào phần nào */
export const usePickedStation = (): StationKind | null => useSyncExternalStore(subscribe, () => picked);
