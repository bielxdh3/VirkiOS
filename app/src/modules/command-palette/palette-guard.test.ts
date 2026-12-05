import { describe, expect, it } from 'vitest';
import { canOpenPalette } from './palette-guard';

describe('canOpenPalette', () => {
  it('stays closed on home and opens elsewhere', () => {
    expect(canOpenPalette('home')).toBe(false);
    expect(canOpenPalette('about')).toBe(true);
    expect(canOpenPalette(undefined)).toBe(true);
  });
});
