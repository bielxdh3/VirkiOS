import { describe, expect, it } from 'vitest';
import { isExpectedAbortedAudioRequest } from './tools-smoke-request';

describe('smoke request failure filtering', () => {
  it('ignores only a canceled Beep.mp3 load after a tool action', () => {
    expect(isExpectedAbortedAudioRequest('http://virki-os:8080/Beep.mp3', 'net::ERR_ABORTED')).toBe(true);
    expect(isExpectedAbortedAudioRequest('http://virki-os:8080/Beep.mp3', 'net::ERR_CONNECTION_REFUSED')).toBe(false);
    expect(isExpectedAbortedAudioRequest('http://virki-os:8080/api', 'net::ERR_ABORTED')).toBe(false);
  });
});
