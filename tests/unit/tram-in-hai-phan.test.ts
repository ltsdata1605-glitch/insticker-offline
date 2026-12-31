import { describe, expect, it } from 'vitest';
import type { BackgroundSettings, CauNoiView, TramInState } from '../../electron/contract';
import { backgroundStatus, photoStatus, slipStatus, startKind } from '../../src/features/tram-in/stationModel';

/** Trạm in gộp hai phần Ảnh và Phiếu trên một màn: mở phần nào trước, mỗi phần báo gì. */
const photo = (over: Partial<TramInState> = {}) => ({
  link: 'online', hasCode: true, tray: 'A4', queue: [], printers: [{ name: 'G570', displayName: 'Canon G570' }], printer: 'G570', ...over,
}) as unknown as TramInState;
const slip = (over: Partial<CauNoiView> = {}): CauNoiView => ({
  phase: 'paired', paired: true, pairing: null, online: true, printers: [{ name: 'TM', displayName: 'EPSON TM-T82' }], osPrinter: 'TM', printerReady: true,
  shiftMm: 0, longPage: true, printing: false, testing: false, log: [], error: '', notice: '', ...over,
});
const NO_SLIP = slip({ phase: 'off', paired: false });
const CUT = 'Quản lý đã ngắt kết nối máy này';

describe('Mở Trạm in thì vào phần nào', () => {
  it('chưa dùng phần nào thì hỏi, dùng một phần thì vào thẳng phần đó', () => {
    expect(startKind(photo({ hasCode: false }), NO_SLIP, 'anh')).toBeNull();
    expect(startKind(photo(), NO_SLIP, 'phieu')).toBe('anh');
    expect(startKind(photo({ hasCode: false }), slip(), 'anh')).toBe('phieu');
  });

  it('dùng cả hai thì vào phần mở lần trước', () => {
    expect(startKind(photo(), slip(), null)).toBe('anh');
    expect(startKind(photo(), slip(), 'phieu')).toBe('phieu');
  });

  it('vừa bị quản lý ngắt kết nối thì vẫn vào phần Phiếu để thấy lý do', () => {
    expect(startKind(photo({ hasCode: false }), slip({ phase: 'unpaired', paired: false, error: CUT }), null)).toBe('phieu');
  });
});

describe('Trạng thái trên từng tab', () => {
  it('phần chưa dùng thì nói là chưa dùng, không báo lỗi', () => {
    expect(photoStatus(photo({ hasCode: false, link: 'off' })).tone).toBe('off');
    expect(slipStatus(NO_SLIP, false).tone).toBe('off');
    expect(slipStatus(slip({ phase: 'unpaired', paired: false }), false).tone).toBe('off');
  });

  it('phần đang dùng: sẵn sàng, đang nối, lỗi kèm lý do', () => {
    expect(photoStatus(photo())).toEqual({ tone: 'ok', text: 'Sẵn sàng in ra Canon G570' });
    expect(photoStatus(photo({ link: 'bad-code' })).tone).toBe('danger');
    expect(slipStatus(slip(), false)).toEqual({ tone: 'ok', text: 'Sẵn sàng in ra EPSON TM-T82' });
    expect(slipStatus(slip({ phase: 'starting' }), false).tone).toBe('busy');
    expect(slipStatus(slip({ printerReady: false }), false).tone).toBe('danger');
  });

  it('máy in sẵn sàng mà còn ảnh chưa in được hoặc chờ đổi giấy thì tab phải báo', () => {
    const queue = (...status: string[]) => photo({ queue: status.map((s, i) => ({ id: `${i}`, status: s })) as unknown as TramInState['queue'] });
    expect(photoStatus(queue('wrong-paper', 'error', 'waiting'))).toEqual({ tone: 'danger', text: '1 bản chưa in được' });
    expect(photoStatus(queue('wrong-paper', 'wrong-paper'))).toEqual({ tone: 'warning', text: '2 bản chờ đổi giấy' });
    expect(photoStatus(queue('waiting')).tone).toBe('ok');
  });

  it('phần Phiếu mất ghép nối lúc đang xem phần Ảnh thì báo ngay trên tab; đang mở phần Phiếu thì lỗi hiện trong đó', () => {
    const cut = slip({ phase: 'unpaired', paired: false, error: CUT });
    expect(slipStatus(cut, false)).toEqual({ tone: 'danger', text: CUT });
    expect(slipStatus(cut, true).tone).toBe('off');
  });
});

describe('Dòng chạy nền', () => {
  const settings = (over: Partial<BackgroundSettings>) => ({ runInBackground: true, openAtLogin: true, loginItemAvailable: true, loginStatus: 'ok', ...over }) as BackgroundSettings;
  it('nhắc khi đóng cửa sổ hay bật lại máy mà không in được', () => {
    expect(backgroundStatus(settings({})).tone).toBe('ok');
    expect(backgroundStatus(settings({ runInBackground: false })).text).toContain('ngừng in');
    expect(backgroundStatus(settings({ openAtLogin: false })).tone).toBe('warning');
    expect(backgroundStatus(settings({ loginStatus: 'blocked' })).tone).toBe('warning');
    expect(backgroundStatus(settings({ openAtLogin: false, loginItemAvailable: false })).tone).toBe('ok');
    expect(backgroundStatus(null).text).toBe('');
  });
});
