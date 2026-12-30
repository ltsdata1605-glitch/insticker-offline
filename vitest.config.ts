import { defineConfig } from 'vitest/config';

export default defineConfig({
  // original-fs chỉ có trong Electron; bài test chạy bằng Node dùng fs thường
  resolve: { alias: { 'original-fs': 'node:fs' } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts'],
    css: false,
  },
});
