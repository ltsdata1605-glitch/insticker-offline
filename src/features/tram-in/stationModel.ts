import type { BackgroundSettings, CauNoiView, TramInJobStatus, TramInState } from '../../../electron/contract';
import { bridgeStatus } from '../cau-noi-in/cauNoiModel';
import { statusLine } from './tramInText';
import type { StatusLine } from './tramInText';

/**
 * Trạm in gồm hai phần chạy riêng, mỗi phần một máy chủ, một mã kết nối, một máy in: ảnh từ app PhotoGif 910 và phiếu từ app Nhắc
 * việc. File này chỉ tính phần hiển thị chung nên kiểm thử được riêng.
 */
export type StationKind = 'anh' | 'phieu';

export interface StationStatus {
    /** off: máy này chưa dùng phần đó */
    tone: StatusLine['tone'] | 'off';
    text: string;
}

const NOT_USED: StationStatus = { tone: 'off', text: 'Chưa dùng trên máy này' };

export const photoStatus = (state: TramInState): StationStatus => {
    if (!state.hasCode) return NOT_USED;
    if (state.link === 'bad-code') return { tone: 'danger', text: 'Mã nhân viên không còn đúng, cần nhập lại' };
    const line = statusLine(state);
    if (line.tone !== 'ok') return line;
    // Máy in sẵn sàng nhưng còn bản phải có người xử lý: đang ở phần Phiếu cũng phải thấy
    const count = (status: TramInJobStatus) => state.queue.filter(job => job.status === status).length;
    if (count('error')) return { tone: 'danger', text: `${count('error')} bản chưa in được` };
    if (count('wrong-paper')) return { tone: 'warning', text: `${count('wrong-paper')} bản chờ đổi giấy` };
    return line;
};

/** `open`: đang mở phần Phiếu, lỗi ghép nối đã hiện ngay trong đó nên không nhắc lại */
export const slipStatus = (state: CauNoiView, open: boolean): StationStatus => {
    if (state.phase === 'paired') return bridgeStatus(state);
    if (state.phase === 'pairing') return { tone: 'busy', text: 'Đang ghép nối' };
    if (state.paired) return { tone: 'busy', text: 'Đang kết nối máy chủ' };
    return state.error && !open ? { tone: 'danger', text: state.error } : NOT_USED;
};

/**
 * Mở Trạm in thì vào phần máy này đang dùng; dùng cả hai thì vào phần mở lần trước. null: chưa dùng phần nào, hỏi người dùng.
 * Phần Phiếu vừa bị ngắt kết nối (còn lỗi) vẫn tính là đang dùng để người dùng thấy lý do.
 */
export const startKind = (photo: Pick<TramInState, 'hasCode'>, slip: Pick<CauNoiView, 'paired' | 'error'>, last: StationKind | null): StationKind | null => {
    const slipUsed = slip.paired || Boolean(slip.error);
    if (photo.hasCode && slipUsed) return last ?? 'anh';
    if (photo.hasCode) return 'anh';
    return slipUsed ? 'phieu' : null;
};

/** Hai phần chọn trùng một máy in: nhắc ở phần đang mở, không chặn */
export const SAME_PRINTER: Record<StationKind, string> = {
    anh: 'Phần Phiếu cũng đang dùng máy in này. Ảnh và phiếu dùng giấy khác nhau, nên chọn máy in khác.',
    phieu: 'Phần Ảnh cũng đang dùng máy in này. Ảnh và phiếu dùng giấy khác nhau, nên chọn máy in khác.',
};

/** Máy có nhận bản in khi đóng cửa sổ, khi vừa bật máy không */
export const backgroundStatus = (settings: BackgroundSettings | null): StationStatus => {
    if (!settings) return { tone: 'off', text: '' };
    if (!settings.runInBackground) return { tone: 'warning', text: 'Đang tắt: đóng cửa sổ là ngừng in' };
    if (settings.loginItemAvailable !== false && !settings.openAtLogin) return { tone: 'warning', text: 'Bật máy phải tự mở Tools' };
    if (settings.openAtLogin && settings.loginStatus && settings.loginStatus !== 'ok') return { tone: 'warning', text: 'Tools chưa tự chạy khi bật máy' };
    return { tone: 'ok', text: 'Đóng cửa sổ vẫn in' };
};
