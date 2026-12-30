import React, { useState } from 'react';
import type { CauNoiCommand, CauNoiState } from '../../../electron/contract';
import { Banner } from '../../components/shared/ui/Banner';
import { Button } from '../../components/shared/ui/Button';
import { ConfirmDialog } from '../../components/shared/ui/ConfirmDialog';
import { Input } from '../../components/shared/ui/Input';
import { Select } from '../../components/shared/ui/Select';
import { Switch } from '../../components/shared/ui/Switch';
import { TopBarActions } from '../../components/shared/ui/TopBarActions';
import { AppIcon } from '../../components/shared/ui/icon/AppIcon';
import { BackgroundSwitches } from '../../platform/BackgroundSwitches';
import { bridgeStatus, formatPairCode, isPairCodeComplete, printerOptions, shiftText } from './cauNoiModel';
import { useBackground, useCauNoi } from './useCauNoi';

const SHIFT_STEP_MM = 0.5;
const LOG_ROWS = 12;

const send = (command: CauNoiCommand) => void window.stickerDesktop.cauNoi.send(command);

const timeText = (at: number) => new Date(at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

const Card: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <section aria-label={title} className="space-y-3 rounded-card border border-slate-200 bg-white p-4">
        <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
        {children}
    </section>
);

const Hint: React.FC<{ children: React.ReactNode }> = ({ children }) => <p className="text-[12px] leading-relaxed text-slate-500">{children}</p>;

const Messages: React.FC<{ state: CauNoiState }> = ({ state }) => (
    <>
        {state.error && <Banner tone="danger" icon="warning" maxLines={3}>{state.error}</Banner>}
        {state.notice && <Banner tone="success" maxLines={3}>{state.notice}</Banner>}
    </>
);

/** Chưa ghép nối: nhập mã quản lý lấy trên điện thoại */
const PairPanel: React.FC<{ state: CauNoiState }> = ({ state }) => {
    const [code, setCode] = useState('');
    const busy = state.phase === 'pairing';
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!busy && isPairCodeComplete(code)) send({ type: 'pair', code });
    };
    return (
        <div className="mx-auto w-full max-w-xl space-y-4">
            <div className="flex flex-col items-center gap-3 pt-4 text-center">
                <span className="flex h-16 w-16 items-center justify-center rounded-[18px] bg-gradient-to-br from-sky-500 to-sky-700 text-white shadow-md">
                    <AppIcon name="receipt" px={32} />
                </span>
                <h2 className="text-[20px] font-black text-slate-900">In phiếu từ app Nhắc việc</h2>
                <p className="max-w-md text-[14px] leading-relaxed text-slate-600">
                    Nối máy này với kho một lần. Sau đó nhân viên bấm In trên điện thoại là phiếu ra máy in nhiệt cắm vào máy này.
                </p>
            </div>
            <Messages state={state} />
            <Card title="Ghép nối với kho">
                <ol className="list-decimal space-y-1.5 pl-5 text-[14px] leading-relaxed text-slate-700">
                    <li>Cắm máy in nhiệt (ví dụ Epson TM-T82) và cài driver của máy in như bình thường.</li>
                    <li>Quản lý mở app Nhắc việc trên điện thoại: <b>Nhân sự → Máy in phiếu</b>, bấm <b>+</b> để thêm máy in, hoặc chạm máy in đã có rồi chọn lấy mã ghép nối.</li>
                    <li>Nhập mã 8 ký tự hiện trên điện thoại vào đây.</li>
                </ol>
                <form onSubmit={submit} className="flex gap-2" autoComplete="off">
                    <Input value={code} onChange={e => setCode(formatPairCode(e.target.value))} disabled={busy} placeholder="XXXX-XXXX" aria-label="Mã ghép nối máy in"
                        spellCheck={false} className="text-center text-[18px] font-bold uppercase tracking-[0.2em]" />
                    <Button type="submit" icon="link" isLoading={busy} disabled={!isPairCodeComplete(code)}>Kết nối</Button>
                </form>
                <Hint>Mã này khác mã ghép nối ở Nhắc việc › Cài đặt.</Hint>
            </Card>
            <Hint>
                Máy đang dùng app <b>Nhắc việc – Cầu nối in</b> riêng: chạm máy in đó trên điện thoại, chọn <b>Ghép nối laptop khác</b> rồi nhập mã mới vào đây.
                App cũ tự mất kết nối ngay, sau đó gỡ được.
            </Hint>
        </div>
    );
};

