import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { parse } from 'acorn';
import { describe, expect, it } from 'vitest';

// The landing pages pick a language the way the app does (#263).
const source = readFileSync(join(import.meta.dirname, '../../website/assets/lang.js'), 'utf8');

const rules = () => {
  const module = { exports: {} };
  runInNewContext(source, { module });
  return module.exports;
};

/** Runs the script as a page would, with a fake window. */
function visit({ page = 'en', search = '', hash = '', saved = null, browser = 'en-US', blocked = false, back = false } = {}) {
  const store = { thd_locale: saved };
  const moved = [];
  const listeners = [];
  const localStorage = {
    getItem: (k) => { if (blocked) throw new Error('blocked'); return store[k] ?? null; },
    setItem: (k, v) => { if (blocked) throw new Error('blocked'); store[k] = v; },
  };
  const urls = [];
  const window = {
    localStorage,
    history: { state: null, replaceState: (state, title, url) => urls.push(url) },
    navigator: { language: browser },
    performance: { getEntriesByType: () => [{ type: back ? 'back_forward' : 'navigate' }] },
    location: { pathname: '/about/', search, hash, replace: (to) => moved.push(to) },
    document: { documentElement: { lang: page }, addEventListener: (type, fn) => listeners.push(fn) },
  };
  runInNewContext(source, window);
  const click = (hreflang) =>
    listeners.forEach((fn) => fn({ target: { id: 'lang', getAttribute: () => hreflang, parentNode: null } }));
  return { moved, store, click, urls };
}

describe('landing page language', () => {
  it('follows the app: ?lang, then the saved choice, then the browser, then English', () => {
    const { wanted } = rules();
    expect(wanted('?lang=en', 'de', 'de-DE')).toBe('en');
    expect(wanted('', 'de', 'en-US')).toBe('de');
    expect(wanted('', 'en', 'de-DE')).toBe('en');
    expect(wanted('', null, 'de-AT')).toBe('de');
    expect(wanted('', 'fr', 'fr-FR')).toBe('en');
    expect(wanted('?lang=DE', null, undefined)).toBe('en');
  });

  it('moves a German browser from the English page to de/, keeping query and hash', () => {
    expect(visit({ browser: 'de-DE', search: '?utm=x', hash: '#faq' }).moved).toEqual(['de/?utm=x#faq']);
  });

  it('moves to de/ when German was saved, in the app or on the page', () => {
    expect(visit({ saved: 'de' }).moved).toEqual(['de/']);
  });

  it('stays on English when English was saved or asked for', () => {
    expect(visit({ browser: 'de-DE', saved: 'en' }).moved).toEqual([]);
    const asked = visit({ browser: 'de-DE', saved: 'de', search: '?lang=en' });
    expect(asked.moved).toEqual([]);
    expect(asked.store.thd_locale).toBe('en');
    expect(asked.urls).toEqual(['/about/']);
    expect(visit({ search: '?lang=en&utm=x', hash: '#faq' }).urls).toEqual(['/about/?utm=x#faq']);
    expect(visit({ search: '?utm=x&lang=en' }).urls).toEqual(['/about/?utm=x']);
  });

  it('saves ?lang=de and moves on from the English page', () => {
    const v = visit({ search: '?lang=de' });
    expect(v.store.thd_locale).toBe('de');
    expect(v.moved).toEqual(['de/?lang=de']);
  });

  it('does not move again when the visitor steps back to the English page', () => {
    expect(visit({ saved: 'de', back: true }).moved).toEqual([]);
  });

  it('never moves the German page', () => {
    expect(visit({ page: 'de', browser: 'en-US', saved: 'en' }).moved).toEqual([]);
  });

  it('saves the language the switch leads to', () => {
    const v = visit({ page: 'de', browser: 'de-DE' });
    v.click('en');
    expect(v.store.thd_locale).toBe('en');
  });

  it('still lets a visitor with blocked storage leave German through ?lang=en, also on reload', () => {
    expect(() => visit({ blocked: true, browser: 'de-DE' })).not.toThrow();
    const v = visit({ blocked: true, browser: 'de-DE', search: '?lang=en' });
    expect(v.moved).toEqual([]);
    // Not saved, so ?lang=en stays in the address for the next load.
    expect(v.urls).toEqual([]);
    expect(visit({ blocked: true, browser: 'de-DE' }).moved).toEqual(['de/']);
  });

  it('is plain ES5, so old Android browsers run it', () => {
    expect(() => parse(source, { ecmaVersion: 5 })).not.toThrow();
  });
});
