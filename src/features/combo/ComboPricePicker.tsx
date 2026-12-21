import React, { useMemo, useState } from 'react';
import { Button } from '../../components/shared/ui/Button';
import { Checkbox } from '../../components/shared/ui/Checkbox';
import { Modal } from '../../components/shared/ui/Modal';
import { MAX_ITEMS, filledItems, formatMoney } from './comboModel';
import type { Combo } from './comboModel';
import type { ComboPriceProduct, ComboPriceSource } from './comboPrices';
import { mergePrices, mergeProductsIntoItems, searchPrices } from './comboPrices';

/** Bảng giá có thể vài nghìn dòng: chỉ vẽ chừng này, còn lại tìm theo tên hoặc mã. */
const VISIBLE_ROWS = 200;

interface Props {
    sources: ComboPriceSource[];
    /** Combo đang sửa, null khi danh sách trống. */
    active: Combo | null;
    activeNumber: number;
    /** Mã chọn sẵn khi mở: file vừa nhập chỉ có vài sản phẩm thì coi như đó là một combo. */
    preselected: string[];
    onClose: () => void;
    onImport: () => void;
    onRemoveSource: (id: string) => void;
    onAdd: (products: ComboPriceProduct[]) => void;
    onCreate: (products: ComboPriceProduct[]) => void;
}

