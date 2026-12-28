import { defineConfig, devices } from '@playwright/test';
import { basePath, readSite } from './plugins/data.ts';

const PORT = 4183;
const address = `http://127.0.0.1:${PORT}${basePath(readSite(import.meta.dirname))}`;
/**
 * Draws WebGL on the processor, so the tests also run on machines without a graphics card. Where there is one, E2E_GPU=1
 * lets it draw, which takes a fraction of the time.
 */
const WEBGL = process.env['E2E_GPU'] ? ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];

const chrome = { channel: 'chrome', launchOptions: { args: WEBGL } } as const;

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  // One browser at a time: drawing in software keeps every core busy.
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  use: { baseURL: address, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...chrome, viewport: { width: 1512, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...chrome } },
  ],
  webServer: {
    // Shows dist as it is, so "npm run build" has to come first.
    command: `npx vite preview --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: address,
    reuseExistingServer: !process.env['CI'],
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
});
