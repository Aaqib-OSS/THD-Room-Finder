import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { parse } from 'acorn';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

// The landing page tells old Android devices the APK won't install (#264).
const root = join(import.meta.dirname, '../..');
const source = readFileSync(join(root, 'website/assets/android-check.js'), 'utf8');
const page = readFileSync(join(root, 'website/index.html'), 'utf8');

const check = () => {
  const module = { exports: {} };
  runInNewContext(source, { module });
  return module.exports;
};

const UA = {
  kitkatStock:
    'Mozilla/5.0 (Linux; U; Android 4.4.2; en-us; SAMSUNG-SM-T230 Build/KOT49H) AppleWebKit/534.30 (KHTML, like Gecko) Version/4.0 Safari/534.30',
  kitkatChrome:
    'Mozilla/5.0 (Linux; Android 4.4.2; SM-T230) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/81.0.4044.138 Safari/537.36',
  lollipop50:
    'Mozilla/5.0 (Linux; Android 5.0; SM-G900F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.74 Mobile Safari/537.36',
  lollipop51:
    'Mozilla/5.0 (Linux; Android 5.1.1; SM-J320F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/95.0.4638.74 Mobile Safari/537.36',
  chromeFrozen:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  firefoxOn50: 'Mozilla/5.0 (Android 10; Mobile; rv:130.0) Gecko/130.0 Firefox/130.0',
  samsung:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  operaMini: 'Opera/9.80 (Android; Opera Mini/36.2.2254/119.132; U; id) Presto/2.12.423 Version/12.16',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  ipad:
    'Mozilla/5.0 (iPad; CPU OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  desktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

// The page's own inline script (last <script>), which links the APK from the
// GitHub release lookup. Run for real, with fetch stubbed.
const pageScript = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1];
async function release(window) {
  window.fetch = () =>
    Promise.resolve({
      ok: true,
      json: () => ({ tag_name: 'v9', assets: [{ name: 'app.apk', browser_download_url: 'https://example.org/app.apk' }] }),
    });
  window.eval(pageScript);
  for (let i = 0; i < 5; i++) await new Promise((done) => setTimeout(done, 0));
}

/** Runs the script on the real landing page with a given User-Agent. */
async function visit(ua, { touch = 0, releaseFirst = false, releaseAfter = false } = {}) {
  const { window } = new JSDOM(page, { runScripts: 'outside-only' });
  if (window.document.readyState === 'loading') {
    await new Promise((done) => window.document.addEventListener('DOMContentLoaded', done));
  }
  if (releaseFirst) await release(window);
  runInNewContext(source, { document: window.document, navigator: { userAgent: ua, maxTouchPoints: touch } });
  if (releaseAfter) await release(window);
  const hero = window.document.querySelector('a.hero-apk');
  const visible = (el) => !el.hidden && el.style.display !== 'none';
  const shown = (sel) => [...window.document.querySelectorAll(sel)].filter((el) => !el.hidden).length;
  const apk = [...window.document.querySelectorAll('a.apk')];
  return {
    apkVisible: apk.filter((a) => a.style.display !== 'none').length,
    apkTotal: apk.length,
    tooOld: shown('.apk-too-old'),
    needs: shown('.apk-needs'),
    ok: shown('.apk-ok'),
    hero: {
      href: hero.getAttribute('href'),
      apk: hero.classList.contains('apk'),
      target: hero.getAttribute('target'),
      label: [...hero.children].filter(visible).map((el) => el.textContent.trim()).filter(Boolean).join(' '),
    },
    text: window.document.querySelector('.apk-too-old').textContent,
    aboutHidden: window.document.querySelector('.apk-about').style.display === 'none',
  };
}

