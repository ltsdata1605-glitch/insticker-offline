import { qrSvg } from '../tao-ma/maCode';

/**
 * Tab Combo của In sticker: bảng "COMBO GIÁ SỐC" khổ A4 đứng, in trắng đen. Mỗi combo một trang, gồm danh sách sản phẩm
 * (mã QR dựng từ code, tên, giá gốc, giá giảm), dòng khuyến mãi, thời gian áp dụng và ba dòng tổng: tổng giá gốc, giá giảm,
 * tiết kiệm. Bốn mẫu hiện tên Mẫu 1 đến Mẫu 4 (mã m4 đến m7 là số của bản xem trước chủ dự án duyệt ngày 18/12/2026,
 * giữ nguyên để không đổi dữ liệu đã lưu).
 */

export type ComboTemplate = 'm4' | 'm5' | 'm6' | 'm7';

export const COMBO_TEMPLATES: { id: ComboTemplate; label: string; hint: string }[] = [
    { id: 'm4', label: 'Mẫu 1', hint: 'Băng rôn đen, tem tròn' },
    { id: 'm5', label: 'Mẫu 2', hint: 'Flash sale sọc chéo' },
    { id: 'm6', label: 'Mẫu 3', hint: 'Voucher cuống phiếu' },
    { id: 'm7', label: 'Mẫu 4', hint: 'Tối giản' },
];

export interface ComboItem {
    id: string;
    code: string;
    name: string;
    /** Giá gốc (giá niêm yết), đồng. Trống là null. */
    oldPrice: number | null;
    /** Giá giảm (giá trong combo), đồng. Trống là null. */
    newPrice: number | null;
}

export interface Combo {
    id: string;
    /** Tên người dùng đặt, chỉ hiện trong app (không in). Không có thì lấy theo sản phẩm. */
    name?: string;
    /** Bản trong Combo đã lưu mà combo này được mở hoặc lưu ra (comboLibrary.ts). */
    savedId?: string;
    items: ComboItem[];
    promotion: string;
    period: string;
    selected: boolean;
}

/** Phần được in hay ẩn trên bảng. */
export interface ComboShow {
    qr: boolean;
    promotion: boolean;
    period: boolean;
}

export interface ComboState {
    template: ComboTemplate;
    title: string;
    show: ComboShow;
    combos: Combo[];
    activeId: string | null;
}

export const DEFAULT_TITLE = 'COMBO GIÁ SỐC';
/** Bảng luôn có ít nhất chừng này dòng, thiếu thì thêm dòng trống để viết tay. */
export const MIN_ROWS = 4;
/** Nhiều hơn thì chữ và mã QR quá nhỏ trên A4. */
export const MAX_ITEMS = 10;

export const newId = (): string => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const emptyItem = (): ComboItem => ({ id: newId(), code: '', name: '', oldPrice: null, newPrice: null });

export const emptyCombo = (): Combo => ({ id: newId(), items: [emptyItem(), emptyItem(), emptyItem()], promotion: '', period: '', selected: true });

export const DEFAULT_COMBO_STATE: ComboState = {
    template: 'm5',
    title: DEFAULT_TITLE,
    show: { qr: true, promotion: true, period: true },
    combos: [],
    activeId: null,
};

const isBlankItem = (item: ComboItem) => !item.code.trim() && !item.name.trim() && item.oldPrice === null && item.newPrice === null;

export const filledItems = (combo: Combo): ComboItem[] => combo.items.filter(item => !isBlankItem(item));

export const isBlankCombo = (combo: Combo): boolean => filledItems(combo).length === 0 && !combo.promotion.trim() && !combo.period.trim();

export interface ComboTotals {
    oldTotal: number;
    newTotal: number;
    saving: number;
    /** Phần trăm tiết kiệm, làm tròn. 0 khi không tính được. */
    percent: number;
}

