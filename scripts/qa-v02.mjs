import { chromium } from '@playwright/test';
import { existsSync } from 'node:fs';
import { extname, join } from 'node:path';
import assert from 'node:assert/strict';

const distRoot = 'dist';
assert(existsSync(join(distRoot, 'index.html')), 'dist/index.html missing — run npm run build first');

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

const browser = await chromium.launch({ headless: true, ...(process.env.CI ? {} : { channel: 'chrome' }) });
const page = await browser.newPage({ viewport: { width: 1280, height: 820 }, reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', e => errors.push(e.message));

await page.route('**/*', route => {
  const u = new URL(route.request().url());
  if (u.origin !== 'http://lumos-app.test') return route.abort();
  const rel = u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname);
  const file = join(distRoot, rel);
  if (!existsSync(file)) return route.fulfill({ status: 404, body: 'Not found' });
  return route.fulfill({ path: file, contentType: mime[extname(file)] || 'application/octet-stream' });
});

await page.goto('http://lumos-app.test/');
await page.locator('.sidebar').waitFor();

for (const width of [900, 1280]) {
  await page.setViewportSize({ width, height: 820 });
  const ok = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  assert(ok, `Horizontal overflow at width ${width}`);
}

for (const label of ['Сборки', 'Каталог', 'Скины', 'Друзья', 'Настройки', 'Главная']) {
  await page.getByRole('button', { name: label, exact: true }).first().click();
}

await page.keyboard.press('Control+k');
await page.getByRole('dialog').waitFor();
await page.keyboard.press('Escape');

assert.deepEqual(errors, [], `Page errors: ${errors.join('; ')}`);
await browser.close();
console.log('PASS qa-v02: dist UI navigation, command palette, responsive widths and zero page errors');
