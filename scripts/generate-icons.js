// Programmatic Prism Rush icon generator — zero external dependencies
// Produces: public/icons/icon-192.png, icon-512.png, maskable-512.png, icon.ico
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(outDir, { recursive: true });

// CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function renderPrismIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const corner = maskable ? 0 : size * 0.22;
  const half = size / 2;
  const diamondRadius = maskable ? size * 0.28 : size * 0.31;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;

      // Rounded rect alpha
      let alpha = 1;
      if (corner > 0) {
        const dx = Math.max(0, Math.abs(x - cx) - (half - corner));
        const dy = Math.max(0, Math.abs(y - cy) - (half - corner));
        const dist = Math.hypot(dx, dy);
        if (dist > corner + 0.5) {
          rgba[idx + 3] = 0;
          continue;
        }
        if (dist > corner - 0.5) {
          alpha = clamp(corner + 0.5 - dist);
        }
      }

      // Base deep midnight navy -> aurora cyan/violet backdrop
      let r = lerp(7, 19, ny);
      let g = lerp(12, 16, ny);
      let b = lerp(34, 52, nx);

      // Soft top-left cyan glow
      const g1 = Math.max(0, 1 - Math.hypot(nx - 0.24, ny - 0.2) / 0.65);
      r += 34 * g1 * g1 * 0.85;
      g += 211 * g1 * g1 * 0.72;
      b += 238 * g1 * g1 * 0.85;

      // Soft bottom-right violet/magenta glow
      const g2 = Math.max(0, 1 - Math.hypot(nx - 0.78, ny - 0.76) / 0.7);
      r += 192 * g2 * g2 * 0.78;
      g += 100 * g2 * g2 * 0.42;
      b += 252 * g2 * g2 * 0.82;

      // Inner frosted glass card frame
      const cardPad = maskable ? size * 0.14 : size * 0.08;
      const cardHalf = half - cardPad;
      const cdx = Math.abs(x - cx);
      const cdy = Math.abs(y - cy);
      if (cdx <= cardHalf && cdy <= cardHalf) {
        const edge = Math.min(cardHalf - cdx, cardHalf - cdy);
        if (edge < size * 0.015) {
          r += 95;
          g += 115;
          b += 145;
        } else {
          r += 14;
          g += 18;
          b += 28;
        }
      }

      // Central glowing Prism Diamond
      const dx = Math.abs(x - cx);
      const dy = Math.abs(y - cy);
      const dMan = dx + dy;
      if (dMan <= diamondRadius) {
        const t = clamp(dMan / diamondRadius);
        const facet = (x < cx ? 0.12 : -0.06) + (y < cy ? 0.18 : -0.08);
        const dr = lerp(240, 56, t) + (y > cy ? 130 * t : 0) + facet * 80;
        const dg = lerp(250, 189, t) - (x > cx ? 50 * t : 0) + facet * 70;
        const db = lerp(255, 248, t) + facet * 40;
        r = dr;
        g = dg;
        b = db;
      } else if (dMan <= diamondRadius + size * 0.055) {
        // Outer crystal aura
        const aura = 1 - (dMan - diamondRadius) / (size * 0.055);
        r = lerp(r, 125, aura * 0.55);
        g = lerp(g, 211, aura * 0.55);
        b = lerp(b, 252, aura * 0.65);
      }

      rgba[idx] = Math.round(clamp(r, 0, 255));
      rgba[idx + 1] = Math.round(clamp(g, 0, 255));
      rgba[idx + 2] = Math.round(clamp(b, 0, 255));
      rgba[idx + 3] = Math.round(alpha * 255);
    }
  }
  return encodePNG(size, size, rgba);
}

// Wrap a PNG inside a standard Windows ICO container
function wrapPngAsIco(pngBuf, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // icon type
  header.writeUInt16LE(1, 4); // count = 1

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4); // color planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12); // offset

  return Buffer.concat([header, entry, pngBuf]);
}

const png192 = renderPrismIcon(192, false);
const png256 = renderPrismIcon(256, false);
const png512 = renderPrismIcon(512, false);
const pngMask512 = renderPrismIcon(512, true);
const ico = wrapPngAsIco(png256, 256);

fs.writeFileSync(path.join(outDir, 'icon-192.png'), png192);
fs.writeFileSync(path.join(outDir, 'icon-512.png'), png512);
fs.writeFileSync(path.join(outDir, 'maskable-512.png'), pngMask512);
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico);

console.log('Generated Prism Rush icons in public/icons/: icon-192.png, icon-512.png, maskable-512.png, icon.ico');