/** Thiếu giá giảm thì tính bằng giá gốc (không giảm), thiếu giá gốc thì coi như bằng giá giảm. */
export const comboTotals = (combo: Combo): ComboTotals => {
    let oldTotal = 0;
    let newTotal = 0;
    for (const item of filledItems(combo)) {
        const oldPrice = item.oldPrice ?? item.newPrice ?? 0;
        const newPrice = item.newPrice ?? item.oldPrice ?? 0;
        oldTotal += oldPrice;
        newTotal += newPrice;
    }
    const saving = Math.max(0, oldTotal - newTotal);
    return { oldTotal, newTotal, saving, percent: oldTotal > 0 ? Math.round((saving / oldTotal) * 100) : 0 };
};

export const formatMoney = (value: number | null): string => (value === null ? '' : Math.round(value).toLocaleString('vi-VN').replace(/,/g, '.'));

/** "8.990.000", "8,990,000đ", 8990000 → 8990000. Không có chữ số → null. */
export const parseMoney = (value: unknown): number | null => {
    if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value) : null;
    const digits = String(value ?? '').replace(/[^0-9]/g, '');
    return digits ? Number(digits) : null;
};

/** Tên ngắn cho danh sách combo: tên đã đặt, không có thì sản phẩm đầu và số sản phẩm. */
export const comboLabel = (combo: Combo): string => {
    if (combo.name?.trim()) return combo.name.trim();
    const items = filledItems(combo);
    if (items.length === 0) return 'Combo trống';
    const first = items[0].name.trim() || items[0].code.trim() || 'Sản phẩm';
    return items.length > 1 ? `${first} + ${items.length - 1} SP` : first;
};

// ---------- Nhập, xuất file ----------

export const FILE_HEADER = ['STT COMBO', 'CODE', 'TÊN SẢN PHẨM', 'GIÁ GỐC', 'GIÁ GIẢM', 'KHUYẾN MÃI', 'THỜI GIAN ÁP DỤNG'];

