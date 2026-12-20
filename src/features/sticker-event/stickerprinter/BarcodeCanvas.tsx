import React, { useRef, useEffect } from 'react';

// Code128B encoding table
const CODE128B_START = 104;
const CODE128_STOP = 106;

const CODE128_PATTERNS: number[][] = [
  [2,1,2,2,2,2],[2,2,2,1,2,2],[2,2,2,2,2,1],[1,2,1,2,2,3],[1,2,1,3,2,2],
  [1,3,1,2,2,2],[1,2,2,2,1,3],[1,2,2,3,1,2],[1,3,2,2,1,2],[2,2,1,2,1,3],
  [2,2,1,3,1,2],[2,3,1,2,1,2],[1,1,2,2,3,2],[1,2,2,1,3,2],[1,2,2,2,3,1],
  [1,1,3,2,2,2],[1,2,3,1,2,2],[1,2,3,2,2,1],[2,2,3,2,1,1],[2,2,1,1,3,2],
  [2,2,1,2,3,1],[2,1,3,2,1,2],[2,2,3,1,1,2],[3,1,2,1,3,1],[3,1,1,2,2,2],
  [3,2,1,1,2,2],[3,2,1,2,2,1],[3,1,2,2,1,2],[3,2,2,1,1,2],[3,2,2,2,1,1],
  [2,1,2,1,2,3],[2,1,2,3,2,1],[2,3,2,1,2,1],[1,1,1,3,2,3],[1,3,1,1,2,3],
  [1,3,1,3,2,1],[1,1,2,3,1,3],[1,3,2,1,1,3],[1,3,2,3,1,1],[2,1,1,3,1,3],
  [2,3,1,1,1,3],[2,3,1,3,1,1],[1,1,2,1,3,3],[1,1,2,3,3,1],[1,3,2,1,3,1],
  [1,1,3,1,2,3],[1,1,3,3,2,1],[1,3,3,1,2,1],[3,1,3,1,2,1],[2,1,1,3,3,1],
  [2,3,1,1,3,1],[2,1,3,1,1,3],[2,1,3,3,1,1],[2,1,3,1,3,1],[3,1,1,1,2,3],
  [3,1,1,3,2,1],[3,3,1,1,2,1],[3,1,2,1,1,3],[3,1,2,3,1,1],[3,3,2,1,1,1],
  [3,1,4,1,1,1],[2,2,1,4,1,1],[4,3,1,1,1,1],[1,1,1,2,2,4],[1,1,1,4,2,2],
  [1,2,1,1,2,4],[1,2,1,4,2,1],[1,4,1,1,2,2],[1,4,1,2,2,1],[1,1,2,2,1,4],
  [1,1,2,4,1,2],[1,2,2,1,1,4],[1,2,2,4,1,1],[1,4,2,1,1,2],[1,4,2,2,1,1],
  [2,4,1,2,1,1],[2,2,1,1,1,4],[4,1,3,1,1,1],[2,4,1,1,1,2],[1,3,4,1,1,1],
  [1,1,1,2,4,2],[1,2,1,1,4,2],[1,2,1,2,4,1],[1,1,4,2,1,2],[1,2,4,1,1,2],
  [1,2,4,2,1,1],[4,1,1,2,1,2],[4,2,1,1,1,2],[4,2,1,2,1,1],[2,1,2,1,4,1],
  [2,1,4,1,2,1],[4,1,2,1,2,1],[1,1,1,1,4,3],[1,1,1,3,4,1],[1,3,1,1,4,1],
  [1,1,4,1,1,3],[1,1,4,3,1,1],[4,1,1,1,1,3],[4,1,1,3,1,1],[1,1,3,1,4,1],
  [1,1,4,1,3,1],[3,1,1,1,4,1],[4,1,1,1,3,1],[2,1,1,4,1,2],[2,1,1,2,1,4],
  [2,1,1,2,3,2],[2,3,3,1,1,1,2],
];

const STOP_PATTERN = [2,3,3,1,1,1,2];

function encodeCode128B(text: string): number[][] {
  const codes: number[] = [CODE128B_START];
  for (let i = 0; i < text.length; i++) {
    const charCode = text.charCodeAt(i) - 32;
    if (charCode < 0 || charCode > 95) continue;
    codes.push(charCode);
  }
  // Calculate checksum
  let checksum = codes[0];
  for (let i = 1; i < codes.length; i++) {
    checksum += codes[i] * i;
  }
  checksum %= 103;
  codes.push(checksum);

  const patterns: number[][] = codes.map(c => CODE128_PATTERNS[c]);
  patterns.push(STOP_PATTERN);
  return patterns;
}

/**
 * Mã vạch Code128 dạng ảnh SVG (data URL), không cần canvas nên dựng được cả khi chạy kiểm thử. Ảnh co giãn theo khung
 * (preserveAspectRatio none) nên đặt bề ngang, bề cao bằng CSS.
 */
export function code128SvgDataUrl(value: string): string {
  if (!value) return '';
  const patterns = encodeCode128B(value);
  const quietZone = 10;
  let x = quietZone;
  const bars: string[] = [];
  for (const pattern of patterns) {
    pattern.forEach((width, i) => {
      if (i % 2 === 0) bars.push(`M${x} 0h${width}v10h-${width}z`);
      x += width;
    });
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${x + quietZone} 10" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${bars.join('')}" fill="#000"/></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export function generateBarcodeDataUrl(value: string, height: number = 40, barColor: string = '#000'): string {
  if (!value) return '';
  const patterns = encodeCode128B(value);
  
  // Calculate total width
  let totalModules = 0;
  for (const pattern of patterns) {
    for (const bar of pattern) {
      totalModules += bar;
    }
  }
  // Add quiet zones (10 modules each side)
  const quietZone = 10;
  const totalWidth = totalModules + quietZone * 2;

  // Set canvas size with high DPI
  const scale = 3;
  const canvas = document.createElement('canvas');
  canvas.width = totalWidth * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = barColor;
  let x = quietZone * scale;
  for (const pattern of patterns) {
    for (let i = 0; i < pattern.length; i++) {
      const barWidth = pattern[i] * scale;
      if (i % 2 === 0) {
        // Even index = bar (dark)
        ctx.fillRect(x, 0, barWidth, canvas.height);
      }
      x += barWidth;
    }
  }
  return canvas.toDataURL('image/png');
}

interface BarcodeCanvasProps {
  value: string;
  height?: number;
  barColor?: string;
  className?: string;
  style?: React.CSSProperties;
}

export default function BarcodeCanvas({ value, height = 40, barColor = '#000', className, style }: BarcodeCanvasProps) {
  const [dataUrl, setDataUrl] = React.useState<string>('');

  useEffect(() => {
    if (!value) return;
    try {
      const url = generateBarcodeDataUrl(value, height, barColor);
      setDataUrl(url);
    } catch (e) {
      console.error('Error generating barcode data URL:', e);
    }
  }, [value, height, barColor]);

  if (!value || !dataUrl) return null;

  return (
    <img
      src={dataUrl}
      className={className}
      style={{ imageRendering: 'pixelated', width: '100%', height: '100%', objectFit: 'fill', ...style }}
      alt={value}
    />
  );
}

