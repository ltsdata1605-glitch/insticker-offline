import { session } from 'electron';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { JOB_ID, parseQueue } from './tramInModel';
import type { QueuedJob } from './tramInModel';

/**
 * Máy chủ trạm in (Cloudflare Worker, repo Checkinphotobook, thư mục may-chu-in/): điện thoại gửi bản in lên, máy in ở cửa hàng
 * lấy về. Chỉ đi tới đúng địa chỉ này, qua phiên mạng riêng trong main process (giao diện vẫn bị chặn mạng).
 * Bài kiểm thử đặt STICKER_TRAMIN_BASE (http://127.0.0.1:...) để không ra mạng.
 */
const TRAM_IN_BASE = 'https://tram-in.lts-truongson.workers.dev';
/** Máy chủ chỉ nhận yêu cầu ghi nguồn là trang của app PhotoGif 910. Quyền dùng vẫn do mã nhân viên quyết định. */
const SITE_ORIGIN = 'https://ltsdata1605-glitch.github.io';
const PARTITION = 'tram-in-may-chu';
const PARALLEL_PARTS = 4;
const TIMEOUT_MS = 60_000;
/** Phần tải trước nằm trong bộ nhớ (mỗi phần nhiều nhất 1,5 MB) nên có giới hạn; phần vượt mức thì tải sau như thường */
const MAX_EARLY_PARTS = 64;
/** Điện thoại gửi sẵn ảnh mà lâu không bấm In thì bỏ, máy chủ cũng xoá sau 30 phút */
const EARLY_KEEP_MS = 35 * 60_000;

/** `status` 0: không kết nối được; 401: mã nhân viên sai; 404: bản in không còn; 409: máy khác đang in */
export class TramInApiError extends Error {
  constructor(readonly status: number, text: string) {
    super(text);
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Chạy vài việc một lúc, giữ thứ tự kết quả */
const inParallel = async <T>(count: number, limit: number, work: (index: number) => Promise<T>): Promise<T[]> => {
  const results: T[] = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, count) }, async () => {
    while (next < count) {
      const index = next;
      next += 1;
      results[index] = await work(index);
    }
  }));
  return results;
};

export class TramInApi {
  private readonly base: string;
  private readonly network = session.fromPartition(PARTITION);
  private readonly early = new Map<string, { at: number; parts: Map<number, Promise<Buffer | null>> }>();
  code = '';
  /** Mã riêng của máy này, để máy chủ biết máy nào đang giữ bản in */
  machine = '';

  constructor(isTest: boolean) {
    const mock = process.env.STICKER_TRAMIN_BASE;
    this.base = isTest && mock && /^http:\/\/127\.0\.0\.1:\d+$/.test(mock) ? mock : TRAM_IN_BASE;
    this.network.webRequest.onBeforeSendHeaders((details, callback) => {
      callback({ requestHeaders: { ...details.requestHeaders, Origin: SITE_ORIGIN } });
    });
  }

  /** Lỗi mạng hoặc máy chủ bận thì thử lại tới `tries` lần */
  private async call(route: string, options: { method?: 'GET' | 'POST' | 'DELETE'; code?: string } = {}, tries = 1): Promise<Response> {
    const url = `${this.base}${route}`;
    for (let attempt = 1; ; attempt += 1) {
      let status = 0;
      try {
        const response = await this.network.fetch(url, {
          method: options.method ?? 'GET',
          headers: { 'x-ma': encodeURIComponent(options.code ?? this.code), 'x-may': this.machine },
          signal: AbortSignal.timeout(TIMEOUT_MS),
          cache: 'no-store',
          redirect: 'error',
        });
        if (response.ok) return response;
        status = response.status;
        await response.body?.cancel();
      } catch {
        status = 0;
      }
      const worthRetry = status === 0 || status === 429 || (status >= 500 && status !== 507);
      if (attempt >= tries || !worthRetry) throw new TramInApiError(status, status ? `Máy chủ trạm in trả về ${status}` : 'Không kết nối được máy chủ trạm in');
      await sleep(status === 429 ? 8000 : 800 * attempt);
    }
  }

