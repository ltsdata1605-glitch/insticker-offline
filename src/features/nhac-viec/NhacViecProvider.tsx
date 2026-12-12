import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { getSetting, saveSetting } from '../sticker-event/services/dbService';
import type { ReminderPopupData } from '../../../electron/contract';
import { toast } from '../../components/shared/ui/toast';
import { NHAC_VIEC_SYNC_EVERY, mergeNhacViecTasks, pendingDoneReports, type NhacVieccTask, type NhacViecLink } from './nhacViecApp';
import type { ChecklistAlert, ChecklistRun, ChecklistTemplate, MachineRole, OccEvent, Reminder } from './nhacViecModel';
import {
    DAY, DEFAULT_DEPARTMENTS, MINUTE, applyTemplateToRun, atTime, checklistAlerts, dateKey, dayOfKey, defaultSpeech, dropLeftoverRuns, markDone, markFired,
    newId, pendingAlerts, pruneReminder, reminderView, ringsHere, runOfDay, runProgress, sameName, shownHere, startRun, startOfDay, timeOfDay,
} from './nhacViecModel';

export const KEYS = {
    reminders: 'nhacViecReminders',
    templates: 'nhacViecTemplates',
    runs: 'nhacViecRuns',
    media: 'nhacViecMedia',
    state: 'nhacViecState',
} as const;

const MAX_RUNS = 1000;
/** Kiểm tra nhắc đến giờ mỗi 5 giây: nhắc trễ tối đa vài giây */
const TICK_EVERY = 5_000;

export interface MediaEntry {
    dataUrl: string;
    name: string;
    kind: 'audio' | 'image';
    createdAt: number;
}

interface NhacViecState {
    /** Lần nhắc checklist đã hiện */
    checklistFired: Record<string, number>;
    /** Hoãn nhắc checklist: khoá cửa sổ → lúc nhắc lại */
    checklistSnoozes: Record<string, number>;
    /** Người thực hiện, nhớ cho lần sau */
    performer: string;
    /** Bộ phận của máy (Kho, Thu ngân, Quản lý…): chỉ nhắc việc của bộ phận và việc chung. Trống là nhận mọi việc. */
    department?: string;
    /** Ghép nối với app Nhắc việc (máy chủ): nhận việc quản lý giao cho kho */
    nhacViec?: NhacViecLink;
}

const EMPTY_STATE: NhacViecState = { checklistFired: {}, checklistSnoozes: {}, performer: '' };

const roleOf = (state: NhacViecState): MachineRole => ({ department: state.department ?? '', performer: state.performer });
/** Tên ghi khi bấm Đã xong mà máy chưa đặt tên */
const byOf = (state: NhacViecState): string => state.performer.trim() || 'Máy chưa đặt tên';

export type OpenRequest =
    | { kind: 'today' }
    | { kind: 'reminder'; id: string }
    | { kind: 'run'; id: string }
    /** Bấm Đã xong trên cửa sổ nhắc mà việc cần kèm ghi chú, ảnh */
    | { kind: 'done'; id: string; occ: number };

/** Ghi chú, ảnh (data URL) kèm khi bấm Đã xong */
export interface OccExtra {
    note?: string;
    photos?: string[];
}

