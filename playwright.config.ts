import { defineConfig, devices } from '@playwright/test';

const port = 4312;
// PW_CHANNEL=msedge (or chrome) uses an installed browser instead of downloading one.
const channel = process.env.PW_CHANNEL;
const browser = channel ? { channel } : {};

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 30_000,
  use: { baseURL: `http://127.0.0.1:${port}`, locale: 'en-US', colorScheme: 'light', actionTimeout: 7_000, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...browser } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...browser } },
  ],
  // The built app and not the dev one, because only the build opens without a network.
  webServer: {
    command: 'npm start',
    url: `http://127.0.0.1:${port}/api/state`,
    env: { PORT: String(port), DATA_DIR: 'memory', DATABASE_URL: '' },
  },
});
