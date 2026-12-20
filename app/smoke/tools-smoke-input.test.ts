import { createHmac } from 'node:crypto';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { clickSmokeAction } from './tools-smoke-action';
import { smokeInputValue } from './tools-smoke-input';

describe('tool smoke action detection', () => {
  it('recognizes a file processing action without treating file selection as work', async () => {
    const smokeActions = await import('./tools-smoke-action').catch(() => undefined);
    expect(smokeActions?.isSmokeActionName, 'isSmokeActionName should recognize actionable buttons').toBeTypeOf('function');
    if (!smokeActions) return;

    expect(smokeActions.isSmokeActionName('Change channels')).toBe(true);
    expect(smokeActions.isSmokeActionName('Choose files')).toBe(false);
  });

  it('recognizes the API tester submit action', async () => {
    const smokeActions = await import('./tools-smoke-action').catch(() => undefined);
    expect(smokeActions?.isSmokeActionName, 'isSmokeActionName should recognize API submission').toBeTypeOf('function');
    if (!smokeActions) return;

    expect(smokeActions.isSmokeActionName('Call API')).toBe(true);
  });

  it('dismisses blocking popups and does not wait for a download navigation', async () => {
    const calls: unknown[] = [];
    const page = { keyboard: { press: async (key: string) => { calls.push(['press', key]); } } };
    const action = { click: async (options: { timeout: number; noWaitAfter: true }) => { calls.push(['click', options]); } };

    await clickSmokeAction(page, action);

    expect(calls).toEqual([
      ['press', 'Escape'],
      ['click', { timeout: 3_000, noWaitAfter: true }],
    ]);
  });
});

describe('tool smoke input samples', () => {
  it('uses valid structured input for the JSON tools that rejected generic text', () => {
    expect(smokeInputValue('/javascript-to-json', 'Paste your JavaScript object here')).toBe('({ value: "virki", count: 2 })');
    expect(smokeInputValue('/jq-tester', 'JQ or JSONPath expression')).toBe('.value');
    expect(smokeInputValue('/jq-tester', 'JSON input')).toBe('{"value":"virki","count":2}');
    expect(smokeInputValue('/json-linter', 'JSON content')).toBe('{"value":"virki","count":2}');
    expect(smokeInputValue('/jwt-generator', 'JSON payload')).toBe('{"value":"virki","count":2}');
  });

  it('uses the input format for converters whose output format appears in the route', () => {
    expect(smokeInputValue('/xml-to-json', 'XML input')).toBe('<root>Virki smoke test</root>');
    expect(smokeInputValue('/csv-to-json', 'CSV input')).toBe('name,count\nvirki,2');
    expect(smokeInputValue('/yaml-to-json', 'YAML input')).toBe('value: virki\ncount: 2');
  });

  it('provides valid representative inputs for common validators and converters', () => {
    expect(smokeInputValue('/docker-run-to-kubernetes', 'Docker run command')).toContain('docker run');
    expect(smokeInputValue('/ipv4-subnet-calculator', 'IPv4 address or CIDR')).toBe('192.0.2.0/24');
    expect(smokeInputValue('/gtin-validator', 'Product code')).toBe('4006381333931');
    expect(smokeInputValue('/jwt-parser', 'JWT to decode')).toContain('.');
    expect(smokeInputValue('/ansible-vault-crypt-decrypt', 'Encryption password')).toBe('Virki-smoke-secret-42!');
  });

  it('uses valid samples for both sides of the base64-to-hex converter', () => {
    expect(smokeInputValue('/base64-hex-converter', 'Hex Array to encode')).toBe('2a');
    expect(smokeInputValue('/base64-hex-converter', 'Base64 Hex Array to decode')).toBe('NDI=');
  });

  it('pairs the JWT parser sample with its verification secret', () => {
    const [header, payload, signature] = smokeInputValue('/jwt-parser', 'JWT to decode').split('.');
    const secret = smokeInputValue('/jwt-parser', 'Secret or public key');

    expect(createHmac('sha256', secret).update(`${header}.${payload}`).digest('base64url')).toBe(signature);
  });

  it('uses the accepted image fixture for an image-to-PDF route', async () => {
    const smokeInput = await import('./tools-smoke-input').catch(() => undefined);
    const smokeFileFixture = Reflect.get(smokeInput ?? {}, 'smokeFileFixture') as
      | ((accept: string, path: string, fixtureDir: string) => string | undefined)
      | undefined;
    expect(smokeFileFixture, 'smokeFileFixture should select a safe input fixture').toBeTypeOf('function');
    if (!smokeFileFixture) return;

    expect(smokeFileFixture('image/png,image/*', '/pdf/image-to-pdf', 'fixtures'))
      .toBe(resolve('fixtures', 'face.png'));
  });
});
