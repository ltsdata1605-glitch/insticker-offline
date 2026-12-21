import type { Combo } from './comboModel';
import { comboLabel, filledItems, newId } from './comboModel';

/** Combo đã lưu để mở lại, thêm bớt sản phẩm và in lần sau. Danh sách đang in xoá hết thì combo đã lưu vẫn còn. */
export interface SavedCombo {
    id: string;
    name: string;
    /** ISO, lần lưu gần nhất. */
    savedAt: string;
    combo: Pick<Combo, 'items' | 'promotion' | 'period'>;
}

const contentOf = (combo: Pick<Combo, 'items' | 'promotion' | 'period'>) => JSON.stringify([
    combo.items.filter(item => item.code.trim() || item.name.trim() || item.oldPrice !== null || item.newPrice !== null)
        .map(({ code, name, oldPrice, newPrice }) => [code, name, oldPrice, newPrice]),
    combo.promotion, combo.period,
]);

/** Bản đã lưu của combo trong danh sách, nếu còn. */
export const savedVersionOf = (library: readonly SavedCombo[], combo: Combo | null): SavedCombo | null =>
    (combo?.savedId && library.find(saved => saved.id === combo.savedId)) || null;

/** Combo đang sửa khác bản đã lưu (sản phẩm, giá, khuyến mãi, thời gian hoặc tên). */
export const hasUnsavedChanges = (saved: SavedCombo, combo: Combo): boolean =>
    contentOf(saved.combo) !== contentOf(combo) || (combo.name?.trim() || saved.name) !== saved.name;

/**
 * Lưu combo. Combo mở từ bản đã lưu thì ghi đè bản đó, trừ khi `asNew`. Không đặt tên thì lấy tên theo sản phẩm. Bản vừa lưu
 * đứng đầu. `combo` trả về là combo trong danh sách, đã gắn với bản lưu.
 */
export const saveToLibrary = (library: readonly SavedCombo[], combo: Combo, asNew = false, now = new Date()): { library: SavedCombo[]; combo: Combo } => {
    const current = savedVersionOf(library, combo);
    const existing = asNew ? null : current;
    let name = combo.name?.trim() || existing?.name || comboLabel(combo);
    // Lưu thành combo mới mà chưa đổi tên: thêm chữ để phân biệt với bản gốc
    if (asNew && current?.name === name) name = `${name} (bản mới)`;
    const saved: SavedCombo = {
        id: existing?.id ?? newId(),
        name,
        savedAt: now.toISOString(),
        combo: { items: filledItems(combo).map(item => ({ ...item })), promotion: combo.promotion, period: combo.period },
    };
    return {
        library: [saved, ...library.filter(item => item.id !== saved.id)],
        combo: { ...combo, name, savedId: saved.id },
    };
};

/** Combo mới cho danh sách, dựng từ bản đã lưu. */
export const openSaved = (saved: SavedCombo): Combo => ({
    id: newId(),
    name: saved.name,
    savedId: saved.id,
    items: saved.combo.items.map(item => ({ ...item, id: newId() })),
    promotion: saved.combo.promotion,
    period: saved.combo.period,
    selected: true,
});
