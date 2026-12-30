// Biên dịch main process và preload thành CommonJS (preload chạy sandbox bắt buộc CommonJS).
import { build } from 'esbuild';
import fs from 'node:fs';

const common = {
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron', 'original-fs', 'koffi'], // koffi là thư viện gốc, chỉ có trong bản Windows
  sourcemap: false,
  logLevel: 'warning',
};

await build({ ...common, entryPoints: ['electron/main.ts'], outfile: 'dist-electron/main.cjs' });
await build({ ...common, entryPoints: ['electron/preload.ts'], outfile: 'dist-electron/preload.cjs' });
await build({ ...common, entryPoints: ['electron/cauNoi/enginePreload.ts'], outfile: 'dist-electron/cau-noi-in-preload.cjs' });

// Cửa sổ ẩn Cầu nối in (cau-noi-in/): trang riêng, không nằm trong bản dựng giao diện của Vite. Phông của phiếu nhúng thẳng vào tệp JS.
fs.mkdirSync('dist-electron/cau-noi-in', { recursive: true });
await build({
  bundle: true,
  platform: 'browser',
  target: 'chrome130',
  format: 'iife',
  minify: true,
  loader: { '.woff2': 'dataurl' },
  logLevel: 'warning',
  entryPoints: ['cau-noi-in/engine.ts'],
  outfile: 'dist-electron/cau-noi-in/engine.js',
});
fs.copyFileSync('cau-noi-in/index.html', 'dist-electron/cau-noi-in/index.html');
