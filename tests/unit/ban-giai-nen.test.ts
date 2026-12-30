import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PORTABLE_WORK_DIR, cancelSwap, portableSwapCommands, preparePortable, swapStarted } from '../../electron/portableUpdate';

const isWindows = process.platform === 'win32';
/** Máy không phải Windows: chỉ định PowerShell 7 để chạy thử script, ví dụ PWSH=/opt/pwsh/pwsh npm test */
const POWERSHELL = isWindows ? 'powershell.exe' : process.env.PWSH;
const EXE = isWindows ? 'Tools.cmd' : 'Tools.exe';

const write = (file: string, text: string, mode = 0o644) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text, { mode });
};
const read = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : null);
const sleep = (ms: number) => new Promise((resolve) => { setTimeout(resolve, ms); });
const until = async (ready: () => boolean) => {
  for (let i = 0; i < 100 && !ready(); i += 1) await sleep(100);
  expect(ready()).toBe(true);
};
/** "Bản app": chạy lên thì ghi tên bản vào da-mo.txt trong thư mục đang đứng */
const program = (version: string) => (isWindows ? `@echo ${version}> da-mo.txt\r\n@exit\r\n` : `#!/bin/sh\necho ${version} > da-mo.txt\n`);

/** Thư mục có dấu, có cả tệp riêng của người dùng để chung với bản app cũ */
const makeApp = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'giai-nen-'));
  const app = path.join(root, 'Phần mềm & Tools [1]');
  write(path.join(app, EXE), program('cu'), 0o755);
  write(path.join(app, 'resources', 'app.asar'), 'cu');
  write(path.join(app, 'resources', 'thua.txt'), 'chỉ có ở bản cũ');
  write(path.join(app, 'ảnh của tôi.jpg'), 'giữ nguyên');
  write(path.join(app, 'Tài liệu', 'ghi chú.txt'), 'giữ nguyên');
  const zip = path.join(root, 'goi-tai-ve.zip');
  write(zip, 'zip');
  return { root, app, zip, log: path.join(root, 'cap-nhat.log') };
};

const prepare = ({ app, zip }: ReturnType<typeof makeApp>, options: { version?: string; exeName?: string } = {}) => preparePortable({
  zip,
  appDir: app,
  exeName: options.exeName ?? 'Tools.exe',
  version: '2.0.0',
  readVersion: async (asar) => { expect(read(asar)).toBe('moi'); return options.version ?? '2.0.0'; },
  extract: async (zipName, target) => {
    expect(read(path.join(target, zipName))).toBe('zip');
    write(path.join(target, 'Tools.exe'), program('moi'), 0o755);
    write(path.join(target, 'resources', 'app.asar'), 'moi');
    write(path.join(target, 'thu-vien-moi.dll'), 'moi');
  },
});

const runScript = (script: string, app: string, log: string, retrySeconds = 5) => {
  const args = ['-NoProfile', '-NonInteractive', ...(isWindows ? ['-ExecutionPolicy', 'Bypass'] : []), '-File', script,
    '-AppId', '999999', '-App', app, '-Exe', EXE, '-Log', log, '-RetrySeconds', String(retrySeconds)];
  return spawnSync(POWERSHELL as string, args, { encoding: 'utf8', timeout: 60_000, env: { ...process.env, DOTNET_SYSTEM_GLOBALIZATION_INVARIANT: '1' } });
};

