import { describe, expect, it } from 'vitest';
import { parseTemplateExcelData, stickerListRows } from '../../src/features/sticker-event/stickerprinter/excelParsers';
import type { StickerPage } from '../../src/features/sticker-event/stickerprinter/types';

const page = (over: Partial<StickerPage>): StickerPage => ({ id: 'p', html: '', timestamp: 0, ...over });
const context = { bgImage: '', headerTextContent: 'X', subHeaderTextContent: 'Y', footerTextContent: 'Z', discountThreshold: '' };

describe('Xuất file danh sách sticker', () => {
  it('Giá Sốc: đúng cột file mẫu, giá giảm đủ số đồng, nhập lại ra đúng danh sách', () => {
    const pages = [
      page({ header: 'QUẠT ĐIỀU HOÀ', code: 'A1', label: 'Quạt Daikiosan', oldPrice: '5.490.000', newPrice: '3.490', footer: 'KM tới 3/5', quantity: 2 }),
      page({ header: 'TỦ LẠNH', code: '', label: 'Tủ lạnh Samsung', oldPrice: '', newPrice: '6.990', footer: '' }),
    ];
    const rows = stickerListRows(pages, 'gia_soc');
    expect(rows).toEqual([
      ['TIÊU ĐỀ', 'CODE', 'TÊN SẢN PHẨM', 'GIÁ GỐC', 'GIÁ GIẢM', 'KHUYẾN MÃI', 'SỐ BẢN IN'],
      ['QUẠT ĐIỀU HOÀ', 'A1', 'Quạt Daikiosan', 5490000, 3490000, 'KM tới 3/5', 2],
      ['TỦ LẠNH', '', 'Tủ lạnh Samsung', '', 6990000, '', 1],
    ]);
    const back = parseTemplateExcelData(rows, { ...context, stickerType: 'gia_soc' }).pages;
    expect(back.map(p => [p.header, p.code, p.label, p.oldPrice, p.newPrice, p.quantity])).toEqual([
      ['QUẠT ĐIỀU HOÀ', 'A1', 'Quạt Daikiosan', '5.490.000', '3.490', 2],
      ['TỦ LẠNH', '', 'Tủ lạnh Samsung', '', '6.990', 1],
    ]);
  });

  it('Giờ Vàng: thời gian áp dụng là tiêu đề, số suất là dòng phụ, nhập lại giữ nguyên', () => {
    const rows = stickerListRows([page({ header: 'TỪ 19/12 ĐẾN 21/12', subHeader: '3 SUẤT/NGÀY', code: 'B2', label: 'Nồi cơm', oldPrice: '2.490.000', newPrice: '1.690' })], 'gio_vang');
    expect(rows[1]).toEqual(['B2', 'Nồi cơm', 2490000, 1690000, 'TỪ 19/12 ĐẾN 21/12', '3 SUẤT/NGÀY', 1]);
    const [back] = parseTemplateExcelData(rows, { ...context, stickerType: 'gio_vang' }).pages;
    expect([back.header, back.subHeader, back.newPrice]).toEqual(['TỪ 19/12 ĐẾN 21/12', '3 SUẤT/NGÀY', '1.690']);
  });
});
