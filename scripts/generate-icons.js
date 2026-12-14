/**
 * Generates the app icon (extension PNGs + favicon.svg) from one shape list, so every size
 * matches. The mark: a draft tile with its corner folded up.
 * 128 px keeps the Chrome Web Store's 16 px padding; 16, 48 and the favicon are full bleed.
 * Run: node scripts/generate-icons.js
 */
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const BLUE = '#0a66c2';
const FOLD = '#70b5f9';
const WHITE = '#ffffff';

// 128-unit grid; the art sits in the middle 96 units.
const TILE = 'M34 16H94Q112 16 112 34V64L64 112H34Q16 112 16 94V34Q16 16 34 16Z';
const CORNER = 'M64 112V76Q64 64 76 64H112Z';
const LINES = [[40, 40, 88, 40], [40, 64, 52, 64]]; // round-capped strokes
const STROKE = 12;

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

/** Flattens an absolute M/H/V/L/Q/Z path into a polygon. */
function polygon(d) {
  const points = [];
  let x = 0, y = 0;
  for (const [, cmd, args] of d.matchAll(/([MHVLQZ])([^MHVLQZ]*)/g)) {
    const n = args.trim().split(/\s+/).map(Number);
    if (cmd === 'Z') continue;
    if (cmd === 'Q') {
      const [cx, cy, ex, ey] = n;
      for (let i = 1; i <= 24; i++) {
        const t = i / 24, u = 1 - t;
        points.push([u * u * x + 2 * u * t * cx + t * t * ex, u * u * y + 2 * u * t * cy + t * t * ey]);
      }
      [x, y] = [ex, ey];
      continue;
    }
    if (cmd === 'H') x = n[0];
    else if (cmd === 'V') y = n[0];
    else [x, y] = n;
    points.push([x, y]);
  }
  return points;
}

function insidePolygon(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function onStroke(px, py, [x1, y1, x2]) {
  const cx = Math.min(Math.max(px, x1), x2); // lines are horizontal
  return (px - cx) ** 2 + (py - y1) ** 2 <= (STROKE / 2) ** 2;
}

const tile = polygon(TILE);
const corner = polygon(CORNER);

// Painted in order; later layers win.
const LAYERS = [
  [(x, y) => insidePolygon(x, y, tile), hex(BLUE)],
  [(x, y) => insidePolygon(x, y, corner), hex(FOLD)],
  [(x, y) => LINES.some((l) => onStroke(x, y, l)), hex(WHITE)]
];

function crc32(buf) {
  let crc = ~0;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let k = 0; k < 8; k++) crc = crc & 1 ? 0xedb88320 ^ (crc >>> 1) : crc >>> 1;
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Rasterizes LAYERS at `size` px with 8x8 supersampling for clean edges at 16 px. */
function renderPng(size, file) {
  const SS = 8;
  const [origin, span] = size >= 128 ? [0, 128] : [16, 96];
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = origin + ((x + (sx + 0.5) / SS) / size) * span;
          const py = origin + ((y + (sy + 0.5) / SS) / size) * span;
          let cr = 0, cg = 0, cb = 0, ca = 0;
          for (const [hit, color] of LAYERS) {
            if (!hit(px, py)) continue;
            [cr, cg, cb] = color;
            ca = 1;
          }
          r += cr; g += cg; b += cb; a += ca;
        }
      }
      const n = SS * SS;
      const o = row + 1 + x * 4;
      const alpha = a / n;
      raw[o] = alpha ? Math.round(r / n / alpha) : 0;
      raw[o + 1] = alpha ? Math.round(g / n / alpha) : 0;
      raw[o + 2] = alpha ? Math.round(b / n / alpha) : 0;
      raw[o + 3] = Math.round(alpha * 255);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
  fs.writeFileSync(file, png);
}

function svg() {
  const lines = LINES.map(([x1, y1, x2]) => `M${x1} ${y1}H${x2}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="16 16 96 96">` +
    `<path fill="${BLUE}" d="${TILE}"/><path fill="${FOLD}" d="${CORNER}"/>` +
    `<path fill="none" stroke="${WHITE}" stroke-width="${STROKE}" stroke-linecap="round" d="${lines}"/></svg>\n`;
}

const iconsDir = path.resolve('src/extension/public/icons');
fs.mkdirSync(iconsDir, { recursive: true });
for (const s of [16, 48, 128]) renderPng(s, path.join(iconsDir, `icon-${s}.png`));
fs.writeFileSync(path.resolve('src/web/public/favicon.svg'), svg());
console.log('Generated icon-16/48/128.png and favicon.svg');
