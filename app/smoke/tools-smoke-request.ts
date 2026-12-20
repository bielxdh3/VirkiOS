export function isExpectedAbortedAudioRequest(url: string, errorText: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith('/beep.mp3') && errorText === 'net::ERR_ABORTED';
  } catch {
    return false;
  }
}
