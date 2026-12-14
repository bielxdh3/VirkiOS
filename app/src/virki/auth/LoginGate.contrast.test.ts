import { describe, expect, it } from 'vitest';

const { readFileSync } = globalThis.process.getBuiltinModule('node:fs');
const component = readFileSync(new URL('./LoginGate.vue', import.meta.url), 'utf8');
const tokens = readFileSync(new URL('../tokens.css', import.meta.url), 'utf8');

function ruleBody(css: string, selector: string): string {
  const selectorStart = css.indexOf(`${selector} {`);
  if (selectorStart < 0) {
    throw new Error(`CSS rule not found: ${selector}`);
  }
  const open = css.indexOf('{', selectorStart);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

function declarations(css: string, selector: string): Map<string, string> {
  const body = ruleBody(css, selector);
  const values = new Map<string, string>();
  for (const match of body.matchAll(/(--[\w-]+|[\w-]+)\s*:\s*([^;]+);/gu)) {
    values.set(match[1]!, match[2]!.trim());
  }
  return values;
}

function resolveColor(value: string, vars: Map<string, string>): string {
  const variable = /^var\((--[\w-]+)\)$/u.exec(value);
  if (!variable) {
    return value;
  }
  const resolved = vars.get(variable[1]!);
  if (!resolved) {
    throw new Error(`CSS variable ${variable[1]} is not defined for this theme`);
  }
  return resolved;
}

function luminance(color: string): number {
  const match = /^#([\da-f]{3}|[\da-f]{6})$/iu.exec(color);
  if (!match) {
    throw new Error(`Expected an opaque hex color, got ${color}`);
  }
  const hex = match[1]!.length === 3 ? match[1]!.replace(/./gu, (digit) => digit.repeat(2)) : match[1]!;
  const [red, green, blue] = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const linear = (channel: number) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  return 0.2126 * linear(red!) + 0.7152 * linear(green!) + 0.0722 * linear(blue!);
}

function contrastRatio(foreground: string, background: string): number {
  const [lighter, darker] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (lighter! + 0.05) / (darker! + 0.05);
}

describe('LoginGate button text contrast', () => {
  const button = declarations(component, '.vk-lock-btn');
  const color = button.get('color');
  const background = button.get('background');
  if (!color || !background) {
    throw new Error('Lock-screen button colors are not defined');
  }

  const dark = declarations(tokens, ':root');
  const light = new Map([...dark, ...declarations(tokens, 'html:not(.dark)')]);

  for (const [name, vars] of [['dark', dark], ['light', light]] as const) {
    it(`meets WCAG AA normal-text contrast in the ${name} theme`, () => {
      const ratio = contrastRatio(resolveColor(color, vars), resolveColor(background, vars));
      expect(ratio, `${name} theme contrast ratio`).toBeGreaterThanOrEqual(4.5);
    });
  }
});
