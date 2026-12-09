import React from 'react';
import { normalizeStickerPriceUnit, formatPriceChangePercent, formatDiscountAmount } from '../utils/format';

export const renderAmountDiscount = (oldPriceStr: string, newPriceStr: string) => {
    const oldVal = Number(oldPriceStr.replace(/\D/g, ''));
    let newVal = Number(newPriceStr.replace(/\D/g, ''));

    if (oldVal <= 0 || newVal <= 0) return null;

    newVal = normalizeStickerPriceUnit(oldVal, newVal);

    const result = formatDiscountAmount(oldVal, newVal);
    if (!result) return null;
    const { num, unit } = result;

    return (
        <span className="discount-amount font-bold">
            <span className="discount-label">-</span>
            <span className="discount-num">{num}</span>
            <span className={`discount-unit ${unit === 'triệu' ? 'unit-trieu' : 'unit-k'}`}>{unit}</span>
        </span>
    );
};

export const renderPercentDiscount = (oldPriceStr: string, newPriceStr: string) =>
    formatPriceChangePercent(oldPriceStr, newPriceStr);

export const escapeHtml = (value: string) =>
    value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] as string));

/** Bản HTML thuần của renderAmountDiscount, để gán vào ô sửa trực tiếp (xem SyncedEditable). */
export const amountDiscountHtml = (oldPriceStr: string, newPriceStr: string): string | null => {
    const oldVal = Number(oldPriceStr.replace(/\D/g, ''));
    let newVal = Number(newPriceStr.replace(/\D/g, ''));

    if (oldVal <= 0 || newVal <= 0) return null;

    newVal = normalizeStickerPriceUnit(oldVal, newVal);

    const result = formatDiscountAmount(oldVal, newVal);
    if (!result) return null;
    const { num, unit } = result;

    return `<span class="discount-amount font-bold"><span class="discount-label">-</span><span class="discount-num">${escapeHtml(num)}</span><span class="discount-unit ${unit === 'triệu' ? 'unit-trieu' : 'unit-k'}">${escapeHtml(unit)}</span></span>`;
};
