import { afterEach, describe, expect, it, vi } from 'vitest';
import handler, { apkLocation, FALLBACK, MANIFEST } from '../../api/download.js';

// The APK download goes straight to GitHub's file server, never via
// github.com, which the GitHub app claims on Android (#273).
const APK = 'https://github.com/arudaev/THD-Room-Finder/releases/download/v2.6.3/thd-room-finder-2.6.3.apk';
const SIGNED = 'https://release-assets.githubusercontent.com/github-production-release-asset/1/abc?sig=x';

const response = (status, { json, location } = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => json,
  headers: new Headers(location ? { location } : {}),
});

/** A fake GitHub: the manifest, then the asset link. */
function github({ manifest = response(200, { json: { apk: { url: APK } } }), asset = response(302, { location: SIGNED }) } = {}) {
  const calls = [];
  const impl = async (url, init) => {
    calls.push({ url, method: init?.method ?? 'GET', redirect: init?.redirect });
    if (url === MANIFEST) return typeof manifest === 'function' ? manifest() : manifest;
    if (url === APK) return typeof asset === 'function' ? asset() : asset;
    throw new Error(`unexpected ${url}`);
  };
  return { impl, calls };
}

describe('apk download route', () => {
  afterEach(() => vi.restoreAllMocks());

  it('reads the latest APK from update.json and returns its file-server address', async () => {
    const { impl, calls } = github();
    expect(await apkLocation(impl)).toBe(SIGNED);
    expect(calls).toEqual([
      { url: MANIFEST, method: 'GET', redirect: 'follow' },
      { url: APK, method: 'HEAD', redirect: 'manual' },
    ]);
  });

  it.each([
    ['the manifest is missing', { manifest: response(404) }, /404/],
    ['the manifest has no APK', { manifest: response(200, { json: { bundle: {} } }) }, /no APK link/],
    ['the APK link is not ours', { manifest: response(200, { json: { apk: { url: 'https://evil.example/app.apk' } } }) }, /no APK link/],
    ['the asset answers 200 instead of redirecting', { asset: response(200) }, /answered 200/],
    ['the redirect has no address', { asset: response(302) }, /answered 302/],
    ['the redirect leads back to github.com', { asset: response(302, { location: 'https://github.com/login' }) }, /github\.com/],
    ['GitHub limits the rate', { manifest: response(429) }, /429/],
    ['the network fails', { manifest: () => { throw new TypeError('fetch failed'); } }, /fetch failed/],
  ])('refuses when %s', async (_, fake, error) => {
    await expect(apkLocation(github(fake).impl)).rejects.toThrow(error);
  });

  it('gives up after its time limit', async () => {
    const slow = (url, { signal }) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason)));
    await expect(apkLocation(slow, 20)).rejects.toThrow();
  });

  /** Runs the Vercel handler with a stubbed global fetch. */
  async function call(fetchImpl, method = 'GET') {
    vi.stubGlobal('fetch', fetchImpl);
    const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(code) { this.code = code; return this; }, end() { return this; } };
    try {
      await handler({ method }, res);
    } finally {
      vi.unstubAllGlobals();
    }
    return res;
  }

  it('redirects GET and HEAD to the file server and is never cached', async () => {
    for (const method of ['GET', 'HEAD']) {
      const res = await call(github().impl, method);
      expect(res.code).toBe(302);
      expect(res.headers.Location).toBe(SIGNED);
      expect(res.headers['Cache-Control']).toBe('private, no-store');
    }
  });

  it('falls back to the release page and says so in the logs', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await call(github({ asset: response(200) }).impl);
    expect(res.code).toBe(302);
    expect(res.headers.Location).toBe(FALLBACK);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('answered 200'));
  });
});
