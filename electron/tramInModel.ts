// Trạm in: phần tính toán, không đụng Electron, mạng hay ổ đĩa để kiểm thử được. Giao diện cũng dùng chung file này.
// Bản in do app PhotoGif 910 trên điện thoại gửi lên máy chủ trạm in (repo Checkinphotobook, thư mục may-chu-in/).
import type { TramInPaper, TramInPreviewImage } from './contract';

export const TRAM_IN_PAPERS: readonly { id: TramInPaper; label: string; mm: readonly [number, number] }[] = [
  { id: 'A4', label: 'A4', mm: [210, 297] },
  { id: '10x15', label: '10 × 15', mm: [101.6, 152.4] },
  { id: '13x18', label: '13 × 18', mm: [127, 177.8] },
  { id: 'A5', label: 'A5', mm: [148.5, 210] },
  { id: 'A6', label: 'A6', mm: [105, 148.5] },
];

export const isTramInPaper = (value: unknown): value is TramInPaper => TRAM_IN_PAPERS.some((paper) => paper.id === value);

/** Khổ có tên trùng với kích thước (mm), lệch dưới 1,5 mm vẫn tính là trùng */
export const paperOf = (mm: readonly number[]): TramInPaper | null =>
  TRAM_IN_PAPERS.find((paper) => Math.abs(paper.mm[0] - mm[0]) < 1.5 && Math.abs(paper.mm[1] - mm[1]) < 1.5)?.id ?? null;

export const paperLabel = (mm: readonly number[]): string =>
  TRAM_IN_PAPERS.find((paper) => paper.id === paperOf(mm))?.label ?? `${Math.round(mm[0])} × ${Math.round(mm[1])} mm`;

/** Một ảnh đặt trên tờ giấy. Vị trí và kích thước tính bằng mm; `xoay` là ảnh nằm ngang xoay cho khớp tờ giấy đứng. */
export interface PlacedImage {
  x: number;
  l: number;
  t: number;
  w: number;
  h: number;
  xoay: boolean;
}

export interface JobLayout {
  giay: [number, number];
  /** Kẻ viền mảnh quanh từng ảnh để cắt */
  vien: boolean;
  loai: string;
  anh: { w: number; h: number; dai: number }[];
  trang: PlacedImage[][];
}

/** Một bản in đang chờ trên máy chủ */
export interface QueuedJob {
  id: string;
  tao: number;
  ten: string;
  bo: JobLayout;
  /** Số phần phải tải, tổng số byte */
  phan: number;
  dai: number;
  /** Máy khác đang in bản này */
  ban: boolean;
}

/** Mã bản in dùng làm tên thư mục nên chỉ nhận đúng dạng UUID */
export const JOB_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

const inRange = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && value >= min && value <= max;
const isIndex = (value: unknown, max: number): value is number => Number.isInteger(value) && inRange(value, 0, max);
const text = (value: unknown, max: number): string => (typeof value === 'string' ? value.slice(0, max) : '');

export const parseLayout = (raw: unknown): JobLayout | null => {
  const bo = raw as Partial<JobLayout> | null;
  const { giay, anh, trang } = bo ?? {};
  if (!Array.isArray(giay) || giay.length !== 2 || !giay.every((side) => inRange(side, 40, 500))) return null;
  if (!Array.isArray(anh) || !anh.length || !anh.every((x) => inRange(x?.w, 1, 30_000) && inRange(x?.h, 1, 30_000) && isIndex(x?.dai, 2 ** 30) && x.dai > 0)) return null;
  if (!Array.isArray(trang) || !trang.length) return null;
  const placed = (q: PlacedImage) => isIndex(q?.x, anh.length - 1) && ([q.l, q.t, q.w, q.h] as unknown[]).every((v) => inRange(v, -50, 600));
  if (!trang.every((page) => Array.isArray(page) && page.length > 0 && page.every(placed))) return null;
  return {
    giay: [giay[0], giay[1]],
    vien: bo?.vien === true,
    loai: text(bo?.loai, 40),
    anh: anh.map(({ w, h, dai }) => ({ w, h, dai })),
    trang: trang.map((page) => page.map((q) => ({ x: q.x, l: q.l, t: q.t, w: q.w, h: q.h, xoay: q.xoay === true }))),
  };
};

