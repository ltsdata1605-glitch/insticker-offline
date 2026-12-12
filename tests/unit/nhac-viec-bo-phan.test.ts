import { describe, expect, it } from 'vitest';
import type { Reminder } from '../../src/features/nhac-viec/nhacViecModel';
import { personStats, ringsHere, shownHere } from '../../src/features/nhac-viec/nhacViecModel';

const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime();

const reminder = (overrides: Partial<Reminder> = {}): Reminder => ({
  id: 'nv-1', title: 'Trả hàng lỗi cho NCC', content: 'Gọi trước 30 phút', deadline: at(25, 15, 30), remindBefore: [15, 0], repeat: 'none', weekdays: [],
  priority: 'urgent', sound: { kind: 'tts', text: 'Trả hàng lỗi' }, createdAt: at(20, 8), updatedAt: at(20, 8), armedAt: at(20, 8),
  done: {}, fired: {}, snoozes: [], assignee: 'Linh', assigner: 'Ngọc - 11443', ...overrides,
});

describe('Bộ phận, thống kê theo người', () => {
  const kho = { department: 'Kho', performer: 'Linh' };
  const quanLy = { department: 'Quản lý', performer: 'QL Sơn' };
  const moi = { department: '', performer: '' };

  it('máy bộ phận chỉ nhắc việc của bộ phận, việc chung và việc giao cho mình; máy quản lý thấy hết', () => {
    expect(ringsHere({ department: 'Kho' }, kho)).toBe(true);
    expect(ringsHere({ department: 'kho ' }, kho)).toBe(true);
    expect(ringsHere({}, kho)).toBe(true);
    expect(ringsHere({ department: 'Thu ngân' }, kho)).toBe(false);
    expect(ringsHere({ department: 'Thu ngân', assignee: 'linh' }, kho)).toBe(true);
    expect(ringsHere({ department: 'Thu ngân' }, moi)).toBe(true);
    expect(shownHere({ department: 'Thu ngân' }, kho)).toBe(false);
    expect(shownHere({ department: 'Thu ngân' }, quanLy)).toBe(true);
    expect(ringsHere({ department: 'Thu ngân' }, quanLy)).toBe(false);
  });

  it('thống kê theo người: người xử lý, không giao đích danh thì người bấm xong, chưa ai xong thì bộ phận', () => {
    const daily = (overrides: Partial<Reminder>) => reminder({ repeat: 'daily', deadline: at(20, 9), createdAt: at(19, 8), ...overrides });
    const list = [
      daily({ id: 'a', assignee: 'Minh', done: { [at(21, 9)]: at(21, 8, 50), [at(22, 9)]: at(22, 9, 30) }, acks: { [at(21, 9)]: { by: 'Minh', at: at(21, 8) } } }),
      daily({ id: 'b', assignee: '', department: 'Kho', done: { [at(21, 9)]: at(21, 9) }, doneInfo: { [at(21, 9)]: { by: 'Linh', at: at(21, 9) } }, helps: { [at(22, 9)]: { by: 'Linh', at: at(22, 8) } } }),
    ];
    const stats = personStats(list, at(21, 0), at(22, 12));
    expect(stats).toEqual([
      { name: 'Minh', total: 2, acked: 1, onTime: 1, late: 1, open: 0, help: 0 },
      { name: 'Bộ phận Kho', total: 1, acked: 0, onTime: 0, late: 0, open: 1, help: 1 },
      { name: 'Linh', total: 1, acked: 0, onTime: 1, late: 0, open: 0, help: 0 },
    ]);
  });
});

