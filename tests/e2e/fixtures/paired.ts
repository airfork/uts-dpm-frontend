import { inspectInbox } from '../../rehearsal/inbox';
import { expect, test as base } from '@playwright/test';
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

export { expect };
export const API_URL = 'http://localhost:8080/api';

type FeedControl =
  | 'legacy-day'
  | 'feed-empty'
  | 'feed-default'
  | 'feed-large'
  | 'feed-change'
  | 'feed-malformed'
  | 'feed-offline'
  | 'feed-duplicate';

async function socket(
  command:
    | FeedControl
    | 'ready'
    | 'reset'
    | 'restart'
    | 'advance-hour'
    | 'mixed-mail'
    | 'drain'
    | 'mail'
    | 'facts'
) {
  const dir = process.env['DPM_PAIR'];
  if (!dir) throw new Error('Start the isolated backend and set DPM_PAIR to its worktree.');
  const { stdout } = await promisify(execFile)(resolve(dir, 'paired.sh'), [command], {
    timeout: 90000,
  });
  return JSON.parse(stdout);
}

export async function mailbox(): Promise<
  { to: string; subject: string; html: string; text: string }[]
> {
  return socket('mail');
}

export async function facts(): Promise<{ events: number; effects: number; accepted: number }> {
  return socket('facts');
}

export async function control(
  command: FeedControl | 'ready' | 'reset' | 'restart' | 'advance-hour' | 'mixed-mail' | 'drain'
) {
  const state = await socket(command);
  expect(state).toMatchObject({ schema: 9, fixture: 9 });
  return state;
}

// Reset through the launcher's local socket. Never point the suite at an
// unverified listener or race a second worker against the shared seed.
export const test = base.extend<{ paired: void }>({
  paired: [
    async ({ browser, context }, use, info) => {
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
      if (info.config.metadata['rehearsal'] && info.status === 'passed') {
        await inspectInbox(browser, info, await mailbox());
      }
      expect([...external]).toEqual([]);
    },
    { auto: true, timeout: 100000 },
  ],
});
