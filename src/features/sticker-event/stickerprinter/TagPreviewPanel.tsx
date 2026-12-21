import { formatPriceInput, hasPriceUnit } from './priceUnit';
import React, { useId, useMemo, useRef } from 'react';
import { Button, Input, SectionCard } from '../../../components/shared/ui';
import { Switch } from '../../../components/shared/ui/Switch';
import { AppIcon } from '../../../components/shared/ui/icon/AppIcon';
import { DEFAULT_WEEKEND_SUBTITLE, DEFAULT_WEEKEND_TITLE } from '../services/canvasTagStyles';
import { StickerStylePicker } from './StickerStylePicker';
import { QuantityStepper } from './QuantityStepper';
import type { PrintSettings } from '../services/printService';
import type { Product } from '../types';
import { TagRender } from './TagRender';
import type { TagEditableField } from './TagRender';

/** Nội dung sticker đang soạn: sửa ở đây thì tem xem trước và sticker trong danh sách đổi theo. */
export interface TagEditorFields {
    name: string;
    oldPrice: string;
    newPrice: string;
    promotion: string;
    /** Mã sản phẩm, in thành mã QR trên tem. Để trống thì tem không có QR. */
    code: string;
    onName: (value: string) => void;
    onOldPrice: (value: string) => void;
    onNewPrice: (value: string) => void;
    onPromotion: (value: string) => void;
    onCode: (value: string) => void;
    /** Thêm sticker đang soạn vào danh sách rồi để trống các ô. Trả về false khi chưa thêm được. */
    onAdd: () => boolean;
    /** Số bản in của sticker này. */
    quantity: number;
    onQuantity: (quantity: number) => void;
}

/** Ô tìm sticker đã thêm: lọc dải ảnh bên trái theo tên hoặc mã. */
export interface TagListSearch {
    value: string;
    onChange: (value: string) => void;
    /** Enter: mở sticker khớp đầu tiên */
    onSubmit: () => void;
    matches: number;
    total: number;
}

interface TagPreviewPanelProps {
    /** Tem cần hiện: sticker đang soạn, hoặc các dòng đang chọn của file giá. Truyền mảng đã ghi nhớ để không dựng lại mỗi lần vẽ. */
    products: Product[];
    settings: PrintSettings;
    employeeName: string;
    /** Người in của tab Sticker, in ở góc tem. */
    onEmployeeNameChange: (name: string) => void;
    employeeInputRef?: React.Ref<HTMLInputElement>;
    /** Vừa bấm in mà chưa nhập Người in: ô chuyển sang báo lỗi. */
    employeeMissing?: boolean;
    onStickerStyleChange: (style: PrintSettings['stickerStyle']) => void;
    /** Kiểu Giá sốc cuối tuần: tiêu đề và dòng phụ ở đầu tem. */
    onTitleChange?: (title: string) => void;
    onSubtitleChange?: (subtitle: string) => void;
    /** Thu nhỏ, phóng to chữ từng ô của kiểu tem đang chọn (bấm vào ô trên tem). */
    onFontScaleChange?: (field: string, scale: number) => void;
    /** Bật tắt đường gạch ngang trên giá gốc, áp dụng cho mọi sticker và mọi kiểu. */
    onStrikeOldPriceChange?: (value: boolean) => void;
    /** Khung xương mờ khi sticker đang soạn còn ô trống: xem TagRender. */
    ghostAlternative?: Product[];
    /** Không có khi đang xem các dòng của file giá: các dòng này sửa ở file, không sửa từng tem. */
    editor?: TagEditorFields;
    /** Có khi danh sách đã có sticker */
    listSearch?: TagListSearch;
    footer?: React.ReactNode;
}

const digitsOnly = (value: string) => value.replace(/\D/g, '');
const groupThousands = (digits: string) => (digits ? Number(digits).toLocaleString('vi-VN') : '');

/**
 * Giá cũ ghi đủ số. Giá mới ghi theo nghìn đồng như sticker Giá Sốc; gõ đủ số (từ 100.000 trở lên) thì tự đổi ra nghìn.
 * Gõ kèm đơn vị (đ, Tr, Triệu) thì giữ đơn vị, chỉ thêm dấu chấm ngăn nghìn: "990000đ" thành "990.000đ".
 */
const normalizeOldPrice = (value: string) => (hasPriceUnit(value) ? formatPriceInput(value) : groupThousands(digitsOnly(value)));
const normalizeNewPrice = (value: string) => {
    if (hasPriceUnit(value)) return formatPriceInput(value);
    const digits = digitsOnly(value);
    if (!digits) return '';
    const amount = Number(digits);
    return (amount >= 100000 ? Math.floor(amount / 1000) : amount).toLocaleString('vi-VN');
};