  async checkCode(code: string): Promise<void> {
    await (await this.call('/tt', { code })).body?.cancel();
  }

  async queue(): Promise<QueuedJob[]> {
    const list = parseQueue(await (await this.call('/viec', {}, 2)).json());
    if (!list) throw new TramInApiError(0, 'Máy chủ trả về dữ liệu lạ');
    return list;
  }

  /** Giữ bản in cho máy này trong 3 phút, để máy khác không in trùng */
  async claim(id: string): Promise<void> {
    await (await this.call(`/viec/${id}/nhan`, { method: 'POST' }, 3)).body?.cancel();
  }

  /** Xoá khỏi máy chủ. Bản đã được xoá trước đó cũng coi là xong. */
  async remove(id: string, tries = 3): Promise<void> {
    try {
      await (await this.call(`/viec/${id}`, { method: 'DELETE' }, tries)).body?.cancel();
    } catch (error) {
      if (!(error instanceof TramInApiError) || error.status !== 404) throw error;
    }
  }

  private async part(id: string, index: number, tries: number): Promise<Buffer> {
    return Buffer.from(await (await this.call(`/viec/${id}/${index}`, {}, tries)).arrayBuffer());
  }

  /** Tải trước một phần vừa lên tới máy chủ, trong lúc điện thoại còn gửi các phần khác hoặc chưa bấm In */
  fetchEarly(id: unknown, index: unknown): void {
    if (typeof id !== 'string' || !JOB_ID.test(id) || typeof index !== 'number' || !Number.isInteger(index) || index < 0) return;
    const count = [...this.early.values()].reduce((sum, job) => sum + job.parts.size, 0);
    const job = this.early.get(id) ?? { at: Date.now(), parts: new Map<number, Promise<Buffer | null>>() };
    if (count >= MAX_EARLY_PARTS || job.parts.has(index)) return;
    this.early.set(id, job);
    job.parts.set(index, this.part(id, index, 2).catch(() => null));
  }

  hasEarly(id: string): boolean {
    return this.early.has(id);
  }

  dropEarly(id: string): void {
    this.early.delete(id);
  }

  dropOldEarly(): void {
    for (const [id, job] of this.early) if (Date.now() - job.at > EARLY_KEEP_MS) this.early.delete(id);
  }

  dropAllEarly(): void {
    this.early.clear();
  }

  /** Tải các ảnh của bản in vào `dir`, tên tệp là số thứ tự ảnh */
  async download(job: QueuedJob, dir: string, onProgress: (ratio: number) => void): Promise<void> {
    let finished = 0;
    const early = this.early.get(job.id)?.parts;
    this.early.delete(job.id);
    const parts = await inParallel(job.phan, PARALLEL_PARTS, async (index) => {
      const part = (await early?.get(index)) ?? await this.part(job.id, index, 4);
      finished += 1;
      onProgress(finished / job.phan);
      return part;
    });
    const all = Buffer.concat(parts);
    if (all.length !== job.dai) throw new TramInApiError(0, 'Bản in tải về không đủ');
    await fs.mkdir(dir, { recursive: true });
    let offset = 0;
    for (const [index, image] of job.bo.anh.entries()) {
      await fs.writeFile(path.join(dir, String(index)), all.subarray(offset, offset + image.dai));
      offset += image.dai;
    }
  }

  /** Mở kênh nhận tin báo. Vé dùng một lần, nên mỗi lần nối lại phải xin vé mới. */
  async openSocket(): Promise<WebSocket> {
    const { ve } = await (await this.call('/ve', { method: 'POST' })).json() as { ve?: unknown };
    if (typeof ve !== 'string') throw new TramInApiError(0, 'Máy chủ trả về dữ liệu lạ');
    const url = `${this.base.replace(/^http/, 'ws')}/nghe?ve=${encodeURIComponent(ve)}`;
    // WebSocket của Node (main process) cho đặt đầu mục Origin, kiểu khai báo của DOM thì không có tham số này
    const Socket = WebSocket as unknown as new (url: string, options: { headers: Record<string, string> }) => WebSocket;
    return new Socket(url, { headers: { origin: SITE_ORIGIN } });
  }
}
