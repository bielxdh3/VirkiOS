export function isExpectedAbortedAudioRequest(url: string, errorText: string): boolean {
  try {
    return new URL(url).pathname.toLowerCase().endsWith('/beep.mp3') && errorText === 'net::ERR_ABORTED';
  } catch {
    return false;
  }
}

export function isSmokeBlobUrl(url: string): boolean {
  try {
    return new URL(url).protocol === 'blob:';
  }
  catch {
    return false;
  }
}

export function shouldBlockSmokeRequest(method: string, target: string | undefined, requestUrl: string, baseOrigin: string): boolean {
  if (['GET', 'HEAD'].includes(method.toUpperCase())) return false;
  if (target !== 'compose') return true;
  try {
    return new URL(requestUrl).origin !== baseOrigin;
  } catch {
    return true;
  }
}
