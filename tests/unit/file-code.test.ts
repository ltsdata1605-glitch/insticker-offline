import { describe, expect, it } from 'vitest';
import {
  codesText, excelFileName, excelRows, failText, mergeFiles, parseFileDetail, parseFilePage, searchFiles, type CodeFile,
} from '../../src/features/file-code/fileCodeModel';

const file = (over: Partial<CodeFile> = {}): CodeFile => ({
  id: 'f1', name: 'Kiểm kho tủ lạnh', source: 'scan', codes: 2, qty: 5, ownerName: 'Nguyễn Văn Đạt', ownerNote: 'Kho', createdAt: 100, updatedAt: 200, ...over,
});

describe('Danh sách: đọc dữ liệu máy chủ', () => {
  it('đọc danh sách file kèm người lưu, bỏ dòng hỏng, thiếu người lưu thì ghi Không rõ', () => {
    const page = parseFilePage({ files: [file(), null, { name: 'thiếu mã file' }, { id: 'f2', source: 'gen' }], limit: 200, now: 999 });
    expect(page?.now).toBe(999);
    expect(page?.files.map(f => f.id)).toEqual(['f1', 'f2']);
    expect(page?.files[0]).toMatchObject({ ownerName: 'Nguyễn Văn Đạt', ownerNote: 'Kho' });
    expect(page?.files[1]).toMatchObject({ name: 'File không tên', source: 'gen', ownerName: 'Không rõ', codes: 0 });
  });

  it('dữ liệu lạ thì trả null, không làm hỏng màn', () => {
    for (const bad of [null, 'x', {}, { files: 'x' }]) expect(parseFilePage(bad)).toBeNull();
    for (const bad of [null, {}, { file: null }, { file: file() }]) expect(parseFileDetail(bad)).toBeNull();
  });

  it('đọc các mã trong file, giữ số 0 đầu và thứ tự', () => {
    const detail = parseFileDetail({ file: { ...file(), items: [{ code: '0012', qty: 3, at: 5 }, { code: '' }, { code: 'SP-1' }] } });
    expect(detail?.items).toEqual([{ code: '0012', qty: 3, at: 5 }, { code: 'SP-1', qty: 1, at: 0 }]);
  });
});

describe('Danh sách: ghép và tìm', () => {
  it('file vừa đổi thay bản cũ và lên đầu, không quá số file tối đa', () => {
    const merged = mergeFiles([file({ id: 'a', updatedAt: 30 }), file({ id: 'b', updatedAt: 20 })], [file({ id: 'b', updatedAt: 40, qty: 9 }), file({ id: 'c', updatedAt: 35 })], 2);
    expect(merged.map(f => [f.id, f.qty])).toEqual([['b', 9], ['c', 5]]);
  });

  it('tìm theo tên file hoặc người lưu, không cần gõ dấu', () => {
    const files = [file(), file({ id: 'f2', name: 'Mã tạo 28/12', ownerName: 'Lê Thị Hoa', ownerNote: 'PG Samsung' })];
    expect(searchFiles(files, 'tu lanh').map(f => f.id)).toEqual(['f1']);
    expect(searchFiles(files, 'dat').map(f => f.id)).toEqual(['f1']);
    expect(searchFiles(files, 'hoa samsung').map(f => f.id)).toEqual(['f2']);
    expect(searchFiles(files, '  ')).toHaveLength(2);
    expect(searchFiles(files, 'không có')).toHaveLength(0);
  });
});

describe('Danh sách: chép và xuất', () => {
  const items = [{ code: '0012', qty: 3, at: 5 }, { code: 'SP-1', qty: 1, at: 0 }];
  it('chép mỗi dòng một mã; Excel hai cột, mã để dạng chữ', () => {
    expect(codesText(items)).toBe('0012\nSP-1');
    expect(excelRows(items)).toEqual([['CODE', 'SỐ LƯỢNG'], ['0012', 3], ['SP-1', 1]]);
    expect(excelFileName(file({ name: 'Mã tạo 28/12 14:05' }))).toBe('File_Code_Ma_tao_28_12_14_05.xlsx');
  });

  it('báo lỗi theo cách người dùng xử lý được', () => {
    expect(failText(401, 'unauthorized')).toContain('Ghép nối lại');
    expect(failText(404, 'not-found')).toContain('chưa có tính năng Danh sách');
    expect(failText(0, 'Không kết nối được')).toBe('Không kết nối được');
  });
});
