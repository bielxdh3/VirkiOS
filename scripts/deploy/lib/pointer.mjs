// The approval pointer: what the owner approved (a commit and the exact image digests built from it).
// Both the workflow that writes it and the host agent that reads it validate it with the same code.
export const SERVICES = ['portal', 'api', 'auth', 'bentopdf', 'cyberchef', 'omnitools', 'whisper'];

const SHA = /^[0-9a-f]{40}$/;
const DIGEST = /^sha256:[0-9a-f]{64}$/;
const KEYS = ['version', 'sha', 'run_id', 'approved_at', 'images'];

function reject(reason) {
  throw new Error(`Invalid approval pointer: ${reason}`);
}

export function validatePointer(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) reject('not an object');
  const extra = Object.keys(value).filter((key) => !KEYS.includes(key));
  if (extra.length > 0) reject(`unexpected key ${extra[0]}`);
  if (value.version !== 1) reject('unsupported version');
  if (typeof value.sha !== 'string' || !SHA.test(value.sha)) reject('sha must be 40 lowercase hex characters');
  if (!Number.isSafeInteger(value.run_id) || value.run_id <= 0) reject('run_id must be a positive integer');
  if (typeof value.approved_at !== 'string' || Number.isNaN(Date.parse(value.approved_at))) reject('approved_at must be a date');
  const images = value.images;
  if (!images || typeof images !== 'object' || Array.isArray(images)) reject('images missing');
  for (const key of Object.keys(images)) if (!SERVICES.includes(key)) reject(`unknown service ${key}`);
  for (const service of SERVICES) {
    if (typeof images[service] !== 'string' || !DIGEST.test(images[service])) reject(`${service} needs a sha256 digest`);
  }
  return value;
}

export function buildPointer({ sha, runId, digests, now = Date.now }) {
  return validatePointer({
    version: 1,
    sha,
    run_id: runId,
    approved_at: new Date(now()).toISOString(),
    images: Object.fromEntries(SERVICES.map((service) => [service, digests?.[service]])),
  });
}

// docker-compose.prod.yml reads one digest variable per service.
export function envFileFor(pointer) {
  const lines = [`VIRKI_RELEASE_SHA=${pointer.sha}`];
  for (const service of SERVICES) lines.push(`VIRKI_${service.toUpperCase()}_DIGEST=${pointer.images[service]}`);
  return `${lines.join('\n')}\n`;
}
