// Kiểu dữ liệu máy in và lệnh in của app Nhắc việc (rút từ src/lib/types.ts của repo appnhacviec).
// printCrypto.ts và slip.ts trong thư mục này chép NGUYÊN VĂN từ repo đó: sửa ở đó trước rồi chép sang, đừng sửa riêng ở đây.

/** Nội dung đã mã hoá (ECDH P-256 + HKDF-SHA256 + AES-GCM) */
export interface Sealed {
  v: 1;
  epk: { x: string; y: string };
  salt: string;
  iv: string;
  ct: string;
}

export interface PrintJob {
  id: string;
  printerId: string;
  kind: string;
  createdByName: string;
  createdAt: number;
  /** Máy in trên laptop người in chọn (trống: máy in mặc định của laptop) */
  osPrinter?: string;
  status: 'queued' | 'printing' | 'done' | 'error';
  enc?: Sealed;
}
