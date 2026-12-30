import React, { useEffect, useState } from 'react';
import type { TramInDone, TramInJob, TramInState } from '../../../electron/contract';
import { Badge } from '../../components/shared/ui/Badge';
import type { BadgeVariant } from '../../components/shared/ui/Badge';
import { Button } from '../../components/shared/ui/Button';
import { ConfirmDialog } from '../../components/shared/ui/ConfirmDialog';
import { EmptyState } from '../../components/shared/ui/EmptyState';
import { Input } from '../../components/shared/ui/Input';
import { ProgressBar } from '../../components/shared/ui/ProgressBar';
import { TopBarActions } from '../../components/shared/ui/TopBarActions';
import { AppIcon } from '../../components/shared/ui/icon/AppIcon';
import { toast } from '../../components/shared/ui/toast';
import { PreviewDialog } from './PreviewDialog';
import { PrintPage } from './PrintPages';
import { SettingsPanel } from './SettingsPanel';
import { useTramIn } from './tramInStore';
import { customerName, doneMeta, isPrintable, jobMeta, statusLine, trayLabel } from './tramInText';
import type { StatusLine } from './tramInText';

const api = () => window.stickerDesktop.tramIn;

const STATUS: Record<TramInJob['status'], { text: string; variant: BadgeVariant }> = {
    waiting: { text: 'Đang chờ', variant: 'default' },
    'wrong-paper': { text: 'Chờ đổi giấy', variant: 'warning' },
    downloading: { text: 'Đang tải', variant: 'info' },
    printing: { text: 'Đang in', variant: 'info' },
    error: { text: 'Chưa in được', variant: 'danger' },
    'other-machine': { text: 'Máy khác đang in', variant: 'default' },
};

const DOT: Record<StatusLine['tone'], string> = { ok: 'bg-emerald-500', busy: 'bg-sky-500 animate-pulse', warning: 'bg-amber-500', danger: 'bg-rose-500' };

/** Nhập mã nhân viên một lần để bắt đầu nhận bản in */
const CodeForm: React.FC<{ rejected: boolean }> = ({ rejected }) => {
    const [code, setCode] = useState('');
    const [error, setError] = useState(rejected ? 'Mã nhân viên đã lưu không còn đúng. Nhập lại mã.' : '');
    const [busy, setBusy] = useState(false);
    const submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setBusy(true);
        const result = await api().setCode(code);
        setBusy(false);
        if (!result.ok) setError(result.message);
    };
    return (
        <div className="flex h-full items-center justify-center bg-slate-100 p-5">
            <form onSubmit={submit} className="w-full max-w-md space-y-4 rounded-card border border-slate-200 bg-white p-6">
                <div className="flex items-start gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[12px] bg-sky-50 text-sky-700"><AppIcon name="image" size="lg" /></span>
                    <div>
                        <h2 className="text-[17px] font-black text-slate-900">Nhận bản in từ điện thoại</h2>
                        <p className="mt-1 text-[13px] leading-[18px] text-slate-600">Khách chọn ảnh trong app PhotoGif 910 rồi bấm in, bản in tự về máy này và ra máy in của siêu thị. Nhập mã nhân viên một lần, giống mã dùng trên điện thoại.</p>
                    </div>
                </div>
                <label className="block space-y-1.5 text-[13px] font-semibold text-slate-700">
                    Mã nhân viên
                    <Input type="password" autoComplete="off" value={code} error={error || undefined} onChange={e => { setCode(e.target.value); setError(''); }} />
                </label>
                <Button type="submit" className="w-full" isLoading={busy} disabled={!code.trim()}>Bắt đầu nhận bản in</Button>
                <p className="text-[12px] leading-[17px] text-slate-500">Đang dùng app Trạm in cũ trên máy này thì gỡ app đó đi. Chức năng này thay cho app cũ và tự cập nhật cùng Tools.</p>
            </form>
        </div>
    );
};

const JobRow: React.FC<{
    job: TramInJob; tray: string; first: boolean;
    onPrint: () => void; onPreview: () => void; onRemove: () => void;
}> = ({ job, tray, first, onPrint, onPreview, onRemove }) => {
    const running = job.status === 'downloading' || job.status === 'printing';
    const note = job.status === 'error' ? job.message
        : job.status === 'wrong-paper' ? `Cần giấy ${job.paperLabel}, trong khay đang là ${tray}.` : '';
    return (
        <li data-testid="ban-cho" className="flex items-center gap-3 border-b border-slate-100 px-4 py-2.5 last:border-b-0">
            <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                    <span className="truncate text-[14px] font-bold text-slate-900">{customerName(job.name)}</span>
                    <Badge variant={STATUS[job.status].variant}>{STATUS[job.status].text}</Badge>
                </p>
                <p className="mt-0.5 truncate text-[12px] text-slate-500 tabular-nums">{jobMeta(job)}</p>
                {note && <p className={`mt-0.5 text-[12px] font-semibold ${job.status === 'error' ? 'text-rose-700' : 'text-amber-700'}`}>{note}</p>}
                {job.status === 'downloading' && <ProgressBar className="mt-1.5" size="xs" value={job.percent ?? 0} aria-label="Tiến độ tải bản in" />}
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
                <Button size="sm" variant="secondary" icon="show" onClick={onPreview}>Xem</Button>
                {!running && (
                    <>
                        <Button size="sm" variant="tinted" icon="print" disabled={job.status === 'other-machine'} onClick={onPrint}>In</Button>
                        <Button size="icon" variant="ghost" title="Đưa lên đầu" aria-label="Đưa lên đầu" disabled={first} onClick={() => void api().moveToTop(job.id)}><AppIcon name="arrowUp" size="md" /></Button>
                        <Button size="icon" variant="ghost" title="Xoá, không in" aria-label="Xoá, không in" className="text-rose-600" onClick={onRemove}><AppIcon name="delete" size="md" /></Button>
                    </>
                )}
            </div>
        </li>
    );
};

