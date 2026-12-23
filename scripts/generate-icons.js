// Programmatic Prism Rush icon generator — zero external dependencies
// Produces:
//   - public/icons/icon-192.png, icon-512.png, maskable-512.png, icon.ico
//   - android/app/src/main/res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/{ic_launcher,ic_launcher_round,ic_launcher_foreground}.png
//   - android/app/src/main/res/drawable*/splash.png (dark Obsidian/Aurora #070b1a theme)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.join(__dirname, '..');
const outDir = path.join(rootDir, 'public', 'icons');
const androidResDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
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

function renderPrismIcon(size, { maskable = false, round = false, transparentForeground = false } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const corner = maskable || round || transparentForeground ? 0 : size * 0.22;
  const half = size / 2;
  const diamondRadius = transparentForeground
    ? size * 0.24
    : maskable
    ? size * 0.28
    : size * 0.31;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;

      // Foreground-only adaptive icon layer (transparent outside the prism glow)
      if (transparentForeground) {
        const dx = Math.abs(x - cx);
        const dy = Math.abs(y - cy);
        const dMan = dx + dy;
        if (dMan <= diamondRadius) {
          const t = clamp(dMan / diamondRadius);
          const facet = (x < cx ? 0.12 : -0.06) + (y < cy ? 0.18 : -0.08);
          const dr = lerp(240, 56, t) + (y > cy ? 130 * t : 0) + facet * 80;
          const dg = lerp(250, 189, t) - (x > cx ? 50 * t : 0) + facet * 70;
          const db = lerp(255, 248, t) + facet * 40;
          rgba[idx] = Math.round(clamp(dr, 0, 255));
          rgba[idx + 1] = Math.round(clamp(dg, 0, 255));
          rgba[idx + 2] = Math.round(clamp(db, 0, 255));
          rgba[idx + 3] = 255;
        } else if (dMan <= diamondRadius + size * 0.08) {
          const aura = 1 - (dMan - diamondRadius) / (size * 0.08);
          rgba[idx] = Math.round(lerp(125, 192, ny));
          rgba[idx + 1] = Math.round(lerp(211, 132, ny));
          rgba[idx + 2] = 252;
          rgba[idx + 3] = Math.round(clamp(aura * aura * 0.8) * 255);
        }
        continue;
      }

      // Circle or rounded rect alpha
      let alpha = 1;
      if (round) {
        const dist = Math.hypot(x - cx, y - cy);
        if (dist > half + 0.5) {
          rgba[idx + 3] = 0;
          continue;
        }
        if (dist > half - 0.5) {
          alpha = clamp(half + 0.5 - dist);
        }
      } else if (corner > 0) {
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

      // Base deep Obsidian/Aurora #070b1a backdrop
      let r = lerp(7, 19, ny);
      let g = lerp(11, 16, ny);
      let b = lerp(26, 48, nx);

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

// Dark Obsidian/Aurora splash screen PNG (#070b1a) with centered glowing Prism
function renderSplash(width, height) {
  const rgba = Buffer.alloc(width * height * 4);
  const cx = width / 2;
  const cy = height / 2;
  const minDim = Math.min(width, height);
  const diamondRadius = minDim * 0.12;

  for (let y = 0; y < height; y += 1) {
    const ny = y / height;
    for (let x = 0; x < width; x += 1) {
      const nx = x / width;
      const idx = (y * width + x) * 4;

      let r = lerp(7, 13, ny);
      let g = lerp(11, 14, ny);
      let b = lerp(26, 36, nx);

      const g1 = Math.max(0, 1 - Math.hypot(nx - 0.25, ny - 0.22) / 0.55);
      r += 24 * g1 * g1;
      g += 130 * g1 * g1;
      b += 175 * g1 * g1;

      const g2 = Math.max(0, 1 - Math.hypot(nx - 0.78, ny - 0.78) / 0.55);
      r += 110 * g2 * g2;
      g += 55 * g2 * g2;
      b += 165 * g2 * g2;

      const dMan = Math.abs(x - cx) + Math.abs(y - cy);
      if (dMan <= diamondRadius) {
        const t = clamp(dMan / diamondRadius);
        const facet = (x < cx ? 0.12 : -0.06) + (y < cy ? 0.18 : -0.08);
        r = lerp(240, 56, t) + (y > cy ? 120 * t : 0) + facet * 60;
        g = lerp(250, 189, t) - (x > cx ? 45 * t : 0) + facet * 55;
        b = lerp(255, 248, t) + facet * 30;
      } else if (dMan <= diamondRadius + minDim * 0.06) {
        const aura = 1 - (dMan - diamondRadius) / (minDim * 0.06);
        r = lerp(r, 96, aura * aura * 0.48);
        g = lerp(g, 198, aura * aura * 0.48);
        b = lerp(b, 250, aura * aura * 0.55);
      }

      rgba[idx] = Math.round(clamp(r, 0, 255));
      rgba[idx + 1] = Math.round(clamp(g, 0, 255));
      rgba[idx + 2] = Math.round(clamp(b, 0, 255));
      rgba[idx + 3] = 255;
    }
  }
  return encodePNG(width, height, rgba);
}

// Wrap a PNG inside a standard Windows ICO container
function wrapPngAsIco(pngBuf, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12);

  return Buffer.concat([header, entry, pngBuf]);
}

// 1. Web PWA & Windows icons
const png192 = renderPrismIcon(192);
const png256 = renderPrismIcon(256);
const png512 = renderPrismIcon(512);
const pngMask512 = renderPrismIcon(512, { maskable: true });
const ico = wrapPngAsIco(png256, 256);

fs.writeFileSync(path.join(outDir, 'icon-192.png'), png192);
fs.writeFileSync(path.join(outDir, 'icon-512.png'), png512);
fs.writeFileSync(path.join(outDir, 'maskable-512.png'), pngMask512);
fs.writeFileSync(path.join(outDir, 'icon.ico'), ico);

// 2. Android launcher icons across all densities
if (fs.existsSync(androidResDir)) {
  const densities = [
    { dir: 'mipmap-mdpi', icon: 48, fg: 108 },
    { dir: 'mipmap-hdpi', icon: 72, fg: 162 },
    { dir: 'mipmap-xhdpi', icon: 96, fg: 216 },
    { dir: 'mipmap-xxhdpi', icon: 144, fg: 324 },
    { dir: 'mipmap-xxxhdpi', icon: 192, fg: 432 },
  ];

  for (const d of densities) {
    const dirPath = path.join(androidResDir, d.dir);
    fs.mkdirSync(dirPath, { recursive: true });
    fs.writeFileSync(path.join(dirPath, 'ic_launcher.png'), renderPrismIcon(d.icon, { maskable: true }));
    fs.writeFileSync(path.join(dirPath, 'ic_launcher_round.png'), renderPrismIcon(d.icon, { round: true }));
    fs.writeFileSync(
      path.join(dirPath, 'ic_launcher_foreground.png'),
      renderPrismIcon(d.fg, { transparentForeground: true })
    );
  }

  // 3. Dark Obsidian/Aurora splash screens (sized modestly for fast generation & crisp look)
  const splashes = [
    { dir: 'drawable', w: 480, h: 800 },
    { dir: 'drawable-port-mdpi', w: 320, h: 480 },
    { dir: 'drawable-port-hdpi', w: 480, h: 800 },
    { dir: 'drawable-port-xhdpi', w: 720, h: 1280 },
    { dir: 'drawable-port-xxhdpi', w: 960, h: 1600 },
    { dir: 'drawable-port-xxxhdpi', w: 1280, h: 1920 },
    { dir: 'drawable-land-mdpi', w: 480, h: 320 },
    { dir: 'drawable-land-hdpi', w: 800, h: 480 },
    { dir: 'drawable-land-xhdpi', w: 1280, h: 720 },
    { dir: 'drawable-land-xxhdpi', w: 1600, h: 960 },
    { dir: 'drawable-land-xxxhdpi', w: 1920, h: 1280 },
  ];

  for (const s of splashes) {
    const dirPath = path.join(androidResDir, s.dir);
    fs.mkdirSync(dirPath, { recursive: true });
    fs.writeFileSync(path.join(dirPath, 'splash.png'), renderSplash(s.w, s.h));
  }
  console.log('Generated Android launcher icons (mdpi–xxxhdpi) & dark Obsidian/Aurora splash PNGs.');
}

console.log('Generated Prism Rush icons in public/icons/: icon-192.png, icon-512.png, maskable-512.png, icon.ico');
