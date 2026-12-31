import React, { useEffect, useState } from 'react';
import type { BackgroundChange, BackgroundSettings } from '../../../electron/contract';
import { Modal } from '../../components/shared/ui/Modal';
import { AppIcon } from '../../components/shared/ui/icon/AppIcon';
import { BackgroundSwitches } from '../../platform/BackgroundSwitches';
import { Hint } from './parts';
import { backgroundStatus } from './stationModel';

/** Chạy nền và khởi động cùng máy: cài một chỗ, dùng chung cho cả hai phần Ảnh và Phiếu */
export const BackgroundButton: React.FC<{ active: boolean }> = ({ active }) => {
    const [settings, setSettings] = useState<BackgroundSettings | null>(null);
    const [open, setOpen] = useState(false);
    useEffect(() => {
        if (active) void window.stickerDesktop.reminders.getBackground().then(setSettings);
    }, [active]);
    const change = (next: BackgroundChange) => void window.stickerDesktop.reminders.setBackground(next).then(setSettings);
    const status = backgroundStatus(settings);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)}
                className="flex min-w-0 items-center gap-2.5 rounded-card px-3 py-2 text-left transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
                <AppIcon name="settings" size="md" className="shrink-0 text-slate-500" />
                <span className="min-w-0">
                    <span className="block text-[13px] font-bold text-slate-800">Chạy nền</span>
                    <span data-testid="trang-thai-chay-nen" className={`block text-[12px] leading-[16px] ${status.tone === 'warning' ? 'font-semibold text-amber-700' : 'text-slate-500'}`}>{status.text}</span>
                </span>
            </button>
            <Modal isOpen={open} onClose={() => setOpen(false)} title="Luôn sẵn sàng in" maxWidth="md" zIndex="z-[200]">
                <div className="space-y-3">
                    <ul className="divide-y divide-slate-100 rounded-card border border-slate-200 bg-white">
                        <BackgroundSwitches settings={settings} onChange={change} />
                    </ul>
                    <Hint>Dùng chung cho in ảnh, in phiếu và nhắc việc. Máy nối in phiếu thì Tools giữ máy không tự ngủ, màn hình vẫn tắt được. Gập máy xách tay thì máy vẫn ngủ và không in được.</Hint>
                </div>
            </Modal>
        </>
    );
};
