/**
 * Việc giao từ app Nhắc việc (quản lý giao qua máy chủ, không qua Google Sheet): kiểu dữ liệu và cách ghép vào danh sách nhắc.
 * Thuần dữ liệu, không đụng giao diện hay mạng, để kiểm thử được.
 */
import { MINUTE, type Priority, type Reminder } from './nhacViecModel';

export const NHAC_VIEC_SYNC_EVERY = MINUTE;

/** Một việc như máy chủ trả về (hàm toolsApi /tasks) */
export interface NhacVieccTask {
    id: string;
    title: string;
    note: string;
    dueAt: number;
    priority: 'normal' | 'important' | 'urgent';
    department: string | null;
    status: 'open' | 'done' | 'cancelled';
    doneAt: number | null;
    doneByName: string | null;
    createdByName: string;
    updatedAt: number;
}

/** Máy đã ghép nối với app Nhắc việc của một kho */
export interface NhacViecLink {
    token: string;
    storeCode: string;
    deviceName: string;
    connectedAt: number;
    lastSyncAt?: number;
    lastOk?: boolean;
    /** Lý do lần đồng bộ cuối không được */
    lastMessage?: string;
    /** Việc đã báo xong lên máy chủ: mã việc → lúc báo */
    reported: Record<string, number>;
}

const PRIORITY: Record<NhacVieccTask['priority'], Priority> = { normal: 'normal', important: 'important', urgent: 'urgent' };

/** Việc từ app Nhắc việc có mã `nv-<mã việc>` và nguồn riêng, để không lẫn với việc từ Google Sheet */
export const nhacViecIdOf = (taskId: string): string => `nv-${taskId}`;

const sameSchedule = (a: Reminder, deadline: number) => a.deadline === deadline;

export interface NhacViecMerge {
    reminders: Reminder[];
    /** Việc mới (chưa xong), để báo người dùng */
    added: Reminder[];
    updated: number;
    removed: number;
}

/**
 * Ghép danh sách việc từ máy chủ vào nhắc việc. Việc đã có thì cập nhật nội dung, giữ các lần đã nhắc; đổi hạn thì đặt lại lịch.
 * Việc bị huỷ hoặc không còn trong danh sách thì bỏ khỏi máy. Việc máy chủ ghi xong thì đánh dấu xong ở máy.
 * Lưu ý: việc này do quản lý giao, sửa trên máy Tools sẽ bị ghi đè ở lần đồng bộ sau.
 */
export const mergeNhacViecTasks = (reminders: Reminder[], tasks: NhacVieccTask[], now: number): NhacViecMerge => {
    const fromServer = new Map(reminders.filter(item => item.source?.kind === 'nhacviec').map(item => [item.source!.taskId, item]));
    const active = tasks.filter(task => task.status !== 'cancelled');
    const keep = new Set(active.map(task => task.id));
    const next: Reminder[] = reminders.filter(item => item.source?.kind !== 'nhacviec' || keep.has(item.source.taskId));
    const removed = reminders.length - next.length;
    const added: Reminder[] = [];
    let updated = 0;

    for (const task of active) {
        const fields = {
            title: task.title,
            content: task.note,
            deadline: task.dueAt,
            remindBefore: [15, 0],
            repeat: 'none' as const,
            weekdays: [],
            priority: PRIORITY[task.priority] ?? 'normal',
            sound: { kind: 'preset' as const, preset: 'chuong' as const },
            assigner: task.createdByName || undefined,
            department: task.department || undefined,
        };
        const existing = fromServer.get(task.id);
        if (!existing) {
            const reminder: Reminder = {
                id: nhacViecIdOf(task.id),
                ...fields,
                source: { kind: 'nhacviec', taskId: task.id },
                createdAt: now,
                updatedAt: now,
                armedAt: now,
                done: task.status === 'done' ? { [String(task.dueAt)]: task.doneAt ?? now } : {},
                fired: {},
                snoozes: [],
            };
            next.unshift(reminder);
            if (task.status !== 'done') added.push(reminder);
            continue;
        }
        const changed = (Object.keys(fields) as (keyof typeof fields)[]).some(key => JSON.stringify(existing[key] ?? '') !== JSON.stringify(fields[key] ?? ''));
        const markDone = task.status === 'done' && !existing.done[String(task.dueAt)];
        if (!changed && !markDone) continue;
        const merged: Reminder = {
            ...existing,
            ...fields,
            updatedAt: now,
            armedAt: sameSchedule(existing, task.dueAt) ? existing.armedAt : now,
            done: markDone ? { ...existing.done, [String(task.dueAt)]: task.doneAt ?? now } : existing.done,
        };
        next[next.findIndex(item => item.id === existing.id)] = merged;
        updated += 1;
    }
    return { reminders: next, added, updated, removed };
};

export interface DoneReport {
    taskId: string;
    by: string;
    at: number;
}

/**
 * Việc máy này đã bấm xong mà máy chủ còn ghi đang mở và chưa báo. Chỉ tính việc có trong lần đọc mới nhất.
 */
export const pendingDoneReports = (reminders: Reminder[], tasks: NhacVieccTask[], link: NhacViecLink, by: string): DoneReport[] => {
    const openOnServer = new Set(tasks.filter(task => task.status === 'open').map(task => task.id));
    const out: DoneReport[] = [];
    for (const item of reminders) {
        if (item.source?.kind !== 'nhacviec') continue;
        const taskId = item.source.taskId;
        if (!openOnServer.has(taskId) || link.reported[taskId]) continue;
        const at = item.done[String(item.deadline)];
        if (!at) continue;
        out.push({ taskId, by, at });
    }
    return out;
};
