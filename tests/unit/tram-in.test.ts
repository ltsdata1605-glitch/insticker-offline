import { describe, expect, it } from 'vitest';
import type { TramInState } from '../../electron/contract';
import { PSK, bestQuality, buildTicket, optionId, readOptions } from '../../electron/printSchema';
import { PrinterQuality } from '../../electron/printerQuality';
import type { PrinterDriver, SavedQuality } from '../../electron/printerQuality';
import {
  HISTORY_BYTES, HISTORY_MS, buildPrintHtml, expiredJobs, isVirtualPrinter, orderQueue, paperLabel, paperOf, parseQueue, pickNext, placeImage,
} from '../../electron/tramInModel';
import type { QueuedJob } from '../../electron/tramInModel';
import { statusLine } from '../../src/features/tram-in/tramInText';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const rawJob = (n: number, giay = [101.6, 152.4], extra: Record<string, unknown> = {}) => ({
  id: id(n), tao: n, ten: `Khách ${n}`, phan: 1, dai: 30, ban: false,
  bo: { giay, vien: false, loai: 'Ảnh ghép', anh: [{ w: 10, h: 10, dai: 10 }, { w: 10, h: 10, dai: 20 }], trang: [[{ x: 0, l: 0, t: 0, w: 50, h: 50, xoay: false }]] },
  ...extra,
});
const jobs = (...raw: unknown[]) => parseQueue({ viec: raw }) as QueuedJob[];
const rules = (over: Partial<Parameters<typeof pickNext>[1]> = {}) => ({ tray: '10x15' as const, forced: new Set<string>(), errors: new Map<string, string>(), ...over });

describe('Trạm in: danh sách chờ', () => {
  it('nhận đúng khổ giấy theo mm', () => {
    expect(paperOf([210, 297])).toBe('A4');
    expect(paperOf([101.6, 152.4])).toBe('10x15');
    expect(paperOf([127, 178])).toBe('13x18');
    expect(paperOf([100, 100])).toBeNull();
    expect(paperLabel([100, 100])).toBe('100 × 100 mm');
  });

  it('bản hỏng, mã lạ hoặc dung lượng không khớp thì bỏ qua, bản đúng vẫn còn', () => {
    const wrongImage = rawJob(5);
    wrongImage.bo.trang[0][0].x = 7;
    expect(jobs(rawJob(1), { id: '../../etc' }, null, rawJob(2, undefined, { id: '../x' }), rawJob(3, undefined, { dai: 31 }), rawJob(4, [1, 1]), wrongImage).map((job) => job.id)).toEqual([id(1)]);
    expect(parseQueue({})).toBeNull();
    expect(parseQueue(null)).toBeNull();
  });

  it('chỉ tự in bản đúng khổ trong khay; bản bấm In đi trước dù khác khổ; bản lỗi và bản máy khác đang in thì bỏ qua', () => {
    const queue = jobs(rawJob(1, [210, 297]), rawJob(2, undefined, { ban: true }), rawJob(3), rawJob(4));
    expect(pickNext(queue, rules())?.id).toBe(id(3));
    expect(pickNext(queue, rules({ errors: new Map([[id(3), 'kẹt giấy']]) }))?.id).toBe(id(4));
    expect(pickNext(queue, rules({ forced: new Set([id(1)]) }))?.id).toBe(id(1));
    expect(pickNext(queue, rules({ tray: 'A5' }))).toBeNull();
  });

  it('bản đưa lên đầu đứng trước, bản không còn thì thôi', () => {
    const queue = jobs(rawJob(1), rawJob(2), rawJob(3));
    expect(orderQueue(queue, [id(3), id(9), id(2)]).map((job) => job.id)).toEqual([id(3), id(2), id(1)]);
  });

  it('bản đã in quá 12 giờ hoặc vượt dung lượng thì dọn', () => {
    const now = 1e12;
    const list = [{ luc: now, dai: 10 }, { luc: now - HISTORY_MS - 1, dai: 10 }];
    expect(expiredJobs(list, now)).toEqual([list[1]]);
    expect(expiredJobs([{ luc: now, dai: HISTORY_BYTES }, { luc: now - 1, dai: 1 }], now)).toHaveLength(1);
  });

  it('ảnh xoay: khung ngang đặt đúng tâm chỗ in; tài liệu in đúng khổ, mỗi tờ một trang', () => {
    const placed = placeImage({ l: 0, t: 0, w: 100, h: 150, xoay: true }, [100, 150]);
    expect(placed).toEqual({ left: 50, top: 50, width: 150, height: (100 / 150) * 100, rotated: true });
    const html = buildPrintHtml({ giay: [127, 177.8], vien: true, trang: [[{ x: 0, l: 0, t: 0, w: 1, h: 1, xoay: true }], [{ x: 1, l: 0, t: 0, w: 1, h: 1, xoay: false }]] });
    expect(html).toContain('@page{size:127mm 177.8mm;margin:0}');
    expect(html.match(/class="to"/g)).toHaveLength(2);
    expect(html).toContain('rotate(-90deg)');
  });

  it('máy in ảo không ra giấy', () => {
    expect(isVirtualPrinter({ name: 'Microsoft Print to PDF', displayName: '' })).toBe(true);
    expect(isVirtualPrinter({ name: 'Canon G570 series', displayName: 'Canon G570 series' })).toBe(false);
  });
});

const CANON = 'http://www.canon.com/ns/printschema';
const schema = (root: string, quality: string, media: string) => `<?xml version="1.0"?><!-- x --><psf:${root} xmlns:psf="http://schemas.microsoft.com/windows/2003/08/printing/printschemaframework"
 xmlns:psk="${PSK}" xmlns:ns0000="${CANON}" version="1"><psf:Feature name="psk:PageOutputQuality">${quality}</psf:Feature><psf:Feature name='psk:PageMediaType'>${media}</psf:Feature></psf:${root}>`;
