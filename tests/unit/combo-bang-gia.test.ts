import { describe, expect, it } from 'vitest';
import { MAX_ITEMS, SAMPLE_COMBOS, comboRows } from '../../src/features/combo/comboModel';
import type { ComboPriceSource } from '../../src/features/combo/comboPrices';
import { addPriceSources, isPriceFile, mergePrices, mergeProductsIntoItems, parsePriceFile, searchPrices } from '../../src/features/combo/comboPrices';
import { hasUnsavedChanges, openSaved, saveToLibrary, savedVersionOf } from '../../src/features/combo/comboLibrary';

const erp = (name: string, goc: unknown, giam: unknown, msp: unknown) => {
  const row: unknown[] = Array.from({ length: 33 }, () => '');
  Object.assign(row, { 0: name, 4: goc, 5: giam, 30: 'Ngày in: 21/12/2026', 31: '40A', 32: msp });
  return row;
};
const product = (code: string, newPrice = 100) => ({ code, name: `SP ${code}`, oldPrice: 200, newPrice });
const source = (id: string, codes: string[], price = 100): ComboPriceSource => ({ id, fileName: `${id}.xlsx`, products: codes.map(code => product(code, price)) });

describe('Combo: bảng giá ERP', () => {
  it('phân biệt bảng giá ERP với file combo, kể cả file combo có trang tính rộng', () => {
    expect(isPriceFile([erp('Tivi', 9000000, 7000000, '111222')])).toBe(true);
    expect(isPriceFile(comboRows(SAMPLE_COMBOS))).toBe(false);
    expect(isPriceFile([['Danh sách combo'], ...comboRows(SAMPLE_COMBOS).map(row => [...row, ...Array(40).fill('')])])).toBe(false);
  });

  it('đọc tên, mã, giá; không có giá giảm thì bằng giá gốc; giá gốc không thấp hơn giá bán', () => {
    expect(parsePriceFile([
      erp('Tivi', 9000000, 7000000, '0111222'), erp('Loa', '2,000,000', 0, '333444'), erp('Quạt', 0, 500000, '555666'),
    ])).toEqual([
      { code: '0111222', name: 'Tivi', oldPrice: 9000000, newPrice: 7000000 },
      { code: '333444', name: 'Loa', oldPrice: 2000000, newPrice: 2000000 },
      { code: '555666', name: 'Quạt', oldPrice: 500000, newPrice: 500000 },
    ]);
  });

  it('ghép nhiều file: trùng mã lấy giá file sau; file cũ bị thay hết thì bỏ', () => {
    const all = addPriceSources([source('tivi', ['1', '2']), source('loa', ['3'])], [source('tivi-moi', ['1', '2', '4'], 90)]);
    expect(all.map(item => item.id)).toEqual(['loa', 'tivi-moi']);
    expect(mergePrices([source('a', ['1', '2']), source('b', ['2'], 50)]).map(item => [item.code, item.newPrice, item.sourceId])).toEqual([['1', 100, 'a'], ['2', 50, 'b']]);
  });

  it('tìm không dấu theo tên, mã và lọc theo file', () => {
    const entries = mergePrices([source('a', ['11', '12']), source('b', ['13'])]);
    expect(searchPrices(entries, 'sp 1', 'a').map(item => item.code)).toEqual(['11', '12']);
    expect(searchPrices(entries, '13', null)).toHaveLength(1);
  });

  it('thêm vào combo: mã đã có thì cập nhật giá, mã mới thêm cuối, quá số tối đa thì không thêm', () => {
    const combo = { ...SAMPLE_COMBOS[0], items: [{ id: 'x', code: '1', name: 'cũ', oldPrice: 1, newPrice: 1 }, { id: 'y', code: '', name: '', oldPrice: null, newPrice: null }] };
    expect(mergeProductsIntoItems(combo, [product('1'), product('2')])!.map(item => [item.code, item.newPrice])).toEqual([['1', 100], ['2', 100]]);
    const many = Array.from({ length: MAX_ITEMS }, (_, i) => product(`${i + 2}`));
    expect(mergeProductsIntoItems(null, many)).toHaveLength(MAX_ITEMS);
    expect(mergeProductsIntoItems(combo, many)).toBeNull();
  });
});

describe('Combo đã lưu', () => {
  it('lưu, sửa rồi lưu đè, lưu thành bản mới, mở lại', () => {
    const first = saveToLibrary([], { ...SAMPLE_COMBOS[0], name: 'Tết' });
    expect(first.library).toHaveLength(1);
    const saved = savedVersionOf(first.library, first.combo)!;
    expect(hasUnsavedChanges(saved, first.combo)).toBe(false);

    const edited = { ...first.combo, items: first.combo.items.slice(1) };
    expect(hasUnsavedChanges(saved, edited)).toBe(true);
    const second = saveToLibrary(first.library, edited);
    expect(second.library).toHaveLength(1);
    expect(second.library[0].combo.items).toHaveLength(edited.items.length);

    const copy = saveToLibrary(second.library, second.combo, true);
    expect(copy.library.map(item => item.name)).toEqual(['Tết (bản mới)', 'Tết']);

    const opened = openSaved(copy.library[1]);
    expect(hasUnsavedChanges(copy.library[1], opened)).toBe(false);
    expect(savedVersionOf([], opened)).toBeNull();
  });

  it('không đặt tên thì lấy tên theo sản phẩm', () => {
    expect(saveToLibrary([], SAMPLE_COMBOS[0]).library[0].name).toBe('Tivi Samsung 43" + 2 SP');
  });
});
