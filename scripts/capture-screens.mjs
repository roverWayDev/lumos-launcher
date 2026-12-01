import { chromium } from '@playwright/test';
import { copyFileSync, existsSync } from 'node:fs';
import { extname, join } from 'node:path';

const distRoot = 'dist';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

const browser = await chromium.launch({ headless: true, ...(process.env.CI ? {} : { channel: 'chrome' }) });

async function captureTheme(themeMode) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1030 }, reducedMotion: 'reduce' });

  await page.addInitScript((mode) => {
    const settings = {
      lang: 'ru',
      themeMode: mode,
      visualTheme: 'lumos',
      surfaceStyle: 'glass',
      panelOpacity: '88',
      panelBlur: '14',
      overlayBlur: '8',
      radius: '12',
      startupAnimation: 'off',
      selectedInstance: 'fps-pack',
      selectedProfile: 'p1',
      backgroundImage: mode === 'light' ? 'builtin:light-valley' : 'builtin:dark-moonlake',
      backgroundOpacity: '22',
      backgroundDim: mode === 'light' ? '5' : '25',
      backgroundBlur: '2',
      font: 'Segoe UI Variable',
    };
    const instances = [
      { id: 'fps-pack', name: 'Максимум FPS Pack', version: '1.21.4', loader: 'fabric', installed: true, created: '2026-11-28T12:00:00Z', lastPlayed: '2026-12-01T14:20:00Z' },
      { id: 'shaders-pack', name: 'Шейдеры Iris Ready', version: '1.21.4', loader: 'fabric', installed: true, created: '2026-11-29T10:00:00Z', lastPlayed: '2026-11-30T21:10:00Z' },
      { id: 'coop-pack', name: 'Кооп с друзьями', version: '1.20.1', loader: 'fabric', installed: true, created: '2026-11-30T15:00:00Z', lastPlayed: '2026-12-01T11:00:00Z' },
    ];
    const profiles = [{ id: 'p1', nickname: 'LumosPlayer', kind: 'local', mcUuid: null }];
    const catalogHits = [
      { project_id: 'AANobbMI', title: 'Sodium', description: 'Modern rendering engine and client-side optimization mod for Minecraft.', downloads: 98400000, author: 'jellysquid3', icon_url: '', categories: ['optimization'], versions: ['1.21.4'], client_side: 'required', server_side: 'unsupported' },
      { project_id: 'YL57xq9U', title: 'Iris Shaders', description: 'Modern shaders mod for Minecraft intended to be compatible with existing OptiFine shader packs.', downloads: 54200000, author: 'coderbot', icon_url: '', categories: ['optimization', 'shaders'], versions: ['1.21.4'], client_side: 'required', server_side: 'unsupported' },
      { project_id: 'gvQqBUqZ', title: 'Lithium', description: 'No-compromises game logic optimization mod for Minecraft.', downloads: 61500000, author: 'jellysquid3', icon_url: '', categories: ['optimization'], versions: ['1.21.4'], client_side: 'optional', server_side: 'optional' },
      { project_id: 'uXXizFIs', title: 'FerriteCore', description: 'Memory usage optimizations for Minecraft client and server.', downloads: 72100000, author: 'malte0811', icon_url: '', categories: ['optimization'], versions: ['1.21.4'], client_side: 'optional', server_side: 'optional' },
      { project_id: 'mOgUt4GM', title: 'Mod Menu', description: 'Adds a mod menu to view the list of mods you have installed.', downloads: 81300000, author: 'Prospector', icon_url: '', categories: ['utility'], versions: ['1.21.4'], client_side: 'required', server_side: 'unsupported' },
      { project_id: 'NNAgCjsB', title: 'Entity Culling', description: 'Using async path-tracing to hide Block-/Entities that are not visible.', downloads: 66900000, author: 'tr7zw', icon_url: '', categories: ['optimization'], versions: ['1.21.4'], client_side: 'required', server_side: 'unsupported' },
    ];

    window.isTauri = true;
    window.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: 'main' }, currentWebview: { label: 'main', windowLabel: 'main' } },
      transformCallback: () => 0,
      convertFileSrc: (p) => p,
      invoke: async (cmd, args = {}) => {
        if (cmd === 'plugin:event|listen' || cmd === 'plugin:event|unlisten') return 0;
        if (cmd === 'snapshot') return { instances, profiles, settings, dataPath: 'C:\\Users\\Player\\AppData\\Roaming\\app.lumos.launcher', busy: false, runningIds: [], task: null };
        if (cmd === 'fetch_versions') return { versions: [{ id: '1.21.4', type: 'release', releaseTime: '2026-11-28T12:00:00Z' }, { id: '1.20.1', type: 'release', releaseTime: '2023-06-12T12:00:00Z' }], cached: false };
        if (cmd === 'playtime_stats') return {
          totalSeconds: 52500,
          sessions: 18,
          heatmap: [
            [0.2, 0.5, 0.0, 0.8, 0.4, 0.9, 0.6, 0.3, 0.7, 1.0, 0.5, 0.8],
            [0.0, 0.3, 0.6, 0.2, 0.5, 0.7, 0.1, 0.4, 0.9, 0.6, 0.3, 0.5],
            [0.4, 0.1, 0.7, 0.9, 0.3, 0.2, 0.8, 0.6, 0.4, 0.7, 0.9, 0.4],
            [0.6, 0.4, 0.2, 0.5, 0.8, 0.6, 0.3, 0.9, 0.5, 0.2, 0.6, 0.7],
            [0.3, 0.8, 0.5, 0.4, 0.7, 1.0, 0.4, 0.2, 0.8, 0.9, 0.4, 0.6],
            [0.9, 0.7, 0.9, 0.6, 1.0, 0.8, 0.7, 0.5, 1.0, 0.8, 0.7, 0.9],
            [0.7, 0.6, 0.8, 0.7, 0.9, 0.5, 0.9, 0.8, 0.6, 0.7, 0.8, 1.0],
          ],
          weekly: [3200, 5400, 4100, 7800, 6200, 9100, 8400, 8300],
          maxWeek: 9100,
        };
        if (cmd === 'playtime_instance') return { seconds: 28400, sessions: 11 };
        if (cmd === 'ascii_get') return { enabled: true, density: 1, speed: 1, fps: 30, charset: 'dots', onlyWhenFocused: false, scene: 'star-horizon' };
        if (cmd === 'system_info') return { memoryMb: 16384, cpu: 'AMD Ryzen 7 7800X3D', cores: 16, os: 'Windows 11' };
        if (cmd === 'get_logs') return ['[Lumos] Core initialized (Tauri 2 + Rust)', '[Lumos] Loaded 3 isolated instances'];
        if (cmd === 'check_for_updates') return { currentVersion: '0.2.5', latestVersion: '0.2.5', hasUpdate: false, releaseName: 'v0.2.5', notes: '', htmlUrl: '' };
        if (cmd === 'search_content') return { hits: catalogHits, total_hits: 6 };
        if (cmd === 'installed_content') return [];
        if (cmd === 'server_statuses') return [];
        if (cmd === 'save_setting') { if (args.key) settings[args.key] = args.value; return null; }
        if (cmd === 'skin_summary') return { hasSkin: false, model: 'classic' };
        if (cmd === 'read_wallpaper') return '';
        return null;
      },
    };
  }, themeMode);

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
  await page.waitForTimeout(700);

  await page.screenshot({ path: `website/assets/screen-home-${themeMode}.png` });
  await page.screenshot({ path: `website/assets/launcher-${themeMode}.png` });

  await page.getByRole('button', { name: 'Сборки', exact: true }).first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `website/assets/screen-instances-${themeMode}.png` });

  await page.getByRole('button', { name: 'Каталог', exact: true }).first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `website/assets/screen-catalog-${themeMode}.png` });

  await page.getByRole('button', { name: 'Настройки', exact: true }).first().click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `website/assets/screen-settings-${themeMode}.png` });

  if (themeMode === 'dark') {
    await page.getByRole('button', { name: 'Скины', exact: true }).first().click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: `website/assets/screen-skins-dark.png` });
  }

  await page.close();
}

await captureTheme('dark');
await captureTheme('light');
await browser.close();

for (const name of [
  'screen-home-dark.png',
  'screen-home-light.png',
  'screen-instances-dark.png',
  'screen-catalog-dark.png',
  'screen-settings-dark.png',
  'screen-skins-dark.png',
]) {
  copyFileSync(`website/assets/${name}`, `docs/img/${name}`);
}
console.log('CAPTURED fresh dark & light screenshots to website/assets/ and docs/img/');
