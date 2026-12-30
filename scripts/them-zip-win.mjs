// electron-builder chỉ ghi bộ cài .exe vào latest.yml. Bản Windows giải nén từ file zip tự cập nhật bằng tệp zip, nên thêm tệp zip
// vào cuối danh sách: máy đã cài (mọi phiên bản) vẫn lấy tệp .exe. Chạy: node scripts/them-zip-win.mjs <thư mục bộ cài>
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] ?? 'release';
const feedFile = path.join(dir, 'latest.yml');
const feed = fs.readFileSync(feedFile, 'utf8').replace(/\r\n/g, '\n');
const version = feed.match(/^version:\s*(\S+)/m)?.[1];
const zips = fs.readdirSync(dir).filter((name) => name.endsWith(`-${version}-win-x64.zip`));
if (zips.length !== 1) throw new Error(`Cần đúng một tệp zip Windows bản ${version} trong ${dir}, đang có ${zips.length}`);
const [zip] = zips;
if (feed.includes(`url: ${zip}`)) {
  console.log(`latest.yml đã có ${zip}`);
} else {
  const data = fs.readFileSync(path.join(dir, zip));
  const entry = `  - url: ${zip}\n    sha512: ${createHash('sha512').update(data).digest('base64')}\n    size: ${data.length}\n`;
  // Chèn ngay sau danh sách files, trước dòng path
  const next = feed.replace(/^path:/m, `${entry}path:`);
  if (next === feed) throw new Error('latest.yml không có dòng path, khuôn của electron-builder đã đổi');
  fs.writeFileSync(feedFile, next);
  console.log(`Đã thêm ${zip} vào latest.yml`);
}
