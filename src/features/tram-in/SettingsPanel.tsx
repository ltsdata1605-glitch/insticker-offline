import React, { useCallback, useEffect, useState } from 'react';
import type { BackgroundChange, BackgroundSettings, TramInPrinter, TramInQuality, TramInQualityKind, TramInState } from '../../../electron/contract';
import { TRAM_IN_PAPERS } from '../../../electron/tramInModel';
import { Button } from '../../components/shared/ui/Button';
import { ConfirmDialog } from '../../components/shared/ui/ConfirmDialog';
import { Select } from '../../components/shared/ui/Select';
import { toast } from '../../components/shared/ui/toast';
import { BackgroundSwitches } from '../../platform/BackgroundSwitches';
import { trayLabel } from './tramInText';

const api = () => window.stickerDesktop.tramIn;

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <section aria-label={title} className="space-y-2 border-b border-slate-100 px-4 py-3.5 last:border-b-0">
        <h3 className="text-[13px] font-bold text-slate-900">{title}</h3>
        {children}
    </section>
);

const Hint: React.FC<{ children: React.ReactNode; bad?: boolean }> = ({ children, bad }) => (
    <p role={bad ? 'alert' : undefined} className={`text-[12px] leading-[17px] ${bad ? 'font-semibold text-rose-700' : 'text-slate-500'}`}>{children}</p>
);

const PrinterOptions: React.FC<{ label: string; printers: readonly TramInPrinter[] }> = ({ label, printers }) => (
    printers.length === 0 ? null : (
        <optgroup label={label}>
            {printers.map(printer => <option key={printer.name} value={printer.name}>{printer.displayName}</option>)}
        </optgroup>
    )
);

const PrinterSection: React.FC<{ state: TramInState }> = ({ state }) => {
    const [testing, setTesting] = useState(false);
    const known = state.printers.some(printer => printer.name === state.printer);
    const test = async () => {
        setTesting(true);
        const result = await api().printTest();
        setTesting(false);
        if (result.ok) toast.success('Đã gửi tờ in thử ra máy in');
        else toast.error(result.message);
    };
    return (
        <Section title="Máy in">
            <Select aria-label="Máy in" value={state.printer} onChange={e => void api().setSettings({ printer: e.target.value })}>
                {!state.printer && <option value="">Chưa chọn máy in</option>}
                {state.printer && !known && <option value={state.printer}>Không thấy: {state.printer}</option>}
                <PrinterOptions label="Máy in" printers={state.printers.filter(printer => !printer.virtual)} />
                <PrinterOptions label="Máy in ảo, không ra giấy" printers={state.printers.filter(printer => printer.virtual)} />
            </Select>
            {state.printerProblem
                ? <Hint bad>{state.printerProblem}</Hint>
                : <Hint>Mọi bản in chỉ gửi tới máy này, kể cả khi hệ điều hành đổi máy in mặc định.</Hint>}
            <Button size="sm" variant="secondary" icon="print" isLoading={testing} disabled={!known} onClick={() => void test()}>In thử một tờ {trayLabel(state)}</Button>
        </Section>
    );
};

const PaperSection: React.FC<{ state: TramInState }> = ({ state }) => (
    <Section title="Giấy trong khay">
        <div role="group" aria-label="Giấy trong khay" className="grid grid-cols-3 gap-1.5">
            {TRAM_IN_PAPERS.map(paper => (
                <Button key={paper.id} size="sm" variant="toggle" aria-pressed={state.tray === paper.id} onClick={() => void api().setSettings({ tray: paper.id })}>{paper.label}</Button>
            ))}
        </div>
        <Hint>Bản khổ {trayLabel(state)} tự in ngay khi nhận được. Khổ khác nằm chờ tới khi bạn thay giấy và chọn lại ở đây.</Hint>
        <Select aria-label="Khổ giấy khi in" value={state.pageSize} onChange={e => void api().setSettings({ pageSize: e.target.value === 'printer' ? 'printer' : 'job' })}
            options={[{ value: 'job', label: 'In theo khổ của từng bản' }, { value: 'printer', label: 'In theo cài đặt của máy in' }]} />
        {state.pageSize === 'printer' && <Hint>Dùng khi muốn in không viền: đặt khổ giấy không viền trong cài đặt của máy in, bản in sẽ theo khổ đó.</Hint>}
    </Section>
);

const QUALITY_FIELDS: readonly { kind: TramInQualityKind; label: string }[] = [
    { kind: 'media', label: 'Loại giấy' },
    { kind: 'quality', label: 'Chất lượng' },
];