const DoneRow: React.FC<{ job: TramInDone; onPreview: () => void }> = ({ job, onPreview }) => {
    const [busy, setBusy] = useState(false);
    const reprint = async () => {
        setBusy(true);
        const result = await api().reprint(job.id);
        setBusy(false);
        if (result.ok) toast.success(`Đã gửi in lại: ${customerName(job.name)}`);
        else toast.error(result.message);
    };
    return (
        <li data-testid="ban-xong" className="flex items-center gap-3 border-b border-slate-100 px-4 py-2 last:border-b-0">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100">
                <PrintPage paper={job.paper} border={job.border} images={job.firstPage} className={job.paper[0] > job.paper[1] ? 'w-12' : 'h-12'} />
            </span>
            <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-bold text-slate-900">{customerName(job.name)}</p>
                <p className="mt-0.5 truncate text-[12px] text-slate-500 tabular-nums" title={doneMeta(job)}>{doneMeta(job)}</p>
                {job.interrupted && <p className="mt-0.5 text-[12px] font-semibold text-amber-700">Chưa chắc đã ra giấy. Xem máy in, chưa có thì bấm In lại.</p>}
            </div>
            <Button size="sm" variant="secondary" icon="show" onClick={onPreview}>Xem</Button>
            <Button size="sm" variant="secondary" icon="repeat" isLoading={busy} onClick={() => void reprint()}>In lại</Button>
        </li>
    );
};

const ListCard: React.FC<{ title: string; count: number; actions?: React.ReactNode; className?: string; children: React.ReactNode }> = ({ title, count, actions, className = '', children }) => (
    <section aria-label={title} className={`flex min-h-0 flex-col rounded-card border border-slate-200 bg-white ${className}`}>
        <header className="flex min-h-12 items-center gap-2 border-b border-slate-200 px-4 py-2">
            <h2 className="mr-auto text-[14px] font-black text-slate-900">{title} <span className="ml-1 font-bold text-slate-500 tabular-nums">{count}</span></h2>
            {actions}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{children}</div>
    </section>
);

type Asking = { kind: 'paper'; job: TramInJob } | { kind: 'remove'; job: TramInJob } | { kind: 'remove-all' } | { kind: 'clear-done' };

