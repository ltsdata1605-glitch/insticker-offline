import React, { useEffect } from 'react';
import { ErrorBoundary } from '../../components/shared/ui/ErrorBoundary';
import { TopBarActions } from '../../components/shared/ui/TopBarActions';
import { AppIcon } from '../../components/shared/ui/icon/AppIcon';
import type { IconName } from '../../components/shared/ui/icon';
import { SlipPanel } from '../cau-noi-in/SlipPanel';
import { useCauNoi } from '../cau-noi-in/cauNoiStore';
import { BackgroundButton } from './BackgroundButton';
import { PhotoPanel } from './PhotoPanel';
import { photoStatus, slipStatus, startKind } from './stationModel';
import type { StationKind, StationStatus } from './stationModel';
import { lastStation, pickStation, usePickedStation } from './stationPick';
import { useTramIn } from './tramInStore';

interface Part {
    kind: StationKind;
    icon: IconName;
    name: string;
    source: string;
    title: string;
    about: string;
    needs: string;
}

const PARTS: readonly Part[] = [
    {
        kind: 'anh', icon: 'image', name: 'Ảnh', source: 'PhotoGif 910', title: 'In ảnh PhotoGif',
        about: 'Khách chọn ảnh trong app PhotoGif 910 rồi bấm in, ảnh ra máy in ảnh.', needs: 'Cần mã nhân viên và máy in ảnh.',
    },
    {
        kind: 'phieu', icon: 'receipt', name: 'Phiếu', source: 'Nhắc việc', title: 'In phiếu Nhắc việc',
        about: 'Nhân viên bấm In trong app Nhắc việc, phiếu ra máy in nhiệt 80 mm.', needs: 'Cần mã ghép nối của quản lý và máy in nhiệt.',
    },
];

const TONE: Record<StationStatus['tone'], { dot: string; text: string }> = {
    ok: { dot: 'bg-emerald-500', text: 'text-slate-600' },
    busy: { dot: 'bg-sky-500 animate-pulse', text: 'text-slate-600' },
    warning: { dot: 'bg-amber-500', text: 'font-semibold text-amber-700' },
    danger: { dot: 'bg-rose-500', text: 'font-semibold text-rose-700' },
    off: { dot: 'bg-slate-300', text: 'text-slate-500' },
};

/** Tab của một phần, kèm phần đó đang nhận hay đang lỗi vì sao */
const PartTab: React.FC<{ part: Part; status: StationStatus; current: boolean; waiting: number }> = ({ part, status, current, waiting }) => (
    <button type="button" aria-pressed={current} onClick={() => pickStation(part.kind)}
        className={`flex min-w-0 items-center gap-3 rounded-card border px-3.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${current ? 'border-sky-500 bg-white ring-1 ring-sky-500' : 'border-slate-200 bg-white/60 hover:border-sky-300 hover:bg-white'}`}>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${current ? 'bg-sky-600 text-white' : 'bg-slate-200/70 text-slate-600'}`}><AppIcon name={part.icon} size="md" /></span>
        <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-1.5">
                <span className="text-[14px] font-black text-slate-900">{part.name}</span>
                <span className="truncate text-[12px] text-slate-500">{part.source}</span>
            </span>
            <span className="flex items-start gap-1.5">
                <span aria-hidden="true" className={`mt-1 h-2 w-2 shrink-0 rounded-full ${TONE[status.tone].dot}`} />
                <span data-testid={`trang-thai-${part.kind}`} title={status.text} className={`line-clamp-2 text-[12px] leading-[16px] ${TONE[status.tone].text}`}>{status.text}</span>
            </span>
        </span>
        {waiting > 0 && <span data-testid={`dang-cho-${part.kind}`} title={`${waiting} bản đang chờ in`} className="h-5 min-w-5 shrink-0 rounded-full bg-rose-600 px-1 text-center text-[11px] font-black leading-5 text-white">{waiting > 99 ? '99+' : waiting}</span>}
    </button>
);

/** Máy chưa dùng phần nào: chọn in ảnh hay in phiếu */
const Chooser: React.FC = () => (
    <div className="flex h-full items-center justify-center overflow-y-auto p-5">
        <div className="w-full max-w-3xl space-y-5">
            <div className="text-center">
                <h2 className="text-[20px] font-black text-slate-900">Máy này in gì?</h2>
                <p className="mt-1 text-[14px] text-slate-600">Cài một lần, sau đó bấm in trên điện thoại là ra giấy ở máy này.</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
                {PARTS.map(part => (
                    <button key={part.kind} type="button" onClick={() => pickStation(part.kind)}
                        className="flex flex-col items-start gap-3 rounded-card border border-slate-200 bg-white p-5 text-left transition-colors hover:border-sky-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
                        <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-sky-50 text-sky-700"><AppIcon name={part.icon} px={26} /></span>
                        <span className="text-[16px] font-black text-slate-900">{part.title}</span>
                        <span className="text-[13px] leading-[19px] text-slate-600">{part.about}</span>
                        <span className="text-[12px] text-slate-500">{part.needs}</span>
                    </button>
                ))}
            </div>
            <p className="text-center text-[12px] text-slate-500">Một máy dùng được cả hai, cài thêm phần kia lúc nào cũng được.</p>
        </div>
    </div>
);

/** Trạm in: nhận bản in gửi từ điện thoại. Hai phần Ảnh và Phiếu chạy riêng, phần này lỗi thì phần kia vẫn in. */
export default function TramInView({ active }: { active: boolean }): React.JSX.Element {
    const photo = useTramIn();
    const slip = useCauNoi();
    const picked = usePickedStation();
    const auto = photo && slip ? startKind(photo, slip, lastStation()) : null;
    // Vào phần nào rồi thì ở nguyên đó, kể cả khi phần đó vừa bị ngắt kết nối
    useEffect(() => {
        if (active && !picked && auto) pickStation(auto);
    }, [active, picked, auto]);
    const current = picked ?? auto;
    return (
        <div className="relative h-full bg-slate-100">
            {active && <TopBarActions>{null}</TopBarActions>}
            {!photo || !slip ? null : !current ? <Chooser /> : (
                <div className="flex h-full min-h-0 flex-col gap-3 p-4 lg:px-5">
                    <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,1fr)_224px] gap-3">
                        <div role="group" aria-label="Loại bản in" className="col-span-2 grid grid-cols-2 gap-3">
                            {PARTS.map(part => (
                                <PartTab key={part.kind} part={part} current={part.kind === current}
                                    status={part.kind === 'anh' ? photoStatus(photo) : slipStatus(slip, current === 'phieu')}
                                    waiting={part.kind === 'anh' ? photo.queue.length : 0} />
                            ))}
                        </div>
                        <BackgroundButton active={active} />
                    </div>
                    <div className="min-h-0 flex-1">
                        {current === 'anh' ? (
                            <ErrorBoundary key="anh" name="TramInAnh"><PhotoPanel active={active} state={photo} slipPrinter={slip.paired ? slip.osPrinter : ''} /></ErrorBoundary>
                        ) : (
                            <ErrorBoundary key="phieu" name="TramInPhieu"><SlipPanel active={active} state={slip} photoPrinter={photo.hasCode ? photo.printer : ''} /></ErrorBoundary>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