describe('android check before the APK', () => {
  it('reads the Android version from real User-Agents', () => {
    const { androidVersion } = check();
    expect(androidVersion(UA.kitkatStock)).toEqual({ major: 4, minor: 4 });
    expect(androidVersion(UA.lollipop51)).toEqual({ major: 5, minor: 1 });
    expect(androidVersion(UA.chromeFrozen)).toEqual({ major: 10, minor: 0 });
    expect(androidVersion(UA.operaMini)).toBeNull();
    expect(androidVersion('Mozilla/5.0 (linux; android 4.4.2)')).toEqual({ major: 4, minor: 4 });
  });

  it('sorts devices against the minimum (API 22 = Android 5.1)', () => {
    const { verdict } = check();
    expect(verdict(UA.kitkatStock, 22)).toBe('too-old');
    expect(verdict(UA.kitkatChrome, 22)).toBe('too-old');
    expect(verdict(UA.lollipop50, 22)).toBe('too-old');
    expect(verdict(UA.lollipop51, 22)).toBe('ok');
    expect(verdict(UA.chromeFrozen, 22)).toBe('ok');
    expect(verdict(UA.samsung, 22)).toBe('ok');
    // Firefox reports Android 10 on any older Android: treated as unreadable.
    expect(verdict(UA.firefoxOn50, 22)).toBe('unknown');
    expect(verdict(UA.operaMini, 22)).toBe('unknown');
    expect(verdict(UA.iphone, 22)).toBe('not-android');
    expect(verdict(UA.desktop, 22)).toBe('not-android');
    expect(verdict(UA.lollipop51, 24)).toBe('too-old');
  });

  it('swaps the APK buttons for a note naming the version on an old device', async () => {
    const v = await visit(UA.kitkatStock);
    expect(v.apkTotal).toBe(2);
    expect(v.apkVisible).toBe(0);
    expect(v.tooOld).toBe(2);
    expect(v.text).toBe('Your Android 4.4 is too old for the app, which needs Android 5.1 or newer. A newer phone, or a laptop with the web app, will do.');
    // The card's general text ("allow installing...") gives way too.
    expect(v.aboutHidden).toBe(true);
  });

  it('adds the minimum next to the button when the version is unreadable', async () => {
    expect(await visit(UA.operaMini)).toMatchObject({ apkVisible: 2, tooOld: 0, needs: 2 });
  });

  it('says it works on an Android that can run it', async () => {
    for (const ua of [UA.lollipop51, UA.chromeFrozen, UA.samsung]) {
      expect(await visit(ua), ua).toMatchObject({ apkVisible: 2, tooOld: 0, needs: 0, ok: 2 });
    }
  });

  it('changes nothing on a computer, touch screen or not', async () => {
    for (const touch of [0, 10]) {
      const v = await visit(UA.desktop, { touch });
      expect(v).toMatchObject({ apkVisible: 2, tooOld: 0, needs: 0, ok: 0 });
      expect(v.hero.label).toBe('Android app');
      // Our own route, never github.com, which the GitHub app claims (#273).
      expect(v.hero).toMatchObject({ apk: true, target: null, href: 'https://thd-room-finder.vercel.app/api/download' });
    }
    // The release lookup adds the version and leaves the link alone.
    const linked = await visit(UA.desktop, { releaseAfter: true });
    expect(linked.hero).toMatchObject({ apk: true, href: 'https://thd-room-finder.vercel.app/api/download', label: 'Android app v9' });
    // A real Mac reports no touch points.
    expect((await visit(UA.mac, { touch: 0 })).hero.label).toBe('Android app');
  });

  it('sends iPhone and iPad to the Home Screen steps instead of an APK', async () => {
    for (const [ua, touch] of [[UA.iphone, 5], [UA.iphoneChrome, 5], [UA.ipad, 5], [UA.mac, 5]]) {
      const v = await visit(ua, { touch });
      expect(v.hero, ua).toEqual({ href: '#iphone', apk: false, target: null, label: 'Add to Home Screen' });
      expect(v.ok, ua).toBe(0);
    }
  });

  it('keeps the Home Screen button whichever runs first, the swap or the release lookup', async () => {
    for (const order of [{ releaseFirst: true }, { releaseAfter: true }]) {
      const v = await visit(UA.iphone, { touch: 5, ...order });
      expect(v.hero, JSON.stringify(order)).toEqual({ href: '#iphone', apk: false, target: null, label: 'Add to Home Screen' });
    }
  });

  it("keeps the page's minimum equal to the app's minSdkVersion", () => {
    const gradle = readFileSync(join(root, 'android/variables.gradle'), 'utf8');
    const minSdk = Number(/minSdkVersion\s*=\s*(\d+)/.exec(gradle)[1]);
    const meta = Number(/<meta name="android-min-sdk" content="(\d+)">/.exec(page)[1]);
    expect(meta).toBe(minSdk);
    // The text before the script runs says the same version.
    const version = check().apiToVersion(minSdk);
    const shown = [...page.matchAll(/class=(?:"|&quot;)android-min(?:"|&quot;)>([^<]*)</g)].map(([, v]) => v);
    expect(shown.length).toBeGreaterThanOrEqual(10); // English and German, hero and card
    for (const v of shown) expect(v).toBe(version);
  });

  it('is plain ES5, so the KitKat browser runs it', () => {
    expect(() => parse(source, { ecmaVersion: 5 })).not.toThrow();
  });
});
