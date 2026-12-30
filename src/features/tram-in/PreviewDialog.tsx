import React, { useEffect, useState } from 'react';
import type { TramInPreview } from '../../../electron/contract';
import { Button } from '../../components/shared/ui/Button';
import { EmptyState } from '../../components/shared/ui/EmptyState';
import { Modal } from '../../components/shared/ui/Modal';
import { PrintPage } from './PrintPages';

/** Xem trước cả bản in. Bản còn chờ thì tải về máy trước, lúc in dùng lại nên không phải tải hai lần. */
export const PreviewDialog: React.FC<{ id: string; title: string; subTitle: string; onClose: () => void; action?: React.ReactNode }> = ({ id, title, subTitle, onClose, action }) => {
    const [preview, setPreview] = useState<TramInPreview | null>(null);
    useEffect(() => {
        let alive = true;
        void window.stickerDesktop.tramIn.preview(id).then(result => { if (alive) setPreview(result); });
        return () => { alive = false; };
    }, [id]);
    return (
        <Modal isOpen={true} onClose={onClose} title={title} subTitle={subTitle} maxWidth="lg" zIndex="z-[200]"
            footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Đóng</Button>{action}</div>}>
            {!preview ? (
                <p role="status" className="py-16 text-center text-[13px] text-slate-500">Đang mở bản in…</p>
            ) : !preview.ok ? (
                <EmptyState icon="warning" title="Chưa xem được bản này" description={preview.message} />
            ) : (
                <div className={`grid gap-4 ${preview.pages.length > 1 ? 'grid-cols-2' : 'grid-cols-1 justify-items-center'}`}>
                    {preview.pages.map((images, i) => (
                        <figure key={i} className={preview.pages.length > 1 ? 'min-w-0' : 'w-1/2'}>
                            <PrintPage paper={preview.paper} border={preview.border} images={images} className="w-full shadow-md ring-1 ring-slate-200" />
                            <figcaption className="mt-1.5 text-center text-[12px] text-slate-500 tabular-nums">Tờ {i + 1}/{preview.pages.length}</figcaption>
                        </figure>
                    ))}
                </div>
            )}
        </Modal>
    );
};
