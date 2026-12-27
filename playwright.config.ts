import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  use: { browserName: 'chromium', viewport: { width: 1024, height: 1366 }, locale: 'ko-KR', offline: true },
  reporter: 'list',
})
