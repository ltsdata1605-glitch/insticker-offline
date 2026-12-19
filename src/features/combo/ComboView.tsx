import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../../components/shared/ui/Button';
import { SectionCard } from '../../components/shared/ui/SectionCard';
import { Switch } from '../../components/shared/ui/Switch';
import { ConfirmDialog } from '../../components/shared/ui/ConfirmDialog';
import { Checkbox } from '../../components/shared/ui/Checkbox';
import { AppIcon } from '../../components/shared/ui/icon/AppIcon';
import { toast } from '../../components/shared/ui/toast';
import { openPrintPreview } from '../../platform/printPreview';
import { getSetting, saveSetting } from '../sticker-event/services/dbService';
import { FONT_CSS } from '../tao-ma/maCode';
import type { Combo, ComboItem, ComboShow, ComboState } from './comboModel';
import {
    COMBO_TEMPLATES, DEFAULT_COMBO_STATE, DEFAULT_TITLE, MAX_ITEMS, SAMPLE_COMBOS,
    comboDocument, comboLabel, comboRows, comboTotals, emptyCombo, emptyItem, formatMoney, isBlankCombo, parseComboRows, parseMoney,
} from './comboModel';

const STATE_KEY = 'comboState';
/** Ô nhiều dòng: Enter xuống dòng, ô cao theo số dòng (2 đến 5). */
const area = 'block w-full min-w-0 rounded-control border border-slate-200 bg-white px-2 py-1.5 text-[13px] leading-snug text-slate-900 resize-none focus:outline-none focus:border-rose-400';
const rowsOf = (text: string | undefined) => Math.min(5, Math.max(2, (text ?? '').split('\n').length));
const field = 'h-8 w-full min-w-0 rounded-control border border-slate-200 bg-white px-2 text-[13px] text-slate-900 focus:outline-none focus:border-rose-400';

/** Bản xem trước: chính tài liệu in, đặt trong khung và thu nhỏ cho vừa cột. */
const ComboPreview: React.FC<{ html: string }> = ({ html }) => {
    const box = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(0.5);
    useEffect(() => {
        const element = box.current;
        if (!element) return;
        const fit = () => {
            const { width, height } = element.getBoundingClientRect();
            setScale(Math.max(0.2, Math.min(width / 793.7, height / 1122.5)));
        };
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(element);
        return () => observer.disconnect();
    }, []);
    return (
        <div ref={box} className="relative flex-1 min-h-0 w-full flex items-start justify-center overflow-hidden">
            <div style={{ width: 793.7 * scale, height: 1122.5 * scale }} className="shadow-md bg-white shrink-0">
                <iframe
                    title="Xem trước combo"
                    data-testid="combo-preview"
                    srcDoc={html}
                    style={{ width: 793.7, height: 1122.5, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0, pointerEvents: 'none' }}
                />
            </div>
        </div>
    );
};

const MoneyInput: React.FC<{ value: number | null; onChange: (value: number | null) => void; label: string }> = ({ value, onChange, label }) => (
    <input
        inputMode="numeric"
        aria-label={label}
        placeholder={label}
        value={formatMoney(value)}
        onChange={e => onChange(parseMoney(e.target.value))}
        className={`${field} text-right tabular-nums`}
    />
);

