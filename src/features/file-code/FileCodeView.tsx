import React, { useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/shared/ui/Button';
import { EmptyState } from '../../components/shared/ui/EmptyState';
import { Input } from '../../components/shared/ui/Input';
import { TopBarActions } from '../../components/shared/ui/TopBarActions';
import { AppIcon } from '../../components/shared/ui/icon/AppIcon';
import { saoChep } from '../../components/shared/ui/saoChep';
import { toast } from '../../components/shared/ui/toast';
import { useActiveTab } from '../../contexts/LayoutContext';
import { useNhacViec } from '../nhac-viec/NhacViecProvider';
import { dateTimeText } from '../nhac-viec/nhacViecModel';
import { codesText, excelFileName, excelRows, failText, parseFileDetail, searchFiles, type CodeFile, type CodeFileDetail } from './fileCodeModel';
import { useCodeFiles } from './useCodeFiles';

const SOURCE_TEXT: Record<CodeFile['source'], string> = { scan: 'Quét', gen: 'Tạo mã' };

const ownerText = (file: CodeFile) => [file.ownerName, file.ownerNote].filter(Boolean).join(' · ');

const exportExcel = async (file: CodeFileDetail) => {
    const XLSX = await import('xlsx');
    const ws = XLSX.utils.aoa_to_sheet(excelRows(file.items));
    ws['!cols'] = [{ wch: 42 }, { wch: 16 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Danh sách');
    XLSX.writeFile(wb, excelFileName(file));
};

const FileRow: React.FC<{ file: CodeFile; selected: boolean; onSelect: () => void }> = ({ file, selected, onSelect }) => (
    <button type="button" data-testid="dong-file" aria-pressed={selected} onClick={onSelect}
        className={`flex w-full items-start gap-3 border-b border-slate-100 px-3 py-2.5 text-left last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sky-500 ${selected ? 'bg-sky-50' : 'hover:bg-slate-50'}`}>
        <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${selected ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
            <AppIcon name={file.source === 'gen' ? 'qrCode' : 'scan'} size="md" />
        </span>
        <span className="min-w-0 flex-1">
            <span className={`block truncate text-[14px] font-bold ${selected ? 'text-sky-800' : 'text-slate-900'}`}>{file.name}</span>
            <span className="mt-0.5 flex items-center gap-1 text-[13px] text-slate-700">
                <AppIcon name="user" size="xs" className="shrink-0 text-slate-500" />
                <span className="truncate">{ownerText(file)}</span>
            </span>
            <span className="mt-0.5 block text-[12px] text-slate-500 tabular-nums">
                {SOURCE_TEXT[file.source]} · {file.codes} mã · SL {file.qty} · {dateTimeText(file.updatedAt)}
            </span>
        </span>
    </button>
);

const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <div className="min-w-0">
        <dt className="text-[12px] text-slate-500">{label}</dt>
        <dd className="truncate text-[14px] font-bold text-slate-900 tabular-nums">{children}</dd>
    </div>
);

/** Các mã trong file đang chọn. File đổi trên điện thoại thì tự đọc lại. */
const FileDetail: React.FC<{ file: CodeFile; token: string; onGone: () => void }> = ({ file, token, onGone }) => {
    const [detail, setDetail] = useState<CodeFileDetail | null>(null);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);
    useEffect(() => {
        let alive = true;
        setError('');
        void window.stickerDesktop.reminders.nhacViecFile(token, file.id).then(res => {
            if (!alive) return;
            if (!res.ok && res.status === 404) {
                toast.error(`File “${file.name}” đã bị xoá trên điện thoại`);
                onGone();
                return;
            }
            const parsed = res.ok ? parseFileDetail(res.data) : null;
            if (parsed) setDetail(parsed);
            else setError(res.ok ? 'Máy chủ trả về dữ liệu lạ, thử lại sau.' : failText(res.status, res.message));
        });
        return () => { alive = false; };
        // Tên file, onGone không cần đọc lại; đổi file hoặc file có lần lưu mới thì đọc lại
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [token, file.id, file.updatedAt, attempt]);

    const shown = detail ?? file;
    return (
        <section aria-label="Nội dung file" className="flex h-full min-h-0 flex-col rounded-card border border-slate-200 bg-white">
            <div className="space-y-3 border-b border-slate-200 p-4">
                <div className="flex flex-wrap items-start gap-2">
                    <h2 className="mr-auto min-w-0 flex-1 text-[18px] font-black leading-snug text-slate-900 [overflow-wrap:anywhere]">{shown.name}</h2>
                    <Button variant="secondary" icon="copy" disabled={!detail?.items.length}
                        onClick={() => detail && void saoChep(codesText(detail.items), { thanhCong: `Đã chép ${detail.items.length} mã` })}>Chép mã</Button>
                    <Button icon="download" disabled={!detail?.items.length}
                        onClick={() => detail && void exportExcel(detail).catch(() => toast.error('Không xuất được Excel, thử lại sau'))}>Xuất Excel</Button>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-control bg-slate-50 px-3 py-2.5 xl:grid-cols-4">
                    <Fact label="Người lưu"><span data-testid="nguoi-luu" title={ownerText(shown)}>{ownerText(shown)}</span></Fact>
                    <Fact label="Lưu lúc">{dateTimeText(shown.createdAt)}</Fact>
                    <Fact label="Sửa gần nhất">{dateTimeText(shown.updatedAt)}</Fact>
                    <Fact label="Nội dung">{SOURCE_TEXT[shown.source]} · {shown.codes} mã · SL {shown.qty}</Fact>
                </dl>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
                {error && !detail ? (
                    <EmptyState icon="warning" title="Chưa mở được file" description={error}
                        action={<Button variant="secondary" icon="refresh" onClick={() => setAttempt(n => n + 1)}>Thử lại</Button>} />
                ) : !detail ? (
                    <p role="status" className="p-6 text-center text-[13px] text-slate-500">Đang mở file…</p>
                ) : detail.items.length === 0 ? (
                    <EmptyState icon="qrCode" title="File chưa có mã nào" />
                ) : (
                    <table className="w-full text-[14px]">
                        <thead className="sticky top-0 bg-white text-left text-[12px] text-slate-500 shadow-[0_1px_0_#e2e8f0]">
                            <tr>
                                <th className="w-14 px-4 py-2 font-semibold">STT</th>
                                <th className="px-2 py-2 font-semibold">Mã</th>
                                <th className="w-24 px-2 py-2 text-right font-semibold">Số lượng</th>
                                <th className="w-36 px-4 py-2 text-right font-semibold">{detail.source === 'gen' ? 'Tạo lúc' : 'Quét lúc'}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {detail.items.map((item, i) => (
                                <tr key={i} className="border-b border-slate-100 last:border-b-0">
                                    <td className="px-4 py-2 text-slate-500 tabular-nums">{i + 1}</td>
                                    <td className="px-2 py-2 font-bold text-slate-900 [overflow-wrap:anywhere]">{item.code}</td>
                                    <td className="px-2 py-2 text-right font-bold tabular-nums">{item.qty}</td>
                                    <td className="px-4 py-2 text-right text-[13px] text-slate-500 tabular-nums">{item.at ? dateTimeText(item.at) : ''}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </section>
    );
};

/** File Code: file mã nhân viên của kho đã quét hoặc tạo trong app Nhắc việc (Tạo - Quét QR), kèm người lưu. Chỉ xem. */
export default function FileCodeView({ active }: { active: boolean }): React.JSX.Element {
    const { loaded, nhacViec } = useNhacViec();
    const { setActiveTab } = useActiveTab();
    const token = nhacViec?.token;
    const { files, limit, loading, error, lastAt, refresh, drop } = useCodeFiles(token, active);
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const shown = useMemo(() => searchFiles(files ?? [], query), [files, query]);
    const selected = files?.find(file => file.id === selectedId);

    if (!loaded) return <div className="h-full bg-slate-100" />;
    if (!token) {
        return (
            <div className="flex h-full items-center justify-center bg-slate-100 p-5">
                {active && <TopBarActions>{null}</TopBarActions>}
                <EmptyState icon="link" title="Máy chưa ghép nối với app Nhắc việc"
                    description="Ghép nối một lần để xem các file mã nhân viên đã quét, đã tạo trên điện thoại: vào Nhắc việc › Cài đặt, nhập mã ghép nối do quản lý tạo."
                    action={<Button icon="notification" onClick={() => setActiveTab('tools-nhac-viec')}>Mở Nhắc việc</Button>} />
            </div>
        );
    }

    return (
        <div className="relative h-full bg-slate-100">
            {active && <TopBarActions>{null}</TopBarActions>}
            <div className="grid h-full min-h-0 grid-cols-[380px_minmax(0,1fr)] gap-4 p-4 lg:p-5">
                <section aria-label="Danh sách file" className="flex min-h-0 flex-col gap-3">
                    <div className="flex items-center gap-2">
                        <Input value={query} onChange={e => setQuery(e.target.value)} leftIcon="search" placeholder="Tìm tên file, người lưu" aria-label="Tìm file"
                            rightIcon={query ? 'close' : undefined} rightIconLabel="Xoá từ khoá" onRightIconClick={() => setQuery('')} />
                        <Button variant="secondary" icon="refresh" isLoading={loading} onClick={() => void refresh()}>Làm mới</Button>
                    </div>
                    {error && <p role="alert" className="rounded-control bg-amber-50 px-3 py-2 text-[13px] font-semibold text-amber-800">{error}</p>}
                    <div className="min-h-0 flex-1 overflow-y-auto rounded-card border border-slate-200 bg-white scrollbar-thin">
                        {files === null ? (
                            !error && <p role="status" className="p-6 text-center text-[13px] text-slate-500">Đang đọc danh sách file…</p>
                        ) : files.length === 0 ? (
                            <EmptyState icon="fileScan" title="Chưa có file nào"
                                description="Trên điện thoại, mở app Nhắc việc › Tạo - Quét QR. Quét hoặc tạo mã xong là file hiện ở đây." />
                        ) : shown.length === 0 ? (
                            <EmptyState icon="searchEmpty" title="Không có file khớp" description="Thử tên file hoặc tên người lưu khác." />
                        ) : (
                            shown.map(file => <FileRow key={file.id} file={file} selected={file.id === selectedId} onSelect={() => setSelectedId(file.id)} />)
                        )}
                    </div>
                    {files !== null && (
                        <p className="text-[12px] text-slate-500">
                            {files.length >= limit ? `${limit} file mới nhất` : `${files.length} file`} của kho {nhacViec.storeCode}
                            {lastAt ? ` · đồng bộ lúc ${dateTimeText(lastAt)}` : ''}
                        </p>
                    )}
                </section>
                {selected ? (
                    <FileDetail key={selected.id} file={selected} token={token} onGone={() => { drop(selected.id); setSelectedId(null); }} />
                ) : (
                    <section aria-label="Nội dung file" className="flex items-center justify-center rounded-card border border-dashed border-slate-300">
                        <EmptyState icon="fileScan" title="Chọn một file để xem" description="Bấm vào file bên trái để xem các mã, người lưu, chép mã hoặc xuất Excel." />
                    </section>
                )}
            </div>
        </div>
    );
}
