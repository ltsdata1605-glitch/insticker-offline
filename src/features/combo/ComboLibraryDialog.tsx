import React, { useState } from 'react';
import { Button } from '../../components/shared/ui/Button';
import { ConfirmDialog } from '../../components/shared/ui/ConfirmDialog';
import { Modal } from '../../components/shared/ui/Modal';
import { matchesSticker } from '../sticker-event/stickerprinter/listSearch';
import type { SavedCombo } from './comboLibrary';
import { openSaved } from './comboLibrary';
import { comboTotals, formatMoney } from './comboModel';

interface Props {
    library: SavedCombo[];
    onClose: () => void;
    onOpen: (saved: SavedCombo) => void;
    onDelete: (saved: SavedCombo) => void;
}

/** Các combo đã lưu: mở ra danh sách để sửa, in; hoặc xoá. */
export const ComboLibraryDialog: React.FC<Props> = ({ library, onClose, onOpen, onDelete }) => {
    const [query, setQuery] = useState('');
    const [asking, setAsking] = useState<SavedCombo | null>(null);
    const found = library.filter(saved => matchesSticker({
        label: `${saved.name} ${saved.combo.items.map(item => item.name).join(' ')}`,
        code: saved.combo.items.map(item => item.code).join(' '),
    }, query));

    return (
        <>
            <Modal isOpen onClose={onClose} title="Combo đã lưu" maxWidth="md">
                <div className="space-y-3" data-testid="combo-library">
                    {library.length > 0 && (
                        <input
                            aria-label="Tìm combo đã lưu"
                            placeholder="Tìm theo tên combo, tên sản phẩm hoặc mã"
                            value={query}
                            onChange={e => setQuery(e.target.value)}
                            className="h-9 w-full rounded-control border border-slate-200 bg-white px-3 text-[13px] text-slate-900 focus:outline-none focus:border-rose-400"
                        />
                    )}
                    {found.length === 0 ? (
                        <p className="py-8 text-center text-[13px] text-slate-500">
                            {library.length === 0 ? 'Chưa lưu combo nào. Soạn combo rồi bấm Lưu combo.' : 'Không có combo nào khớp.'}
                        </p>
                    ) : (
                        <ul className="rounded-control border border-slate-200 divide-y divide-slate-100">
                            {found.map(saved => (
                                <li key={saved.id} className="flex items-center gap-2 px-3 py-2">
                                    <div className="flex-1 min-w-0">
                                        <p className="text-[13px] font-bold text-slate-900 truncate">{saved.name}</p>
                                        <p className="text-[12px] text-slate-500 tabular-nums">
                                            {saved.combo.items.length} sản phẩm · {formatMoney(comboTotals(openSaved(saved)).newTotal)}đ · lưu {new Date(saved.savedAt).toLocaleDateString('vi-VN')}
                                        </p>
                                    </div>
                                    <Button size="sm" variant="secondary" icon="edit" aria-label={`Mở combo ${saved.name}`} onClick={() => onOpen(saved)}>Mở</Button>
                                    <Button size="icon-xs" variant="ghost" icon="delete" className="text-rose-600" aria-label={`Xoá combo đã lưu ${saved.name}`} onClick={() => setAsking(saved)} />
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </Modal>
            {asking && (
                <ConfirmDialog
                    isOpen
                    title="Xoá combo đã lưu?"
                    message={`Xoá "${asking.name}" khỏi Combo đã lưu. Không hoàn tác được. Combo đang mở trong danh sách vẫn giữ nguyên.`}
                    confirmText="Xoá"
                    variant="danger"
                    zIndex="z-[60]"
                    onConfirm={() => { onDelete(asking); setAsking(null); }}
                    onClose={() => setAsking(null)}
                />
            )}
        </>
    );
};
