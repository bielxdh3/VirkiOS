import { describe, expect, it } from 'vitest';
import { darkThemeOverrides } from '@/themes';
import css from './tokens.css?raw';

describe('tema Virki', () => {
  it('usa azul de marca e fundo escuro', () => {
    expect(String(darkThemeOverrides.common?.primaryColor).toLowerCase().startsWith('#4fa8ff')).toBe(true);
    expect(darkThemeOverrides.common?.bodyColor).toBe('#0E0F14');
  });

  it('define as fontes locais', () => {
    expect(darkThemeOverrides.common?.fontFamily).toBe('var(--vk-font), system-ui, sans-serif');
    expect(darkThemeOverrides.common?.fontFamilyMono).toBe("'JetBrains Mono', monospace");
  });

  it('tokens.css contém as variáveis', () => {
    expect(css).toContain('--vk-brand: #4FA8FF');
    expect(css).toContain('--vk-bg: #0E0F14');
    expect(css).toContain('--vk-ease: cubic-bezier(0.22, 1.15, 0.36, 1)');
  });

  it('tokens.css cobre as preferências de animação', () => {
    expect(css).toMatch(/html.vk-motion-reduzidas[^{]*{[^}]*0.15s/);
    expect(css).toMatch(/html.vk-motion-desligadas[^{]*{[^}]*transition: none !important;[^}]*animation: none !important/);
  });
});
