// Windows: giữ cài đặt của máy in (loại giấy, chất lượng, không viền...) cho riêng trạm in. Chuyển từ app Trạm in PhotoGif 1.1.0.
// Windows để các cài đặt này trong một khối DEVMODE của driver. App cất nguyên khối đó rồi nạp lại trước mỗi lần in, nên ai đổi
// cài đặt trong Windows thì bản in của trạm vẫn như cũ. Chỉ động tới cài đặt của người dùng hiện tại, không cần quyền quản trị.
// File này chỉ được nạp trên Windows (import động trong printerQuality.ts): koffi không có trong bản Mac.
import { execFile } from 'node:child_process';
import koffi from 'koffi';
import { buildTicket } from './printSchema';
import type { PrintFeature, SchemaOption } from './printSchema';

type Handle = unknown;

const winspool = koffi.load('winspool.drv');
const prntvpt = koffi.load('prntvpt.dll');
const shlwapi = koffi.load('shlwapi.dll');
const oleaut = koffi.load('oleaut32.dll');
const ole = koffi.load('ole32.dll');

koffi.struct('PRINTER_INFO_9W', { pDevMode: 'void *' });
const OpenPrinter = winspool.func('int __stdcall OpenPrinterW(str16 name, _Out_ void **h, void *defaults)');
const ClosePrinter = winspool.func('int __stdcall ClosePrinter(void *h)');
const DocumentProperties = winspool.func('int __stdcall DocumentPropertiesW(void *hwnd, void *h, str16 name, void *out, void *in, uint32_t mode)');
const SetPrinter = winspool.func('int __stdcall SetPrinterW(void *h, uint32_t level, PRINTER_INFO_9W *info, uint32_t command)');
const PTOpenProvider = prntvpt.func('int32_t __stdcall PTOpenProvider(str16 name, uint32_t version, _Out_ void **h)');
const PTCloseProvider = prntvpt.func('int32_t __stdcall PTCloseProvider(void *h)');
const PTReleaseMemory = prntvpt.func('int32_t __stdcall PTReleaseMemory(void *p)');
const PTGetPrintCapabilities = prntvpt.func('int32_t __stdcall PTGetPrintCapabilities(void *h, void *ticket, void *out, _Out_ void **error)');
const PTConvertDevModeToPrintTicket = prntvpt.func('int32_t __stdcall PTConvertDevModeToPrintTicket(void *h, uint32_t size, void *devMode, int scope, void *out)');
const PTMergeAndValidatePrintTicket = prntvpt.func('int32_t __stdcall PTMergeAndValidatePrintTicket(void *h, void *base, void *delta, int scope, void *out, _Out_ void **error)');
const PTConvertPrintTicketToDevMode = prntvpt.func('int32_t __stdcall PTConvertPrintTicketToDevMode(void *h, void *ticket, int baseType, int scope, _Out_ uint32_t *size, _Out_ void **devMode, _Out_ void **error)');
const SHCreateMemStream = shlwapi.func('void * __stdcall SHCreateMemStream(void *p, uint32_t size)');
const IStreamReset = shlwapi.func('int32_t __stdcall IStream_Reset(void *s)');
const IStreamSize = shlwapi.func('int32_t __stdcall IStream_Size(void *s, _Out_ uint64_t *size)');
const IStreamRead = shlwapi.func('int32_t __stdcall IStream_Read(void *s, void *p, uint32_t size)');
const CoInitializeEx = ole.func('int32_t __stdcall CoInitializeEx(void *p, uint32_t mode)');
const CoUninitialize = ole.func('void __stdcall CoUninitialize()');
const SysFreeString = oleaut.func('void __stdcall SysFreeString(void *s)');
const ReleaseStream = koffi.proto('uint32_t __stdcall ReleaseStream(void *s)');

const JOB_SCOPE = 2; // kPTJobScope
const DM_OUT_BUFFER = 2;
const DM_IN_BUFFER = 8;
const IDOK = 1;

const check = (result: number, name: string): void => {
  if (result < 0) throw new Error(`${name} 0x${(result >>> 0).toString(16)}`);
};
const checkWithMessage = (result: number, message: Handle[], name: string): void => {
  if (message[0]) SysFreeString(message[0]);
  check(result, name);
};

const withPrinter = <T>(name: string, use: (h: Handle) => T): T => {
  const h: Handle[] = [null];
  if (!OpenPrinter(name, h, null) || !h[0]) throw new Error('không mở được máy in');
  try {
    return use(h[0]);
  } finally {
    ClosePrinter(h[0]);
  }
};

const withProvider = <T>(name: string, use: (h: Handle) => T): T => {
  const com = CoInitializeEx(null, 2) as number;
  try {
    const h: Handle[] = [null];
    check(PTOpenProvider(name, 1, h), 'PTOpenProvider');
    try {
      return use(h[0]);
    } finally {
      PTCloseProvider(h[0]);
    }
  } finally {
    if (com >= 0) CoUninitialize();
  }
};

