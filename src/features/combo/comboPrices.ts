import { looksLikeErpPriceSheet, parseErpPriceRows } from '../sticker-event/services/erpPriceRows';
import { matchesSticker } from '../sticker-event/stickerprinter/listSearch';
import type { Combo, ComboItem } from './comboModel';
import { MAX_ITEMS, filledItems, hasComboHeader, newId, parseMoney } from './comboModel';

/**
 * Bảng giá của tab Combo: các file bảng giá ERP mẫu 81 (cùng loại file với tab Sticker), thường mỗi nhóm hàng một file. Tab
 * Sticker biến mọi sản phẩm thành sticker; combo chỉ có vài sản phẩm nên ở đây file giá nằm trong kho riêng, người dùng tìm và
 * chọn sản phẩm từ nhiều file để ghép thành combo.
 */
export interface ComboPriceProduct {
    code: string;
    name: string;
    oldPrice: number | null;
    newPrice: number | null;
}

export interface ComboPriceSource {
    id: string;
    fileName: string;
    products: ComboPriceProduct[];
}

/** Sản phẩm trong bảng giá đã ghép, kèm file đang cho giá. */
export interface ComboPriceEntry extends ComboPriceProduct {
    sourceId: string;
}

/** File bảng giá ERP. File có dòng tiêu đề của file combo thì luôn là file combo, dù bảng tính rộng. */
export const isPriceFile = (rows: unknown[][]): boolean => !hasComboHeader(rows) && looksLikeErpPriceSheet(rows as any[][]);

/** Không có giá giảm thì bán đúng giá gốc; giá gốc thấp hơn giá bán thì coi như không giảm. Mã trùng trong file lấy dòng sau. */
export const parsePriceFile = (rows: unknown[][]): ComboPriceProduct[] => {
    const products = new Map<string, ComboPriceProduct>();
    for (const product of parseErpPriceRows(rows as any[][]).products) {
        const code = product.msp.trim();
        const listed = parseMoney(product.giaGoc) || 0;
        const sale = parseMoney(product.giaGiam) || listed;
        products.set(code, {
            code,
            name: product.sanPham.trim() || code,
            oldPrice: Math.max(listed, sale) || null,
            newPrice: sale || null,
        });
    }
    return [...products.values()];
};

/** Ghép các file theo thứ tự nhập: trùng mã thì lấy giá của file nhập sau. */
export const mergePrices = (sources: readonly ComboPriceSource[]): ComboPriceEntry[] => {
    const merged = new Map<string, ComboPriceEntry>();
    for (const source of sources) {
        for (const product of source.products) merged.set(product.code, { ...product, sourceId: source.id });
    }
    return [...merged.values()];
};

/** Thêm file mới vào cuối, bỏ các file cũ mà mọi mã đều đã có trong file nhập sau (nhập lại bảng giá mới của cùng nhóm hàng). */
export const addPriceSources = (current: readonly ComboPriceSource[], added: readonly ComboPriceSource[]): ComboPriceSource[] => {
    const all = [...current, ...added];
    const inUse = new Set(mergePrices(all).map(entry => entry.sourceId));
    return all.filter(source => inUse.has(source.id));
};

export const searchPrices = (entries: readonly ComboPriceEntry[], query: string, sourceId: string | null): ComboPriceEntry[] =>
    entries.filter(entry => (!sourceId || entry.sourceId === sourceId) && matchesSticker({ label: entry.name, code: entry.code }, query));

const toItem = ({ code, name, oldPrice, newPrice }: ComboPriceProduct): ComboItem => ({ id: newId(), code, name, oldPrice, newPrice });

/**
 * Đưa sản phẩm vào combo: mã đã có trong combo thì cập nhật tên và giá của dòng đó, mã mới thêm vào cuối (dòng trống được thay).
 * Quá MAX_ITEMS sản phẩm thì trả null và không đổi gì.
 */
export const mergeProductsIntoItems = (combo: Combo | null, products: readonly ComboPriceProduct[]): ComboItem[] | null => {
    const items = combo ? [...filledItems(combo)] : [];
    for (const product of products) {
        const index = items.findIndex(item => item.code.trim() === product.code);
        if (index >= 0) items[index] = { ...toItem(product), id: items[index].id };
        else items.push(toItem(product));
    }
    return items.length > MAX_ITEMS ? null : items;
};