export default function ComboView() {
    const [state, setState] = useState<ComboState>(DEFAULT_COMBO_STATE);
    const [loaded, setLoaded] = useState(false);
    const [clearAsk, setClearAsk] = useState(false);
    const fileInput = useRef<HTMLInputElement>(null);

    useEffect(() => {
        let alive = true;
        void getSetting<Partial<ComboState>>(STATE_KEY).then(saved => {
            if (!alive) return;
            if (saved) {
                setState({
                    ...DEFAULT_COMBO_STATE,
                    ...saved,
                    show: { ...DEFAULT_COMBO_STATE.show, ...saved.show },
                    combos: Array.isArray(saved.combos) ? saved.combos : [],
                });
            }
            setLoaded(true);
        }).catch(() => setLoaded(true));
        return () => { alive = false; };
    }, []);
    useEffect(() => {
        if (!loaded) return;
        const timer = window.setTimeout(() => void saveSetting(STATE_KEY, state), 300);
        return () => window.clearTimeout(timer);
    }, [state, loaded]);

    // Chưa có combo nào thì luôn có một combo trống để nhập tay
    const combos = state.combos.length > 0 ? state.combos : [];
    const active = combos.find(combo => combo.id === state.activeId) ?? combos[0] ?? null;
    const activeIndex = active ? combos.indexOf(active) : -1;
    const options = { template: state.template, title: state.title, show: state.show };
    const previewHtml = useMemo(
        () => comboDocument([active ?? emptyCombo()], options, FONT_CSS),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [active, state.template, state.title, state.show],
    );
    const printable = combos.filter(combo => combo.selected && !isBlankCombo(combo));
    const totals = active ? comboTotals(active) : null;

    const setCombos = (next: Combo[], activeId = state.activeId) => setState(s => ({ ...s, combos: next, activeId }));
    const updateActive = (change: Partial<Combo>) => {
        if (!active) {
            const created = { ...emptyCombo(), ...change };
            setCombos([created], created.id);
            return;
        }
        setCombos(combos.map(combo => (combo.id === active.id ? { ...combo, ...change } : combo)));
    };
    const updateItem = (id: string, change: Partial<ComboItem>) => {
        const base = active ?? emptyCombo();
        const items = base.items.map(item => (item.id === id ? { ...item, ...change } : item));
        updateActive({ items });
    };
    const setShow = (change: Partial<ComboShow>) => setState(s => ({ ...s, show: { ...s.show, ...change } }));

    const addCombo = () => {
        const created = emptyCombo();
        setCombos([...combos, created], created.id);
    };
    const removeCombo = (id: string) => {
        const next = combos.filter(combo => combo.id !== id);
        setCombos(next, next[0]?.id ?? null);
    };

    const importFile = async (file: File) => {
        try {
            const XLSX = await import('xlsx');
            const workbook = XLSX.read(await file.arrayBuffer());
            const rows = XLSX.utils.sheet_to_json<unknown[]>(workbook.Sheets[workbook.SheetNames[0]], { header: 1, raw: false, defval: '' });
            const imported = parseComboRows(rows);
            if (imported.length === 0) {
                toast.error('File không có combo nào. Dùng đúng cột của file mẫu.');
                return;
            }
            setCombos(imported, imported[0].id);
            toast.success(`Đã nhập ${imported.length} combo`);
        } catch {
            toast.error('Không đọc được file Excel');
        }
    };
    const writeFile = async (list: Combo[], name: string) => {
        const XLSX = await import('xlsx');
        const sheet = XLSX.utils.aoa_to_sheet(comboRows(list));
        sheet['!cols'] = [{ wch: 11 }, { wch: 14 }, { wch: 36 }, { wch: 14 }, { wch: 14 }, { wch: 40 }, { wch: 26 }];
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(book, sheet, 'Combo');
        XLSX.writeFile(book, name);
    };

    const print = () => {
        if (printable.length === 0) {
            toast.error('Chưa có combo nào được chọn để in');
            return;
        }
        openPrintPreview({
            title: 'Combo giá sốc',
            paper: { kind: 'a4', landscape: false },
            note: `${printable.length} combo · ${printable.length} trang A4 đứng. In trắng đen, tỉ lệ 100%.`,
            buildHtml: () => comboDocument(printable, options, FONT_CSS),
        });
    };

    const items = active?.items ?? emptyCombo().items;

    return (
        <div className="w-full h-full overflow-y-auto p-3 sm:p-4 lg:p-5 flex flex-col lg:flex-row gap-4 lg:gap-5 justify-start lg:justify-center items-center lg:items-start">
            {/* Xem trước: trang A4 của combo đang sửa */}
            <div className="flex flex-col gap-2 w-full max-w-sm shrink-0 lg:w-auto lg:aspect-[210/317] lg:max-w-[50%] h-[560px] lg:h-[max(556px,calc(100%-1rem))]">
                <ComboPreview html={previewHtml} />
                {combos.length > 1 && (
                    <div className="flex items-center justify-center gap-2 shrink-0">
                        <Button size="icon-xs" variant="ghost" icon="chevronLeft" aria-label="Combo trước" disabled={activeIndex <= 0}
                            onClick={() => setCombos(combos, combos[activeIndex - 1].id)} />
                        <span className="text-[13px] font-bold text-slate-700 tabular-nums">Combo {activeIndex + 1}/{combos.length}</span>
                        <Button size="icon-xs" variant="ghost" icon="chevronRight" aria-label="Combo sau" disabled={activeIndex >= combos.length - 1}
                            onClick={() => setCombos(combos, combos[activeIndex + 1].id)} />
                    </div>
                )}
            </div>

            <SectionCard className="w-full max-w-sm lg:max-w-[520px] lg:flex-1 lg:min-w-0 lg:h-[max(556px,calc(100%-1rem))] p-3 lg:p-5 no-print flex flex-col overflow-hidden" hoverable={false}>
                <div className="flex gap-2 mb-3 shrink-0">
                    <Button
                        onClick={print}
                        data-testid="combo-print"
                        className="!bg-amber-400 hover:!bg-amber-500 !text-slate-950 font-bold text-sm py-2 rounded-control flex-1 flex items-center justify-center gap-1.5 shadow-sm"
                        leftIcon={<AppIcon name="print" size="md" />}
                    >
                        Bấm để in ({printable.length})
                    </Button>
                    <Button variant="secondary" icon="add" onClick={addCombo} title="Thêm một combo trống">Thêm combo</Button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto scrollbar-thin space-y-4 pr-1">
                    {/* Mẫu và các phần hiện trên bảng */}
                    <div className="rounded-card bg-rose-50/60 border border-rose-100 p-3 space-y-3">
                        <p className="text-xs font-bold text-rose-700 flex items-center gap-1.5"><AppIcon name="settings" size="sm" />Mẫu và hiển thị</p>
                        <div role="group" aria-label="Mẫu combo" className="grid grid-cols-4 gap-1 rounded-control bg-white p-1 border border-rose-100">
                            {COMBO_TEMPLATES.map(item => (
                                <button key={item.id} type="button" title={item.hint} aria-pressed={state.template === item.id}
                                    onClick={() => setState(s => ({ ...s, template: item.id }))}
                                    className={`rounded-[8px] px-1 py-1.5 text-[13px] font-bold ${state.template === item.id ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 hover:bg-rose-50'}`}>
                                    {item.label}
                                </button>
                            ))}
                        </div>
                        <p className="text-[12px] text-slate-500 -mt-1">{COMBO_TEMPLATES.find(item => item.id === state.template)?.hint}</p>
                        <label className="block">
                            <span className="text-[12px] font-semibold text-slate-600">Tiêu đề</span>
                            <input className={field} value={state.title} placeholder={DEFAULT_TITLE}
                                onChange={e => setState(s => ({ ...s, title: e.target.value }))} />
                        </label>
                        <div className="grid grid-cols-3 gap-2">
                            {([['qr', 'Mã QR'], ['promotion', 'Khuyến mãi'], ['period', 'Thời gian']] as const).map(([key, label]) => (
                                <label key={key} className="flex items-center gap-2 text-[13px] font-semibold text-slate-700 cursor-pointer">
                                    <Switch size="sm" checked={state.show[key]} onChange={value => setShow({ [key]: value })} label={`Hiện ${label}`} data-testid={`combo-show-${key}`} />
                                    {label}
                                </label>
                            ))}
                        </div>
                    </div>

                    {/* Nhập, xuất file */}
                    <div className="grid grid-cols-3 gap-2">
                        <Button variant="secondary" size="sm" icon="spreadsheet" onClick={() => void writeFile(SAMPLE_COMBOS, 'Mau_Combo.xlsx')} title="Tải file mẫu có sẵn 2 combo ví dụ">File mẫu</Button>
                        <Button variant="secondary" size="sm" icon="upload" onClick={() => fileInput.current?.click()} title="Nhập file combo theo đúng cột của file mẫu">Nhập file</Button>
                        <Button variant="secondary" size="sm" icon="download" disabled={combos.length === 0} onClick={() => void writeFile(combos, 'Combo.xlsx')} title="Xuất các combo đang có ra file cùng định dạng">Xuất file</Button>
                        <input ref={fileInput} type="file" accept=".xlsx,.xls,.csv" className="hidden" data-testid="combo-file"
                            onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void importFile(file); }} />
                    </div>
                    <p className="text-[12px] text-slate-500 -mt-2">
                        Cột: STT combo | Code | Tên sản phẩm | Giá gốc | Giá giảm | Khuyến mãi | Thời gian áp dụng. Các dòng cùng STT combo là một combo.
                    </p>

                    {/* Danh sách combo */}
                    {combos.length > 0 && (
                        <div className="space-y-1">
                            <div className="flex items-center justify-between">
                                <p className="text-[13px] font-bold text-slate-700">Danh sách combo ({combos.length})</p>
                                <Button variant="ghost" size="xs" icon="delete" className="text-rose-600" onClick={() => setClearAsk(true)}>Xoá hết</Button>
                            </div>
                            <ul className="rounded-control border border-slate-200 divide-y divide-slate-100">
                                {combos.map((combo, index) => (
                                    <li key={combo.id} className={`flex items-center gap-2 px-2 py-1.5 ${combo.id === active?.id ? 'bg-rose-50' : ''}`}>
                                        <Checkbox checked={combo.selected} onChange={() => setCombos(combos.map(c => (c.id === combo.id ? { ...c, selected: !c.selected } : c)))} aria-label={`In combo ${index + 1}`} />
                                        <button type="button" className="flex-1 min-w-0 text-left text-[13px] text-slate-800 truncate" onClick={() => setCombos(combos, combo.id)}>
                                            <span className="font-bold text-slate-500 mr-1">{index + 1}.</span>{comboLabel(combo)}
                                        </button>
                                        <span className="text-[12px] font-semibold text-slate-500 tabular-nums">{formatMoney(comboTotals(combo).newTotal)}</span>
                                        <Button size="icon-xs" variant="ghost" icon="close" aria-label={`Xoá combo ${index + 1}`} onClick={() => removeCombo(combo.id)} />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Sửa combo đang xem */}
                    <div className="space-y-2">
                        <p className="text-[13px] font-bold text-slate-700">{active ? `Sửa combo ${activeIndex + 1}` : 'Nhập combo'}</p>
                        <div className="grid grid-cols-[72px_minmax(0,1fr)_88px_88px_24px] gap-1 text-[11px] font-semibold text-slate-500 px-0.5">
                            <span>Code</span><span>Tên sản phẩm</span><span className="text-right">Giá gốc</span><span className="text-right">Giá giảm</span><span />
                        </div>
                        {items.map((item, index) => (
                            <div key={item.id} className="grid grid-cols-[72px_minmax(0,1fr)_88px_88px_24px] gap-1 items-center">
                                <input className={field} aria-label={`Code dòng ${index + 1}`} placeholder="Code" value={item.code} onChange={e => updateItem(item.id, { code: e.target.value })} />
                                <input className={field} aria-label={`Tên sản phẩm dòng ${index + 1}`} placeholder="Tên sản phẩm" value={item.name} onChange={e => updateItem(item.id, { name: e.target.value })} />
                                <MoneyInput label="Giá gốc" value={item.oldPrice} onChange={value => updateItem(item.id, { oldPrice: value })} />
                                <MoneyInput label="Giá giảm" value={item.newPrice} onChange={value => updateItem(item.id, { newPrice: value })} />
                                <Button size="icon-xs" variant="ghost" icon="close" aria-label={`Xoá dòng ${index + 1}`} disabled={items.length <= 1}
                                    onClick={() => updateActive({ items: items.filter(row => row.id !== item.id) })} />
                            </div>
                        ))}
                        <Button variant="ghost" size="sm" icon="add" disabled={items.length >= MAX_ITEMS}
                            onClick={() => updateActive({ items: [...items, emptyItem()] })}>
                            Thêm sản phẩm{items.length >= MAX_ITEMS ? ` (tối đa ${MAX_ITEMS})` : ''}
                        </Button>
                        <label className="block">
                            <span className="text-[12px] font-semibold text-slate-600">Khuyến mãi <span className="font-normal text-slate-400">· Enter để xuống dòng</span></span>
                            <textarea className={area} rows={rowsOf(active?.promotion)} placeholder="Tặng gói bảo hành 2 năm, trả góp 0%" value={active?.promotion ?? ''} onChange={e => updateActive({ promotion: e.target.value })} />
                        </label>
                        <label className="block">
                            <span className="text-[12px] font-semibold text-slate-600">Thời gian áp dụng <span className="font-normal text-slate-400">· Enter để xuống dòng</span></span>
                            <textarea className={area} rows={rowsOf(active?.period)} placeholder="19/12/2026 – 31/12/2026" value={active?.period ?? ''} onChange={e => updateActive({ period: e.target.value })} />
                        </label>
                        {totals && (
                            <div className="grid grid-cols-3 gap-2 pt-1">
                                {[['Tổng giá gốc', totals.oldTotal], ['Giá giảm', totals.newTotal], ['Tiết kiệm', totals.saving]].map(([label, value]) => (
                                    <div key={label as string} className="rounded-control bg-slate-50 border border-slate-200 px-2 py-1.5">
                                        <p className="text-[11px] text-slate-500">{label}</p>
                                        <p className="text-[14px] font-bold text-slate-900 tabular-nums">{formatMoney(value as number)}đ</p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </SectionCard>

            {clearAsk && (
                <ConfirmDialog
                    isOpen
                    title="Xoá hết combo?"
                    message={`Xoá ${combos.length} combo khỏi danh sách. Không hoàn tác được.`}
                    confirmText="Xoá hết"
                    variant="danger"
                    onConfirm={() => { setCombos([], null); setClearAsk(false); }}
                    onClose={() => setClearAsk(false)}
                />
            )}
        </div>
    );
}
