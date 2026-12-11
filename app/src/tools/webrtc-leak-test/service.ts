// Adapted from MyIP (https://github.com/jason5ng32/MyIP/blob/bca3c668bd3b7fbd11a6d062bee1a10eb1ee28cf/frontend/components/WebRtcTest.vue), AGPL-3.0.
export { STUN_SERVERS, parseCandidate, natTypeOf, summarize, gatherFromServer };
export type { Candidate, StunResult };

const STUN_SERVERS = ['stun.l.google.com:19302', 'stun.cloudflare.com', 'global.stun.twilio.com', 'stun.voip.blackberry.com:3478'];

interface Candidate {
  type: string;
  address: string;
}

/** `candidate:842163049 1 udp 1677729535 203.0.113.5 3478 typ srflx raddr ...` gives the type and the address. */
function parseCandidate(line: string): Candidate | null {
  const parts = line.replace(/^a=/, '').split(' ');
  const typIndex = parts.indexOf('typ');
  if (parts.length < 8 || typIndex < 0) {
    return null;
  }
  return { type: parts[typIndex + 1], address: parts[4] };
}

/** What the type of candidate says about the NAT between you and the internet. */
function natTypeOf(type: string): 'public' | 'nat' | 'symmetric' | 'local' | 'unknown' {
  switch (type) {
    case 'srflx': return 'nat';
    case 'prflx': return 'symmetric';
    case 'relay': return 'public';
    case 'host': return 'local';
    default: return 'unknown';
  }
}

interface StunResult {
  server: string;
  /** Address the STUN server saw (what any site can learn through WebRTC). */
  publicIp?: string;
  type?: string;
  failed?: 'unavailable' | 'timeout';
  /** Addresses of this device found on the way (not mDNS names). */
  hostAddresses: string[];
}

/** Opens a connection that only asks the STUN server "what is my address?" and reads the candidates. */
function gatherFromServer(server: string, timeoutMs = 5000, make: (config: RTCConfiguration) => RTCPeerConnection = (c) => new RTCPeerConnection(c)): Promise<StunResult> {
  return new Promise((resolve) => {
    const result: StunResult = { server, hostAddresses: [] };
    let pc: RTCPeerConnection | null = null;
    let done = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (failed?: StunResult['failed']) => {
      if (done) {
        return;
      }
      done = true;
      clearTimeout(timer);
      if (failed && !result.publicIp) {
        result.failed = failed;
      }
      resolve(result);
      try {
        pc?.close();
      }
      catch { /* a stubbed connection may have no close() */ }
    };
    timer = setTimeout(() => finish('timeout'), timeoutMs);
    try {
      pc = make({ iceServers: [{ urls: `stun:${server}` }] });
      if (typeof pc.createDataChannel !== 'function' || typeof pc.createOffer !== 'function') {
        finish('unavailable');
        return;
      }
      pc.onicecandidate = (event) => {
        if (!event.candidate) {
          finish('timeout');
          return;
        }
        const c = parseCandidate(event.candidate.candidate);
        if (!c) {
          return;
        }
        if ((c.type === 'srflx' || c.type === 'prflx') && !result.publicIp) {
          result.publicIp = c.address;
          result.type = c.type;
          finish();
        }
        else if (c.type === 'host' && !c.address.endsWith('.local')) {
          result.hostAddresses.push(c.address);
        }
      };
      pc.createDataChannel('');
      pc.createOffer().then((offer) => pc?.setLocalDescription(offer)).catch(() => finish('unavailable'));
    }
    catch {
      finish('unavailable');
    }
  });
}

/** Does WebRTC show an address that differs from the one websites see (a leak around your VPN or proxy)? */
function summarize(results: StunResult[], webIp: string | null): { webrtcIps: string[]; verdict: 'unavailable' | 'none' | 'same' | 'leak' } {
  const webrtcIps = [...new Set(results.map((r) => r.publicIp).filter((ip): ip is string => Boolean(ip)))];
  if (results.every((r) => r.failed === 'unavailable')) {
    return { webrtcIps, verdict: 'unavailable' };
  }
  if (webrtcIps.length === 0) {
    return { webrtcIps, verdict: 'none' };
  }
  if (webIp && webrtcIps.every((ip) => ip === webIp)) {
    return { webrtcIps, verdict: 'same' };
  }
  return { webrtcIps, verdict: webIp ? 'leak' : 'same' };
}