const layoutCaption = (tagsPerPage: PrintSettings['tagsPerPage']) =>
    tagsPerPage === 80 ? 'máy in bill 80mm' : `${tagsPerPage} sticker / trang`;

/** Khung xem trước của tab Sticker: tem giá theo kiểu đang chọn, không dùng nền Giá Sốc, kèm các ô sửa nội dung. */
export const TagPreviewPanel: React.FC<TagPreviewPanelProps> = ({
    products, settings, employeeName, onEmployeeNameChange, employeeInputRef, employeeMissing = false, onStickerStyleChange, onTitleChange, onSubtitleChange, onFontScaleChange, onStrikeOldPriceChange, ghostAlternative, editor, listSearch, footer,
}) => {
    const id = useId();
    const employeeEmpty = !employeeName.trim();
    // Tem tab Sticker không in thưởng
    const tagSettings = useMemo(() => ({ ...settings, showBonus: false }), [settings]);
    const nameRef = useRef<HTMLInputElement>(null);
    // Bấm thẳng vào tem để sửa: chỉ khi đang soạn sticker (các dòng của file giá sửa ở file)
    const editable = useMemo<Record<string, TagEditableField> | undefined>(() => {
        if (!editor) return undefined;
        const fields: Record<string, TagEditableField> = {
            name: { label: 'tên sản phẩm', value: editor.name, onCommit: editor.onName },
            old: { label: 'giá cũ', value: editor.oldPrice, placeholder: 'VD: 5.490.000 hoặc 5,49tr', onCommit: (v) => editor.onOldPrice(normalizeOldPrice(v)) },
            new: { label: 'giá mới', value: editor.newPrice, placeholder: 'VD: 3.490 (nghìn) hoặc 3,49 Triệu', onCommit: (v) => editor.onNewPrice(normalizeNewPrice(v)) },
            promotion: { label: 'khuyến mãi', value: editor.promotion, onCommit: editor.onPromotion },
            code: { label: 'mã sản phẩm', value: editor.code, placeholder: 'Mã sản phẩm', onCommit: (v) => editor.onCode(v.trim()) },
        };
        if (onTitleChange) fields.title = { label: 'tiêu đề', value: settings.stickerTitle ?? DEFAULT_WEEKEND_TITLE, onCommit: onTitleChange };
        if (onSubtitleChange) fields.subtitle = { label: 'dòng phụ', value: settings.stickerSubtitle ?? DEFAULT_WEEKEND_SUBTITLE, onCommit: onSubtitleChange };
        // Chữ các ô (trừ mã vạch) có nút thu nhỏ, phóng to như tab Giá Sốc
        if (onFontScaleChange) {
            const scales = settings.stickerFontScale?.[settings.stickerStyle] ?? {};
            for (const key of Object.keys(fields)) {
                if (key === 'code') continue;
                fields[key] = { ...fields[key], fontScale: scales[key] ?? 1, onFontScale: (scale) => onFontScaleChange(key, scale) };
            }
        }
        return fields;
    }, [editor, onTitleChange, onSubtitleChange, onFontScaleChange, settings.stickerTitle, settings.stickerSubtitle, settings.stickerFontScale, settings.stickerStyle]);
    // Thêm xong thì các ô đã trống: đưa con trỏ về ô tên để gõ ngay sticker tiếp theo
    const add = () => {
        if (editor?.onAdd()) nameRef.current?.focus();
    };
    return (
        // Màn rộng: thẻ cao bằng cột, tem tự thu nhỏ cho vừa phần còn lại nên không phải cuộn. @container: các ô sửa xếp theo
        // bề rộng của thẻ chứ không theo cửa sổ.
        <SectionCard className="@container w-full p-3 lg:p-4 flex flex-col gap-2.5 no-print lg:flex-1 lg:min-h-0" data-testid="tag-preview">
            {/* Dãy kiểu cần cả bề ngang, nên ô Người in nằm trên cùng hàng với nhãn Kiểu sticker */}
            <div className="shrink-0 flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider whitespace-nowrap">Kiểu sticker</span>
                    {listSearch && (
                        <div className="relative flex-1 min-w-0 max-w-[260px]">
                            <AppIcon name="search" size="sm" className="pointer-events-none absolute z-10 left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                            <Input
                                type="search"
                                value={listSearch.value}
                                onChange={(e) => listSearch.onChange(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        listSearch.onSubmit();
                                    } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        listSearch.onChange('');
                                    }
                                }}
                                aria-label="Tìm sticker trong danh sách"
                                placeholder="Tìm tên, mã sticker đã thêm"
                                title="Lọc ảnh bên trái theo tên hoặc mã. Enter mở sticker đầu tiên, Esc xoá."
                                className={`!h-8 w-full pl-7 text-xs [&::-webkit-search-cancel-button]:hidden ${listSearch.value ? 'pr-14 !border-sky-400 !bg-sky-50' : ''}`}
                            />
                            {listSearch.value && (
                                <span
                                    data-testid="sticker-search-count"
                                    className={`pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold tabular-nums ${listSearch.matches ? 'text-sky-700' : 'text-rose-600'}`}
                                >
                                    {listSearch.matches}/{listSearch.total}
                                </span>
                            )}
                        </div>
                    )}
                    {/* Bắt buộc nhập trước khi in: ô trống thì nền vàng cho dễ thấy, bấm in mà chưa nhập thì đỏ */}
                    <label
                        data-testid="tag-employee"
                        className={`flex items-center gap-2 rounded-control border-2 py-1 pl-2.5 pr-1 transition-colors ${
                            !employeeEmpty ? 'border-sky-200 bg-sky-50' : employeeMissing ? 'border-rose-500 bg-rose-50' : 'border-amber-400 bg-amber-50'
                        }`}
                        htmlFor={`${id}-employee`}
                    >
                        <span className={`text-xs font-bold uppercase tracking-wider whitespace-nowrap ${
                            !employeeEmpty ? 'text-sky-800' : employeeMissing ? 'text-rose-700' : 'text-amber-900'
                        }`}>Người in</span>
                        <Input
                            ref={employeeInputRef}
                            id={`${id}-employee`}
                            aria-required
                            aria-invalid={employeeEmpty && employeeMissing}
                            value={employeeName}
                            maxLength={40}
                            onChange={(e) => onEmployeeNameChange(e.target.value)}
                            placeholder="Nhập mã hoặc tên"
                            title="In ở góc tem, cạnh giờ in. Phải nhập trước khi in."
                            className="!h-8 w-36 text-xs font-bold placeholder:font-normal"
                        />
                    </label>
                </div>
                <StickerStylePicker value={settings.stickerStyle} onChange={onStickerStyleChange} />
                {settings.stickerStyle === 'weekend' && onTitleChange && onSubtitleChange && (
                    <div className="flex items-center gap-2">
                        <label className="flex flex-1 min-w-0 items-center gap-2" htmlFor={`${id}-title`}>
                            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider whitespace-nowrap">Tiêu đề</span>
                            <Input
                                id={`${id}-title`}
                                value={settings.stickerTitle ?? DEFAULT_WEEKEND_TITLE}
                                maxLength={40}
                                onChange={(e) => onTitleChange(e.target.value)}
                                placeholder={DEFAULT_WEEKEND_TITLE}
                                title="In ở đầu tem bằng phông UTM Colossalis. Từ 3 chữ trở lên thì nửa sau in to; gõ dấu | để tự chọn chỗ tách."
                                className="!h-8 w-full text-xs"
                            />
                        </label>
                        <label className="flex flex-1 min-w-0 items-center gap-2" htmlFor={`${id}-subtitle`}>
                            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider whitespace-nowrap">Dòng phụ</span>
                            <Input
                                id={`${id}-subtitle`}
                                value={settings.stickerSubtitle ?? DEFAULT_WEEKEND_SUBTITLE}
                                maxLength={30}
                                onChange={(e) => onSubtitleChange(e.target.value)}
                                placeholder="Để trống thì không in"
                                title="Dòng chữ trắng nền đen dưới tiêu đề. Để trống thì không in."
                                className="!h-8 w-full text-xs"
                            />
                        </label>
                    </div>
                )}
            </div>

            <TagRender
                products={products}
                settings={tagSettings}
                employeeName={employeeName}
                ghostAlternative={ghostAlternative}
                fit={editor ? 'contain' : 'width'}
                editable={editable}
                className={`w-full flex-1 min-h-0 ${editor ? 'overflow-hidden' : 'overflow-y-auto'}`}
            />
            <div className="shrink-0 flex items-center gap-3">
                <p className="flex-1 text-[11px] leading-snug text-slate-500">
                    {ghostAlternative ? 'Phần mờ là chỗ chưa nhập, chỉ để thấy bố cục, không được in. ' : ''}
                    {editor ? 'Bấm thẳng vào chữ trên tem để sửa nội dung và cỡ chữ. ' : ''}
                    Xem trước theo bố cục lần in trước ({layoutCaption(settings.tagsPerPage)}). Bấm in để chọn bố cục.
                </p>
                {editor && (
                    <Button
                        size="sm"
                        icon="add"
                        onClick={add}
                        className="shrink-0 !bg-sky-600 hover:!bg-sky-700 !text-white font-bold border-transparent"
                        title="Thêm sticker này vào danh sách in, rồi để trống các ô cho sticker tiếp theo"
                    >
                        Thêm
                    </Button>
                )}
            </div>

            {/* Thẻ rộng (từ 600px) thì các ô xếp 2 hàng thay cho 3 để tem xem trước cao thêm: tên và mã QR, rồi giá cũ, giá
                mới, khuyến mãi, số bản in. Thứ tự Tab giữa các ô không đổi. */}
            {editor && (
                <div
                    className="shrink-0 grid grid-cols-2 @min-[600px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_9rem] gap-x-3 @min-[600px]:gap-x-2 gap-y-1.5"
                    data-testid="tag-editor"
                >
                    <label className="flex flex-col gap-0.5 @min-[600px]:col-span-3" htmlFor={`${id}-name`}>
                        <span className="text-xs font-semibold text-slate-600">Tên sản phẩm</span>
                        <Input ref={nameRef} id={`${id}-name`} value={editor.name} onChange={(e) => editor.onName(e.target.value)} placeholder="VD: Quạt điều hoà Daikiosan" />
                    </label>
                    <label className="flex flex-col gap-0.5" htmlFor={`${id}-code`}>
                        <span className="text-xs font-semibold text-slate-600">Mã QR</span>
                        <Input id={`${id}-code`} value={editor.code} onChange={(e) => editor.onCode(e.target.value.trim())} placeholder="Mã sản phẩm" />
                    </label>
                    <div className="flex flex-col gap-0.5">
                        <div className="flex h-4 items-center justify-between gap-1">
                            <label className="text-xs font-semibold text-slate-600 whitespace-nowrap" htmlFor={`${id}-old`}>Giá cũ</label>
                            {onStrikeOldPriceChange && (
                                <div className="flex items-center gap-1.5" title="Bật tắt đường gạch ngang trên giá cũ, áp dụng cho mọi sticker và mọi kiểu">
                                    <span className="text-[11px] text-slate-500 whitespace-nowrap">Gạch ngang</span>
                                    <Switch size="sm" checked={settings.strikeOldPrice !== false} onChange={onStrikeOldPriceChange} label="Gạch ngang giá gốc" data-testid="tag-strike" />
                                </div>
                            )}
                        </div>
                        <Input
                            id={`${id}-old`}
                            value={editor.oldPrice}
                            onChange={(e) => editor.onOldPrice(e.target.value)}
                            placeholder="VD: 5.490.000 hoặc 5,49tr"
                            onBlur={(e) => {
                                const next = normalizeOldPrice(e.target.value);
                                if (next !== editor.oldPrice) editor.onOldPrice(next);
                            }}
                        />
                    </div>
                    <label className="flex flex-col gap-0.5" htmlFor={`${id}-new`}>
                        <span className="text-xs font-semibold text-slate-600">Giá mới (nghìn đồng)</span>
                        <div className="relative">
                            <Input
                                id={`${id}-new`}
                                value={editor.newPrice}
                                onChange={(e) => editor.onNewPrice(e.target.value)}
                                placeholder="VD: 3.490 hoặc 990.000đ"
                                onBlur={(e) => {
                                    const next = normalizeNewPrice(e.target.value);
                                    if (next !== editor.newPrice) editor.onNewPrice(next);
                                }}
                                className="pr-14"
                            />
                            {/* Gõ kèm đơn vị (đ, Tr, Triệu) thì in đúng đơn vị đó, không còn là nghìn đồng */}
                            {!hasPriceUnit(editor.newPrice) && (
                                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">.000 ₫</span>
                            )}
                        </div>
                    </label>
                    <div className="col-span-2 flex items-end gap-3 @min-[600px]:contents">
                        <label className="flex-1 min-w-0 flex flex-col gap-0.5" htmlFor={`${id}-promo`}>
                            <span className="text-xs font-semibold text-slate-600">Khuyến mãi</span>
                            <Input id={`${id}-promo`} value={editor.promotion} onChange={(e) => editor.onPromotion(e.target.value)} placeholder="VD: Tặng quạt mini" />
                        </label>
                        <div className="shrink-0 flex flex-col gap-0.5">
                            <span className="text-xs font-semibold text-slate-600">Số bản in</span>
                            <QuantityStepper
                                value={editor.quantity}
                                onChange={editor.onQuantity}
                                label="Số bản in"
                                size="md"
                                className="@min-[600px]:w-full @min-[600px]:[&>input]:flex-1"
                            />
                        </div>
                    </div>
                </div>
            )}
            {footer}
        </SectionCard>
    );
};
