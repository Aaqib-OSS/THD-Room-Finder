import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { parse } from 'acorn';
import { describe, expect, it } from 'vitest';

// The app explains a too-old browser or WebView instead of a blank page (#265).
const html = readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8');
const source = /<script id="engine-check">([\s\S]*?)<\/script>/.exec(html)[1];

/** Runs the check with a fake page; `syntax` false makes the probe fail. */
function run({ modules = true, syntax = true, language = 'en-US', saved = null } = {}) {
  const root = { innerHTML: 'crawler links' };
  const sandbox = {
    navigator: { language },
    localStorage: { getItem: () => saved },
    document: {
      createElement: () => (modules ? { noModule: false } : {}),
      getElementById: () => root,
    },
  };
  if (!syntax) {
    sandbox.Function = function () {
      throw new SyntaxError('Unexpected token');
    };
    runInNewContext(`Function = this.Function; ${source}`, sandbox);
  } else {
    runInNewContext(source, sandbox);
  }
  return root.innerHTML;
}

describe('too-old engine message', () => {
  it('leaves the page alone on an engine that can run the bundle', () => {
    expect(run()).toBe('crawler links');
  });

  it('explains when the newest syntax the bundle uses does not parse', () => {
    expect(run({ syntax: false })).toContain('THD Room Finder needs a newer browser than this one.');
  });

  it('explains when module scripts are not supported, in German for a German browser', () => {
    expect(run({ modules: false, language: 'de-DE' })).toContain('THD Room Finder braucht einen neueren Browser');
  });

  it('follows the language chosen in the app over the browser language', () => {
    expect(run({ modules: false, language: 'de-DE', saved: 'en' })).toContain('needs a newer browser');
  });

  it('runs before the bundle, after #root, and is plain ES5', () => {
    expect(html.indexOf('id="root"')).toBeLessThan(html.indexOf('id="engine-check"'));
    expect(html.indexOf('id="engine-check"')).toBeLessThan(html.indexOf('type="module"'));
    expect(() => parse(source, { ecmaVersion: 5 })).not.toThrow();
  });

  it('probes exactly the floor build.target pins: fails below it, passes at it', () => {
    const probe = /new Function\('([^']*)'\)/.exec(source)[1];
    const body = `(function () { ${probe} })`;
    // ??= is ES2021 (Chrome 85); class fields ES2022 (Chrome 72).
    expect(() => parse(body, { ecmaVersion: 2020 })).toThrow();
    expect(() => parse(body, { ecmaVersion: 2022 })).not.toThrow();
    expect(() => new Function(probe)).not.toThrow();
    const vite = readFileSync(join(import.meta.dirname, '../../vite.config.ts'), 'utf8');
    expect(vite).toMatch(/target: \['chrome85'/);
  });
});