/** Danh sách máy chủ trả về. Bản hỏng thì bỏ qua, không làm hỏng cả danh sách. */
export const parseQueue = (raw: unknown): QueuedJob[] | null => {
  const list = (raw as { viec?: unknown } | null)?.viec;
  if (!Array.isArray(list)) return null;
  return list.flatMap((item): QueuedJob[] => {
    const bo = parseLayout(item?.bo);
    if (!bo || !JOB_ID.test(item?.id) || !isIndex(item?.phan, 10_000) || item.phan < 1 || !isIndex(item?.dai, 2 ** 30)) return [];
    if (bo.anh.reduce((sum, x) => sum + x.dai, 0) !== item.dai) return [];
    return [{ id: item.id, tao: Number(item.tao) || 0, ten: text(item.ten, 60), bo, phan: item.phan, dai: item.dai, ban: item.ban === true }];
  });
};

/** Bản được đưa lên đầu đứng trước (bấm sau đứng trên), còn lại theo giờ gửi như máy chủ trả về */
export const orderQueue = <T extends { id: string }>(queue: readonly T[], pinned: readonly string[]): T[] => {
  const top = pinned.flatMap((id) => queue.filter((job) => job.id === id));
  return [...top, ...queue.filter((job) => !pinned.includes(job.id))];
};

export interface PickRules {
  tray: TramInPaper;
  /** Người dùng đã bấm In: in kể cả khi khác khổ giấy trong khay */
  forced: ReadonlySet<string>;
  errors: ReadonlyMap<string, string>;
}

/** Bản in kế tiếp. Bản đang lỗi, bản máy khác đang in thì bỏ qua; bản đã bấm In đi trước. */
export const pickNext = (queue: readonly QueuedJob[], { tray, forced, errors }: PickRules): QueuedJob | null => {
  const ready = queue.filter((job) => !job.ban && !errors.has(job.id));
  return ready.find((job) => forced.has(job.id)) ?? ready.find((job) => paperOf(job.bo.giay) === tray) ?? null;
};

/** Máy in ảo (PDF, WPS, OneNote...) nhận bản in và báo xong mà không ra giấy */
const VIRTUAL_PRINTER = /pdf|xps|onenote|fax|wps|kingsoft|foxit|virtual|image writer|snagit|anydesk|teamviewer|ultraviewer/i;
export const isVirtualPrinter = (printer: { name: string; displayName: string }): boolean => VIRTUAL_PRINTER.test(`${printer.displayName} ${printer.name}`);

/** Vị trí ảnh theo phần trăm tờ giấy: xem trước và bản in dùng chung nên luôn giống nhau */
export const placeImage = (q: Omit<PlacedImage, 'x'>, [paperW, paperH]: readonly number[]): Omit<TramInPreviewImage, 'src'> => {
  const w = q.xoay ? q.h : q.w;
  const h = q.xoay ? q.w : q.h;
  return {
    left: ((q.l + q.w / 2) / paperW) * 100,
    top: ((q.t + q.h / 2) / paperH) * 100,
    width: (w / paperW) * 100,
    height: (h / paperH) * 100,
    rotated: q.xoay,
  };
};

/** Tờ in thấp hơn khổ giấy một chút, để máy in làm tròn cũng không đẻ thêm trang trắng */
const PAGE_SLACK_MM = 0.3;

