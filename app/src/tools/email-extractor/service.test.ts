// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/string/email-extractor/email-extractor.service.test.ts
import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { extractEmails } from './service';

describe('extractEmails', () => {
  it('should extract single email from text', () => {
    const input = 'Contact us at hello@example.com';
    const result = extractEmails(input, false);
    expect(result).toBe('hello@example.com');
  });

  it('should extract multiple emails from text', () => {
    const input = 'Emails: a@b.com, c@d.org, e@f.net';
    const result = extractEmails(input, false);
    expect(result).toBe('a@b.com\nc@d.org\ne@f.net');
  });

  it('should deduplicate emails when unique is true', () => {
    const input = 'test@test.com, test@test.com, other@test.com';
    const result = extractEmails(input, true);
    expect(result).toBe('test@test.com\nother@test.com');
  });

  it('should return empty string for input with no emails', () => {
    const input = 'This text has no email addresses.';
    const result = extractEmails(input, false);
    expect(result).toBe('');
  });

  it('should return empty string for empty input', () => {
    const result = extractEmails('', false);
    expect(result).toBe('');
  });

  it('should handle emails with subdomains', () => {
    const input = 'user@sub.example.com';
    const result = extractEmails(input, false);
    expect(result).toBe('user@sub.example.com');
  });

  it('should handle emails with plus addressing', () => {
    const input = 'user+tag@example.com';
    const result = extractEmails(input, false);
    expect(result).toBe('user+tag@example.com');
  });

  it('should handle emails with dots in local part', () => {
    const input = 'firstname.lastname@example.com';
    const result = extractEmails(input, false);
    expect(result).toBe('firstname.lastname@example.com');
  });
});

describe('email-extractor tool', () => {
  const config = async () => {
    await import('./index');
    return vkToolConfigs().find((c) => c.id === 'email-extractor')!;
  };
  const ctx = { signal: new AbortController().signal, progress: () => {} };
  const run = async (text: string, opts: Record<string, unknown> = {}) => {
    const tool = await config();
    const defaults = Object.fromEntries(tool.options.map((o) => [o.key, o.default]));
    return tool.run({ id: 'texto', text }, { ...defaults, ...opts }, ctx);
  };

  it('uses the text template with the original options and defaults, in order', async () => {
    const { template, options } = await config();
    expect(template).toBe('texto');
    expect(options.map((o) => [o.key, o.kind, o.default])).toEqual([['unique', 'toggle', true]]);
  });

  it('run follows the options (case 1)', async () => {
    expect(await run('admin@test.com, admin@test.com, user@test.com', {})).toEqual({ id: 'texto', status: 'ok', text: 'admin@test.com\nuser@test.com' });
  });

  it('run follows the options (case 2)', async () => {
    expect(await run('a@b.com a@b.com', { unique: false })).toEqual({ id: 'texto', status: 'ok', text: 'a@b.com\na@b.com' });
  });
});
