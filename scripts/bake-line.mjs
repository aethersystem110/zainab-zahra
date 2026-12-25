// Sets the line that stands under a museum painting in the pictures for shared links (assets/not-hers.png), in the
// letters of the site. Run again only if its words, its size or the font change:
//   npm i --no-save puppeteer-core && node scripts/bake-line.mjs
// It needs Google Chrome. The build only colours the picture, so it needs neither the font nor a browser.
import fs from 'node:fs/promises';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';

const WORDS = 'Museum painting, not her work';
const SIZE = 33;

const font = await fs.readFile('public/fonts/anek-latin.woff2', 'base64');
const html = `<style>
  @font-face { font-family: Line; src: url(data:font/woff2;base64,${font}); font-weight: 100 800; font-stretch: 75% 125%; }
  body { margin: 0; background: #000; }
  span { display: inline-block; padding: 8px; font: 480 ${SIZE}px/1.2 Line; font-stretch: 96%; color: #fff; white-space: nowrap; }
</style><span>${WORDS}</span>`;

const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--disable-lcd-text'] });
try {
  const page = await browser.newPage();
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  const picture = await (await page.$('span')).screenshot();
  // only the ink, one byte a pixel
  const { data, info } = await sharp(picture).toColourspace('b-w').removeAlpha().extractChannel(0)
    .trim({ background: '#000', threshold: 8 }).raw().toBuffer({ resolveWithObject: true });
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 1 } })
    .toColourspace('b-w').png({ compressionLevel: 9 }).toFile('assets/not-hers.png');
  console.log(`${WORDS}: ${info.width} x ${info.height}`);
} finally {
  await browser.close();
}
