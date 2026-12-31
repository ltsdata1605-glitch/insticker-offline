import type { CauNoiState } from '../../../electron/contract';
import type { StatusLine } from '../tram-in/tramInText';

/** Phần hiển thị của trạm in phiếu, không đụng giao diện để kiểm thử được riêng. */

/** Gõ mã tới đâu thêm gạch tới đó: k7p29qxm → K7P2-9QXM */
export const formatPairCode = (raw: string): string => {
    const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    return code.length > 4 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
};

export const isPairCodeComplete = (code: string): boolean => code.replace(/[^A-Za-z0-9]/g, '').length === 8;

/** Dòng trạng thái khi máy đã ghép nối, việc cần người dùng xử lý thì đứng trước */
export const bridgeStatus = (state: Pick<CauNoiState, 'online' | 'printerReady' | 'printing' | 'osPrinter' | 'printers'>): StatusLine => {
    if (!state.online) return { tone: 'danger', text: 'Mất kết nối máy chủ, có mạng lại là nhận lệnh in tiếp' };
    if (!state.printerReady) return { tone: 'danger', text: state.osPrinter ? `Không thấy máy in ${state.osPrinter}. Kiểm tra dây cắm` : 'Chưa chọn máy in' };
    if (state.printing) return { tone: 'busy', text: 'Đang in phiếu' };
    return { tone: 'ok', text: `Sẵn sàng in ra ${state.printers.find(p => p.name === state.osPrinter)?.displayName ?? state.osPrinter}` };
};

/** -2.5 → "-2,5 mm", 1 → "+1,0 mm" */
export const shiftText = (mm: number): string => `${mm > 0 ? '+' : ''}${mm.toFixed(1).replace('.', ',')} mm`;

/** Danh sách máy in cho ô chọn. Máy in đang chọn mà không còn thấy thì vẫn hiện, kẻo ô chọn nhảy sang máy khác. */
export const printerOptions = (state: Pick<CauNoiState, 'printers' | 'osPrinter'>): { value: string; label: string }[] => {
    const options = state.printers.map(p => ({ value: p.name, label: p.displayName }));
    if (state.osPrinter && !options.some(o => o.value === state.osPrinter)) options.unshift({ value: state.osPrinter, label: `${state.osPrinter} (không thấy)` });
    return options.length > 0 ? options : [{ value: '', label: 'Chưa thấy máy in nào' }];
};