/** `contents`: nội dung ban đầu của từng luồng, null là luồng trống */
const withStreams = <T>(contents: (string | null)[], use: (...streams: Handle[]) => T): T => {
  const streams: Handle[] = [];
  try {
    for (const content of contents) {
      const bytes = content === null ? null : Buffer.from(content, 'utf8');
      const stream = SHCreateMemStream(bytes, bytes ? bytes.length : 0);
      if (!stream) throw new Error('hết bộ nhớ');
      streams.push(stream);
    }
    return use(...streams);
  } finally {
    // IUnknown::Release là hàm thứ ba trong bảng hàm của đối tượng COM
    for (const stream of streams) {
      const vtable = koffi.decode(stream, 'void *');
      koffi.call(koffi.decode(vtable, 2 * koffi.sizeof('void *'), 'void *'), ReleaseStream, stream);
    }
  }
};

const readStream = (stream: Handle): string => {
  const size = [0];
  check(IStreamSize(stream, size), 'IStream_Size');
  const bytes = Buffer.alloc(Number(size[0]));
  check(IStreamReset(stream), 'IStream_Reset');
  if (bytes.length) check(IStreamRead(stream, bytes, bytes.length), 'IStream_Read');
  return bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.toString('utf16le', 2) : bytes.toString('utf8').replace(/^\ufeff/, '');
};

/** Driver tự điền và sửa cho hợp lệ. Không có `input` thì lấy cài đặt đang dùng trong Windows. */
const validate = (h: Handle, name: string, input: Buffer | null = null): Buffer => {
  const size = DocumentProperties(null, h, name, null, null, 0) as number;
  if (size < 100) throw new Error('DocumentProperties');
  const output = Buffer.alloc(size * 2 + 8192);
  let source: Buffer | null = null;
  if (input) {
    source = Buffer.alloc(input.length + 8192);
    input.copy(source);
  }
  if (DocumentProperties(null, h, name, output, source, source ? DM_OUT_BUFFER | DM_IN_BUFFER : DM_OUT_BUFFER) !== IDOK) throw new Error('DocumentProperties');
  const used = output.readUInt16LE(68) + output.readUInt16LE(70); // dmSize + dmDriverExtra
  return Buffer.from(output.subarray(0, Math.min(size, used || size)));
};

export const readDevMode = (name: string): Buffer => withPrinter(name, (h) => validate(h, name));

/** Đặt làm cài đặt đang dùng của người dùng hiện tại. Trả về khối driver đã sửa cho hợp lệ. */
export const applyDevMode = (name: string, devMode: Buffer): Buffer => withPrinter(name, (h) => {
  const next = validate(h, name, devMode);
  if (next.equals(validate(h, name))) return next;
  if (!SetPrinter(h, 9, { pDevMode: next }, 0)) throw new Error('SetPrinter');
  return next;
});

const ticketOf = (h: Handle, devMode: Buffer): string => withStreams([null], (out) => {
  check(PTConvertDevModeToPrintTicket(h, devMode.length, devMode, JOB_SCOPE, out), 'PTConvertDevModeToPrintTicket');
  return readStream(out);
});

/** capabilities: XML mọi lựa chọn của máy in; ticket: XML lựa chọn đang có trong `devMode` */
export const describePrinter = (name: string, devMode: Buffer): { capabilities: string; ticket: string } => withProvider(name, (h) => {
  const ticket = ticketOf(h, devMode);
  const capabilities = withStreams([ticket, null], (input, out) => {
    const message: Handle[] = [null];
    checkWithMessage(PTGetPrintCapabilities(h, input, out, message), message, 'PTGetPrintCapabilities');
    return readStream(out);
  });
  return { capabilities, ticket };
});

export const changeDevMode = (name: string, devMode: Buffer, feature: PrintFeature, option: Pick<SchemaOption, 'ns' | 'name'>): Buffer => {
  // Nạp khối đang giữ trước, để các cài đặt riêng của driver được giữ làm nền
  const base = applyDevMode(name, devMode);
  const next = withProvider(name, (h) => withStreams([ticketOf(h, base), buildTicket([{ feature, option }]), null], (current, delta, merged) => {
    const message: Handle[] = [null];
    checkWithMessage(PTMergeAndValidatePrintTicket(h, current, delta, JOB_SCOPE, merged, message), message, 'PTMergeAndValidatePrintTicket');
    check(IStreamReset(merged), 'IStream_Reset');
    const size = [0];
    const output: Handle[] = [null];
    const convertMessage: Handle[] = [null];
    checkWithMessage(PTConvertPrintTicketToDevMode(h, merged, 0, JOB_SCOPE, size, output, convertMessage), convertMessage, 'PTConvertPrintTicketToDevMode');
    try {
      return Buffer.from(koffi.decode(output[0], koffi.array('uint8_t', size[0], 'Typed')) as Uint8Array);
    } finally {
      PTReleaseMemory(output[0]);
    }
  }));
  return applyDevMode(name, next);
};

/** Mở bảng cài đặt của hãng, chờ người dùng đóng rồi đọc lại */
export const openPreferences = (name: string): Promise<Buffer> => new Promise((resolve, reject) => {
  execFile('rundll32.exe', ['printui.dll,PrintUIEntry', '/e', '/n', name], { windowsHide: false }, (error) => {
    if (error) {
      reject(error);
      return;
    }
    try {
      resolve(readDevMode(name));
    } catch (failure) {
      reject(failure as Error);
    }
  });
});