/** Máy phải mở suốt mới nhận được lệnh in: nhắc khi chạy nền hoặc khởi động cùng máy đang tắt */
const BackgroundCard: React.FC<{ active: boolean }> = ({ active }) => {
    const { settings, change } = useBackground(active);
    const off = [
        settings?.runInBackground === false && 'Đóng cửa sổ Tools là máy thôi nhận lệnh in.',
        settings?.openAtLogin === false && 'Bật máy phải tự mở Tools thì mới nhận lệnh in.',
    ].filter(Boolean);
    return (
        <Card title="Luôn sẵn sàng in">
            {off.length > 0 && <p role="alert" className="text-[12px] font-semibold text-amber-700">{off.join(' ')}</p>}
            <ul className="-mx-4 divide-y divide-slate-100"><BackgroundSwitches settings={settings} onChange={change} /></ul>
            <Hint>Khi đã ghép nối, Tools giữ máy không tự ngủ (màn hình vẫn tắt được). Gập máy xách tay thì máy vẫn ngủ và không in được.</Hint>
        </Card>
    );
};

const PairedPanel: React.FC<{ state: CauNoiState; active: boolean }> = ({ state, active }) => {
    const [confirming, setConfirming] = useState(false);
    const pairing = state.pairing!;
    const status = bridgeStatus(state);
    return (
        <div className="mx-auto w-full max-w-5xl space-y-4">
            <div className="flex flex-wrap items-center gap-3">
                <div className="mr-auto min-w-0">
                    <h2 className="truncate text-[20px] font-black text-slate-900">{pairing.printerName}</h2>
                    <p className="text-[13px] text-slate-500">{pairing.storeName ? `${pairing.storeName} · ` : ''}Kho {pairing.storeCode}</p>
                </div>
                <p role="status" data-testid="trang-thai-cau-noi" className={`flex items-center gap-2 rounded-full px-4 py-2 text-[14px] font-bold ${status.tone === 'ok' ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>
                    <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full ${status.tone === 'ok' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    {status.text}
                </p>
            </div>
            <Messages state={state} />
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
                <div className="space-y-4">
                    <Card title="Máy in phiếu">
                        <div className="flex gap-2">
                            <Select value={state.osPrinter} options={printerOptions(state)} aria-label="Máy in phiếu trên máy này" onChange={e => send({ type: 'set-printer', name: e.target.value })} />
                            <Button variant="secondary" icon="refresh" onClick={() => send({ type: 'refresh' })}>Làm mới</Button>
                        </div>
                        <Hint>Chọn máy in nhiệt khổ 80 mm (ví dụ EPSON TM-T82 Receipt). Điện thoại cũng chọn được máy in khác của máy này khi in.</Hint>
                        <Button className="w-full" icon="print" isLoading={state.testing} onClick={() => send({ type: 'test-print' })}>In thử</Button>
                    </Card>
                    <Card title="Căn chỉnh bản in">
                        <div className="flex items-center gap-2">
                            <span className="mr-auto text-[14px] text-slate-800">Dịch nội dung ngang</span>
                            <Button variant="secondary" size="icon" aria-label="Dịch sang trái" icon="chevronLeft" onClick={() => send({ type: 'set-calib', shiftMm: state.shiftMm - SHIFT_STEP_MM })} />
                            <b data-testid="dich-ngang" className="w-20 text-center text-[14px] tabular-nums text-slate-900">{shiftText(state.shiftMm)}</b>
                            <Button variant="secondary" size="icon" aria-label="Dịch sang phải" icon="chevronRight" onClick={() => send({ type: 'set-calib', shiftMm: state.shiftMm + SHIFT_STEP_MM })} />
                        </div>
                        <Hint>Lề phải sát mép giấy thì dịch sang trái, lề trái sát thì dịch sang phải, rồi bấm In thử.</Hint>
                        <div className="flex items-center justify-between gap-3">
                            <span id="cni-trang-dai" className="text-[14px] text-slate-800">
                                Trang dài 297 mm
                                <span className="block text-[12px] text-slate-500">Nên bật với máy in Epson: phiếu nằm sát mép trên. Máy in ra cả đoạn giấy trắng dài thì tắt.</span>
                            </span>
                            <Switch checked={state.longPage} onChange={value => send({ type: 'set-calib', longPage: value })} aria-labelledby="cni-trang-dai" />
                        </div>
                    </Card>
                </div>
                <div className="space-y-4">
                    <Card title="Đã in gần đây">
                        {state.log.length === 0 ? (
                            <Hint>Chưa có phiếu nào. Nội dung phiếu và tài khoản của khách không được lưu ở máy này.</Hint>
                        ) : (
                            <ul className="divide-y divide-slate-100 text-[13px]">
                                {state.log.slice(0, LOG_ROWS).map((entry, i) => (
                                    <li key={`${entry.at}-${i}`} data-testid="dong-da-in" className="flex items-start gap-3 py-2 first:pt-0 last:pb-0">
                                        <span className="shrink-0 tabular-nums text-slate-500">{timeText(entry.at)}</span>
                                        <span className="min-w-0 flex-1 text-slate-800">{entry.by}</span>
                                        <span className={`max-w-[45%] text-right font-semibold ${entry.ok ? 'text-emerald-700' : 'text-red-700'}`}>{entry.ok ? 'Đã in' : entry.error || 'Lỗi'}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                    <BackgroundCard active={active} />
                    <Card title="Kết nối">
                        <p className="text-[14px] text-slate-700">
                            Mã khoá <b data-testid="ma-khoa" className="font-mono text-slate-900">{pairing.fingerprint}</b>: phải trùng với mã hiện trên điện thoại khi ghép nối.
                        </p>
                        <Button variant="destructive" onClick={() => setConfirming(true)}>Ngắt kết nối máy này</Button>
                    </Card>
                </div>
            </div>
            <ConfirmDialog isOpen={confirming} onClose={() => setConfirming(false)} variant="warning" zIndex="z-[200]"
                title="Ngắt kết nối máy này?" message="Máy này thôi nhận lệnh in phiếu. Muốn dùng lại phải lấy mã ghép nối mới trên điện thoại." confirmText="Ngắt kết nối"
                onConfirm={() => { setConfirming(false); send({ type: 'unpair' }); }} />
        </div>
    );
};

/** Chức năng Cầu nối in: nhận lệnh in phiếu từ app Nhắc việc, in ra máy in nhiệt của máy này. Thay app Cầu nối in riêng. */
export default function CauNoiInView({ active }: { active: boolean }): React.JSX.Element {
    const state = useCauNoi(active);
    return (
        <div className="h-full overflow-y-auto bg-slate-100 p-5 scrollbar-thin">
            {active && <TopBarActions>{null}</TopBarActions>}
            {!state || state.phase === 'off' || state.phase === 'starting' ? (
                <p role="status" className="p-10 text-center text-[14px] text-slate-500">Đang mở cầu nối in…</p>
            ) : state.phase === 'paired' && state.pairing ? (
                <PairedPanel state={state} active={active} />
            ) : (
                <PairPanel state={state} />
            )}
        </div>
    );
}
