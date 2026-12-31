import { describe, expect, it } from 'vitest';
import { decodeMimeWords, encodeMimeWord } from './mime-converter.service';

describe('encodeMimeWord', () => {
  it('encodes unicode and spaces in Q and B formats', () => {
    expect(encodeMimeWord('Café ☕', 'Q')).toBe('=?UTF-8?Q?Caf=C3=A9_=E2=98=95?=');
    expect(encodeMimeWord('Café ☕', 'B')).toBe('=?UTF-8?B?Q2Fmw6kg4piV?=');
    expect(encodeMimeWord('Hello World', 'Q')).toBe('=?UTF-8?Q?Hello_World?=');
    expect(encodeMimeWord('Hello World', 'B')).toBe('=?UTF-8?B?SGVsbG8gV29ybGQ=?=');
  });

  it('keeps the output empty for an empty input', () => {
    expect(encodeMimeWord('', 'Q')).toBe('');
    expect(encodeMimeWord('', 'B')).toBe('');
  });
});

describe('decodeMimeWords', () => {
  it('decodes Q, B, joined and embedded words', () => {
    expect(decodeMimeWords('=?UTF-8?Q?Caf=C3=A9_=E2=98=95?=').value).toBe('Café ☕');
    expect(decodeMimeWords('=?UTF-8?B?Q2Fmw6kg4piV?=').value).toBe('Café ☕');
    expect(decodeMimeWords('Subject: =?UTF-8?Q?Caf=C3=A9?= =?UTF-8?Q?_Time?=').value).toBe('Subject: Café Time');
  });

  it('passes plain text through and keeps an empty input empty', () => {
    expect(decodeMimeWords('plain subject')).toEqual({ value: 'plain subject', error: null });
    expect(decodeMimeWords('')).toEqual({ value: '', error: null });
  });

  it('reports malformed encoded words instead of silently passing them through', () => {
    for (const invalid of [
      '=?UTF-8?Q?Caf=C3=A9',
      '=?UTF-8?X?abc?=',
      '=?UTF-8?Q?Caf=ZZ?=',
      '=?UTF-8?Q?Caf=C?=',
      '=?UTF-8?B?not-base64?=',
      '=?UTF-8?B?SGVsbG8?=',
      '=?UTF-8?B??=',
      '=?UTF-8?Q?Caf=C3=A9?= =?UTF-8?Q?broken',
    ]) {
      expect(decodeMimeWords(invalid)).toEqual({ value: '', error: 'invalid-encoded-word' });
    }
  });
});