// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/time/truncate-clock-time/truncate-clock-time.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { migratePath } from '@/virki/omni/migrated';
import { truncateClockTime } from './service';

describe('truncateClockTime', () => {
  it('should truncate time to hours only without zero padding', () => {
    const input = '12:34:56\n07:08:09';
    const result = truncateClockTime(input, false, false, false);
    expect(result).toBe('12\n07');
  });
  it('should truncate time to hours only without zero padding 2', () => {
    const input = '12:34:56\n7:08:09';
    const result = truncateClockTime(input, false, false, false);
    expect(result).toBe('12\n7');
  });

  it('should truncate time to hours and minutes with zero padding', () => {
    const input = '3:4:5\n7:8:9';
    const result = truncateClockTime(input, true, false, true);
    expect(result).toBe('03:04\n07:08');
  });

  it('should handle empty input gracefully', () => {
    const input = '';
    const result = truncateClockTime(input, false, false, false);
    expect(result).toBe('');
  });

  it('should throw an error if time contains more than 3 parts', () => {
    const input = '12:34:56:78';
    expect(() => truncateClockTime(input, false, false, false)).toThrow(
      'Time contains more than 3 parts on line 1'
    );
  });

  it('should throw an error if time contains invalid characters', () => {
    const input = '12:34:ab';
    expect(() => truncateClockTime(input, false, false, false)).toThrow(
      "Time doesn't contain valid seconds on line 1"
    );
  });

  it('should add zero seconds and minutes when zeroPrint is true', () => {
    const input = '12';
    const result = truncateClockTime(input, false, true, false);
    expect(result).toBe('12:0:0');
  });

  it('should pad single-digit hours, minutes, and seconds when zeroPadding is true', () => {
    const input = '1:2:3';
    const result = truncateClockTime(input, true, true, true);
    expect(result).toBe('01:02:00');
  });

  it('should handle multiple lines of input correctly', () => {
    const input = '12:34:56\n1:2:3\n7:8';
    const result = truncateClockTime(input, true, true, true);
    expect(result).toBe('12:34:00\n01:02:00\n07:08:00');
  });
});

describe('truncate-clock-time tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'truncate-clock-time')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const shape = async () => (await config()).options.map((o) => [o.key, o.kind, o.default]);

  const defaults = { truncate: 'seconds', zeroPrint: false, zeroPadding: true };

  it('replaces the OmniTools menu entry', () => {
    expect(migratePath('/omni/time/truncate-clock-time')).toBe('/truncate-clock-time');
  });

  it('is a text tool with the original options and defaults', async () => {
    expect(await config()).toMatchObject({ template: 'texto', category: 'Datetime', errors: ['invalid-time'] });
    expect(await shape()).toEqual([
      ['truncate', 'segmented', 'seconds'],
      ['zeroPrint', 'toggle', false],
      ['zeroPadding', 'toggle', true],
    ]);
  });

  it('run drops the seconds, or minutes and seconds', async () => {
    const { run } = await config();
    expect(await run({ id: 'texto', text: '01:28:06\n07:39:56' }, defaults, ctx)).toEqual({ id: 'texto', status: 'ok', text: '01:28\n07:39' });
    expect((await run({ id: 'texto', text: '04:42:03' }, { ...defaults, truncate: 'minutes' }, ctx)).text).toBe('04');
  });

  it('run explains a line that is not a time, with the line number in the details', async () => {
    const { run } = await config();
    expect(await run({ id: 'texto', text: '10:00\nabc' }, defaults, ctx)).toEqual({
      id: 'texto',
      status: 'error',
      error: { code: 'invalid-time', details: 'Time doesn\'t contain valid hours on line 2' },
    });
  });

  it('run gives an empty result for empty and blank text', async () => {
    const { run } = await config();
    for (const text of ['', '   ']) {
      expect(await run({ id: 'texto', text }, defaults, ctx)).toEqual({ id: 'texto', status: 'ok', text: '' });
    }
  });
});
