import { describe, expect, it } from 'vitest';
import {
  SAMPLE_COMBOS, comboDocument, comboRows, comboTotals, parseComboRows, parseMoney,
} from '../../src/features/combo/comboModel';

describe('Combo giá sốc', () => {
  it('tính tổng giá gốc, giá giảm, tiết kiệm và phần trăm', () => {
    expect(comboTotals(SAMPLE_COMBOS[0])).toEqual({ oldTotal: 12070000, newTotal: 9480000, saving: 2590000, percent: 21 });
  });

  it('thiếu giá giảm thì coi như không giảm', () => {
    const combo = { ...SAMPLE_COMBOS[0], items: [{ id: 'x', code: '', name: 'A', oldPrice: 1000, newPrice: null }] };
    expect(comboTotals(combo)).toEqual({ oldTotal: 1000, newTotal: 1000, saving: 0, percent: 0 });
  });

  it('đọc giá có dấu chấm, phẩy, chữ đ', () => {
    expect(parseMoney('8.990.000')).toBe(8990000);
    expect(parseMoney('8,990,000đ')).toBe(8990000);
    expect(parseMoney('')).toBeNull();
  });

  it('nhập file: cột STT COMBO gom các dòng cùng số, không cần liền nhau; ô STT trống theo dòng trên', () => {
    const combos = parseComboRows([
      ['STT COMBO', 'CODE', 'TÊN SẢN PHẨM', 'GIÁ GỐC', 'GIÁ GIẢM', 'KHUYẾN MÃI', 'THỜI GIAN ÁP DỤNG'],
      [1, '111', 'Tivi', '9.000.000', '7.000.000', 'Tặng quà', '1/1 – 5/1'],
      ['', '222', 'Loa', '2000000', '1500000', '', ''],
      [2, '333', 'Tủ lạnh', '6000000', '5000000', '', 'Đến 31/12'],
      ['', '', '', '', '', '', ''],
      [1, '444', 'Giá treo', '500000', '0', '', ''],
      [2, '555', 'Máy giặt', '7000000', '6000000', '', ''],
    ]);
    expect(combos).toHaveLength(2);
    expect(combos[0].items.map(item => item.code)).toEqual(['111', '222', '444']);
    expect(combos[0].promotion).toBe('Tặng quà');
    expect(combos[1].items.map(item => item.code)).toEqual(['333', '555']);
    expect(combos[1].period).toBe('Đến 31/12');
  });

  it('nhập file cũ không có cột STT COMBO: dòng trống tách combo', () => {
    const combos = parseComboRows([
      ['CODE', 'TÊN SẢN PHẨM', 'GIÁ GỐC', 'GIÁ GIẢM', 'KHUYẾN MÃI', 'THỜI GIAN ÁP DỤNG'],
      ['111', 'Tivi', '9.000.000', '7.000.000', 'Tặng quà', '1/1 – 5/1'],
      ['222', 'Loa', '2000000', '1500000', '', ''],
      ['', '', '', '', '', ''],
      ['333', 'Tủ lạnh', '6000000', '5000000', '', 'Đến 31/12'],
    ]);
    expect(combos).toHaveLength(2);
    expect(combos[0].items.map(item => item.code)).toEqual(['111', '222']);
    expect(combos[0].promotion).toBe('Tặng quà');
    expect(combos[0].period).toBe('1/1 – 5/1');
    expect(combos[1].period).toBe('Đến 31/12');
    expect(combos[1].items[0].newPrice).toBe(5000000);
  });

  it('xuất file: mỗi dòng có STT combo, không có dòng trống; nhập lại giữ nguyên dữ liệu', () => {
    const rows = comboRows(SAMPLE_COMBOS);
    expect(rows[0][0]).toBe('STT COMBO');
    expect(rows.slice(1).map(row => row[0])).toEqual([1, 1, 1, 2, 2]);
    const again = parseComboRows(comboRows(SAMPLE_COMBOS));
    expect(again).toHaveLength(2);
    again.forEach((combo, index) => {
      expect(combo.promotion).toBe(SAMPLE_COMBOS[index].promotion);
      expect(combo.period).toBe(SAMPLE_COMBOS[index].period);
      expect(combo.items.map(({ code, name, oldPrice, newPrice }) => ({ code, name, oldPrice, newPrice })))
        .toEqual(SAMPLE_COMBOS[index].items.map(({ code, name, oldPrice, newPrice }) => ({ code, name, oldPrice, newPrice })));
    });
  });

  it('ẩn mã QR, khuyến mãi, thời gian theo tuỳ chọn; mỗi combo một trang', () => {
    const shown = comboDocument(SAMPLE_COMBOS, { template: 'm5', title: 'COMBO GIÁ SỐC', show: { qr: true, promotion: true, period: true } }, '/f.css');
    expect(shown.match(/class="cb-page"/g)).toHaveLength(2);
    expect(shown).toContain('<svg');
    expect(shown).toContain('Tặng gói bảo hành 2 năm');
    expect(shown).toContain('19/12/2026 – 31/12/2026');
    expect(shown).toContain('-21%');
    const hidden = comboDocument(SAMPLE_COMBOS, { template: 'm5', title: 'COMBO GIÁ SỐC', show: { qr: false, promotion: false, period: false } }, '/f.css');
    expect(hidden).not.toContain('<svg');
    expect(hidden).not.toContain('Tặng gói bảo hành 2 năm');
    expect(hidden).not.toContain('19/12/2026 – 31/12/2026');
  });

  it('khuyến mãi, thời gian nhiều dòng: mỗi dòng in một dòng ở cả bốn mẫu', () => {
    const combo = { ...SAMPLE_COMBOS[0], promotion: 'Tặng quà\nTrả góp 0%', period: 'Từ 19/12\nĐến 31/12' };
    for (const template of ['m4', 'm5', 'm6', 'm7'] as const) {
      const html = comboDocument([combo], { template, title: 'A', show: { qr: true, promotion: true, period: true } }, '');
      expect(html, template).toContain('Tặng quà<br>Trả góp 0%');
      expect(html, template).toContain('Từ 19/12<br>Đến 31/12');
    }
  });

  it('chữ người dùng nhập không thành mã HTML', () => {
    const combo = { ...SAMPLE_COMBOS[0], items: [{ id: 'x', code: '', name: '<b>x</b>', oldPrice: 1, newPrice: 1 }] };
    for (const template of ['m4', 'm5', 'm6', 'm7'] as const) {
      expect(comboDocument([combo], { template, title: 'A', show: { qr: true, promotion: true, period: true } }, '')).toContain('&lt;b&gt;x&lt;/b&gt;');
    }
  });
});
