import { describe, expect, it } from 'vitest';
import { mergeNhacViecTasks, pendingDoneReports, type NhacVieccTask, type NhacViecLink } from '../../src/features/nhac-viec/nhacViecApp';
import { markDone, type Reminder } from '../../src/features/nhac-viec/nhacViecModel';

const NOW = new Date(2026, 11, 7, 8, 0).getTime();
const DUE = new Date(2026, 11, 7, 17, 0).getTime();
const task = (over: Partial<NhacVieccTask> = {}): NhacVieccTask => ({
  id: 't1',
  title: 'Kiểm kê kệ tivi',
  note: 'Chụp ảnh trước khi xong',
  dueAt: DUE,
  priority: 'important',
  department: 'Kho',
  status: 'open',
  doneAt: null,
  doneByName: null,
  createdByName: 'Quản lý A',
  updatedAt: NOW,
  ...over,
});
const link = (reported: Record<string, number> = {}): NhacViecLink => ({ token: 'x'.repeat(40), storeCode: 'DMX01', deviceName: 'Kho 1', connectedAt: NOW, reported });

describe('Việc từ app Nhắc việc', () => {
  it('thêm việc mới có nguồn riêng, không lẫn với Google Sheet', () => {
    const { reminders, added } = mergeNhacViecTasks([], [task()], NOW);
    expect(reminders).toHaveLength(1);
    expect(reminders[0].id).toBe('nv-t1');
    expect(reminders[0].source).toEqual({ kind: 'nhacviec', taskId: 't1' });
    expect(reminders[0].department).toBe('Kho');
    expect(reminders[0].assigner).toBe('Quản lý A');
    expect(added).toHaveLength(1);
  });

  it('việc đã xong trên máy chủ được đánh dấu xong và không báo là mới', () => {
    const { reminders, added } = mergeNhacViecTasks([], [task({ status: 'done', doneAt: NOW + 1000, doneByName: 'Nguyễn B' })], NOW);
    expect(reminders[0].done[String(DUE)]).toBe(NOW + 1000);
    expect(added).toHaveLength(0);
  });

  it('việc bị huỷ hoặc không còn trong danh sách thì bỏ khỏi máy, việc Google Sheet không bị động tới', () => {
    const sheetItem = { ...mergeNhacViecTasks([], [task({ id: 'sheet-1' })], NOW).reminders[0], id: 'gs-1', source: { kind: 'sheet' as const, taskId: 'S1' } };
    const first = mergeNhacViecTasks([sheetItem], [task()], NOW).reminders;
    expect(first.some(item => item.id === 'gs-1')).toBe(true);
    const cancelled = mergeNhacViecTasks(first, [task({ status: 'cancelled' })], NOW);
    expect(cancelled.reminders.map(item => item.id)).toEqual(['gs-1']);
    expect(cancelled.removed).toBe(1);
  });

  it('đổi hạn thì đặt lại lịch nhắc, đổi nội dung thì giữ lần đã xong', () => {
    const first = mergeNhacViecTasks([], [task()], NOW).reminders;
    const done = first.map(item => markDone(item, DUE, NOW + 5));
    const later = DUE + 3600_000;
    const moved = mergeNhacViecTasks(done, [task({ dueAt: later, title: 'Kiểm kê kệ TV' })], NOW + 10).reminders[0];
    expect(moved.title).toBe('Kiểm kê kệ TV');
    expect(moved.deadline).toBe(later);
    expect(moved.armedAt).toBe(NOW + 10);
  });

  it('chỉ báo xong những việc máy chủ còn mở và máy này chưa báo', () => {
    const local = markDone(mergeNhacViecTasks([], [task()], NOW).reminders[0], DUE, NOW + 5);
    expect(pendingDoneReports([local], [task()], link(), 'Kho 1')).toEqual([{ taskId: 't1', by: 'Kho 1', at: NOW + 5 }]);
    expect(pendingDoneReports([local], [task()], link({ t1: NOW + 5 }), 'Kho 1')).toEqual([]);
    expect(pendingDoneReports([local], [task({ status: 'done' })], link(), 'Kho 1')).toEqual([]);
    const notDone = mergeNhacViecTasks([], [task()], NOW).reminders as Reminder[];
    expect(pendingDoneReports(notDone, [task()], link(), 'Kho 1')).toEqual([]);
  });
});
