import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { JOB_ID, isTramInPaper, parseLayout } from './tramInModel';
import type { JobLayout } from './tramInModel';
import type { TramInPaper } from './contract';
import type { SavedQuality } from './printerQuality';

export interface StationSettings {
  /** Mã nhân viên. Chỉ nằm trên máy này, không vào file sao lưu. */
  code: string;
  machine: string;
  /** Tắt khi chức năng Trạm in bị ẩn trong bảng bật tắt tab */
  enabled: boolean;
  tray: TramInPaper;
  printer: string;
  pageSize: 'job' | 'printer';
  quality: SavedQuality;
  /** Bản đã in hoặc đã bỏ mà máy chủ chưa xoá được. Không bao giờ in lại các bản này. */
  settled: string[];
}

/** Bản đã gửi máy in, cất cùng ảnh trong thư mục mang tên mã bản in */
export interface PrintedJob {
  id: string;
  ten: string;
  luc: number;
  bo: JobLayout;
  dai: number;
  printer: string;
  downloadSeconds?: number;
  printSeconds?: number;
  /** Ghi true trước khi in, false khi máy in đã nhận. Mở lại app mà còn true là app đã tắt giữa chừng. */
  unsure: boolean;
}

const JOB_FILE = 'ban.json';
const isText = (value: unknown): value is string => typeof value === 'string';

const readJson = (file: string): unknown => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

/** Ghi ra tệp tạm rồi đổi tên: mất điện giữa chừng cũng không hỏng tệp cũ */
const writeJson = (file: string, value: unknown): void => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(`${file}.tam`, JSON.stringify(value));
  fs.renameSync(`${file}.tam`, file);
};

const readQuality = (raw: unknown): SavedQuality => {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw).flatMap(([printer, trays]) => (
    trays && typeof trays === 'object' ? [[printer, Object.fromEntries(Object.entries(trays).filter((entry): entry is [string, string] => isText(entry[1])))]] : []
  )));
};

export class TramInStore {
  readonly settings: StationSettings;
  private readonly settingsFile: string;
  private readonly jobsDir: string;

  constructor(dataDir: string) {
    this.settingsFile = path.join(dataDir, 'tram-in.json');
    this.jobsDir = path.join(dataDir, 'tram-in');
    const saved = (readJson(this.settingsFile) ?? {}) as Partial<StationSettings>;
    this.settings = {
      code: isText(saved.code) ? saved.code : '',
      machine: isText(saved.machine) && JOB_ID.test(saved.machine) ? saved.machine : randomUUID(),
      enabled: saved.enabled !== false,
      tray: isTramInPaper(saved.tray) ? saved.tray : 'A4',
      printer: isText(saved.printer) ? saved.printer : '',
      pageSize: saved.pageSize === 'printer' ? 'printer' : 'job',
      quality: readQuality(saved.quality),
      settled: Array.isArray(saved.settled) ? saved.settled.filter((id) => isText(id) && JOB_ID.test(id)) : [],
    };
  }

  saveSettings(): void {
    try {
      writeJson(this.settingsFile, this.settings);
    } catch (error) {
      console.error('[Trạm in] Không lưu được cài đặt', error);
    }
  }

  jobDir(id: string): string {
    return path.join(this.jobsDir, id);
  }

  /** Ảnh của bản in đã tải đủ chưa: tải vào thư mục tạm, xong mới đổi sang tên thật */
  hasFiles(id: string): boolean {
    return fs.existsSync(this.jobDir(id));
  }

  /** Phải ghi được trước khi in, nên lỗi thì ném ra để không in */
  saveJob(job: PrintedJob): void {
    writeJson(path.join(this.jobDir(job.id), JOB_FILE), job);
  }

  forgetJob(id: string): void {
    fs.rmSync(path.join(this.jobDir(id), JOB_FILE), { force: true });
  }

  async removeJob(id: string): Promise<void> {
    await fs.promises.rm(this.jobDir(id), { recursive: true, force: true }).catch((error) => console.error('[Trạm in] Không xoá được bản cũ', error));
  }

  /** Đọc các bản đã in, mới nhất trước. Thư mục tải dở hoặc chỉ để xem trước thì xoá. */
  loadJobs(): PrintedJob[] {
    const names = fs.existsSync(this.jobsDir) ? fs.readdirSync(this.jobsDir) : [];
    return names.flatMap((name): PrintedJob[] => {
      const dir = path.join(this.jobsDir, name);
      const raw = JOB_ID.test(name) ? readJson(path.join(dir, JOB_FILE)) as Partial<PrintedJob> | null : null;
      const bo = raw ? parseLayout(raw.bo) : null;
      if (!raw || !bo) {
        fs.rmSync(dir, { recursive: true, force: true });
        return [];
      }
      return [{
        id: name,
        ten: isText(raw.ten) ? raw.ten : '',
        luc: Number(raw.luc) || 0,
        bo,
        dai: Number(raw.dai) || 0,
        printer: isText(raw.printer) ? raw.printer : '',
        downloadSeconds: raw.downloadSeconds,
        printSeconds: raw.printSeconds,
        unsure: raw.unsure !== false,
      }];
    }).sort((a, b) => b.luc - a.luc);
  }
}