interface NhacViecApi {
    loaded: boolean;
    /** Giờ hiện tại, cập nhật mỗi 30 giây để danh sách tự đổi trạng thái */
    now: number;
    reminders: Reminder[];
    templates: ChecklistTemplate[];
    runs: ChecklistRun[];
    performer: string;
    setPerformer: (name: string) => void;
    /** Bộ phận và tên của máy này */
    role: MachineRole;
    /** Đổi bộ phận của máy (giao diện hỏi mật khẩu quản lý trước) */
    setDepartment: (department: string) => void;
    /** Các bộ phận để chọn: có sẵn và bộ phận ghi trong file */
    departments: string[];
    /** Việc, checklist hiện trên máy này (máy quản lý thấy hết; máy bộ phận chỉ thấy việc của bộ phận và việc chung) */
    visibleReminders: Reminder[];
    visibleTemplates: ChecklistTemplate[];
    saveReminder: (reminder: Reminder) => void;
    deleteReminder: (id: string) => void;
    /** Đã xong, có thể kèm ghi chú và ảnh */
    completeReminder: (id: string, occ: number, extra?: OccExtra) => void;
    saveTemplate: (template: ChecklistTemplate) => void;
    deleteTemplate: (id: string) => void;
    /** Lượt hôm nay của mẫu: đang làm dở, hoặc đã hoàn tất (mở ra xem, không làm lại từ đầu); chưa có thì bắt đầu lượt mới */
    openRunFor: (templateId: string) => ChecklistRun | null;
    /** Bắt đầu thêm một lượt mới của mẫu dù hôm nay đã làm */
    startNewRun: (templateId: string) => ChecklistRun | null;
    saveRun: (run: ChecklistRun) => void;
    deleteRun: (id: string) => void;
    addMedia: (entry: Omit<MediaEntry, 'createdAt'>) => Promise<string>;
    getMedia: (id: string) => MediaEntry | null;
    openRequest: OpenRequest | null;
    clearOpenRequest: () => void;
    /** Số việc quá hạn, hiện trên thanh bên trái */
    badge: number;
    /** Việc nhận từ app Nhắc việc: máy đã ghép nối với kho nào (trống là chưa ghép nối) */
    nhacViec: NhacViecLink | null;
    connectNhacViec: (code: string) => Promise<{ ok: boolean; message: string }>;
    disconnectNhacViec: () => void;
    syncNhacViec: () => Promise<void>;
}

const Ctx = createContext<NhacViecApi | null>(null);

export const useNhacViec = (): NhacViecApi => {
    const value = useContext(Ctx);
    if (!value) throw new Error('Thiếu NhacViecProvider');
    return value;
};

type TestWindow = Window & { __nhacViecOffset?: number; __nhacViecTick?: () => void };
/** Bài kiểm thử dời đồng hồ bằng `__nhacViecOffset` để không phải chờ đến giờ thật */
export const clockNow = (): number => Date.now() + ((window as TestWindow).__nhacViecOffset ?? 0);

/** Đọc file ảnh hoặc âm thanh trong kho của nhắc việc (dùng được cả ở cửa sổ nhắc) */
export const loadMediaDataUrl = async (id: string): Promise<string | null> => {
    const media = await getSetting<Record<string, MediaEntry>>(KEYS.media);
    return media?.[id]?.dataUrl ?? null;
};

/** Việc, checklist nhận từ Google Sheet (tính năng đã bỏ) */
const isFromSheet = (item: object): boolean => (item as { source?: { kind?: string } }).source?.kind === 'sheet';

const desktop = () => (typeof window !== 'undefined' ? window.stickerDesktop?.reminders : undefined);

