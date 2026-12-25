import { expect, test as base } from '@playwright/test';
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

export { expect };
export const API_URL = 'http://localhost:8080/api';

export async function control(command: 'ready' | 'reset' | 'restart' | 'drain') {
  const dir = process.env['DPM_PAIR'];
  if (!dir) throw new Error('Start the isolated backend and set DPM_PAIR to its worktree.');
  const { stdout } = await promisify(execFile)(resolve(dir, 'paired.sh'), [command], {
    timeout: 90000,
  });
  const state = JSON.parse(stdout);
  expect(state).toMatchObject({ schema: 1, fixture: 1 });
  return state;
}

// Reset through the launcher's local socket. Never point the suite at an
// unverified listener or race a second worker against the shared seed.
export const test = base.extend<{ paired: void }>({
  paired: [
    async ({ context }, use, info) => {
      expect(info.config.workers).toBe(1);
      const initial = await control('reset');
      expect(initial.mail).toBe(0);
      const external = new Set<string>();
      await context.route('**/*', async (route) => {
        const { origin } = new URL(route.request().url());
        if (origin === 'http://localhost:4200' || origin === new URL(API_URL).origin) {
          await route.continue();
        } else {
          external.add(origin);
          await route.abort();
        }
      });
      await use();
      expect([...external]).toEqual([]);
    },
    { auto: true, timeout: 100000 },
  ],
});
