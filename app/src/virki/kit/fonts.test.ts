// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { FONTS, fontFamily, loadFont } from './fonts';

describe('fonts', () => {
  it('has 25 fonts with unique ids, Sora first', () => {
    expect(FONTS).toHaveLength(25);
    expect(new Set(FONTS.map((f) => f.id)).size).toBe(25);
    expect(FONTS[0].id).toBe('sora');
    expect(FONTS[0].note).toBe('padrao');
    expect(FONTS.find((f) => f.id === 'atkinson-hyperlegible')?.note).toBe('leitura-facil');
  });

  it('maps the system font to system-ui', () => {
    expect(fontFamily('sistema')).toBe('system-ui');
  });

  it('resolves for fonts that need no loading', async () => {
    await expect(loadFont('arial')).resolves.toBeUndefined();
    await expect(loadFont('sistema')).resolves.toBeUndefined();
  });

  it('rejects unknown ids', async () => {
    await expect(loadFont('xyz')).rejects.toThrow();
  });
});

describe('fonts loading paths', () => {
  const noLoad = ['arial', 'sistema', 'satoshi', 'general-sans'];

  it('has a loader for every fontsource font', async () => {
    for (const font of FONTS.filter((f) => !noLoad.includes(f.id))) {
      await expect(loadFont(font.id), font.id).resolves.toBeUndefined();
    }
  }, 30000);

  it('injects one stylesheet link for a Fontshare font', async () => {
    const pending = loadFont('satoshi');
    const link = document.head.querySelector<HTMLLinkElement>('link[href$="fonts/fontshare/satoshi.css"]');
    expect(link).not.toBeNull();
    link?.onload?.(new Event('load'));
    await pending;
    void loadFont('satoshi');
    expect(document.head.querySelectorAll('link[href$="fonts/fontshare/satoshi.css"]')).toHaveLength(1);
  });

  it('keeps a generic fallback in every family', () => {
    for (const font of FONTS) {
      expect(font.family).toMatch(/system-ui|sans-serif|serif/);
    }
  });
});
