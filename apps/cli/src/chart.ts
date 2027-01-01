import type { Candle } from "@tradecursor/core";

const DOTS = [
  [0x01, 0x08],
  [0x02, 0x10],
  [0x04, 0x20],
  [0x40, 0x80],
] as const;

function setPixel(grid: number[][], x: number, y: number) {
  if (y < 0 || x < 0) return;
  const cellY = Math.floor(y / 4);
  const cellX = Math.floor(x / 2);
  if (!grid[cellY] || cellX >= grid[cellY].length) return;
  grid[cellY][cellX] |= DOTS[y % 4][x % 2];
}

function drawVLine(grid: number[][], x: number, y0: number, y1: number) {
  const start = Math.min(y0, y1);
  const end = Math.max(y0, y1);
  for (let y = start; y <= end; y += 1) setPixel(grid, x, y);
}

export function renderCandleChart(
  candles: Candle[],
  options: { width: number; height: number },
): string[] {
  const width = Math.max(8, options.width);
  const height = Math.max(4, options.height);
  if (candles.length === 0) {
    return Array.from({ length: height }, (_, i) =>
      i === Math.floor(height / 2) ? "no candles".padEnd(width, " ") : " ".repeat(width),
    );
  }

  const pixelW = width * 2;
  const pixelH = height * 4;
  const visible = candles.slice(-Math.max(1, Math.floor(pixelW / 2)));
  const highs = visible.map((candle) => candle.high);
  const lows = visible.map((candle) => candle.low);
  const max = Math.max(...highs);
  const min = Math.min(...lows);
  const span = max - min || max || 1;

  const yOf = (price: number) => {
    const ratio = (max - price) / span;
    return Math.max(0, Math.min(pixelH - 1, Math.round(ratio * (pixelH - 1))));
  };

  const grid = Array.from({ length: height }, () => Array.from({ length: width }, () => 0));
  const slot = pixelW / visible.length;

  visible.forEach((candle, index) => {
    const x = Math.min(pixelW - 2, Math.floor(index * slot + slot / 2));
    const yHigh = yOf(candle.high);
    const yLow = yOf(candle.low);
    const yOpen = yOf(candle.open);
    const yClose = yOf(candle.close);
    drawVLine(grid, x, yHigh, yLow);
    const bodyTop = Math.min(yOpen, yClose);
    const bodyBot = Math.max(yOpen, yClose);
    drawVLine(grid, x, bodyTop, bodyBot);
    drawVLine(grid, x + 1, bodyTop, Math.max(bodyTop, bodyBot));
  });

  return grid.map((row) => row.map((mask) => String.fromCharCode(0x2800 + mask)).join(""));
}

export function renderPriceScale(candles: Candle[], height: number): string[] {
  if (candles.length === 0) return Array.from({ length: height }, () => "");
  const visible = candles.slice(-80);
  const max = Math.max(...visible.map((candle) => candle.high));
  const min = Math.min(...visible.map((candle) => candle.low));
  const lines = Array.from({ length: height }, () => "");
  const fmt = (value: number) => {
    if (value >= 1) return value.toFixed(3);
    if (value >= 0.0001) return value.toFixed(6);
    return value.toExponential(2);
  };
  lines[0] = fmt(max);
  lines[height - 1] = fmt(min);
  return lines;
}
