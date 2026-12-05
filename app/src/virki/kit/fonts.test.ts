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
