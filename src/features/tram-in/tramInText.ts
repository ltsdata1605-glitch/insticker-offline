import type { TramInDone, TramInJob, TramInState } from '../../../electron/contract';
import { TRAM_IN_PAPERS } from '../../../electron/tramInModel';
import { timeOfDay } from '../nhac-viec/nhacViecModel';

export const customerName = (name: string): string => name || 'Khách';

export const trayLabel = (state: Pick<TramInState, 'tray'>): string => TRAM_IN_PAPERS.find(paper => paper.id === state.tray)?.label ?? state.tray;

const oneDecimal = (value: number): string => value.toLocaleString('vi-VN', { maximumFractionDigits: 1 });

export const jobMeta = (job: Pick<TramInJob, 'kind' | 'sheets' | 'paperLabel' | 'createdAt'>): string =>
    [job.kind, `${job.sheets} tờ ${job.paperLabel}`, `gửi lúc ${timeOfDay(job.createdAt)}`].filter(Boolean).join(' · ');

export const doneMeta = (job: TramInDone): string => [
    job.kind,
    `${job.sheets} tờ ${job.paperLabel}`,
    timeOfDay(job.at),
    job.printer,
    job.downloadSeconds !== undefined && job.printSeconds !== undefined ? `tải ${oneDecimal(job.downloadSeconds)} giây, in ${oneDecimal(job.printSeconds)} giây` : '',
].filter(Boolean).join(' · ');

/** In được ngay với giấy đang có trong khay */
export const isPrintable = (job: TramInJob, tray: TramInState['tray']): boolean => (job.status === 'waiting' || job.status === 'error') && job.paper === tray;

export interface StatusLine {
    tone: 'ok' | 'busy' | 'warning' | 'danger';
    text: string;
}

/** Một dòng nói trạm in đang làm gì, việc cần người dùng xử lý thì đứng trước */
export const statusLine = (state: TramInState): StatusLine => {
    const current = state.queue.find(job => job.status === 'downloading' || job.status === 'printing');
    if (current) {
        const name = customerName(current.name);
        return { tone: 'busy', text: current.status === 'printing' ? `Đang gửi máy in: ${name}` : `Đang tải bản in của ${name}: ${current.percent ?? 0}%` };
    }
    if (state.link === 'offline') return { tone: 'danger', text: 'Mất kết nối máy chủ, đang nối lại' };
    if (state.link !== 'online') return { tone: 'busy', text: 'Đang kết nối máy chủ' };
    if (state.printerProblem) return { tone: 'danger', text: state.printerProblem };
    if (state.busy) return { tone: 'busy', text: 'Đang gửi máy in' };
    const printer = state.printers.find(item => item.name === state.printer);
    return { tone: 'ok', text: printer ? `Sẵn sàng in ra ${printer.displayName}` : 'Sẵn sàng nhận bản in' };
};