describe('Bản Windows giải nén từ zip tự cập nhật', () => {
  it('chuẩn bị: giải nén vào thư mục con của app, không đụng bản đang chạy; đúng tên tệp chạy người dùng đã đổi', async () => {
    const it1 = makeApp();
    const { script } = await prepare(it1, { exeName: 'Tools kho 910.exe' });
    const work = path.join(it1.app, PORTABLE_WORK_DIR);
    expect(path.dirname(script)).toBe(work);
    expect(fs.readdirSync(path.join(work, 'moi')).sort()).toEqual(['Tools kho 910.exe', 'resources', 'thu-vien-moi.dll']);
    expect(fs.existsSync(path.join(work, 'goi.zip'))).toBe(false);
    expect(read(path.join(it1.app, 'resources', 'app.asar'))).toBe('cu');
    // Windows PowerShell 5.1 đọc .ps1 theo bảng mã của máy nên script chỉ được có ký tự ASCII
    expect(fs.readFileSync(script).every((byte) => byte < 128)).toBe(true);
  });

  it('gói sai phiên bản thì không thay', async () => {
    await expect(prepare(makeApp(), { version: '1.0.0' })).rejects.toThrow('không đúng phiên bản');
  });

  it('lệnh chạy script: đường dẫn có dấu cách nằm trong ngoặc kép', () => {
    const [viaCmd, direct] = portableSwapCommands('D:\\Phần mềm\\Tools\\x.ps1', { pid: 12, appDir: 'D:\\Phần mềm\\Tools', exeName: 'Tools.exe', log: 'C:\\a b\\c.log' });
    expect(viaCmd.args.at(-1)).toContain('-File "D:\\Phần mềm\\Tools\\x.ps1" -AppId 12 -App "D:\\Phần mềm\\Tools" -Exe "Tools.exe"');
    expect(direct.args).toContain('C:\\a b\\c.log');
  });

  it('app nằm ngay gốc ổ đĩa: dấu \\ cuối đường dẫn không làm hỏng ngoặc kép', () => {
    const [viaCmd] = portableSwapCommands('D:\\.tools-cap-nhat\\x.ps1', { pid: 12, appDir: 'D:\\', exeName: 'Tools.exe', log: 'C:\\c.log' });
    expect(viaCmd.args.at(-1)).toContain('-App "D:\\\\" -Exe "Tools.exe"');
  });

  it.runIf(POWERSHELL)('thay bản: tệp của app sang bản mới, tệp riêng của người dùng còn nguyên, mở lại bản mới; gọi hai lần chỉ chạy một', async () => {
    const item = makeApp();
    const { script } = await prepare(item, { exeName: EXE });
    const result = runScript(script, item.app, item.log);
    expect(result.stderr).toBe('');
    await until(() => read(path.join(item.app, 'da-mo.txt')) === 'moi');
    expect(read(path.join(item.app, 'resources', 'app.asar'))).toBe('moi');
    expect(fs.existsSync(path.join(item.app, 'resources', 'thua.txt'))).toBe(false);
    expect(read(path.join(item.app, 'thu-vien-moi.dll'))).toBe('moi');
    expect(read(path.join(item.app, 'ảnh của tôi.jpg'))).toBe('giữ nguyên');
    expect(read(path.join(item.app, 'Tài liệu', 'ghi chú.txt'))).toBe('giữ nguyên');
    expect(read(item.log)).toContain('xong');
    expect(await swapStarted(script, 300)).toBe(true);
    expect(await cancelSwap(script)).toBe(false);

    fs.rmSync(path.join(item.app, 'da-mo.txt'));
    expect(runScript(script, item.app, item.log).status).toBe(0);
    await sleep(500);
    expect(fs.existsSync(path.join(item.app, 'da-mo.txt'))).toBe(false);
  }, 90_000);

  it.runIf(POWERSHELL)('app đã bỏ cuộc thì script chạy muộn không thay gì, không mở thêm app', async () => {
    const item = makeApp();
    const { script } = await prepare(item, { exeName: EXE });
    expect(await swapStarted(script, 300)).toBe(false);
    expect(await cancelSwap(script)).toBe(true);
    expect(runScript(script, item.app, item.log).status).toBe(0);
    expect(read(path.join(item.app, 'resources', 'app.asar'))).toBe('cu');
    expect(fs.existsSync(path.join(item.app, 'da-mo.txt'))).toBe(false);
  }, 90_000);

  it.runIf(POWERSHELL)('lỗi giữa chừng: trả mọi tệp về bản cũ và mở lại bản cũ', async () => {
    const item = makeApp();
    const { script } = await prepare(item, { exeName: EXE });
    // Chỗ cất bản cũ của thu-vien-moi.dll đã có sẵn một thư mục khác: chuyển tới mục đó thì lỗi, các mục trước đã thay phải trả lại
    write(path.join(item.app, 'thu-vien-moi.dll'), 'cu');
    write(path.join(item.app, PORTABLE_WORK_DIR, 'cu', 'thu-vien-moi.dll', 'x'), '');
    runScript(script, item.app, item.log, 1);
    await until(() => read(path.join(item.app, 'da-mo.txt')) === 'cu');
    expect(read(path.join(item.app, 'resources', 'app.asar'))).toBe('cu');
    expect(read(path.join(item.app, 'resources', 'thua.txt'))).toBe('chỉ có ở bản cũ');
    expect(read(path.join(item.app, 'thu-vien-moi.dll'))).toBe('cu');
    expect(read(item.log)).toContain('Tra lai ban cu');
  }, 90_000);
});