/** Loại giấy và chất lượng của driver (Windows). Đọc lại khi đổi máy in hoặc khổ giấy vì mỗi khổ nhớ riêng. */
const QualitySection: React.FC<{ state: TramInState }> = ({ state }) => {
    const [quality, setQuality] = useState<TramInQuality | null>(null);
    const [busy, setBusy] = useState(false);
    const run = useCallback(async (work: () => Promise<TramInQuality>) => {
        setBusy(true);
        setQuality(await work());
        setBusy(false);
    }, []);
    useEffect(() => {
        let alive = true;
        setBusy(true);
        void api().getQuality().then(result => {
            if (!alive) return;
            setQuality(result);
            setBusy(false);
        });
        return () => { alive = false; };
    }, [state.printer, state.tray]);

    const values = quality?.ok ? { media: { options: quality.media, id: quality.mediaId }, quality: { options: quality.quality, id: quality.qualityId } } : null;
    const fields = QUALITY_FIELDS.filter(field => (values?.[field.kind].options.length ?? 0) > 1);
    return (
        <Section title={`Loại giấy và chất lượng, khổ ${trayLabel(state)}`}>
            {values && fields.map(({ kind, label }) => (
                <label key={kind} className="grid grid-cols-[84px_minmax(0,1fr)] items-center gap-2 text-[13px] text-slate-700">
                    {label}
                    <Select aria-label={label} disabled={busy} value={values[kind].id} onChange={e => void run(() => api().setQuality(kind, e.target.value))}>
                        {!values[kind].id && <option value="">Chưa rõ, bấm để chọn</option>}
                        {values[kind].options.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                    </Select>
                </label>
            ))}
            {quality && !quality.ok ? <Hint bad>{quality.message}</Hint>
                : state.qualityFailed ? <Hint bad>Lần in vừa rồi không nạp được cài đặt đã lưu. Chọn lại loại giấy và chất lượng.</Hint>
                    : !quality ? <Hint>Đang đọc cài đặt của máy in…</Hint>
                        : fields.length > 0 ? <Hint>Chọn đúng loại giấy đang để trong khay. App nạp lại cài đặt này trước mỗi lần in, dù ai đổi trong Windows. Mỗi khổ giấy nhớ riêng.</Hint>
                            : <Hint>Máy in này không cho chọn ở đây. Bấm nút dưới, chọn loại giấy và chất lượng rồi bấm OK. App nhớ lại và dùng cho mọi lần in.</Hint>}
            <Button size="sm" variant="secondary" icon="settings" isLoading={busy} onClick={() => void run(() => api().openPrinterDialog())}>Bảng cài đặt của máy in</Button>
        </Section>
    );
};

const BackgroundSection: React.FC = () => {
    const [settings, setSettings] = useState<BackgroundSettings | null>(null);
    useEffect(() => {
        void window.stickerDesktop.reminders.getBackground().then(setSettings);
    }, []);
    const change = async (next: BackgroundChange) => setSettings(await window.stickerDesktop.reminders.setBackground(next));
    return (
        <section aria-label="Chạy nền" className="border-b border-slate-100">
            <ul className="divide-y divide-slate-100"><BackgroundSwitches settings={settings} onChange={next => void change(next)} /></ul>
        </section>
    );
};

const CodeSection: React.FC = () => {
    const [asking, setAsking] = useState(false);
    return (
        <Section title="Mã nhân viên">
            <Hint>Mã chỉ lưu trên máy này, không có trong file sao lưu.</Hint>
            <Button size="sm" variant="destructive" icon="logout" onClick={() => setAsking(true)}>Đổi mã hoặc ngừng nhận bản in</Button>
            <ConfirmDialog isOpen={asking} onClose={() => setAsking(false)} title="Ngừng nhận bản in trên máy này?" variant="warning" confirmText="Xoá mã" cancelText="Huỷ" zIndex="z-[200]"
                message="Mã nhân viên bị xoá khỏi máy. Trạm in ngừng nhận bản in cho tới khi nhập lại mã."
                onConfirm={() => { setAsking(false); void api().clearCode(); }} />
        </Section>
    );
};

/** Cột bên phải: mọi cấu hình của trạm in */
export const SettingsPanel: React.FC<{ state: TramInState }> = ({ state }) => {
    const chosen = state.printers.find(printer => printer.name === state.printer);
    return (
        <aside aria-label="Cấu hình trạm in" className="min-h-0 overflow-y-auto rounded-card border border-slate-200 bg-white scrollbar-thin">
            <PrinterSection state={state} />
            <PaperSection state={state} />
            {state.qualityAvailable && chosen && !chosen.virtual && <QualitySection state={state} />}
            <BackgroundSection />
            <CodeSection />
        </aside>
    );
};
