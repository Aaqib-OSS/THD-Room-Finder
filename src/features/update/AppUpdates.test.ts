import { describe, expect, it } from 'vitest';
import { parseManifest, RELEASE_DOWNLOADS } from '../../domain/appUpdate';
import type { UpdatePlan } from '../../domain/appUpdate';
import type { AppUpdater } from '../../data/appUpdater';
import { checkForUpdate, installPage, shouldAsk } from './AppUpdates';

const manifest = parseManifest({
  schema: 1,
  version: '2.4.0',
  versionCode: 4,
  native: 'abc',
  bundle: { url: `${RELEASE_DOWNLOADS}v2.4.0/web-2.4.0.zip`, sha256: 'b'.repeat(64), size: 1 },
  apk: { url: `${RELEASE_DOWNLOADS}v2.4.0/a.apk`, sha256: 'b'.repeat(64), size: 1 },
})!;

function fake(plan: UpdatePlan | Error) {
  const calls = { checks: 0, downloads: [] as string[] };
  const updater: AppUpdater = {
    ready: async () => undefined,
    check: async () => {
      calls.checks++;
      if (plan instanceof Error) throw plan;
      return plan;
    },
    downloadBundle: async (m) => {
      calls.downloads.push(m.version);
    },
  };
  return { updater, calls };
}

const HOUR = 60 * 60 * 1000;
// Module state carries over, so each test starts well after the last.
let clock = 0;
const later = () => (clock += 100 * HOUR);

describe('app updates', () => {
  it('opens the install section on the app host, in the reader language', () => {
    expect(installPage('en')).toBe('https://thd-room-finder.vercel.app/about/?lang=en#get');
    expect(installPage('de')).toBe('https://thd-room-finder.vercel.app/about/de/#get');
  });

  it('downloads a live update and then waits six hours before checking again', async () => {
    const { updater, calls } = fake({ kind: 'bundle', manifest });
    const t = later();
    await checkForUpdate(updater, t);
    await checkForUpdate(updater, t + HOUR);
    expect(calls).toEqual({ checks: 1, downloads: ['2.4.0'] });
    await checkForUpdate(updater, t + 7 * HOUR);
    expect(calls.checks).toBe(2);
  });

  it('downloads nothing and reports it when the release needs a new APK', async () => {
    const { updater, calls } = fake({ kind: 'apk', manifest });
    expect((await checkForUpdate(updater, later()))?.kind).toBe('apk');
    expect(calls.downloads).toEqual([]);
  });

  it('asks again three days after Later, or at once for a newer version', () => {
    const now = 10 * 24 * HOUR;
    expect(shouldAsk('2.5.0', null, now)).toBe(true);
    expect(shouldAsk('2.5.0', `2.5.0@${now - 24 * HOUR}`, now)).toBe(false);
    expect(shouldAsk('2.5.0', `2.5.0@${now - 73 * HOUR}`, now)).toBe(true);
    expect(shouldAsk('2.6.0', `2.5.0@${now - HOUR}`, now)).toBe(true);
    expect(shouldAsk('2.5.0', 'garbage', now)).toBe(true);
  });

  it('tries again on the next resume after a failed check', async () => {
    const { updater, calls } = fake(new Error('offline'));
    const t = later();
    await checkForUpdate(updater, t);
    await checkForUpdate(updater, t + 1000);
    expect(calls.checks).toBe(2);
  });
});
