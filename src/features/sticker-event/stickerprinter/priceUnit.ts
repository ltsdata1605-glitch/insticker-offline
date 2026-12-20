/**
 * Giá gõ kèm đơn vị trên tab Sticker: "990000đ", "5,49 Triệu", "3tr". Tem in đúng đơn vị đã gõ, phần số tự thêm dấu chấm
 * ngăn hàng nghìn. Không gõ đơn vị thì giá vẫn theo quy ước cũ (giá mới ghi theo nghìn đồng, tem tự thêm "đ").
 */
const UNIT_PATTERN = /^(.*\d)\s*(triệu|trieu|tr|nghìn|nghin|ngàn|ngan|k|đ|₫|vnđ|vnd)\.?$/i;

const MULTIPLIER: Record<string, number> = {
    'triệu': 1e6, trieu: 1e6, tr: 1e6,
    'nghìn': 1e3, nghin: 1e3, 'ngàn': 1e3, ngan: 1e3, k: 1e3,
};

interface ParsedPrice {
    /** Phần số đã ghi theo kiểu Việt: chấm ngăn nghìn, phẩy thập phân. */
    number: string;
    value: number;
    /** Đơn vị như người dùng gõ (giữ hoa thường), rỗng là không gõ. */
    unit: string;
    /** Có dấu cách giữa số và đơn vị. */
    spaced: boolean;
}

/** "1.234.567" là số nghìn; "5.49" hay "5,49" là số lẻ. */
const parseNumber = (raw: string): { text: string; value: number } | null => {
    const clean = raw.replace(/\s/g, '');
    if (!/^\d[\d.,]*$/.test(clean)) return null;
    const groupedByDot = /^\d{1,3}(\.\d{3})+$/.test(clean);
    const groupedByComma = /^\d{1,3}(,\d{3})+$/.test(clean) && !/[.]/.test(clean);
    let intPart: string;
    let decPart = '';
    if (groupedByDot || groupedByComma || /^\d+$/.test(clean)) {
        intPart = clean.replace(/[.,]/g, '');
    } else {
        const match = /^([\d.]*?)[.,](\d+)$/.exec(clean);
        if (!match) return null;
        intPart = match[1].replace(/[.,]/g, '') || '0';
        decPart = match[2];
    }
    const intValue = Number(intPart);
    const grouped = intValue.toLocaleString('vi-VN');
    return { text: decPart ? `${grouped},${decPart}` : grouped, value: Number(`${intPart}.${decPart || 0}`) };
};

const parsePrice = (raw: string): ParsedPrice | null => {
    const text = raw.trim();
    if (!text) return null;
    const match = UNIT_PATTERN.exec(text);
    const numberRaw = match ? match[1] : text;
    const number = parseNumber(numberRaw);
    if (!number) return null;
    const unit = match ? match[2] : '';
    return { number: number.text, value: number.value, unit, spaced: Boolean(match) && /\d\s+\D+$/.test(text) };
};

/** Có gõ đơn vị (đ, Tr, Triệu, k...) sau số. */
export const hasPriceUnit = (raw: string | undefined): boolean => Boolean(parsePrice(raw ?? '')?.unit);

/** Gõ xong thì thêm dấu chấm ngăn nghìn, giữ nguyên đơn vị: "990000đ" thành "990.000đ", "5.49 triệu" thành "5,49 triệu". */
export const formatPriceInput = (raw: string): string => {
    const parsed = parsePrice(raw);
    if (!parsed) return raw.trim();
    return parsed.unit ? `${parsed.number}${parsed.spaced ? ' ' : ''}${parsed.unit}` : parsed.number;
};

/** Giá ra đồng khi có đơn vị ("5,49tr" là 5.490.000); không có đơn vị thì null để dùng quy ước cũ. */
export const priceWithUnitValue = (raw: string | undefined): number | null => {
    const parsed = parsePrice(raw ?? '');
    if (!parsed?.unit) return null;
    return Math.round(parsed.value * (MULTIPLIER[parsed.unit.toLowerCase()] ?? 1));
};

/** Chữ in trên tem khi có đơn vị ("990.000đ", "5,49 Triệu"); không có đơn vị thì rỗng. */
export const priceWithUnitLabel = (raw: string | undefined): string => (hasPriceUnit(raw) ? formatPriceInput(raw ?? '') : '');
