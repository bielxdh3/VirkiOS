import { MD5 } from 'crypto-es';
import { translate as t } from '@/plugins/i18n.plugin';

export { getAuthHeaderCheckResult };

function getAuthHeaderCheckResult({ message, password }: { message: string; password: string }) {
  let calculatedHash;
  const method = extractComponent('^([A-Z]+) sip', message);
  const username = extractComponent('username="([^"]+)"', message);
  const realm = extractComponent('realm="([^"]+)"', message);
  const uri = extractComponent('uri="([^"]+)"', message);
  const nonce = extractComponent('[^c]nonce="([^"]+)"', message);
  const cnonce = extractComponent('cnonce="([^"]+)"', message);
  const nc = extractComponent('nc=([0-9a-f]+)', message);
  const qop = extractComponent('qop="?(auth-int|auth)"?', message);
  const response = extractComponent('response="([^"]+)"', message);
  const ha1 = MD5(`${username}:${realm}:${password}`).toString();
  // SIP bodies travel with CRLF line ends; a textarea hands them over as LF.
  const body = message.split(/\r?\n\r?\n/).slice(1).join('\n\n').replace(/\r?\n/g, '\r\n');
  const entity = qop.toLowerCase() === 'auth-int' ? `:${MD5(body).toString()}` : '';
  const ha2 = MD5(`${method}:${uri}${entity}`).toString();
  if (qop.toLowerCase().startsWith('auth')) {
    calculatedHash = MD5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`).toString();
  } else {
    calculatedHash = MD5(`${ha1}:${nonce}:${ha2}`).toString();
  }
  return response === calculatedHash;
}

function extractComponent(regex: string, source: string): string {
  const processor = new RegExp(regex, 'i');
  const matchResult = processor.exec(source);
  if (matchResult !== null && matchResult.length > 1) {
    return matchResult[1];
  } else {
    return t('tools.sip-auth.text.not-found');
  }
}
