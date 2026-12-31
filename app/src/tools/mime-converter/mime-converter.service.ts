import libmime from 'libmime';

const encodedWordPattern = /=\?([\w*-]+)\?([QqBb])\?([^?\s]*)\?=/g;

function isValidQPayload(payload: string): boolean {
  if (/[^\x20-\x7E]/.test(payload)) {
    return false;
  }
  for (let index = 0; index < payload.length; index++) {
    if (payload[index] === '=') {
      if (!/^[0-9A-Fa-f]{2}$/.test(payload.slice(index + 1, index + 3))) {
        return false;
      }
      index += 2;
    }
  }
  return true;
}

function isValidBPayload(payload: string): boolean {
  return payload.length > 0 && payload.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(payload);
}

export function encodeMimeWord(input: string, encoding: 'Q' | 'B'): string {
  if (input === '') {
    return '';
  }
  return libmime.encodeWord(input, encoding);
}

export function decodeMimeWords(input: string): { value: string; error: string | null } {
  if (input === '') {
    return { value: '', error: null };
  }

  let invalid = false;
  const remainder = input.replace(encodedWordPattern, (_match, _charset, encoding, payload) => {
    if (encoding.toUpperCase() === 'Q') {
      if (!isValidQPayload(payload)) {
        invalid = true;
      }
    }
    else if (!isValidBPayload(payload)) {
      invalid = true;
    }
    return '';
  });

  if (invalid || remainder.includes('=?')) {
    return { value: '', error: 'invalid-encoded-word' };
  }

  try {
    return { value: libmime.decodeWords(input), error: null };
  }
  catch {
    return { value: '', error: 'invalid-encoded-word' };
  }
}