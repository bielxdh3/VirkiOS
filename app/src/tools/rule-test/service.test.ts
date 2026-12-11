import { describe, expect, it } from 'vitest';
import { fakeFetch } from '../_net-utils/fake-fetch';
import { formatRuleTest, parseTrace, runRuleTest } from './service';

const trace = (ip: string, loc = 'BR') => `fl=1\nh=x\nip=${ip}\nloc=${loc}\ncolo=GRU\n`;

describe('parseTrace', () => {
  it('reads key=value lines', () => expect(parseTrace(trace('1.2.3.4'))).toMatchObject({ ip: '1.2.3.4', loc: 'BR', colo: 'GRU' }));
  it('keeps = signs inside a value', () => expect(parseTrace('uag=a=b')).toEqual({ uag: 'a=b' }));
});

describe('runRuleTest', () => {
  it('shows what each of the 12 sites saw and counts the different IPs', async () => {
    const calls: string[] = [];
    const fetchFn = fakeFetch({ 'ptest-1.': trace('9.9.9.9', 'US'), 'ptest-2.': () => new Response('', { status: 500 }) }, calls);
    // the other sites are unreachable: only 1 answered
    const rows = await runRuleTest({ fetchFn });
    expect(calls).toHaveLength(12);
    expect(rows[0]).toMatchObject({ ip: '9.9.9.9', country: 'US' });
    expect(rows[1].failed).toBe(true);
    const text = formatRuleTest(rows, 'failed', (n) => `unique ${n}`);
    expect(text).toContain('ptest-1.ipcheck.ing: 9.9.9.9 (US, GRU)');
    expect(text).toContain('ptest-2.ipcheck.ing: failed');
    expect(text.endsWith('unique 1')).toBe(true);
  });
  it('fails with network when none answers', async () => {
    await expect(runRuleTest({ fetchFn: fakeFetch({}) })).rejects.toMatchObject({ code: 'network' });
  });
});