export const NhacViecProvider: React.FC<{ enabled: boolean; onOpen: () => void; children: React.ReactNode }> = ({ enabled, onOpen, children }) => {
    const [loaded, setLoaded] = useState(false);
    const [now, setNow] = useState(clockNow);
    const [reminders, setReminders] = useState<Reminder[]>([]);
    const [templates, setTemplates] = useState<ChecklistTemplate[]>([]);
    const [runs, setRuns] = useState<ChecklistRun[]>([]);
    const [state, setState] = useState<NhacViecState>(EMPTY_STATE);
    const [media, setMedia] = useState<Record<string, MediaEntry>>({});
    const [openRequest, setOpenRequest] = useState<OpenRequest | null>(null);
    const refs = useRef({ reminders, templates, runs, state, media });
    refs.current = { reminders, templates, runs, state, media };
    const onOpenRef = useRef(onOpen);
    onOpenRef.current = onOpen;

    useEffect(() => {
        let cancelled = false;
        void Promise.all([
            getSetting<Reminder[]>(KEYS.reminders), getSetting<ChecklistTemplate[]>(KEYS.templates), getSetting<ChecklistRun[]>(KEYS.runs),
            getSetting<NhacViecState>(KEYS.state), getSetting<Record<string, MediaEntry>>(KEYS.media),
        ]).then(([savedReminders, savedTemplates, savedRuns, loadedState, savedMedia]) => {
            let savedState = loadedState;
            if (cancelled) return;
            let reminderList = Array.isArray(savedReminders) ? savedReminders : [];
            let templateList = Array.isArray(savedTemplates) ? savedTemplates : [];
            // Bỏ đồng bộ Google Sheet: xoá kết nối cũ cùng việc, checklist nhận từ file, giữ những gì tự tạo trong app
            const legacy = (savedState ?? {}) as NhacViecState & { sheet?: unknown; outbox?: unknown };
            if ('sheet' in legacy || 'outbox' in legacy || reminderList.some(isFromSheet) || templateList.some(isFromSheet)) {
                const { sheet: _sheet, outbox: _outbox, ...rest } = legacy;
                savedState = rest;
                reminderList = reminderList.filter(item => !isFromSheet(item));
                templateList = templateList.filter(item => !isFromSheet(item));
                void saveSetting(KEYS.state, rest);
                void saveSetting(KEYS.reminders, reminderList);
                void saveSetting(KEYS.templates, templateList);
            }
            setReminders(reminderList);
            setTemplates(templateList);
            const runList = Array.isArray(savedRuns) ? savedRuns : [];
            const cleaned = dropLeftoverRuns(runList);
            if (cleaned.length !== runList.length) void saveSetting(KEYS.runs, cleaned);
            setRuns(cleaned);
            setState({ ...EMPTY_STATE, ...(savedState ?? {}) });
            setMedia(savedMedia && typeof savedMedia === 'object' ? savedMedia : {});
            setLoaded(true);
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const commitReminders = useCallback((next: Reminder[]) => {
        refs.current.reminders = next;
        setReminders(next);
        void saveSetting(KEYS.reminders, next);
    }, []);
    const commitTemplates = useCallback((next: ChecklistTemplate[]) => {
        refs.current.templates = next;
        setTemplates(next);
        void saveSetting(KEYS.templates, next);
    }, []);
    const commitRuns = useCallback((next: ChecklistRun[]) => {
        const trimmed = next.slice(0, MAX_RUNS);
        refs.current.runs = trimmed;
        setRuns(trimmed);
        void saveSetting(KEYS.runs, trimmed);
    }, []);
    const commitState = useCallback((next: NhacViecState) => {
        refs.current.state = next;
        setState(next);
        void saveSetting(KEYS.state, next);
    }, []);
    const commitMedia = useCallback((next: Record<string, MediaEntry>) => {
        refs.current.media = next;
        setMedia(next);
        void saveSetting(KEYS.media, next);
    }, []);

    /** Bỏ ảnh và âm thanh không còn nhắc việc hay lượt checklist nào dùng */
    const collectMedia = useCallback(() => {
        const used = new Set<string>();
        for (const reminder of refs.current.reminders) {
            if (reminder.sound.kind === 'file') used.add(reminder.sound.mediaId);
            for (const info of [...Object.values(reminder.doneInfo ?? {}), ...Object.values(reminder.helps ?? {})]) info.photos?.forEach(id => used.add(id));
        }
        for (const run of refs.current.runs) for (const item of run.items) item.photos.forEach(id => used.add(id));
        const current = refs.current.media;
        if (Object.keys(current).every(id => used.has(id))) return;
        commitMedia(Object.fromEntries(Object.entries(current).filter(([id]) => used.has(id))));
    }, [commitMedia]);

    // ---------- Hẹn giờ ----------

    const showPopup = useCallback((data: Omit<ReminderPopupData, 'shownAt'>) => {
        void desktop()?.showPopup({ ...data, shownAt: clockNow() });
    }, []);

    const checklistPopup = useCallback((alert: Pick<ChecklistAlert, 'templateId' | 'date' | 'kind'>, at: number): Omit<ReminderPopupData, 'shownAt'> | null => {
        const template = refs.current.templates.find(item => item.id === alert.templateId);
        if (!template) return null;
        const run = refs.current.runs.find(item => item.templateId === template.id && item.date === alert.date);
        const progress = run ? runProgress(run) : null;
        const left = progress ? `${progress.todo}/${progress.total}` : `${template.items.length}/${template.items.length}`;
        // Hạn thật của checklist trong ngày (nhắc lúc bắt đầu cũng ghi hạn, không ghi giờ bắt đầu)
        const due = template.schedule.due ? atTime(dayOfKey(alert.date), template.schedule.due) : at;
        const content = alert.kind === 'start'
            ? `Đến giờ làm checklist (${template.items.length} việc), bắt đầu ${template.schedule.start}. Hạn ${template.schedule.due}.`
            : alert.kind === 'due' ? `Còn ${left} việc chưa xong, hạn ${template.schedule.due}.` : `Đã quá hạn ${template.schedule.due}, còn ${left} việc chưa xong.`;
        return {
            key: `cl:${template.id}@${alert.date}`,
            kind: 'checklist',
            title: `Checklist: ${template.name}`,
            content,
            deadline: due,
            priority: alert.kind === 'late' ? 'urgent' : 'important',
            sound: { kind: 'preset', preset: alert.kind === 'late' ? 'coi' : 'chuong' },
            speech: `Checklist ${template.name}. ${content}`,
            hasChecklist: true,
        };
    }, []);

    const lastNow = useRef(0);
    const tick = useCallback(() => {
        if (!enabled) return;
        const at = clockNow();
        // Đổi giờ trên màn mỗi 15 giây là đủ, kiểm tra nhắc thì dày hơn
        if (Math.abs(at - lastNow.current) >= 15_000) {
            lastNow.current = at;
            setNow(at);
        }
        const { reminders: list, templates: tpls, runs: runList, state: st } = refs.current;
        // Máy có bộ phận: chỉ nhắc việc của bộ phận, việc chung và việc giao đích danh cho người dùng máy
        const role = roleOf(st);
        const { due, missed } = pendingAlerts(list.filter(reminder => ringsHere(reminder, role)), at);
        const checklist = checklistAlerts(tpls.filter(template => ringsHere(template, role)), runList, st.checklistFired, at);
        const missedLines: { title: string; at: number }[] = [];
        let nextReminders = list;
        const touch = (id: string, change: (reminder: Reminder) => Reminder) => {
            nextReminders = nextReminders.map(reminder => (reminder.id === id ? change(reminder) : reminder));
        };
        for (const alert of due) {
            const reminder = list.find(item => item.id === alert.reminderId)!;
            showPopup({
                key: `${reminder.id}@${alert.occ}`,
                kind: 'reminder',
                title: reminder.title,
                content: reminder.content,
                deadline: alert.occ,
                priority: reminder.priority,
                sound: reminder.sound,
                speech: defaultSpeech(reminder, alert.occ, at),
                hasChecklist: Boolean(reminder.checklistTemplateId),
                assignee: reminder.assignee,
                assigner: reminder.assigner,
                department: reminder.department,
                proof: reminder.proof,
            });
            touch(reminder.id, item => markFired(item, alert.occ, at));
        }
        for (const alert of missed) {
            const reminder = list.find(item => item.id === alert.reminderId)!;
            missedLines.push({ title: reminder.title, at: alert.occ });
            touch(reminder.id, item => markFired(item, alert.occ, at));
        }
        const fired = { ...st.checklistFired };
        const snoozes = { ...st.checklistSnoozes };
        let stateChanged = false;
        for (const alert of checklist.due) {
            const data = checklistPopup(alert, atTimeOf(alert));
            if (data) showPopup(data);
            fired[alert.key] = at;
            stateChanged = true;
        }
        for (const alert of checklist.missed) {
            const template = tpls.find(item => item.id === alert.templateId);
            if (template) missedLines.push({ title: `Checklist: ${template.name}`, at: alert.at });
            fired[alert.key] = at;
            stateChanged = true;
        }
        for (const [key, until] of Object.entries(snoozes)) {
            if (until > at) continue;
            delete snoozes[key];
            stateChanged = true;
            const [templateId, date] = key.slice(3).split('@');
            const data = checklistPopup({ templateId, date, kind: 'due' }, until);
            if (data) showPopup(data);
        }
        if (missedLines.length > 0) {
            showPopup({
                key: `missed@${at}`,
                kind: 'missed',
                title: `Bạn đã bỏ lỡ ${missedLines.length} nhắc việc`,
                content: 'Các nhắc việc này đến giờ lúc app đang tắt hoặc máy đang ngủ.',
                priority: 'important',
                sound: { kind: 'preset', preset: 'chuong-cua' },
                speech: `Bạn đã bỏ lỡ ${missedLines.length} nhắc việc.`,
                missed: missedLines.sort((a, b) => a.at - b.at),
            });
        }
        if (nextReminders !== list) commitReminders(nextReminders.map(reminder => pruneReminder(reminder, at)));
        if (stateChanged) {
            // Bỏ dấu đã hiện cũ hơn 7 ngày
            const keep = at - 7 * DAY;
            const recent = (map: Record<string, number>) => Object.fromEntries(Object.entries(map).filter(([, time]) => time >= keep));
            commitState({ ...refs.current.state, checklistFired: recent(fired), checklistSnoozes: snoozes });
        }
    }, [enabled, showPopup, checklistPopup, commitReminders, commitState]);

    useEffect(() => {
        if (!loaded || !enabled) return;
        tick();
        const timer = window.setInterval(tick, TICK_EVERY);
        const offRecheck = desktop()?.onRecheck(tick);
        const onVisible = () => tick();
        document.addEventListener('visibilitychange', onVisible);
        (window as TestWindow).__nhacViecTick = tick;
        return () => {
            window.clearInterval(timer);
            offRecheck?.();
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [loaded, enabled, tick]);

    // Giờ trên màn tự đổi mỗi 30 giây kể cả khi tắt nhắc
    useEffect(() => {
        const timer = window.setInterval(() => setNow(clockNow()), 30_000);
        return () => window.clearInterval(timer);
    }, []);

    // ---------- Việc từ app Nhắc việc (máy chủ) ----------
    const nhacViecBusy = useRef(false);
    const syncNhacViec = useCallback(async () => {
        const api = desktop();
        const link = refs.current.state.nhacViec;
        if (!api || !link || nhacViecBusy.current) return;
        nhacViecBusy.current = true;
        try {
            const at = Date.now();
            const res = await api.nhacViecTasks(link.token);
            if (!res.ok) {
                const message = res.status === 401 ? 'Máy đã bị thu hồi trong app Nhắc việc. Ghép nối lại bằng mã mới.' : res.message;
                commitState({ ...refs.current.state, nhacViec: { ...link, lastSyncAt: at, lastOk: false, lastMessage: message } });
                return;
            }
            const tasks = (((res.data as { tasks?: NhacVieccTask[] } | null)?.tasks) ?? []) as NhacVieccTask[];
            // Báo việc đã xong trước, rồi mới nhận việc mới
            const reported = { ...link.reported };
            const by = link.deviceName || 'Máy Tools';
            for (const report of pendingDoneReports(refs.current.reminders, tasks, link, by)) {
                const out = await api.nhacViecDone(link.token, { id: report.taskId, by: report.by, at: report.at });
                if (out.ok || out.status === 404 || out.status === 409) reported[report.taskId] = report.at;
                else if (out.status === 401) break;
            }
            const current = refs.current.state.nhacViec ?? link;
            const merged = mergeNhacViecTasks(refs.current.reminders, tasks, at);
            if (merged.added.length || merged.updated || merged.removed) commitReminders(merged.reminders);
            if (merged.added.length) toast.success(`Có ${merged.added.length} việc mới từ app Nhắc việc`);
            commitState({ ...refs.current.state, nhacViec: { ...current, reported, lastSyncAt: at, lastOk: true, lastMessage: undefined } });
        } catch (error) {
            console.error('[Nhắc việc] Không đồng bộ được với app Nhắc việc', error);
        } finally {
            nhacViecBusy.current = false;
        }
    }, [commitReminders, commitState]);

    const nhacViecToken = state.nhacViec?.token;
    useEffect(() => {
        if (!loaded || !enabled || !nhacViecToken) return;
        void syncNhacViec();
        const timer = window.setInterval(() => void syncNhacViec(), NHAC_VIEC_SYNC_EVERY);
        const offRecheck = desktop()?.onRecheck(() => void syncNhacViec());
        return () => {
            window.clearInterval(timer);
            offRecheck?.();
        };
    }, [loaded, enabled, nhacViecToken, syncNhacViec]);

    // ---------- Đã xong ----------

    /** Ảnh (data URL) vào kho ảnh của máy, trả về mã ảnh */
    const storePhotos = useCallback((urls: string[] = []): string[] => {
        if (urls.length === 0) return [];
        const next = { ...refs.current.media };
        const ids = urls.map(dataUrl => {
            const id = newId('m');
            next[id] = { dataUrl, name: 'anh.jpg', kind: 'image', createdAt: Date.now() };
            return id;
        });
        commitMedia(next);
        return ids;
    }, [commitMedia]);

    const complete = useCallback((id: string, occ: number, extra?: OccExtra) => {
        const at = clockNow();
        const photos = storePhotos(extra?.photos);
        const note = extra?.note?.trim();
        const info: OccEvent = { by: byOf(refs.current.state), at, ...(note ? { note } : {}), ...(photos.length ? { photos } : {}) };
        commitReminders(refs.current.reminders.map(item => (item.id === id ? markDone(item, occ, at, info) : item)));
        void desktop()?.closePopup(`${id}@${occ}`);
    }, [commitReminders, storePhotos]);

    // ---------- Lượt checklist ----------

    const startNewRun = useCallback((templateId: string): ChecklistRun | null => {
        const template = refs.current.templates.find(item => item.id === templateId);
        if (!template) return null;
        const run = startRun(template, clockNow(), refs.current.state.performer);
        commitRuns([run, ...refs.current.runs]);
        return run;
    }, [commitRuns]);

    const openRunFor = useCallback((templateId: string): ChecklistRun | null => {
        if (!refs.current.templates.some(item => item.id === templateId)) return null;
        return runOfDay(refs.current.runs, templateId, dateKey(clockNow())) ?? startNewRun(templateId);
    }, [startNewRun]);

    // ---------- Nút trên cửa sổ nhắc ----------

    useEffect(() => {
        const off = desktop()?.onAction(action => {
            const at = clockNow();
            if (action.key.startsWith('missed@') || action.key.startsWith('new@') || action.key.startsWith('alert@')) {
                if (action.action === 'open') {
                    setOpenRequest({ kind: 'today' });
                    onOpenRef.current();
                }
                return;
            }
            if (action.key.startsWith('cl:')) {
                const [templateId] = action.key.slice(3).split('@');
                if (action.action === 'snooze') {
                    const st = refs.current.state;
                    commitState({ ...st, checklistSnoozes: { ...st.checklistSnoozes, [action.key]: at + (action.minutes ?? 10) * MINUTE } });
                } else if (action.action === 'open') {
                    const run = openRunFor(templateId);
                    if (run) setOpenRequest({ kind: 'run', id: run.id });
                    onOpenRef.current();
                }
                return;
            }
            const [id, occText] = action.key.split('@');
            const occ = Number(occText);
            const reminder = refs.current.reminders.find(item => item.id === id);
            if (!reminder) return;
            if (action.action === 'done') {
                // Việc phải kèm ghi chú, ảnh: mở app để ghi rồi mới xong
                if (reminder.proof) {
                    setOpenRequest({ kind: 'done', id, occ });
                    onOpenRef.current();
                } else {
                    complete(id, occ);
                }
            } else if (action.action === 'snooze') {
                commitReminders(refs.current.reminders.map(item => (item.id === id
                    ? { ...markFired(item, occ, at), snoozes: [...item.snoozes.filter(s => s.occ !== occ), { occ, at: at + (action.minutes ?? 10) * MINUTE }] }
                    : item)));
            } else if (action.action === 'open') {
                if (reminder.checklistTemplateId) {
                    const run = openRunFor(reminder.checklistTemplateId);
                    setOpenRequest(run ? { kind: 'run', id: run.id } : { kind: 'reminder', id });
                } else {
                    setOpenRequest({ kind: 'reminder', id });
                }
                onOpenRef.current();
            }
        });
        return () => off?.();
    }, [commitReminders, commitState, openRunFor, complete]);

    // ---------- Thao tác từ màn Nhắc việc ----------

    const api = useMemo<NhacViecApi>(() => {
        const role = roleOf(state);
        // Máy có bộ phận: danh sách và số đỏ chỉ tính việc của máy (máy quản lý thấy hết)
        const visibleReminders = reminders.filter(reminder => shownHere(reminder, role));
        const visibleTemplates = templates.filter(template => shownHere(template, role));
        const departments: string[] = [];
        for (const name of [...DEFAULT_DEPARTMENTS, ...reminders.map(item => item.department ?? ''), ...templates.map(item => item.department ?? ''), role.department]) {
            if (name.trim() && !departments.some(item => sameName(item, name))) departments.push(name.trim());
        }
        const today = startOfDay(now);
        const overdueReminders = visibleReminders.filter(reminder => reminderView(reminder, now).state === 'overdue').length;
        const overdueChecklists = visibleTemplates.filter(template => {
            if (!template.schedule.enabled || !template.schedule.days.includes(new Date(now).getDay())) return false;
            const due = new Date(today);
            const [h, m] = template.schedule.due.split(':').map(Number);
            due.setHours(h || 0, m || 0);
            return now > due.getTime() && !runs.some(run => run.templateId === template.id && run.date === dateKey(now) && run.finishedAt);
        }).length;
        return {
            loaded,
            now,
            reminders,
            templates,
            runs,
            performer: state.performer,
            setPerformer: name => commitState({ ...refs.current.state, performer: name }),
            role,
            setDepartment: department => commitState({ ...refs.current.state, department: department.trim() || undefined }),
            departments,
            visibleReminders,
            visibleTemplates,
            saveReminder: reminder => {
                const list = refs.current.reminders;
                const previous = list.find(item => item.id === reminder.id);
                commitReminders(previous ? list.map(item => (item.id === reminder.id ? reminder : item)) : [reminder, ...list]);
                collectMedia();
            },
            deleteReminder: id => {
                commitReminders(refs.current.reminders.filter(item => item.id !== id));
                collectMedia();
            },
            completeReminder: complete,
            saveTemplate: template => {
                const list = refs.current.templates;
                const previous = list.find(item => item.id === template.id);
                const next = template;
                commitTemplates(previous ? list.map(item => (item.id === template.id ? next : item)) : [...list, next]);
                // Lượt hôm nay đang làm dở theo mẫu này nhận ngay tên, danh sách việc và giờ hạn mới (sửa mẫu ngay khi đang làm)
                const today = dateKey(clockNow());
                const runList = refs.current.runs;
                if (runList.some(run => run.templateId === next.id && run.date === today && !run.finishedAt)) {
                    commitRuns(runList.map(run => (run.date === today ? applyTemplateToRun(run, next) : run)));
                    collectMedia();
                }
            },
            deleteTemplate: id => {
                commitTemplates(refs.current.templates.filter(item => item.id !== id));
                commitReminders(refs.current.reminders.map(item => (item.checklistTemplateId === id ? { ...item, checklistTemplateId: undefined } : item)));
            },
            openRunFor,
            startNewRun,
            saveRun: run => {
                const list = refs.current.runs;
                const before = list.find(item => item.id === run.id);
                commitRuns(before ? list.map(item => (item.id === run.id ? run : item)) : [run, ...list]);
                if (run.finishedAt) void desktop()?.closePopup(`cl:${run.templateId}@${run.date}`);
                collectMedia();
            },
            deleteRun: id => {
                commitRuns(refs.current.runs.filter(item => item.id !== id));
                collectMedia();
            },
            addMedia: async entry => {
                const id = newId('m');
                commitMedia({ ...refs.current.media, [id]: { ...entry, createdAt: Date.now() } });
                return id;
            },
            getMedia: id => media[id] ?? null,
            openRequest,
            clearOpenRequest: () => setOpenRequest(null),
            badge: overdueReminders + overdueChecklists,
            nhacViec: state.nhacViec ?? null,
            connectNhacViec: async code => {
                const api = desktop();
                if (!api) return { ok: false, message: 'Chỉ ghép nối được trên app Tools' };
                const deviceName = refs.current.state.department ? `Máy ${refs.current.state.department}` : 'Máy Tools';
                const res = await api.nhacViecPair(code.trim(), deviceName);
                if (!res.ok) return { ok: false, message: res.status === 404 || res.status === 400 ? res.message : `Chưa ghép nối được: ${res.message}` };
                const data = res.data as { token: string; storeCode: string };
                commitState({ ...refs.current.state, nhacViec: { token: data.token, storeCode: data.storeCode, deviceName, connectedAt: Date.now(), reported: {} } });
                void syncNhacViec();
                return { ok: true, message: `Đã ghép nối với kho ${data.storeCode}` };
            },
            disconnectNhacViec: () => {
                // Bỏ việc nhận từ app Nhắc việc, giữ việc tự tạo trên máy. Muốn thu hồi hẳn thì quản lý bấm Thu hồi trong app Nhắc việc.
                commitReminders(refs.current.reminders.filter(item => item.source?.kind !== 'nhacviec'));
                const { nhacViec: _removed, ...rest } = refs.current.state;
                commitState({ ...rest });
            },
            syncNhacViec,
        };
    }, [loaded, now, reminders, templates, runs, state, media, openRequest, commitReminders, commitTemplates, commitRuns, commitState, commitMedia, collectMedia, openRunFor,
        startNewRun, complete, syncNhacViec]);

    return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
};

const atTimeOf = (alert: ChecklistAlert) => alert.at;

export { timeOfDay };
