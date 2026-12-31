import React, { useState } from 'react';
import type { CauNoiCommand, CauNoiState, CauNoiView } from '../../../electron/contract';
import { Banner } from '../../components/shared/ui/Banner';
import { Button } from '../../components/shared/ui/Button';
import { ConfirmDialog } from '../../components/shared/ui/ConfirmDialog';
import { EmptyState } from '../../components/shared/ui/EmptyState';
import { Input } from '../../components/shared/ui/Input';
import { Select } from '../../components/shared/ui/Select';
import { Switch } from '../../components/shared/ui/Switch';
import { Hint, ListCard, STATION_GRID, Section, SettingsColumn } from '../tram-in/parts';
import { SAME_PRINTER } from '../tram-in/stationModel';
import { formatPairCode, isPairCodeComplete, printerOptions, shiftText } from './cauNoiModel';
import { useCauNoiEngine } from './cauNoiStore';

const SHIFT_STEP_MM = 0.5;

const send = (command: CauNoiCommand) => void window.stickerDesktop.cauNoi.send(command);

const timeText = (at: number) => new Date(at).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });

const Card: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
    <section aria-label={title} className="space-y-3 rounded-card border border-slate-200 bg-white p-4">
        <h2 className="text-[15px] font-bold text-slate-900">{title}</h2>
        {children}
    </section>
);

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
            <div className="flex flex-col items-center gap-1.5 pt-3 text-center">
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

const PairedPanel: React.FC<{ state: CauNoiState; photoPrinter: string }> = ({ state, photoPrinter }) => {
    const [confirming, setConfirming] = useState(false);
    const pairing = state.pairing!;
    return (
        <div className={STATION_GRID}>
            <div className="flex min-h-0 flex-col gap-3">
                <Messages state={state} />
                <ListCard title="Đã in gần đây" className="flex-1">
                    {state.log.length === 0 ? (
                        <EmptyState compact icon="receipt" title="Chưa in phiếu nào" description="Nhân viên bấm In trên điện thoại là phiếu ra máy in ngay. Nội dung phiếu không lưu ở máy này." />
                    ) : (
                        <ul>
                            {state.log.map((entry, i) => (
                                <li key={`${entry.at}-${i}`} data-testid="dong-da-in" className="flex items-start gap-3 border-b border-slate-100 px-4 py-2.5 text-[13px] last:border-b-0">
                                    <span className="shrink-0 tabular-nums text-slate-500">{timeText(entry.at)}</span>
                                    <span className="min-w-0 flex-1 text-slate-800">{entry.by}</span>
                                    <span className={`max-w-[45%] text-right font-semibold ${entry.ok ? 'text-emerald-700' : 'text-rose-700'}`}>{entry.ok ? 'Đã in' : entry.error || 'Lỗi'}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </ListCard>
            </div>

            <SettingsColumn label="Cài đặt in phiếu">
                <Section title="Máy in">
                    <Select value={state.osPrinter} options={printerOptions(state)} aria-label="Máy in phiếu" onChange={e => send({ type: 'set-printer', name: e.target.value })} />
                    {state.osPrinter && state.osPrinter === photoPrinter
                        ? <Hint bad>{SAME_PRINTER.phieu}</Hint>
                        : <Hint>Chọn máy in nhiệt khổ 80 mm, ví dụ EPSON TM-T82 Receipt. Lúc in, điện thoại cũng chọn được máy in khác của máy này.</Hint>}
                    <div className="flex gap-2">
                        <Button size="sm" variant="secondary" icon="print" isLoading={state.testing} onClick={() => send({ type: 'test-print' })}>In thử</Button>
                        <Button size="sm" variant="secondary" icon="refresh" onClick={() => send({ type: 'refresh' })}>Làm mới</Button>
                    </div>
                </Section>
                <Section title="Căn chỉnh bản in">
                    <div className="flex items-center gap-2">
                        <span className="mr-auto text-[13px] text-slate-700">Dịch nội dung ngang</span>
                        <Button variant="secondary" size="icon" aria-label="Dịch sang trái" icon="chevronLeft" onClick={() => send({ type: 'set-calib', shiftMm: state.shiftMm - SHIFT_STEP_MM })} />
                        <b data-testid="dich-ngang" className="w-16 text-center text-[13px] tabular-nums text-slate-900">{shiftText(state.shiftMm)}</b>
                        <Button variant="secondary" size="icon" aria-label="Dịch sang phải" icon="chevronRight" onClick={() => send({ type: 'set-calib', shiftMm: state.shiftMm + SHIFT_STEP_MM })} />
                    </div>
                    <Hint>Lề phải sát mép giấy thì dịch sang trái, lề trái sát thì dịch sang phải, rồi bấm In thử.</Hint>
                    <div className="flex items-center justify-between gap-3 pt-1">
                        <span id="cni-trang-dai" className="text-[13px] text-slate-700">Trang dài 297 mm</span>
                        <Switch checked={state.longPage} onChange={value => send({ type: 'set-calib', longPage: value })} aria-labelledby="cni-trang-dai" />
                    </div>
                    <Hint>Nên bật với máy in Epson: phiếu nằm sát mép trên. Máy in ra cả đoạn giấy trắng dài thì tắt.</Hint>
                </Section>
                <Section title="Kết nối">
                    <p className="text-[13px] font-semibold text-slate-900">{pairing.printerName}</p>
                    <Hint>{pairing.storeName ? `${pairing.storeName} · ` : ''}Kho {pairing.storeCode}</Hint>
                    <Hint>Mã khoá <b data-testid="ma-khoa" className="font-mono text-slate-900">{pairing.fingerprint}</b>, phải trùng với mã hiện trên điện thoại khi ghép nối.</Hint>
                    <Button size="sm" variant="destructive" icon="logout" onClick={() => setConfirming(true)}>Ngắt kết nối máy này</Button>
                </Section>
            </SettingsColumn>
            <ConfirmDialog isOpen={confirming} onClose={() => setConfirming(false)} variant="warning" zIndex="z-[200]"
                title="Ngắt kết nối máy này?" message="Máy này thôi nhận lệnh in phiếu. Muốn dùng lại phải lấy mã ghép nối mới trên điện thoại." confirmText="Ngắt kết nối"
                onConfirm={() => { setConfirming(false); send({ type: 'unpair' }); }} />
        </div>
    );
};

/** Trạm in, phần Phiếu: nhận lệnh in phiếu từ app Nhắc việc, in ra máy in nhiệt của máy này. Thay app Cầu nối in riêng. */
export const SlipPanel: React.FC<{ active: boolean; state: CauNoiView; photoPrinter: string }> = ({ active, state, photoPrinter }) => {
    useCauNoiEngine(active, state.phase);
    if (state.phase === 'off' || state.phase === 'starting') return <p role="status" className="p-10 text-center text-[14px] text-slate-500">Đang mở phần in phiếu…</p>;
    return state.phase === 'paired' && state.pairing
        ? <PairedPanel state={state} photoPrinter={photoPrinter} />
        : <div className="h-full overflow-y-auto scrollbar-thin"><PairPanel state={state} /></div>;
};
