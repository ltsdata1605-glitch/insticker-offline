import { createHash, randomUUID } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Duplex } from 'node:stream';
import zlib from 'node:zlib';

// Máy chủ trạm in giả, cùng cách nói chuyện với bản thật (repo Checkinphotobook, may-chu-in/): danh sách, giữ bản, tải từng phần, xoá,
// kênh báo tin WebSocket.

export const CODE = 'ma-910';
const PART_BYTES = 40_000;

export const png = (width: number, height: number, [r, g, b]: [number, number, number]): Buffer => {
  const row = Buffer.alloc(1 + width * 3);
  const rows = Array.from({ length: height }, (_, y) => {
    const line = Buffer.from(row);
    const light = 0.6 + (0.4 * y) / height;
    for (let x = 0; x < width; x += 1) line.set([r * light, g * light, b * light], 1 + x * 3);
    return line;
  });
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 0 })), chunk('IEND', Buffer.alloc(0))]);
};

interface MockJob {
  id: string;
  tao: number;
  ten: string;
  bo: unknown;
  data: Buffer;
  holder?: string;
  /** Điện thoại đã gửi ảnh nhưng chưa bấm In */
  draft?: boolean;
}

export const makeJob = (ten: string, paper: [number, number], colors: [number, number, number][], loai = 'Ảnh lẻ'): MockJob => {
  const images = colors.map((color) => png(120, 180, color));
  const [w, h] = paper;
  return {
    id: randomUUID(),
    tao: Date.now(),
    ten,
    bo: {
      giay: paper,
      vien: false,
      loai,
      anh: images.map((image) => ({ w: 120, h: 180, dai: image.length })),
      trang: images.map((_image, x) => [{ x, l: 0, t: 0, w, h, xoay: false }]),
    },
    data: Buffer.concat(images),
  };
};

const describe = ({ data, holder, draft: _draft, ...job }: MockJob, machine: string) => ({
  ...job, dai: data.length, phan: Math.ceil(data.length / PART_BYTES), ban: Boolean(holder && holder !== machine),
});

const textFrame = (text: string): Buffer => {
  const body = Buffer.from(text);
  const head = body.length < 126 ? [body.length] : [126, body.length >> 8, body.length & 0xff];
  return Buffer.concat([Buffer.from([0x81, ...head]), body]);
};

export const startRelay = async () => {
  const jobs: MockJob[] = [];
  const calls: string[] = [];
  const sockets = new Set<Duplex>();
  const state = { code: CODE, down: false, failDelete: false, downloads: 0 };
  const server = http.createServer((req, res) => {
    const route = (req.url ?? '/').split('?')[0];
    calls.push(`${req.method} ${route}`);
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (state.down) return send(503, { loi: 'bao tri' });
    if (req.headers.origin !== 'https://ltsdata1605-glitch.github.io') return send(403, { loi: 'nguon' });
    if (decodeURIComponent(String(req.headers['x-ma'] ?? '')) !== state.code) return send(401, { loi: 'ma' });
    const machine = String(req.headers['x-may'] ?? '');
    if (route === '/tt') return send(200, { mo: true, cho: jobs.length });
    if (route === '/ve') return send(200, { ve: 'mot-lan' });
    if (route === '/viec') {
      return send(200, { viec: jobs.filter((job) => !job.draft).map((job) => describe(job, machine)) });
    }
    const [, id, rest] = route.match(/^\/viec\/([0-9a-f-]{36})(?:\/(\w+))?$/) ?? [];
    const job = jobs.find((item) => item.id === id);
    if (!job) return send(404, { loi: 'khong co' });
    if (req.method === 'DELETE') {
      if (state.failDelete) return send(503, { loi: 'bao tri' });
      jobs.splice(jobs.indexOf(job), 1);
      return send(200, { ok: true });
    }
    if (job.holder && job.holder !== machine) return send(409, { loi: 'may khac' });
    if (rest === 'nhan') {
      job.holder = machine;
      return send(200, { ok: true });
    }
    state.downloads += 1;
    const from = Number(rest) * PART_BYTES;
    res.writeHead(200, { 'content-type': 'application/octet-stream' });
    res.end(job.data.subarray(from, from + PART_BYTES));
    return undefined;
  });
  server.on('upgrade', (req, socket: Duplex) => {
    if (!req.url?.startsWith('/nghe?ve=mot-lan') || req.headers.origin !== 'https://ltsdata1605-glitch.github.io') {
      socket.destroy();
      return;
    }
    const accept = createHash('sha1').update(`${req.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    sockets.add(socket);
    // Khung đóng (mã 8) hoặc app thoát: đóng hẳn kênh
    socket.on('data', (data: Buffer) => { if ((data[0] & 0x0f) === 8) socket.destroy(); });
    socket.on('end', () => socket.destroy());
    socket.on('error', () => undefined);
    socket.on('close', () => sockets.delete(socket));
  });
  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  const tell = (news: object) => sockets.forEach((socket) => socket.write(textFrame(JSON.stringify(news))));
  return {
    base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    jobs,
    calls,
    state,
    sockets,
    /** Điện thoại gửi một bản in */
    add: (job: MockJob) => {
      jobs.push(job);
      tell({ moi: job.id });
      return job;
    },
    /** Điện thoại gửi sẵn ảnh trong lúc người dùng còn xem, báo `parts` phần đầu đã lên. Trả về tổng số phần. */
    sendEarly: (job: MockJob, parts = Infinity) => {
      jobs.push(Object.assign(job, { draft: true }));
      const total = Math.ceil(job.data.length / PART_BYTES);
      for (let index = 0; index < Math.min(total, parts); index += 1) tell({ co: [job.id, index] });
      return total;
    },
    /** Người dùng bấm In bản đã gửi sẵn */
    press: (job: MockJob) => {
      job.draft = false;
      tell({ moi: job.id, viec: describe(job, '') });
    },
    /** Điện thoại huỷ một bản in */
    cancel: (id: string) => {
      jobs.splice(jobs.findIndex((job) => job.id === id), 1);
      tell({ xoa: id });
    },
    dropSockets: () => sockets.forEach((socket) => socket.destroy()),
    stop: () => {
      sockets.forEach((socket) => socket.destroy());
      server.closeAllConnections();
      return new Promise((resolve) => { server.close(resolve); });
    },
  };
};
