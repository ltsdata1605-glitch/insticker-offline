import React, { useId } from 'react';
import type { BackgroundSettings } from '../../electron/contract';
import { Switch } from '../components/shared/ui/Switch';

const IS_MAC = typeof navigator !== 'undefined' && navigator.platform.toLowerCase().includes('mac');
/** Hệ điều hành có mở app lúc bật máy thật không, và cách sửa */
const LOGIN_STATUS: Record<NonNullable<BackgroundSettings['loginStatus']> | 'none', { ok: boolean; text: string; fix?: string } | null> = {
    none: null,
    ok: { ok: true, text: 'Đã đăng ký với máy: lần bật máy tới app tự chạy.' },
    'needs-approval': { ok: false, text: 'macOS đang chờ bạn cho phép: Cài đặt hệ thống → Cài đặt chung → Mục đăng nhập, bật Tools.', fix: 'Mở Mục đăng nhập' },
    blocked: { ok: false, text: 'Windows đang tắt app này lúc khởi động: Cài đặt → Ứng dụng → Khởi động, bật Tools.', fix: 'Mở Ứng dụng khởi động' },
    failed: { ok: false, text: IS_MAC ? 'Chưa đăng ký được với máy. Tắt rồi bật lại công tắc này, hoặc thêm Tools trong Mục đăng nhập.' : 'Chưa đăng ký được với máy. Tắt rồi bật lại công tắc này.', fix: IS_MAC ? 'Mở Mục đăng nhập' : undefined },
};

/** Hai công tắc chạy nền và khởi động cùng máy, là các mục của một danh sách <ul>. Nhắc việc và Trạm in dùng chung một cài đặt. */
export const BackgroundSwitches: React.FC<{
    settings: BackgroundSettings | null;
    onChange: (next: Partial<Pick<BackgroundSettings, 'runInBackground' | 'openAtLogin'>>) => void;
}> = ({ settings, onChange }) => {
    const runId = useId();
    const loginId = useId();
    const login = settings ? LOGIN_STATUS[settings.loginStatus ?? 'none'] : null;
    return (
        <>
            <li className="flex items-center justify-between gap-3 px-4 py-3">
                <span id={runId} className="text-[14px] text-slate-800">
                    Chạy nền khi đóng cửa sổ
                    <span className="block text-[12px] text-slate-500">Đóng cửa sổ thì app vẫn nhắc việc và nhận bản in, biểu tượng nằm ở khay hệ thống. Tắt thì app chỉ chạy khi đang mở.</span>
                </span>
                <Switch checked={settings?.runInBackground ?? true} onChange={value => onChange({ runInBackground: value })} aria-labelledby={runId} />
            </li>
            <li className="flex items-center justify-between gap-3 px-4 py-3">
                <span id={loginId} className="text-[14px] text-slate-800">
                    Khởi động cùng máy
                    <span className="block text-[12px] text-slate-500">{settings?.loginItemAvailable === false ? 'Chỉ dùng được ở bản đã cài.' : 'Bật máy là app tự chạy nền để nhắc việc và nhận bản in. Bản cài mới bật sẵn.'}</span>
                    {settings?.openAtLogin && login && (
                        <span data-testid="tinh-trang-khoi-dong" className={`mt-1 block text-[12px] font-semibold ${login.ok ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {login.text}
                            {login.fix && (
                                <button type="button" onClick={() => void window.stickerDesktop.reminders.openLoginSettings()} className="ml-2 font-bold text-sky-700 underline underline-offset-2">{login.fix}</button>
                            )}
                        </span>
                    )}
                </span>
                <Switch checked={settings?.openAtLogin ?? true} disabled={settings?.loginItemAvailable === false} onChange={value => onChange({ openAtLogin: value })} aria-labelledby={loginId} />
            </li>
        </>
    );
};