/** Tài liệu in: mỗi tờ một trang, ảnh lấy theo số thứ tự ở cùng thư mục địa chỉ */
export const buildPrintHtml = (layout: Pick<JobLayout, 'giay' | 'vien' | 'trang'>): string => {
  const [w, h] = layout.giay;
  const pages = layout.trang.map((page) => {
    const images = page.map((q) => {
      const p = placeImage(q, layout.giay);
      return `<img src="${q.x}" alt="" style="left:${p.left}%;top:${p.top}%;width:${p.width}%;height:${p.height}%;transform:translate(-50%,-50%)${p.rotated ? ' rotate(-90deg)' : ''}">`;
    });
    return `<div class="to">${images.join('')}</div>`;
  });
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Trạm in</title><style>
@page{size:${w}mm ${h}mm;margin:0}html,body{margin:0;background:#fff}
.to{position:relative;overflow:hidden;width:${w}mm;height:${h - PAGE_SLACK_MM}mm;break-after:page}.to:last-child{break-after:auto}
img{position:absolute;max-width:none}${layout.vien ? 'img{outline:.3mm solid #bbb}' : ''}
</style></head><body>${pages.join('')}</body></html>`;
};

/** Tờ in thử: khung cách mép 1 cm, thước đo và dải màu để kiểm tra khổ giấy, tỉ lệ và mực */
export const buildTestHtml = (tray: TramInPaper): string => {
  const paper = TRAM_IN_PAPERS.find((item) => item.id === tray) ?? TRAM_IN_PAPERS[0];
  const [w, h] = paper.mm;
  const ruler = Math.min(100, Math.floor((w - 24) / 10) * 10);
  const left = (w - ruler) / 2;
  const y = h * 0.5;
  const ticks = Array.from({ length: ruler / 10 + 1 }, (_, i) => `M${left + i * 10} ${y}V${y - 5}`).join('');
  const colors = ['#e4002b', '#ff9f0a', '#ffd60a', '#157a3a', '#0071c5', '#7d3fa0'];
  const bars = colors.map((color, i) => `<rect x="${left + (i * ruler) / 6}" y="${y + 8}" width="${ruler / 6}" height="14" fill="${color}"/>`).join('');
  const svgH = h - PAGE_SLACK_MM;
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Trạm in: in thử</title><style>
@page{size:${w}mm ${h}mm;margin:0}html,body{margin:0;background:#fff}svg{display:block;width:${w}mm;height:${svgH}mm}text{font-family:"Segoe UI",system-ui,sans-serif;fill:#c4161c;text-anchor:middle}
</style></head><body><svg viewBox="0 0 ${w} ${svgH}"><rect x="10" y="10" width="${w - 20}" height="${h - 20}" fill="none" stroke="#c4161c" stroke-width=".5"/>
<text x="${w / 2}" y="${h * 0.3}" font-size="7" font-weight="600">Trạm in · Tools</text><text x="${w / 2}" y="${h * 0.3 + 9}" font-size="4">Khổ ${paper.label}. Vạch dưới đây dài đúng ${ruler / 10} cm.</text>
<path d="M${left} ${y}H${left + ruler}${ticks}" stroke="#c4161c" stroke-width=".5" fill="none"/>${bars}</svg></body></html>`;
};

/** Loại tệp ảnh theo các byte đầu (điện thoại gửi JPEG, ảnh thẻ có thể là PNG) */
export const imageType = (head: Uint8Array): string => {
  if (head[0] === 0x89 && head[1] === 0x50) return 'image/png';
  if (head[0] === 0x52 && head[1] === 0x49 && head[8] === 0x57) return 'image/webp';
  return 'image/jpeg';
};

/** Bản cũ quá 12 giờ, hoặc vượt tổng dung lượng, thì xoá khỏi máy. `done` xếp mới nhất trước. */
export const HISTORY_MS = 12 * 60 * 60 * 1000;
export const HISTORY_BYTES = 3 * 1024 ** 3;
export const expiredJobs = <T extends { luc: number; dai: number }>(done: readonly T[], now: number): T[] => {
  let total = 0;
  return done.filter((job) => {
    total += job.dai;
    return total > HISTORY_BYTES || job.luc < now - HISTORY_MS;
  });
};
