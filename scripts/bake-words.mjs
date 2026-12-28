// Turns the four words of her name into one distance-field picture (assets/words.png for the
// link pictures, assets/words.webp for the browser) and their measurements (assets/words.json). Run once, or again if the spelling or the font changes:
//   node scripts/bake-words.mjs
// It needs Google Chrome, because the browser shapes the Urdu correctly, and the internet for the Urdu font.
import fs from 'node:fs/promises';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

// thin: so many pixels are taken off every edge, because the Urdu font has no weight as light as the Latin letters
const WORDS = [
  { id: 'zainab', text: 'zainab', font: '400 %px Name', dir: 'ltr' },
  { id: 'zahra', text: 'zahra', font: '400 %px Name', dir: 'ltr' },
  { id: 'zainabUrdu', text: 'زینب', font: '400 %px "Noto Nastaliq Urdu"', dir: 'rtl', thin: 5 },
  { id: 'zahraUrdu', text: 'زہرا', font: '400 %px "Noto Nastaliq Urdu"', dir: 'rtl', thin: 6 },
];
const CELL = { w: 1024, h: 768, spread: 48 };
/** Made by scripts/make-name-font.py. */
const LATIN = 'public/fonts/zainab.woff2';
const URDU = 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400&display=block';

/** Runs inside the page: returns the bytes of a 2 x 2 sheet and the measurements. */
async function bake({ words, cell }) {
  const found = await Promise.all(words.map((w) => document.fonts.load(w.font.replace('%', '100'), w.text)));
  const missing = words.filter((_, i) => found[i].length === 0);
  if (missing.length > 0) throw new Error(`No font for ${missing.map((w) => w.id).join(', ')}.`);
  const { w: W, h: H, spread } = cell;
  const line = (g, o, step, n, f, z, v) => {
    v[0] = 0; z[0] = -1e20; z[1] = 1e20; f[0] = g[o];
    for (let q = 1, k = 0, s = 0; q < n; q++) {
      f[q] = g[o + q * step];
      do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
      k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
    }
    for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; g[o + q * step] = f[r] + (q - r) ** 2; }
  };
  const transform = (g) => {
    const n = Math.max(W, H), f = new Float64Array(n), z = new Float64Array(n + 1), v = new Uint16Array(n);
    for (let x = 0; x < W; x++) line(g, x, W, H, f, z, v);
    for (let y = 0; y < H; y++) line(g, y * W, 1, W, f, z, v);
  };
  const sheet = new Uint8Array(W * H * 4), metrics = {};
  words.forEach((word, i) => {
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const x = c.getContext('2d', { willReadFrequently: true });
    x.direction = word.dir; x.textAlign = 'center'; x.fillStyle = '#fff';
    const measure = (size) => { x.font = word.font.replace('%', size); const m = x.measureText(word.text);
      return { l: m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent }; };
    const m0 = measure(200), size = 200 * Math.min((W - 110) / (m0.l + m0.r), (H - 110) / (m0.a + m0.d)), m = measure(size);
    x.fillText(word.text, W / 2 + (m.l - m.r) / 2, H / 2 + (m.a - m.d) / 2);
    const px = x.getImageData(0, 0, W, H).data, out = new Float64Array(W * H), inn = new Float64Array(W * H);
    for (let k = 0; k < W * H; k++) { const a = px[k * 4 + 3] / 255;
      out[k] = a >= 1 ? 0 : a <= 0 ? 1e20 : Math.max(0, 0.5 - a) ** 2; inn[k] = a <= 0 ? 0 : a >= 1 ? 1e20 : Math.max(0, a - 0.5) ** 2; }
    transform(out); transform(inn);
    const col = i % 2, row = i >> 1, thin = word.thin ?? 0;
    for (let k = 0; k < W * H; k++) { const y = Math.floor(k / W), xx = k % W;
      sheet[(row * H + y) * W * 2 + col * W + xx] = Math.max(0, Math.min(255, 128 + ((Math.sqrt(inn[k]) - Math.sqrt(out[k]) - thin) / spread) * 127)); }
    metrics[word.id] = { cell: [col, row], width: (m.l + m.r - 2 * thin) / W, height: (m.a + m.d - 2 * thin) / H, ascent: (m.a - thin) / size, descent: (m.d - thin) / size, em: size / W };
  });
  let bin = ''; for (let k = 0; k < sheet.length; k += 32768) bin += String.fromCharCode(...sheet.subarray(k, k + 32768));
  return { data: btoa(bin), metrics };
}

const latin = await fs.readFile(LATIN, 'base64');
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.setContent(
    `<link rel="stylesheet" href="${URDU}"><style>@font-face { font-family: Name; src: url(data:font/woff2;base64,${latin}); }</style>`,
    { waitUntil: 'networkidle' },
  );
  const { data, metrics } = await page.evaluate(bake, { words: WORDS, cell: CELL });
  await sharp(Buffer.from(data, 'base64'), { raw: { width: CELL.w * 2, height: CELL.h * 2, channels: 1 } })
    .png({ compressionLevel: 9, colours: 256 }).toFile('assets/words.png');
  await sharp('assets/words.png').webp({ quality: 95, effort: 6 }).toFile('assets/words.webp');
  await fs.writeFile('assets/words.json', JSON.stringify({ cell: CELL, words: metrics }, null, 2) + '\n');
  console.log(metrics);
} finally {
  await browser.close();
}
