import { describe, expect, it } from 'vitest';
import { formatPriceInput, hasPriceUnit, priceWithUnitLabel, priceWithUnitValue } from './priceUnit';

describe('giá gõ kèm đơn vị', () => {
    it('thêm dấu chấm ngăn nghìn, giữ đơn vị như đã gõ', () => {
        expect(formatPriceInput('990000đ')).toBe('990.000đ');
        expect(formatPriceInput('990000 đ')).toBe('990.000 đ');
        expect(formatPriceInput('5,49 Triệu')).toBe('5,49 Triệu');
        expect(formatPriceInput('5.49tr')).toBe('5,49tr');
        expect(formatPriceInput('3Tr')).toBe('3Tr');
        expect(formatPriceInput('1.290.000đ')).toBe('1.290.000đ');
        expect(formatPriceInput('990000')).toBe('990.000');
    });

    it('quy ra đồng theo đơn vị', () => {
        expect(priceWithUnitValue('990.000đ')).toBe(990000);
        expect(priceWithUnitValue('5,49 Triệu')).toBe(5490000);
        expect(priceWithUnitValue('3tr')).toBe(3000000);
        expect(priceWithUnitValue('3 TRIỆU')).toBe(3000000);
        expect(priceWithUnitValue('3.490')).toBeNull();
    });

    it('chỉ có nhãn khi có đơn vị', () => {
        expect(hasPriceUnit('3.490')).toBe(false);
        expect(hasPriceUnit('abc')).toBe(false);
        expect(priceWithUnitLabel('3490000đ')).toBe('3.490.000đ');
        expect(priceWithUnitLabel('3.490')).toBe('');
    });
});
