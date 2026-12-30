import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { optionId, readOptions } from '../../electron/printSchema';
import type { PrintFeature } from '../../electron/printSchema';

/** Máy in có sẵn trên Windows, ưu tiên máy in ảo của Windows. Bài này chỉ đọc và đặt lại cài đặt, không gửi bản in nào. */
const findPrinter = (): string | undefined => {
  if (process.platform !== 'win32') return undefined;
  const names = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance Win32_Printer).Name'], { encoding: 'utf8' })
    .split(/\r?\n/).map((name) => name.trim()).filter(Boolean);
  console.log(`Máy in trên máy này: ${names.join(', ') || 'không có'}`);
  return names.find((name) => /Microsoft (Print to PDF|XPS)/.test(name)) ?? names[0];
};
const printer = findPrinter();

describe('Trạm in: đọc và đổi cài đặt máy in qua driver Windows', () => {
  it.runIf(printer)('đọc khối cài đặt, đọc lựa chọn của driver, đổi rồi trả lại như cũ', async () => {
    const driver = await import('../../electron/windowsPrinter');
    const name = printer as string;
    const original = driver.readDevMode(name);
    expect(original.length).toBeGreaterThan(100);
    try {
      const { capabilities, ticket } = driver.describePrinter(name, original);
      expect(capabilities).toContain('PrintCapabilities');
      expect(ticket).toContain('PrintTicket');
      for (const feature of ['PageMediaType', 'PageOutputQuality'] as PrintFeature[]) {
        const options = readOptions(capabilities, feature);
        console.log(`${feature}: ${options.map((option) => option.label).join(', ') || 'máy in này không có'}`);
        for (const option of options.slice(0, 2)) {
          const changed = driver.changeDevMode(name, original, feature, option);
          const [now] = readOptions(driver.describePrinter(name, changed).ticket, feature);
          expect(optionId(now)).toBe(optionId(option));
        }
      }
    } finally {
      driver.applyDevMode(name, original);
    }
  }, 60_000);
});
