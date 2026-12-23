import { describe, expect, it } from 'vitest';
import { darkThemeOverrides, lightThemeOverrides } from '@/themes';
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
    expect(css).toContain('--vk-ease: cubic-bezier(0.16, 1, 0.3, 1)');
  });

  it('tem valores claros para os tokens usados pela página de ferramenta', () => {
    const light = css.slice(css.indexOf('html:not(.dark)'));
    for (const token of ['--vk-bg', '--vk-sidebar', '--vk-surface', '--vk-surface-active', '--vk-border', '--vk-surface-2', '--vk-text', '--vk-text-2', '--vk-brand']) {
      expect(light, token).toContain(token + ':');
    }
    expect(light).toContain('--vk-text: #1E293B');
  });

  it('tokens.css cobre as preferências de animação', () => {
    expect(css).toMatch(/html.vk-motion-reduzidas[^{]*{[^}]*0.15s/);
    expect(css).toMatch(/html.vk-motion-desligadas[^{]*{[^}]*transition: none !important;[^}]*animation: none !important/);
  });

  it('reduz movimento a opacidade ou nenhum efeito, sem transições espaciais', () => {
    const reduced = css.slice(css.indexOf('html.vk-motion-reduzidas *,'), css.indexOf('html.vk-motion-reduzidas [data-vk-entrance]'));
    expect(reduced).toContain('transition-property: opacity !important;');
    expect(reduced).toContain('animation: none !important;');
  });

  it('define um ritmo comum e transições reutilizáveis de página e lista', () => {
    expect(css).toContain('--vk-motion-fast: 150ms;');
    expect(css).toContain('--vk-motion-enter: 240ms;');
    expect(css).toContain('--vk-motion-ease-out: cubic-bezier(0.16, 1, 0.3, 1);');
    expect(css).toMatch(/\.tool-content > \*[^{]*{[^}]*animation: vk-page-enter/);
    expect(css).toContain('.vk-list-enter-active');
  });
});

describe('temas dos controles', () => {
  for (const [name, theme] of [['escuro', darkThemeOverrides], ['claro', lightThemeOverrides]] as const) {
    it(`define os controles no tema ${name}`, () => {
      expect(theme.Checkbox).toMatchObject({ sizeMedium: '18px', borderRadius: '5px' });
      expect(theme.Slider).toMatchObject({ railHeight: '6px', handleSize: '18px', handleColor: '#FFFFFF' });
      expect(theme.Input).toMatchObject({ heightMedium: '42px' });
      expect(theme.Button).toMatchObject({ heightMedium: '44px', borderRadiusMedium: '10px' });
      expect(theme.Select?.peers?.InternalSelectMenu).toMatchObject({ borderRadius: '10px' });
      expect(theme.Select?.peers?.InternalSelection).toMatchObject({ heightMedium: '42px', borderRadius: '10px' });
      expect(theme.Drawer).toBeDefined();
      expect(theme.Tooltip).toBeDefined();
      expect(theme.common?.cubicBezierEaseOut).toBe('cubic-bezier(0.16, 1, 0.3, 1)');
      // Exits and collapses keep Naive UI's plain curves.
      expect(theme.common?.cubicBezierEaseIn).toBeUndefined();
      expect(theme.common?.cubicBezierEaseInOut).toBeUndefined();
      expect(theme.InputNumber?.peers?.Input).toMatchObject({ heightMedium: '42px', borderRadius: '10px' });
    });
  }

  it('os valores repetidos do tema batem com tokens.css', () => {
    expect(css).toContain('--vk-ease: cubic-bezier(0.16, 1, 0.3, 1)');
    expect(css).toContain('--vk-surface-active: #1D2029');
    expect(css).toContain('--vk-surface-active: #E8EDF4');
    expect(darkThemeOverrides.Drawer).toMatchObject({ color: '#1D2029' });
    expect(darkThemeOverrides.Card).toMatchObject({ color: '#16181F', borderColor: '#23262E' });
    expect(lightThemeOverrides.Card).toMatchObject({ color: '#F8FAFC', borderColor: '#E2E8F0' });
    expect(lightThemeOverrides.Slider).toMatchObject({ railColor: '#E8EDF4', handleBoxShadowFocus: expect.stringContaining('#1865B859') });
    expect(css).toContain('.n-base-select-menu {');
    expect(css).toContain('border: 1px solid var(--vk-surface-2);');
  });

  it('o menu usa a cor da marca de cada tema na opção marcada', () => {
    expect(darkThemeOverrides.Select?.peers?.InternalSelectMenu).toMatchObject({ optionTextColorActive: '#4FA8FF' });
    expect(lightThemeOverrides.Select?.peers?.InternalSelectMenu).toMatchObject({ optionTextColorActive: '#1865B8' });
  });
});
