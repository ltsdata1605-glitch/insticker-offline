import { execFile } from 'node:child_process';
import originalFs from 'original-fs';
import path from 'node:path';
import { promisify } from 'node:util';

/**
 * Tự cập nhật cho bản Windows giải nén từ file zip (không cài đặt): giải nén bản mới vào một thư mục con nằm ngay trong thư mục app,
 * app thoát rồi script thay từng mục của bản cũ bằng mục cùng tên của bản mới. Chỉ đụng tới các mục có trong gói của app, nên người
 * dùng giải nén app chung chỗ với tệp khác (thư mục Tải về, màn hình chính) thì tệp đó còn nguyên.
 *
 * Dùng original-fs: hàm fs của Electron coi app.asar là thư mục nên xoá, đổi tên bản app không trọn vẹn.
 */
const fs = originalFs.promises;
const run = promisify(execFile);

export const PORTABLE_WORK_DIR = '.tools-cap-nhat';
const PACKAGE_EXE = 'Tools.exe';
const NEW_DIR = 'moi';
const OLD_DIR = 'cu';
const ZIP_NAME = 'goi.zip';
const SCRIPT_NAME = 'thay-ban.ps1';
/** Script tạo tệp này ngay khi chạy: app chỉ thoát khi đã thấy, và hai lần gọi script không giẫm lên nhau */
const STARTED_NAME = 'da-chay';

// Chỉ dùng chữ không dấu: Windows PowerShell 5.1 đọc file .ps1 theo bảng mã của máy.
// Lỗi giữa chừng thì trả mọi mục về chỗ cũ rồi mở lại bản cũ, người dùng không bao giờ mất app.
export const PORTABLE_SWAP_SCRIPT = String.raw`param([int]$AppId, [string]$App, [string]$Exe, [string]$Log, [int]$RetrySeconds = 45)
$ErrorActionPreference = 'Stop'
$work = $PSScriptRoot
$new = Join-Path $work '${NEW_DIR}'
$old = Join-Path $work '${OLD_DIR}'

try { [IO.File]::Open((Join-Path $work '${STARTED_NAME}'), 'CreateNew').Close() } catch { exit 0 }

function Write-Step([string]$text) {
  try { [IO.File]::AppendAllText($Log, ((Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ') + ' [thay ban] ' + $text + [Environment]::NewLine)) } catch { }
}
function Move-Entry([string]$from, [string]$to) {
  $deadline = (Get-Date).AddSeconds($RetrySeconds)
  while ($true) {
    try {
      if ([IO.Directory]::Exists($from)) { [IO.Directory]::Move($from, $to) } else { [IO.File]::Move($from, $to) }
      return
    } catch {
      if ((Get-Date) -gt $deadline) { throw }
      Start-Sleep -Milliseconds 300
    }
  }
}

$deadline = (Get-Date).AddSeconds(30)
while (Get-Process -Id $AppId -ErrorAction SilentlyContinue) {
  if ((Get-Date) -gt $deadline) { Stop-Process -Id $AppId -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 200
}

$moves = New-Object System.Collections.Generic.List[object]
try {
  [void][IO.Directory]::CreateDirectory($old)
  foreach ($entry in @(Get-ChildItem -LiteralPath $new -Force)) {
    $target = Join-Path $App $entry.Name
    if ([IO.File]::Exists($target) -or [IO.Directory]::Exists($target)) {
      $backup = Join-Path $old $entry.Name
      Move-Entry $target $backup
      $moves.Add(@($target, $backup))
    }
    Move-Entry $entry.FullName $target
    $moves.Add(@($entry.FullName, $target))
  }
  Write-Step ('xong, ' + $moves.Count + ' lan chuyen')
} catch {
  Write-Step ('loi: ' + $_.Exception.Message + '. Tra lai ban cu')
  for ($i = $moves.Count - 1; $i -ge 0; $i--) {
    try { Move-Entry $moves[$i][1] $moves[$i][0] } catch { Write-Step ('khong tra lai duoc ' + $moves[$i][0]) }
  }
}
# Khong dung Start-Process: no hieu dau [ ] trong duong dan (vi du "Tools [1]") la ky tu thay the va khong mo duoc app
$info = New-Object System.Diagnostics.ProcessStartInfo
$info.FileName = Join-Path $App $Exe
$info.WorkingDirectory = $App
$info.UseShellExecute = $true
[void][System.Diagnostics.Process]::Start($info)
`;

export const removeAppTree = (target: string): Promise<void> => fs.rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });

/** Thử tạo thư mục thật: quyền ghi báo qua fs.access không đúng trên Windows */
export const canWriteAppDir = async (appDir: string): Promise<boolean> => {
  const probe = path.join(appDir, `${PORTABLE_WORK_DIR}-thu`);
  try {
    await fs.mkdir(probe, { recursive: true });
    await fs.rmdir(probe);
    return true;
  } catch {
    return false;
  }
};

interface PreparedPortable {
  script: string;
}

/**
 * Giải nén gói đã tải (đã đối chiếu mã sha512) và kiểm tra đúng app, đúng phiên bản. `readVersion` đọc package.json trong app.asar,
 * truyền từ ngoài vào vì chỉ hàm fs của Electron đọc được bên trong app.asar.
 */
export const preparePortable = async (options: {
  zip: string;
  appDir: string;
  exeName: string;
  version: string;
  readVersion: (asar: string) => Promise<string>;
  extract?: (zipName: string, targetDir: string) => Promise<void>;
}): Promise<PreparedPortable> => {
  const { zip, appDir, exeName, version, readVersion, extract = extractWithTar } = options;
  const work = path.join(appDir, PORTABLE_WORK_DIR);
  await removeAppTree(work);
  const target = path.join(work, NEW_DIR);
  await fs.mkdir(target, { recursive: true });
  await fs.copyFile(zip, path.join(work, ZIP_NAME));
  await extract(path.join('..', ZIP_NAME), target);
  await fs.rm(path.join(work, ZIP_NAME), { force: true });

  const files = await fs.readdir(target);
  if (!files.includes(PACKAGE_EXE)) throw new Error('tệp tải về không có bản app');
  if (await readVersion(path.join(target, 'resources', 'app.asar')) !== version) throw new Error('tệp tải về không đúng phiên bản');
  // Người dùng đổi tên Tools.exe: bản mới lấy theo tên đó, lối tắt và mục khởi động cùng máy vẫn dùng được
  if (exeName !== PACKAGE_EXE) await fs.rename(path.join(target, PACKAGE_EXE), path.join(target, exeName));
  const script = path.join(work, SCRIPT_NAME);
  await fs.writeFile(script, PORTABLE_SWAP_SCRIPT);
  return { script };
};

/** tar có sẵn từ Windows 10. Đường dẫn tương đối, không dấu: tar của Windows không mở được đường dẫn có dấu tiếng Việt. */
const extractWithTar = async (zipName: string, targetDir: string): Promise<void> => {
  const tar = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  await run(tar, ['-xf', zipName], { cwd: targetDir, windowsHide: true });
};

/** Hai cách chạy script tách khỏi app. Cách đầu mở cửa sổ dòng lệnh riêng (thu nhỏ rồi ẩn), cách sau chạy thẳng không cửa sổ. */
export const portableSwapCommands = (script: string, options: { pid: number; appDir: string; exeName: string; log: string }): { command: string; args: string[]; verbatim?: boolean }[] => {
  const args = [
    '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', script,
    '-AppId', String(options.pid), '-App', options.appDir, '-Exe', options.exeName, '-Log', options.log,
  ];
  // App nằm ngay gốc ổ đĩa thì đường dẫn là "D:\": dấu \ đứng trước ngoặc kép phải viết đôi, không thì Windows hiểu là \"
  const quoted = args.map((arg) => (/^[\w-]+$/.test(arg) ? arg : `"${arg.replace(/\\+$/, '$&$&')}"`)).join(' ');
  return [
    { command: 'cmd.exe', args: ['/d', '/s', '/c', `"start "" /min powershell.exe ${quoted}"`], verbatim: true },
    { command: 'powershell.exe', args },
  ];
};

export const swapStarted = async (script: string, waitMs: number): Promise<boolean> => {
  const mark = path.join(path.dirname(script), STARTED_NAME);
  for (const until = Date.now() + waitMs; Date.now() < until;) {
    if (await fs.access(mark).then(() => true, () => false)) return true;
    await new Promise((resolve) => { setTimeout(resolve, 200); });
  }
  return false;
};

/** Thôi không thay nữa: giữ chỗ trước để script có chạy muộn cũng tự dừng, không tắt app đang dùng. Trả về false nếu script đã chạy mất rồi. */
export const cancelSwap = async (script: string): Promise<boolean> =>
  fs.writeFile(path.join(path.dirname(script), STARTED_NAME), '', { flag: 'wx' }).then(() => true, () => false);