/** Chọn sản phẩm từ các file bảng giá đã nhập để ghép combo. */
export const ComboPricePicker: React.FC<Props> = ({ sources, active, activeNumber, preselected, onClose, onImport, onRemoveSource, onAdd, onCreate }) => {
    const [query, setQuery] = useState('');
    const [sourceId, setSourceId] = useState<string | null>(null);
    const [picked, setPicked] = useState<string[]>(preselected);

    const entries = useMemo(() => mergePrices(sources), [sources]);
    // File đang lọc bị xoá thì về Tất cả
    const filter = sources.some(source => source.id === sourceId) ? sourceId : null;
    const found = useMemo(() => searchPrices(entries, query, filter), [entries, query, filter]);
    const counts = useMemo(() => {
        const map = new Map<string, number>();
        entries.forEach(entry => map.set(entry.sourceId, (map.get(entry.sourceId) ?? 0) + 1));
        return map;
    }, [entries]);
    const inCombo = new Set(active ? filledItems(active).map(item => item.code.trim()) : []);
    // Giữ thứ tự bấm chọn, đó cũng là thứ tự dòng trong combo
    const byCode = useMemo(() => new Map(entries.map(entry => [entry.code, entry])), [entries]);
    const products = picked.flatMap(code => byCode.get(code) ?? []);
    const fitsActive = mergeProductsIntoItems(active, products) !== null;
    const fitsNew = products.length <= MAX_ITEMS;

    const toggle = (code: string) => setPicked(list => (list.includes(code) ? list.filter(item => item !== code) : [...list, code]));
    const chip = (selected: boolean) => `inline-flex items-center rounded-full border text-[12px] font-semibold ${selected ? 'bg-rose-600 border-rose-600 text-white' : 'bg-white border-slate-200 text-slate-600'}`;

    return (
        <Modal
            isOpen
            onClose={onClose}
            title="Chọn sản phẩm từ bảng giá"
            maxWidth="lg"
            footer={(
                <div className="flex flex-wrap items-center justify-end gap-2">
                    <p className="flex-1 min-w-[160px] text-[12px] text-slate-500" data-testid="combo-price-note">
                        {products.length === 0 ? `Tick sản phẩm để ghép combo, tối đa ${MAX_ITEMS} sản phẩm.`
                            : !fitsNew ? `Đã chọn ${products.length}, mỗi combo tối đa ${MAX_ITEMS} sản phẩm.`
                                : !fitsActive ? `Combo ${activeNumber} không đủ chỗ (tối đa ${MAX_ITEMS} sản phẩm).`
                                    : `Đã chọn ${products.length} sản phẩm.`}
                        {products.length > 0 && <button type="button" className="ml-2 font-semibold text-rose-600" onClick={() => setPicked([])}>Bỏ chọn</button>}
                    </p>
                    {active && <Button variant="secondary" disabled={products.length === 0 || !fitsActive} onClick={() => onAdd(products)}>Thêm vào combo {activeNumber}</Button>}
                    <Button icon="add" disabled={products.length === 0 || !fitsNew} onClick={() => onCreate(products)}>Tạo combo mới</Button>
                </div>
            )}
        >
            <div className="space-y-3" data-testid="combo-price-picker">
                <div className="flex gap-2">
                    <input
                        autoFocus
                        aria-label="Tìm trong bảng giá"
                        placeholder="Tìm tên (không cần dấu) hoặc mã"
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                        className="h-9 flex-1 min-w-0 rounded-control border border-slate-200 bg-white px-3 text-[13px] text-slate-900 focus:outline-none focus:border-rose-400"
                    />
                    <Button variant="secondary" size="sm" icon="upload" onClick={onImport}>Nhập thêm file</Button>
                </div>
                <div role="group" aria-label="Lọc theo file giá" className="flex flex-wrap gap-1.5">
                    <button type="button" aria-pressed={!filter} onClick={() => setSourceId(null)} className={`${chip(!filter)} px-3 py-1`}>Tất cả ({entries.length})</button>
                    {sources.map(source => (
                        <span key={source.id} className={chip(filter === source.id)}>
                            <button type="button" aria-pressed={filter === source.id} title={source.fileName} onClick={() => setSourceId(source.id)} className="max-w-[220px] truncate pl-3 pr-1 py-1">
                                {source.fileName} ({counts.get(source.id) ?? 0})
                            </button>
                            <button type="button" aria-label={`Bỏ file ${source.fileName}`} title="Bỏ file này khỏi bảng giá" onClick={() => onRemoveSource(source.id)} className="pl-1 pr-2.5 py-1 opacity-70 hover:opacity-100">×</button>
                        </span>
                    ))}
                </div>
                <div className="h-[min(420px,45vh)] overflow-y-auto scrollbar-thin rounded-control border border-slate-200">
                    {found.length === 0 ? (
                        <p className="p-6 text-center text-[13px] text-slate-500">{entries.length === 0 ? 'Chưa có file giá nào.' : 'Không có sản phẩm nào khớp.'}</p>
                    ) : (
                        <ul className="divide-y divide-slate-100">
                            {found.slice(0, VISIBLE_ROWS).map(entry => (
                                <li key={entry.code} className={picked.includes(entry.code) ? 'bg-rose-50' : ''}>
                                    <Checkbox
                                        checked={picked.includes(entry.code)}
                                        onChange={() => toggle(entry.code)}
                                        wrapperClassName="flex w-full px-3 py-1.5"
                                        labelClassName="flex-1 min-w-0"
                                        label={(
                                            <span className="flex items-center gap-3">
                                                <span className="flex-1 min-w-0">
                                                    <span className="block text-[13px] text-slate-900">{entry.name}</span>
                                                    <span className="block text-[11px] text-slate-500">Mã {entry.code}{inCombo.has(entry.code) ? ` · đã có trong combo ${activeNumber}, thêm lại sẽ lấy giá này` : ''}</span>
                                                </span>
                                                <span className="text-right tabular-nums shrink-0">
                                                    <span className="block text-[13px] font-bold text-slate-900">{formatMoney(entry.newPrice)}</span>
                                                    {entry.oldPrice !== entry.newPrice && <span className="block text-[11px] text-slate-400 line-through">{formatMoney(entry.oldPrice)}</span>}
                                                </span>
                                            </span>
                                        )}
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                    {found.length > VISIBLE_ROWS && <p className="p-3 text-center text-[12px] text-slate-500">Đang hiện {VISIBLE_ROWS} trên {found.length} sản phẩm. Gõ tên hoặc mã để tìm tiếp.</p>}
                </div>
            </div>
        </Modal>
    );
};