const CAPABILITIES = schema('PrintCapabilities',
  '<psf:Option name="psk:Normal"/><psf:Option name="psk:High"/><psf:Option name="psk:Draft"/>',
  `<psf:Option name="psk:Plain"/><psf:Option name="ns0000:ProPlatinum"><psf:Property name="psk:DisplayName"><psf:Value>Photo Paper Pro &amp; Platinum</psf:Value></psf:Property></psf:Option>`);

describe('Trạm in: loại giấy và chất lượng của máy in Windows', () => {
  it('đọc lựa chọn từ XML của driver, tên hãng đặt hiện đúng', () => {
    expect(readOptions(CAPABILITIES, 'PageMediaType')).toEqual([
      { ns: PSK, name: 'Plain', label: 'Giấy thường' },
      { ns: CANON, name: 'ProPlatinum', label: 'Photo Paper Pro & Platinum' },
    ]);
    expect(bestQuality(readOptions(CAPABILITIES, 'PageOutputQuality'))?.name).toBe('High');
    expect(readOptions('', 'PageMediaType')).toEqual([]);
  });

  it('phiếu đổi cài đặt đọc lại được đúng lựa chọn đã ghi', () => {
    const option = { ns: CANON, name: 'ProPlatinum' };
    expect(readOptions(buildTicket([{ feature: 'PageMediaType', option }]), 'PageMediaType')[0]).toMatchObject(option);
  });

  /** Driver giả: khối cài đặt là chữ "chất lượng,loại giấy" */
  const fakeDriver = () => {
    const log: string[] = [];
    const state = { broken: false };
    const driver: PrinterDriver = {
      readDevMode: () => Buffer.from('psk:Normal,psk:Plain'),
      applyDevMode: (printer, devMode) => { if (state.broken) throw new Error('mất máy in'); log.push(`${printer}: ${devMode}`); return devMode; },
      describePrinter: (_, devMode) => {
        const [quality, media] = devMode.toString().split(',');
        return { capabilities: CAPABILITIES, ticket: schema('PrintTicket', `<psf:Option name="${quality}"/>`, `<psf:Option name="${media}"/>`) };
      },
      changeDevMode: (_, devMode, feature, option) => {
        const parts = devMode.toString().split(',');
        parts[feature === 'PageOutputQuality' ? 0 : 1] = `${option.ns === PSK ? 'psk' : 'ns0000'}:${option.name}`;
        return Buffer.from(parts.join(','));
      },
      openPreferences: async () => Buffer.from('psk:Draft,psk:Plain'),
    };
    return { driver, log, state };
  };

  it('lần đầu tự đặt chất lượng cao nhất; đổi loại giấy nhớ riêng từng khổ; nạp đúng bản của khổ trong khay trước khi in', async () => {
    const { driver, log, state } = fakeDriver();
    const saved: SavedQuality = {};
    let saves = 0;
    const quality = new PrinterQuality(saved, () => { saves += 1; }, async () => driver);
    expect(await quality.applyBeforePrint('G570', '10x15')).toBe('ok');
    expect(log.at(-1)).toBe('G570: psk:High,psk:Plain');

    const photo = optionId({ ns: CANON, name: 'ProPlatinum' });
    expect(await quality.set('G570', '10x15', 'media', photo)).toMatchObject({ ok: true, mediaId: photo, qualityId: optionId({ ns: PSK, name: 'High' }) });
    await quality.set('G570', 'A4', 'media', optionId({ ns: PSK, name: 'Plain' }));
    await quality.applyBeforePrint('G570', '10x15');
    expect(log.at(-1)).toBe('G570: psk:High,ns0000:ProPlatinum');
    await quality.applyBeforePrint('G570', 'A4');
    expect(log.at(-1)).toBe('G570: psk:High,psk:Plain');
    expect(saves).toBe(3);

    expect(await quality.openDialog('G570', 'A4')).toMatchObject({ ok: true, qualityId: optionId({ ns: PSK, name: 'Draft' }) });
    expect(await quality.set('G570', 'A4', 'media', 'la|la')).toMatchObject({ ok: false });
    state.broken = true;
    expect(await quality.applyBeforePrint('G570', 'A4')).toBe('failed');
  });

  it('không nạp được phần đọc driver, hoặc không phải Windows: vẫn in theo cài đặt của máy', async () => {
    const broken = new PrinterQuality({}, () => undefined, () => Promise.reject(new Error('thiếu koffi')));
    expect(await broken.applyBeforePrint('G570', 'A4')).toBe('none');
    expect(await broken.get('G570', 'A4')).toMatchObject({ ok: false });
    const mac = new PrinterQuality({}, () => undefined, null);
    expect(mac.available).toBe(false);
    expect(await mac.applyBeforePrint('G570', 'A4')).toBe('none');
  });
});

describe('Trạm in: dòng trạng thái', () => {
  const state = (over: Partial<TramInState>) => ({
    link: 'online', tray: '10x15', queue: [], printers: [{ name: 'G570', displayName: 'Canon G570' }], printer: 'G570', ...over,
  }) as unknown as TramInState;
  it('việc cần xử lý đứng trước', () => {
    expect(statusLine(state({}))).toEqual({ tone: 'ok', text: 'Sẵn sàng in ra Canon G570' });
    expect(statusLine(state({ link: 'offline', printerProblem: 'Chưa có máy in' }))).toEqual({ tone: 'danger', text: 'Mất kết nối máy chủ, đang nối lại' });
    expect(statusLine(state({ printerProblem: 'Chưa có máy in' }))).toEqual({ tone: 'danger', text: 'Chưa có máy in' });
  });
});
