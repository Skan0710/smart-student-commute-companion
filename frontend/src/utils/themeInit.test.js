import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { THEME_PREFERENCE_KEY } from './uiPreferences';

const script = readFileSync(new URL('../../public/theme-init.js', import.meta.url), 'utf8');

/** Runs the script as a page would, with this saved choice and device setting. */
function load(saved, deviceDark = false) {
  const classes = new Set();
  const root = { classList: { add: (name) => classes.add(name) }, style: {} };
  runInNewContext(script, {
    window: {
      localStorage: { getItem: (key) => (key === THEME_PREFERENCE_KEY && saved ? JSON.stringify(saved) : null) },
      matchMedia: () => ({ matches: deviceDark }),
    },
    document: { documentElement: root, querySelector: () => null },
  });
  return { dark: classes.has('dark'), scheme: root.style.colorScheme };
}

describe('theme-init.js', () => {
  it('applies the saved theme before the app loads', () => {
    expect(load('dark')).toEqual({ dark: true, scheme: 'dark' });
    expect(load('light', true)).toEqual({ dark: false, scheme: 'light' });
    expect(load(undefined, true)).toEqual({ dark: false, scheme: 'light' });
    expect(load('system', true).dark).toBe(true);
    expect(load('system', false).dark).toBe(false);
  });

  it('runs in the head, ahead of the page', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    expect(html.indexOf('/theme-init.js')).toBeGreaterThan(-1);
    expect(html.indexOf('/theme-init.js')).toBeLessThan(html.indexOf('</head>'));
  });
});