const fold = (text: unknown) => String(text ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

type Column = 'group' | 'code' | 'name' | 'oldPrice' | 'newPrice' | 'promotion' | 'period';

const COLUMN_NAMES: Record<Column, string[]> = {
    group: ['stt combo', 'so combo', 'combo', 'stt', 'nhom', 'nhom combo'],
    code: ['code', 'ma', 'ma sp', 'ma san pham', 'sku', 'imei'],
    name: ['ten san pham', 'san pham', 'ten', 'ten sp'],
    oldPrice: ['gia goc', 'gia niem yet', 'gia cu'],
    newPrice: ['gia giam', 'gia combo', 'gia moi', 'gia ban'],
    promotion: ['khuyen mai', 'ghi chu', 'km'],
    period: ['thoi gian ap dung', 'thoi gian', 'ap dung'],
};

const findHeader = (rows: unknown[][]): { index: number; columns: Record<Column, number> } | null => {
    for (let index = 0; index < Math.min(rows.length, 10); index++) {
        const cells = rows[index].map(fold);
        const columns = {} as Record<Column, number>;
        (Object.keys(COLUMN_NAMES) as Column[]).forEach(column => {
            columns[column] = cells.findIndex(cell => COLUMN_NAMES[column].includes(cell));
        });
        if (columns.name >= 0 && (columns.oldPrice >= 0 || columns.newPrice >= 0)) return { index, columns };
    }
    return null;
};

/** File có dòng tiêu đề của file combo. */
export const hasComboHeader = (rows: unknown[][]): boolean => findHeader(rows) !== null;

/**
 * Đọc các dòng của file combo. Có cột STT COMBO thì các dòng cùng số là một combo, theo thứ tự số xuất hiện lần đầu; dòng để
 * trống ô STT thuộc combo của dòng trên nó. File cũ không có cột này thì mỗi combo là một nhóm dòng liền nhau, dòng trống ngăn
 * cách hai combo. Khuyến mãi và thời gian áp dụng lấy ở dòng đầu tiên có ghi trong combo. Không thấy dòng tiêu đề thì đọc theo
 * thứ tự cột của file mẫu.
 */
export const parseComboRows = (rows: unknown[][]): Combo[] => {
    const header = findHeader(rows);
    const columns: Record<Column, number> = header?.columns
        ?? { group: 0, code: 1, name: 2, oldPrice: 3, newPrice: 4, promotion: 5, period: 6 };
    const read = (row: unknown[], column: Column) => (columns[column] >= 0 ? String(row[columns[column]] ?? '').trim() : '');
    const byGroup = columns.group >= 0;

    const combos: Combo[] = [];
    const groups = new Map<string, Combo>();
    let current: Combo | null = null;
    const start = () => {
        const combo: Combo = { id: newId(), items: [], promotion: '', period: '', selected: true };
        combos.push(combo);
        return combo;
    };
    for (const row of rows.slice(header ? header.index + 1 : 0)) {
        const values = (Object.keys(COLUMN_NAMES) as Column[]).filter(column => column !== 'group').map(column => read(row, column));
        if (values.every(value => !value)) {
            if (!byGroup) current = null;
            continue;
        }
        if (byGroup) {
            const group = fold(read(row, 'group'));
            if (group) {
                current = groups.get(group) ?? start();
                groups.set(group, current);
            } else if (!current) {
                current = start();
            }
        } else if (!current) {
            current = start();
        }
        const promotion = read(row, 'promotion');
        const period = read(row, 'period');
        if (promotion && !current.promotion) current.promotion = promotion;
        if (period && !current.period) current.period = period;
        const item: ComboItem = {
            id: newId(),
            code: read(row, 'code'),
            name: read(row, 'name'),
            oldPrice: parseMoney(read(row, 'oldPrice')),
            newPrice: parseMoney(read(row, 'newPrice')),
        };
        if (!isBlankItem(item)) current.items.push(item);
    }
    return combos
        .filter(combo => combo.items.length > 0)
        .map(combo => ({ ...combo, items: combo.items.slice(0, MAX_ITEMS) }));
};

/** Dòng của file xuất: mỗi dòng ghi số combo (STT COMBO), không cần dòng trống. Khuyến mãi và thời gian ghi ở dòng đầu mỗi combo. */
export const comboRows = (combos: Combo[]): (string | number)[][] => {
    const rows: (string | number)[][] = [FILE_HEADER];
    combos.filter(combo => filledItems(combo).length > 0).forEach((combo, index) => {
        filledItems(combo).forEach((item, row) => {
            rows.push([
                index + 1, item.code, item.name, item.oldPrice ?? '', item.newPrice ?? '',
                row === 0 ? combo.promotion : '', row === 0 ? combo.period : '',
            ]);
        });
    });
    return rows;
};

export const SAMPLE_COMBOS: Combo[] = [
    {
        id: 'mau-1', selected: true, promotion: 'Tặng gói bảo hành 2 năm, trả góp 0%', period: '19/12/2026 – 31/12/2026',
        items: [
            { id: 'a', code: '0131491', name: 'Tivi Samsung 43"', oldPrice: 8990000, newPrice: 7490000 },
            { id: 'b', code: '0225087', name: 'Loa thanh Sony', oldPrice: 2490000, newPrice: 1990000 },
            { id: 'c', code: '0098812', name: 'Giá treo tivi', oldPrice: 590000, newPrice: 0 },
        ],
    },
    {
        id: 'mau-2', selected: true, promotion: 'Giảm thêm 5% khi thanh toán thẻ', period: '19/12/2026 – 25/12/2026',
        items: [
            { id: 'd', code: '0201133', name: 'Tủ lạnh Samsung 236 lít', oldPrice: 6990000, newPrice: 5990000 },
            { id: 'e', code: '0188420', name: 'Máy giặt LG 9kg', oldPrice: 7490000, newPrice: 6290000 },
        ],
    },
];

// ---------- Dựng bảng ----------

const escapeHtml = (text: string) => text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Chữ nhiều dòng (gõ Enter trong ô, hoặc Alt+Enter trong ô Excel): mỗi dòng in một dòng. */
const lines = (text: string) => escapeHtml(text).replace(/\r?\n/g, '<br>');

/** Mã QR của code; code quá dài thì bỏ trống ô. */
const qrHtml = (code: string): string => {
    if (!code.trim()) return '<div class="q0"></div>';
    try {
        return `<div class="q">${qrSvg(code.trim(), { margin: 0 })}</div>`;
    } catch {
        return '<div class="q0"></div>';
    }
};

interface Parts {
    title: string;
    show: ComboShow;
    promotion: string;
    period: string;
    totals: ComboTotals;
    money: (value: number) => string;
    table: (headStyle: string, zebra: boolean) => string;
}

const titleHtml = (title: string, oneLine: boolean) => {
    const words = escapeHtml(title.trim() || DEFAULT_TITLE).split(' ');
    // Tiêu đề chia hai dòng ở giữa ("COMBO / GIÁ SỐC") cho các mẫu đặt tiêu đề hai dòng
    if (oneLine || words.length < 2) return words.join(' ');
    const cut = Math.ceil(words.length / 3);
    return `${words.slice(0, cut).join(' ')}<br>${words.slice(cut).join(' ')}`;
};

const tableHtml = (combo: Combo, show: ComboShow, headStyle: string, zebra: boolean): string => {
    const items = filledItems(combo);
    const rows = Math.max(MIN_ROWS, items.length);
    // Càng nhiều dòng, mã QR và chữ càng nhỏ để vừa một trang
    const qr = Math.max(20, Math.min(36, Math.floor(180 / rows)));
    const font = rows > 7 ? 10.5 : 12;
    const head = `<tr class="hd" style="${headStyle}">${show.qr ? '<td>QR</td>' : ''}<td>Tên sản phẩm</td><td class="r">Giá niêm yết</td><td class="r">Giá giảm</td></tr>`;
    const body = Array.from({ length: rows }, (_, index) => {
        const item = items[index];
        const stripe = zebra && index % 2 === 1 ? ' class="z"' : '';
        if (!item) {
            return `<tr${stripe} style="height:${qr + 8}px">${show.qr ? '<td><div class="q0"></div></td>' : ''}<td></td><td></td><td></td></tr>`;
        }
        const code = item.code.trim() ? `<span class="cd">Mã ${escapeHtml(item.code.trim())}</span>` : '';
        const oldPrice = item.oldPrice !== null && item.oldPrice !== item.newPrice ? `<span class="s">${formatMoney(item.oldPrice)}</span>` : formatMoney(item.oldPrice);
        return `<tr${stripe} style="height:${qr + 8}px">${show.qr ? `<td>${qrHtml(item.code)}</td>` : ''}<td>${escapeHtml(item.name)}${code}</td><td class="r">${oldPrice}</td><td class="r b">${formatMoney(item.newPrice)}</td></tr>`;
    }).join('');
    const cols = `<colgroup>${show.qr ? `<col style="width:${qr + 8}px">` : ''}<col><col style="width:84px"><col style="width:80px"></colgroup>`;
    return `<table class="tb" style="--qr:${qr}px;font-size:${font}px">${cols}${head}${body}</table>`;
};

const m4 = (p: Parts) => {
    const note = [
        p.show.promotion && p.promotion ? `<div><b>Khuyến mãi:</b> ${lines(p.promotion)}</div>` : '',
        p.show.period && p.period ? `<div><b>Áp dụng:</b> ${lines(p.period)}</div>` : '',
    ].join('');
    return `
<div style="background:#000;color:#fff;text-align:center;padding:10px 6px 16px;clip-path:polygon(0 0,100% 0,100% 82%,50% 100%,0 82%)">
  <div style="font-size:11px;letter-spacing:4px">SIÊU ƯU ĐÃI</div>
  <div class="av" style="font-size:36px;line-height:1.05">${titleHtml(p.title, false)}</div>
</div>
<div style="border:1.5px solid #000;margin:6px 12px 0;border-radius:6px;padding:2px 6px">${p.table('border-bottom:1.5px solid #000', false)}</div>
${note ? `<div class="nt" style="margin:6px 12px 0;border:1.5px dashed #000;border-radius:6px;padding:5px 8px">${note}</div>` : ''}
<div style="margin:auto 12px 10px;display:flex;align-items:center;gap:10px">
  <div style="flex:1;min-width:0">
    <div class="row" style="font-size:13px;border-bottom:1.5px dashed #000;padding-bottom:3px"><span class="b">Tổng giá niêm yết</span><span class="av s" style="font-size:18px">${p.money(p.totals.oldTotal)}</span></div>
    <div style="border:3px solid #000;margin-top:5px;padding:3px 8px;border-radius:6px"><div class="b" style="font-size:12px">GIÁ GIẢM CÒN</div><div class="av" style="font-size:29px;line-height:1.05">${p.money(p.totals.newTotal)}</div></div>
  </div>
  <div style="width:100px;height:100px;border-radius:50%;background:#000;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;border:2px dashed #fff;outline:4px solid #000;flex:none">
    <span class="b" style="font-size:11px;letter-spacing:1px">TIẾT KIỆM</span><span class="av" style="font-size:19px;line-height:1.1">${formatMoney(p.totals.saving)}</span><span style="font-size:11px">đồng</span>
  </div>
</div>`;
};

const stripes = (edge: 'top' | 'bottom') => `<div style="background:repeating-linear-gradient(-45deg,#000 0 10px,#fff 10px 20px);height:12px;border-${edge === 'top' ? 'bottom' : 'top'}:1px solid #000;flex:none"></div>`;

const m5 = (p: Parts) => {
    const promo = p.show.promotion && p.promotion;
    const period = p.show.period && p.period;
    return `
${stripes('top')}
<div style="padding:8px 14px 0;display:flex;justify-content:space-between;align-items:center;gap:8px">
  <div><div class="av" style="font-size:12px;letter-spacing:2px">FLASH SALE</div>
  <div class="av" style="font-size:34px;line-height:1">${titleHtml(p.title, false)}</div></div>
  ${p.totals.percent > 0 ? `<div class="av" style="background:#000;color:#fff;width:70px;height:70px;transform:rotate(8deg);display:flex;align-items:center;justify-content:center;font-size:25px;flex:none">-${p.totals.percent}%</div>` : ''}
</div>
<div style="margin:8px 14px 0">${p.table('background:#000;color:#fff', true)}</div>
${promo || period ? `<div class="nt" style="margin:6px 14px 0;display:flex;gap:8px;align-items:stretch">
  ${promo ? `<div style="flex:1;border-left:4px solid #000;padding-left:6px"><b>KHUYẾN MÃI</b><br>${lines(p.promotion)}</div>` : '<div style="flex:1"></div>'}
  ${period ? `<div style="background:#000;color:#fff;padding:4px 8px;text-align:center;max-width:46%"><b>ÁP DỤNG</b><br>${lines(p.period)}</div>` : ''}
</div>` : ''}
<div style="margin:auto 14px 8px;border:3px solid #000">
  <div class="row" style="padding:4px 8px;border-bottom:1.5px dashed #000"><span class="b" style="font-size:13px">Tổng giá niêm yết</span><span class="av s" style="font-size:18px">${p.money(p.totals.oldTotal)}</span></div>
  <div class="row" style="padding:2px 8px"><span class="b" style="font-size:14px">GIÁ GIẢM</span><span class="av" style="font-size:31px">${p.money(p.totals.newTotal)}</span></div>
  <div class="row" style="background:#000;color:#fff;padding:5px 8px"><span class="av" style="font-size:15px;letter-spacing:1px">TIẾT KIỆM</span><span class="av" style="font-size:24px">${p.money(p.totals.saving)}</span></div>
</div>
${stripes('bottom')}`;
};

const m6 = (p: Parts) => {
    const note = [
        p.show.promotion && p.promotion ? `<div><b>Khuyến mãi:</b> ${lines(p.promotion)}</div>` : '',
        p.show.period && p.period ? `<div><b>Thời gian áp dụng:</b> ${lines(p.period)}</div>` : '',
    ].join('');
    const badge = p.show.period && p.period ? `ƯU ĐÃI ĐẶC BIỆT · ${escapeHtml(p.period.replace(/\s*\n\s*/g, ' '))}` : 'ƯU ĐÃI ĐẶC BIỆT';
    const hole = (side: 'left' | 'right') => `<span style="position:absolute;${side}:-9px;top:-10px;width:18px;height:18px;border-radius:50%;background:#000"></span>`;
    return `
<div style="text-align:center;padding:10px 8px 4px">
  <div style="display:inline-block;border:1px solid #000;font-size:11px;padding:1px 12px;border-radius:10px;font-weight:700">${badge}</div>
  <div class="av" style="font-size:36px;line-height:1.05;margin-top:4px">${titleHtml(p.title, true)}</div>
</div>
<div style="border:1.5px solid #000;border-bottom:0;margin:4px 12px 0;border-radius:8px 8px 0 0;padding:2px 6px">
  ${p.table('border-bottom:2px solid #000', false)}
  ${note ? `<div class="nt" style="padding:5px 2px">${note}</div>` : ''}
</div>
<div style="margin:0 12px;border-top:2px dashed #000;position:relative">${hole('left')}${hole('right')}</div>
<div style="border:1.5px solid #000;border-top:0;margin:0 12px 10px;flex:1;border-radius:0 0 8px 8px;padding:4px 10px;display:flex;flex-direction:column;justify-content:center;gap:3px">
  <div class="row"><span class="b" style="font-size:13px">Tổng giá niêm yết</span><span class="av s" style="font-size:18px">${p.money(p.totals.oldTotal)}</span></div>
  <div class="row"><span class="b" style="font-size:14px">GIÁ GIẢM</span><span class="av" style="font-size:31px">${p.money(p.totals.newTotal)}</span></div>
  <div class="row" style="background:#000;color:#fff;padding:5px 10px;border-radius:6px"><span class="av" style="font-size:15px">TIẾT KIỆM</span><span class="av" style="font-size:24px">${p.money(p.totals.saving)}</span></div>
</div>`;
};

const m7 = (p: Parts) => `
<div style="padding:14px 16px 0;display:flex;justify-content:space-between;align-items:flex-end;gap:8px">
  <div>
    <div style="font-size:11px;letter-spacing:4px;font-weight:700">— DEAL HÔM NAY —</div>
    <div class="av" style="font-size:40px;line-height:1;margin-top:2px">${titleHtml(p.title, false)}</div>
    <div style="width:48px;height:5px;background:#000;margin-top:6px"></div>
  </div>
  ${p.show.period && p.period ? `<div class="nt" style="text-align:right;border:1.5px solid #000;padding:3px 8px;max-width:45%"><b>ÁP DỤNG</b><br>${lines(p.period)}</div>` : ''}
</div>
<div style="margin:8px 16px 0">${p.table('color:#555;border-bottom:1.5px solid #000', false)}</div>
${p.show.promotion && p.promotion ? `<div class="nt" style="margin:6px 16px 0;font-style:italic">* Khuyến mãi: ${lines(p.promotion)}</div>` : ''}
<div style="margin:auto 16px 12px">
  <div class="row" style="border-bottom:1px solid #ccc;padding-bottom:3px"><span class="b" style="font-size:13px">Tổng giá niêm yết</span><span class="av s" style="font-size:18px">${p.money(p.totals.oldTotal)}</span></div>
  <div class="row" style="padding-top:3px"><span class="b" style="font-size:14px">Giá giảm</span><span class="av" style="font-size:28px">${p.money(p.totals.newTotal)}</span></div>
  <div class="av" style="border-top:3px solid #000;margin-top:4px;padding-top:3px"><span style="font-size:14px;letter-spacing:2px">TIẾT KIỆM</span></div>
  <div class="av" style="font-size:48px;line-height:1">${p.money(p.totals.saving)}</div>
</div>`;

const RENDER: Record<ComboTemplate, (p: Parts) => string> = { m4, m5, m6, m7 };

/** Trang được vẽ ở khung rộng 400 px rồi phóng vừa phần trong lề của khổ A4 (200 × 287 mm), có viền đen bao quanh. */
const DESIGN_WIDTH = 400;
/** Lề trắng quanh trang (mm): máy in văn phòng không in sát mép, không có lề thì viền đen và sọc ở mép bị cắt. */
const MARGIN_MM = 5;
const INNER_W_MM = 210 - MARGIN_MM * 2;
const INNER_H_MM = 297 - MARGIN_MM * 2;
const SCALE = (INNER_W_MM * 96) / 25.4 / DESIGN_WIDTH;
const DESIGN_HEIGHT = (DESIGN_WIDTH * INNER_H_MM) / INNER_W_MM;

export const COMBO_CSS = `
.cb-page{width:210mm;height:297mm;padding:${MARGIN_MM}mm;box-sizing:border-box;overflow:hidden;position:relative;background:#fff;break-after:page;page-break-after:always}
.cb-page:last-child{break-after:auto;page-break-after:auto}
.cb{width:${DESIGN_WIDTH}px;height:${DESIGN_HEIGHT}px;border:3px solid #000;transform:scale(${SCALE});transform-origin:0 0;display:flex;flex-direction:column;overflow:hidden;box-sizing:border-box;color:#000;background:#fff;
  font-family:'Inter','UTM Avo',-apple-system,'Segoe UI',Roboto,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.cb *{box-sizing:border-box}
.cb.m6{border:6px double #000}
.cb .av{font-family:'UTM Avo',sans-serif;font-weight:700}
.cb .tb{width:100%;border-collapse:collapse;table-layout:fixed}
.cb .tb td{padding:3px 4px;vertical-align:middle;overflow:hidden;word-break:break-word;line-height:1.25}
.cb .tb tr{border-bottom:1px solid #bbb}
.cb .tb tr:last-child{border-bottom:0}
.cb .tb tr.hd{font-weight:700;font-size:12px}
.cb .tb tr.z{background:#eee}
.cb .r{text-align:right}.cb .b{font-weight:700}
.cb .s{text-decoration:line-through;color:#666}
.cb .q svg{width:var(--qr);height:var(--qr);display:block}
.cb .q0{width:var(--qr);height:var(--qr);border:1px dashed #aaa}
.cb .cd{font-size:10px;color:#555;display:block}
.cb .row{display:flex;justify-content:space-between;align-items:baseline;gap:6px}
.cb .nt{font-size:11.5px;line-height:1.45}
`;

export interface RenderOptions {
    template: ComboTemplate;
    title: string;
    show: ComboShow;
}

/** Một trang A4 của combo. */
export const comboPageHtml = (combo: Combo, options: RenderOptions): string => {
    const parts: Parts = {
        title: options.title,
        show: options.show,
        promotion: combo.promotion.trim(),
        period: combo.period.trim(),
        totals: comboTotals(combo),
        money: value => `${formatMoney(value)}đ`,
        table: (headStyle, zebra) => tableHtml(combo, options.show, headStyle, zebra),
    };
    return `<div class="cb-page"><div class="cb ${options.template}">${RENDER[options.template](parts)}</div></div>`;
};

const FONT_FACES = `
@font-face{font-family:'UTM Avo';font-weight:700;src:url('/fonts/UTM AvoBold.ttf') format('truetype')}
@font-face{font-family:'UTM Avo';font-weight:400;src:url('/fonts/UTM Avo.ttf') format('truetype')}`;

/** Tài liệu in đầy đủ: mỗi combo một trang A4 đứng, không lề. */
export const comboDocument = (combos: Combo[], options: RenderOptions, fontCss: string): string => `<!DOCTYPE html>
<html lang="vi"><head><meta charset="utf-8"><title>Combo giá sốc</title>
<link href="${fontCss}" rel="stylesheet">
<style>
@page{size:A4 portrait;margin:0}
html,body{margin:0;padding:0;background:#fff}
${FONT_FACES}
${COMBO_CSS}
</style></head>
<body>${combos.map(combo => comboPageHtml(combo, options)).join('')}</body></html>`;
