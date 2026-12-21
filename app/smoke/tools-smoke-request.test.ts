import { describe, expect, it } from 'vitest';
import { isExpectedAbortedAudioRequest } from './tools-smoke-request';

describe('smoke request failure filtering', () => {
  it('allows local Compose writes but blocks production and cross-origin writes', async () => {
    const requests = await import('./tools-smoke-request');
    const shouldBlockSmokeRequest = Reflect.get(requests, 'shouldBlockSmokeRequest') as
      | ((method: string, target: string | undefined, requestUrl: string, baseOrigin: string) => boolean)
      | undefined;
    expect(shouldBlockSmokeRequest, 'shouldBlockSmokeRequest should enforce the smoke target policy').toBeTypeOf('function');
    if (!shouldBlockSmokeRequest) return;

    const portal = 'http://virki-os:8080';
    expect(shouldBlockSmokeRequest('POST', 'compose', `${portal}/api/tools`, portal)).toBe(false);
    expect(shouldBlockSmokeRequest('POST', 'compose', 'https://example.test/write', portal)).toBe(true);
    expect(shouldBlockSmokeRequest('DELETE', undefined, `${portal}/api/tools`, portal)).toBe(true);
    expect(shouldBlockSmokeRequest('POST', 'production', `${portal}/api/tools`, portal)).toBe(true);
    expect(shouldBlockSmokeRequest('GET', 'production', `${portal}/api/tools`, portal)).toBe(false);
    expect(shouldBlockSmokeRequest('HEAD', 'production', 'https://example.test/', portal)).toBe(false);
  });

  it('ignores only a canceled Beep.mp3 load after a tool action', () => {
    expect(isExpectedAbortedAudioRequest('http://virki-os:8080/Beep.mp3', 'net::ERR_ABORTED')).toBe(true);
    expect(isExpectedAbortedAudioRequest('http://virki-os:8080/Beep.mp3', 'net::ERR_CONNECTION_REFUSED')).toBe(false);
    expect(isExpectedAbortedAudioRequest('http://virki-os:8080/api', 'net::ERR_ABORTED')).toBe(false);
  });
});
