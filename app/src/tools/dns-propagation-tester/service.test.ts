import { describe, expect, it } from 'vitest';
import { vkToolConfigs } from '@/virki/kit/define-vk-tool';
import { dohBody, fakeFetch } from '../_net-utils/fake-fetch';
import { checkPropagation, formatPropagation } from './service';

const label = (key: string, p?: Record<string, unknown>) => `${key}${p ? JSON.stringify(p) : ''}`;

describe('checkPropagation', () => {
  it('asks every resolver and says they agree when the answers match', async () => {
    const calls: string[] = [];
    const fetchFn = fakeFetch({ 'dns.google': dohBody(0, ['1.1.1.1']), 'cloudflare-dns': dohBody(0, ['1.1.1.1']), 'dns.sb': dohBody(0, ['1.1.1.1']), alidns: dohBody(0, ['1.1.1.1']) }, calls);
    const result = await checkPropagation('https://Example.com/path', 'A', { fetchFn });
    expect(calls).toHaveLength(4);
    expect(calls[0]).toContain('name=example.com&type=A');
    expect(result.groups).toBe(1);
    expect(formatPropagation(result, label)).toContain('agree{"n":4}');
  });

  it('spots resolvers that still give an old answer', async () => {
    const fetchFn = fakeFetch({ 'dns.google': dohBody(0, ['1.1.1.1']), 'cloudflare-dns': dohBody(0, ['2.2.2.2']), 'dns.sb': dohBody(0, ['1.1.1.1']), alidns: dohBody(0, ['1.1.1.1']) });
    const result = await checkPropagation('example.com', 'A', { fetchFn });
    expect(result.groups).toBe(2);
    expect(formatPropagation(result, label)).toContain('differ{"n":2}');
  });

  it('keeps going when one resolver is unreachable', async () => {
    const fetchFn = fakeFetch({ 'dns.google': dohBody(0, ['1.1.1.1']), 'cloudflare-dns': dohBody(0, ['1.1.1.1']) });
    const result = await checkPropagation('example.com', 'A', { fetchFn });
    expect(result.answered).toBe(2);
    expect(formatPropagation(result, label)).toContain('failed');
  });

  it('fails with network when no resolver answers', async () => {
    await expect(checkPropagation('example.com', 'A', { fetchFn: fakeFetch({}) })).rejects.toMatchObject({ code: 'network' });
  });

  it('rejects text that is not a domain', async () => {
    await expect(checkPropagation('not a domain', 'A', { fetchFn: fakeFetch({}) })).rejects.toMatchObject({ code: 'invalid-input' });
  });
});

describe('dns-propagation-tester tool', () => {
  it('is a text tool with a record type option', async () => {
    await import('./index');
    const config = vkToolConfigs().find((c) => c.id === 'dns-propagation-tester')!;
    expect(config.template).toBe('texto');
    expect(config.options.map((o) => o.key)).toEqual(['type']);
    expect(config.errors).toContain('invalid-input');
  });
});
