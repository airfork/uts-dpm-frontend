import { defineConfig } from '@playwright/test';
import base from '../../playwright.config';

export default defineConfig({
  ...base,
  metadata: { rehearsal: true },
  testDir: '..',
  testMatch: ['e2e/*.spec.ts', 'rehearsal/*.spec.ts'].map((glob) => '**/' + glob),
  testIgnore: ['calendar', 'dialog', 'fields', 'foundations', 'ledger'].map(
    (name) => '**/e2e/' + name + '.spec.ts'
  ),
  outputDir: '../../test-results/rehearsal',
  reporter: 'line',
  retries: 0,
  workers: 1,
  use: {
    ...base.use,
    serviceWorkers: 'block',
    launchOptions: {
      args: ['--host-resolver-rules=MAP localhost 127.0.0.1, MAP * ~NOTFOUND', '--no-proxy-server'],
    },
  },
  webServer: {
    command: 'node tests/rehearsal/server.cjs',
    cwd: __dirname + '/../..',
    url: 'http://localhost:4200',
    reuseExistingServer: false,
  },
});
