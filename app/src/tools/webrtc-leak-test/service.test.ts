import { describe, expect, it } from 'vitest';
import { gatherFromServer, natTypeOf, parseCandidate, summarize } from './service';

const srflx = 'candidate:842163049 1 udp 1677729535 203.0.113.5 54321 typ srflx raddr 0.0.0.0 rport 0';
const host = 'candidate:1 1 udp 2122260223 192.168.1.20 54321 typ host generation 0';
const mdns = 'candidate:2 1 udp 2113937151 a1b2c3d4-0000.local 54321 typ host generation 0';

describe('parseCandidate', () => {
  it('reads type and address', () => {
    expect(parseCandidate(srflx)).toEqual({ type: 'srflx', address: '203.0.113.5' });
    expect(parseCandidate(host)).toEqual({ type: 'host', address: '192.168.1.20' });
  });
  it('gives null for junk', () => expect(parseCandidate('hello')).toBeNull());
  it('names the NAT', () => {
    expect(natTypeOf('srflx')).toBe('nat');
    expect(natTypeOf('host')).toBe('local');
    expect(natTypeOf('x')).toBe('unknown');
  });
});

/** A connection that fires the given candidate lines, then the end marker. */
function fakeConnection(lines: string[]) {
  return () => {
    const pc = {
      onicecandidate: null as ((e: { candidate: { candidate: string } | null }) => void) | null,
      createDataChannel: () => ({}),
      createOffer: async () => ({}),
      setLocalDescription: async () => {
        setTimeout(() => {
          lines.forEach((candidate) => pc.onicecandidate?.({ candidate: { candidate } }));
          pc.onicecandidate?.({ candidate: null });
        }, 0);
      },
      close: () => {},
    };
    return pc as unknown as RTCPeerConnection;
  };
}

describe('gatherFromServer', () => {
  it('takes the public address from the first srflx candidate and lists local addresses (not mDNS names)', async () => {
    const r = await gatherFromServer('stun.example', 1000, fakeConnection([host, mdns, srflx]));
    expect(r.publicIp).toBe('203.0.113.5');
    expect(r.hostAddresses).toEqual(['192.168.1.20']);
  });
  it('times out when only host candidates arrive', async () => {
    const r = await gatherFromServer('stun.example', 1000, fakeConnection([host]));
    expect(r.publicIp).toBeUndefined();
    expect(r.failed).toBe('timeout');
  });
  it('is unavailable when the connection cannot be made (blocked WebRTC)', async () => {
    const r = await gatherFromServer('stun.example', 1000, () => { throw new DOMException('no', 'NotAllowedError'); });
    expect(r.failed).toBe('unavailable');
  });
  it('is unavailable for a stubbed connection', async () => {
    const r = await gatherFromServer('stun.example', 1000, () => ({}) as RTCPeerConnection);
    expect(r.failed).toBe('unavailable');
  });
});

describe('summarize', () => {
  const res = (publicIp?: string, failed?: 'unavailable' | 'timeout') => ({ server: 's', publicIp, failed, hostAddresses: [] });
  it('says same when WebRTC shows the address websites see', () => expect(summarize([res('1.1.1.1')], '1.1.1.1').verdict).toBe('same'));
  it('says leak when WebRTC shows another address', () => expect(summarize([res('2.2.2.2')], '1.1.1.1').verdict).toBe('leak'));
  it('says unavailable when WebRTC is blocked everywhere', () => expect(summarize([res(undefined, 'unavailable')], '1.1.1.1').verdict).toBe('unavailable'));
  it('says none when nothing answered', () => expect(summarize([res(undefined, 'timeout')], '1.1.1.1').verdict).toBe('none'));
});