const Station: React.FC<{ state: TramInState }> = ({ state }) => {
    const [asking, setAsking] = useState<Asking | null>(null);
    const [previewId, setPreviewId] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const { queue, done, tray } = state;
    const status = statusLine(state);
    const trayText = trayLabel(state);
    const printable = queue.filter(job => isPrintable(job, tray));
    const removable = queue.filter(job => !['downloading', 'printing', 'other-machine'].includes(job.status));

    const refresh = async () => {
        setRefreshing(true);
        const result = await api().refresh();
        setRefreshing(false);
        if (!result.ok) toast.error(result.message);
    };
    const print = (job: TramInJob) => {
        if (job.paper === tray) void api().print([job.id]);
        else setAsking({ kind: 'paper', job });
    };
    const remove = async (ids: string[]) => {
        const { failed } = await api().remove(ids);
        if (failed) toast.error('Đã bỏ khỏi danh sách. Mạng yếu nên máy chủ chưa xoá, app sẽ xoá tiếp khi có mạng.');
    };

    const previewJob = queue.find(job => job.id === previewId);
    const previewDone = done.find(job => job.id === previewId);
    const previewed = previewJob ?? previewDone;

    return (
        <div className="grid h-full min-h-0 grid-cols-[minmax(0,1fr)_340px] gap-4 bg-slate-100 p-4 lg:p-5">
            <div className="flex min-h-0 flex-col gap-3">
                <div className="flex items-center gap-3 rounded-card border border-slate-200 bg-white px-4 py-2.5">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[status.tone]}`} aria-hidden="true" />
                    <p role="status" data-testid="trang-thai-tram" className={`min-w-0 flex-1 text-[14px] font-semibold ${status.tone === 'danger' ? 'text-rose-700' : 'text-slate-900'}`}>{status.text}</p>
                    <Button size="sm" variant="secondary" icon="refresh" isLoading={refreshing} onClick={() => void refresh()}>Làm mới</Button>
                </div>

                <ListCard title="Đang chờ in" count={queue.length} className="flex-[3]" actions={queue.length > 0 && (
                    <>
                        <Button size="sm" variant="tinted" icon="print" disabled={printable.length === 0} title={`In các bản khổ ${trayText} đang chờ`} onClick={() => void api().print(printable.map(job => job.id))}>In tất cả</Button>
                        <Button size="sm" variant="destructive" icon="delete" disabled={removable.length === 0} onClick={() => setAsking({ kind: 'remove-all' })}>Xoá tất cả</Button>
                    </>
                )}>
                    {queue.length === 0 ? (
                        <EmptyState compact icon="print" title="Chưa có bản in nào đang chờ" description="Khách bấm in trên điện thoại là bản in hiện ở đây." />
                    ) : (
                        <ul>{queue.map((job, i) => (
                            <JobRow key={job.id} job={job} tray={trayText} first={i === 0} onPrint={() => print(job)} onPreview={() => setPreviewId(job.id)} onRemove={() => setAsking({ kind: 'remove', job })} />
                        ))}</ul>
                    )}
                </ListCard>

                <ListCard title="Đã gửi máy in" count={done.length} className="flex-[2]" actions={done.length > 0 && (
                    <Button size="sm" variant="ghost" icon="delete" onClick={() => setAsking({ kind: 'clear-done' })}>Xoá danh sách</Button>
                )}>
                    {done.length === 0 ? (
                        <EmptyState compact icon="history" title="Chưa in bản nào" description="Bản đã in giữ trên máy 12 giờ để in lại." />
                    ) : (
                        <ul>{done.map(job => <DoneRow key={job.id} job={job} onPreview={() => setPreviewId(job.id)} />)}</ul>
                    )}
                </ListCard>
            </div>

            <SettingsPanel state={state} />

            {previewed && (
                <PreviewDialog key={previewed.id} id={previewed.id} title={customerName(previewed.name)} subTitle={previewJob ? jobMeta(previewJob) : doneMeta(previewDone!)} onClose={() => setPreviewId(null)}
                    action={previewJob && ['waiting', 'wrong-paper', 'error'].includes(previewJob.status)
                        ? <Button icon="print" onClick={() => { setPreviewId(null); print(previewJob); }}>In</Button> : undefined} />
            )}
            <ConfirmDialog isOpen={asking?.kind === 'paper'} onClose={() => setAsking(null)} variant="warning" title="Khác khổ giấy trong khay" confirmText="Đã thay giấy, in ngay" cancelText="Huỷ" zIndex="z-[210]"
                message={asking?.kind === 'paper' ? `Bản của ${customerName(asking.job.name)} cần giấy ${asking.job.paperLabel}, trong khay đang là ${trayText}. Thay đúng giấy rồi mới in, kẻo in lệch và phí giấy.` : ''}
                onConfirm={() => { if (asking?.kind === 'paper') void api().print([asking.job.id]); setAsking(null); }} />
            <ConfirmDialog isOpen={asking?.kind === 'remove'} onClose={() => setAsking(null)} title="Xoá bản in này?" confirmText="Xoá, không in" cancelText="Huỷ" zIndex="z-[210]"
                message={asking?.kind === 'remove' ? `Bản của ${customerName(asking.job.name)} (${asking.job.sheets} tờ ${asking.job.paperLabel}) sẽ không được in. Muốn in lại thì gửi lại từ điện thoại.` : ''}
                onConfirm={() => { if (asking?.kind === 'remove') void remove([asking.job.id]); setAsking(null); }} />
            <ConfirmDialog isOpen={asking?.kind === 'remove-all'} onClose={() => setAsking(null)} title={`Xoá ${removable.length} bản đang chờ?`} confirmText="Xoá tất cả" cancelText="Huỷ" zIndex="z-[210]"
                message="Các bản này sẽ không được in. Muốn in lại thì gửi lại từ điện thoại."
                onConfirm={() => { void remove(removable.map(job => job.id)); setAsking(null); }} />
            <ConfirmDialog isOpen={asking?.kind === 'clear-done'} onClose={() => setAsking(null)} title="Xoá danh sách đã in?" confirmText="Xoá danh sách" cancelText="Huỷ" zIndex="z-[210]"
                message="Ảnh của các bản này bị xoá khỏi máy, không in lại được nữa."
                onConfirm={() => { void api().clearDone(); setAsking(null); }} />
        </div>
    );
};

/** Trạm in: nhận bản in khách gửi từ điện thoại, quản lý danh sách chờ và cấu hình máy in */
export default function TramInView({ active }: { active: boolean }): React.JSX.Element {
    const state = useTramIn();
    // Mở màn này thì đọc lại máy in, danh sách chờ ngay, không chờ lượt kiểm tra mỗi phút
    const connected = Boolean(state?.hasCode) && state?.link !== 'bad-code';
    useEffect(() => {
        if (active && connected) void api().refresh();
    }, [active, connected]);
    return (
        <div className="relative h-full bg-slate-100">
            {active && <TopBarActions>{null}</TopBarActions>}
            {!state ? null : connected ? <Station state={state} /> : <CodeForm key={state.link} rejected={state.link === 'bad-code'} />}
        </div>
    );
}
