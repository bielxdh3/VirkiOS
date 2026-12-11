import { describe, expect, it } from 'vitest';
import { fakeFetch } from '../_net-utils/fake-fetch';
import { findMyIp, formatMyIp } from './service';

describe('findMyIp', () => {
  it('reads IPv4, IPv6 and the place of the IPv4', async () => {
    const fetchFn = fakeFetch({ 'api4.ipify.org': { ip: '203.0.113.7' }, 'api6.ipify.org': { ip: '2001:db8::7' }, 'api.ipapi.is': { ip: '203.0.113.7', asn: 'AS64500 Example Net', country: 'Brazil', city: 'Recife' } });
    const text = formatMyIp(await findMyIp({ fetchFn }), 'none');
    expect(text).toBe('IPv4: 203.0.113.7\nIPv6: 2001:db8::7\nCountry: Brazil\nCity: Recife\nNetwork: AS64500 Example Net');
  });

  it('says none for a family you do not have, and still gives the other', async () => {
    const fetchFn = fakeFetch({ 'api4.ipify.org': { ip: '203.0.113.7' }, 'api.ipapi.is': { error: 'x' } });
    const text = formatMyIp(await findMyIp({ fetchFn }), 'none');
    expect(text).toBe('IPv4: 203.0.113.7\nIPv6: none');
  });

  it('ignores an answer that is not an address of the right family', async () => {
    const fetchFn = fakeFetch({ 'api4.ipify.org': { ip: '2001:db8::7' }, 'api6.ipify.org': { ip: 'x' } });
    await expect(findMyIp({ fetchFn })).rejects.toMatchObject({ code: 'network' });
  });
});
