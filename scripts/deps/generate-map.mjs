import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const API_TIMEOUT_MS = 15000;
const NPM_TIMEOUT_MS = 5000;
const NPM_REQUEST_INTERVAL_MS = 250;
const GITHUB_API = 'https://api.github.com';
const OSV_API = 'https://api.osv.dev/v1/querybatch';

export function parseDockerfile(source) {
  const args = new Map();
  const froms = [];

  for (const [index, line] of source.split(/\r?\n/).entries()) {
    const arg = line.match(/^\s*ARG\s+([A-Za-z_][\w]*)(?:=(.*))?\s*$/i);
    if (arg && arg[2] !== undefined) {
      args.set(arg[1], arg[2].trim().replace(/^(['"])(.*)\1$/, '$2'));
    }

    const from = line.match(/^\s*FROM\s+(.+?)\s*$/i);
    if (!from) continue;
    const tokens = from[1].match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) ?? [];
    const imageToken = tokens.find((token, tokenIndex) =>
      !token.startsWith('--') && token.toUpperCase() !== 'AS' && tokens[tokenIndex - 1]?.toUpperCase() !== 'AS',
    );
    if (!imageToken) continue;

    const image = imageToken.replace(/\$\{([^}]+)\}|\$([A-Za-z_][\w]*)/g, (match, braced, plain) =>
      args.get(braced ?? plain) ?? match,
    );
    const asIndex = tokens.findIndex((token) => token.toUpperCase() === 'AS');
    froms.push({ image, raw: imageToken, stage: asIndex >= 0 ? tokens[asIndex + 1] : '', line: index + 1 });
  }

  return { args: [...args].map(([name, value]) => ({ name, value })), froms };
}

export function parseComposeImages(source) {
  const images = [];
  for (const [index, line] of source.split(/\r?\n/).entries()) {
    const match = line.match(/^\s*image\s*:\s*([^#]+?)\s*(?:#.*)?$/i);
    if (match) images.push({ image: match[1].trim().replace(/^(['"])(.*)\1$/, '$2'), line: index + 1 });
  }
  return images;
}

export function parseWorkflowUses(source) {
  const actions = [];
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*(?:-\s*)?uses\s*:\s*["']?([^\s"'#]+)/i);
    if (!match || match[1].startsWith('./') || match[1].startsWith('docker://')) continue;
    const at = match[1].lastIndexOf('@');
    if (at < 0) continue;
    const parts = match[1].slice(0, at).split('/');
    if (parts.length < 2) continue;
    actions.push({ name: parts.slice(0, 2).join('/'), ref: match[1].slice(at + 1) });
  }
  return actions;
}

export function parsePackageManifest(manifest) {
  const dependencies = [];
  for (const section of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const [name, requested] of Object.entries(manifest[section] ?? {})) {
      dependencies.push({ name, requested: String(requested), section });
    }
  }
  return dependencies.sort((a, b) => a.name.localeCompare(b.name) || a.section.localeCompare(b.section));
}

function parsePnpmPackageKey(rawKey) {
  let key = rawKey;
  if ((key.startsWith("'") && key.endsWith("'")) || (key.startsWith('"') && key.endsWith('"'))) {
    key = key.slice(1, -1).replaceAll("''", "'");
  }
  const separator = key.startsWith('@') ? key.indexOf('@', key.indexOf('/') + 1) : key.indexOf('@');
  if (separator < 1) return null;
  const name = key.slice(0, separator);
  let version = key.slice(separator + 1).split('(')[0];
  const tarballVersion = version.match(/(?:-|\/)(\d+\.\d+\.\d+(?:[-+][\w.-]+)?)\.tgz$/);
  if (tarballVersion) version = tarballVersion[1];
  if (!version) return null;
  return { name, version };
}

export function parsePnpmLock(source) {
  const packages = [];
  let inPackages = false;
  for (const line of source.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      inPackages = /^packages\s*:\s*(?:#.*)?$/.test(line);
      continue;
    }
    if (!inPackages || !/^ {2}\S/.test(line)) continue;
    const match = line.match(/^ {2}(.+?):\s*(?:#.*)?$/);
    if (!match) continue;
    const pkg = parsePnpmPackageKey(match[1]);
    if (pkg) packages.push(pkg);
  }
  return uniquePackages(packages);
}

export function parseNpmLock(lock) {
  const value = typeof lock === 'string' ? JSON.parse(lock) : lock;
  const packages = [];
  for (const [key, item] of Object.entries(value.packages ?? {})) {
    if (!key || !key.includes('node_modules/') || !item.version) continue;
    const marker = 'node_modules/';
    const name = key.slice(key.lastIndexOf(marker) + marker.length);
    if (name) packages.push({ name, version: String(item.version) });
  }
  return uniquePackages(packages);
}

function uniquePackages(packages) {
  const found = new Map();
  for (const pkg of packages) found.set(`${pkg.name}\0${pkg.version}`, pkg);
  return [...found.values()].sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

function inconclusive(reason) {
  return { status: 'inconclusive', reason: cleanText(reason || 'query failed') };
}

function cleanText(value) {
  return String(value).replace(/[\r\n|]+/g, ' ').slice(0, 180);
}

export function formatOutcome(result) {
  return result.status === 'available' ? String(result.value) : `INCONCLUSIVE (${cleanText(result.reason)})`;
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function createPacer(intervalMs) {
  let nextRequestAt = 0;
  return async () => {
    const requestAt = Math.max(Date.now(), nextRequestAt);
    nextRequestAt = requestAt + intervalMs;
    await sleep(requestAt - Date.now());
  };
}

function retryAfterMilliseconds(response) {
  const value = response.headers?.get('retry-after');
  if (!value) return 1000;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.min(Math.max(seconds * 1000, 1000), NPM_TIMEOUT_MS);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.min(Math.max(date - Date.now(), 1000), NPM_TIMEOUT_MS) : 1000;
}

export async function queryNpmLatest(name, { fetchImpl = globalThis.fetch, wait = sleep, beforeRequest = async () => {} } = {}) {
  const encoded = encodeURIComponent(name).replace(/^%40/i, '@');
  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      await beforeRequest();
      const response = await fetchImpl(`https://registry.npmjs.org/${encoded}/latest`, {
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(NPM_TIMEOUT_MS),
      });
      if (response.status === 429 && attempt === 0) {
        await wait(retryAfterMilliseconds(response));
        continue;
      }
      if (!response.ok) return inconclusive(`npm registry HTTP ${response.status}${response.status === 429 ? ' after one retry' : ''}`);
      const metadata = await response.json();
      if (!metadata.version) return inconclusive('npm latest version missing');
      return {
        status: 'available',
        value: metadata.version,
        repository: normalizeRepository(metadata.repository),
        homepage: metadata.homepage ?? '',
      };
    }
    return inconclusive('npm latest query exhausted its retry');
  } catch (error) {
    return inconclusive(error?.message ?? 'npm registry request failed');
  }
}

export function normalizeRepository(repository) {
  let value = typeof repository === 'string' ? repository : repository?.url;
  if (!value) return '';
  value = value.replace(/^git\+/, '');
  if (value.startsWith('git@github.com:')) value = `https://github.com/${value.slice('git@github.com:'.length)}`;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return '';
    url.username = '';
    url.password = '';
    url.search = '';
    url.hash = '';
    url.pathname = url.pathname.replace(/\.git$/, '').replace(/\/+$/, '');
    return url.toString().replace(/\/$/, '');
  } catch {
    return '';
  }
}

function walkFiles(root, predicate) {
  const results = [];
  const ignored = new Set(['.git', '.worktrees', 'node_modules', 'dist', 'coverage', 'public']);
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!ignored.has(entry.name)) walk(path.join(directory, entry.name));
      } else if (entry.isFile() && predicate(entry.name, directory)) {
        results.push(path.join(directory, entry.name));
      }
    }
  };
  if (root) walk(root);
  return results.sort();
}

function findProjectFiles(root) {
  const packageFiles = ['app', 'apps'].flatMap((dir) =>
    walkFiles(path.join(root, dir), (name) => name === 'package.json' || name === 'package-lock.json' || name === 'pnpm-lock.yaml' || name === 'npm-shrinkwrap.json'),
  );
  const dockerfiles = ['app', 'apps'].flatMap((dir) =>
    walkFiles(path.join(root, dir), (name) => /^Dockerfile(?:\.|$)/.test(name)),
  );
  const composeName = (name) => /(?:^|[-_.])compose(?:[-_.].*)?\.ya?ml$/i.test(name);
  const composeFiles = [
    ...readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isFile() && composeName(entry.name)).map((entry) => path.join(root, entry.name)),
    ...['app', 'apps'].flatMap((dir) => walkFiles(path.join(root, dir), composeName)),
  ];
  const workflowRoot = path.join(root, '.github', 'workflows');
  const workflows = walkFiles(workflowRoot, (name) => /\.ya?ml$/i.test(name));
  const upstreamFiles = ['app', 'apps'].flatMap((dir) =>
    walkFiles(path.join(root, dir), (name) => name === 'UPSTREAM.md'),
  );
  return { packageFiles, dockerfiles, composeFiles: [...new Set(composeFiles)].sort(), workflows, upstreamFiles };
}

export function parseUpstreamMetadata(source, file, root) {
  const match = source.match(/https:\/\/github\.com\/([^/\s)#]+\/[^/\s)#]+)/i);
  if (!match) return null;
  const commit = source.match(/\bcommit\b(?:\s+fixado)?\s*:?\s*[`'"]?([a-f0-9]{40})/i)?.[1] ?? '';
  const branch = source.match(/\bbranch\s+[`'"]([^`'"]+)[`'"]/i)?.[1] ?? '';
  const directory = path.relative(root, path.dirname(file)).replaceAll('\\', '/');
  const label = directory === 'app'
    ? 'Portal app (IT-Tools fork)'
    : directory === 'apps/virki-auth'
      ? '@virki/oidc-node SDK source (copied into virki-auth)'
      : `${path.basename(directory)} upstream`;
  const repo = match[1].replace(/\.git$/, '');
  return { label, repo, url: `https://github.com/${repo}`, commit, branch, file: path.relative(root, file).replaceAll('\\', '/') };
}

function parseUpstream(file, root) {
  return parseUpstreamMetadata(readFileSync(file, 'utf8'), file, root);
}

function githubHeaders() {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  return {
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

async function getJson(url, { fetchImpl = globalThis.fetch, headers = {}, body, method = 'GET' } = {}) {
  try {
    const response = await fetchImpl(url, {
      method,
      headers: { accept: 'application/json', ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    if (!response.ok) {
      let detail = '';
      try {
        const payload = await response.json();
        if (/rate limit/i.test(payload.message ?? '')) detail = 'rate limit exceeded';
        else if (/not found/i.test(payload.message ?? '')) detail = 'not found';
        else if (/bad credentials|requires authentication/i.test(payload.message ?? '')) detail = 'authentication required';
      } catch {}
      return inconclusive(`HTTP ${response.status}${detail ? ` (${detail})` : ''}`);
    }
    return { status: 'available', value: await response.json() };
  } catch (error) {
    return inconclusive(error?.message ?? 'request failed');
  }
}

async function mapLimit(values, limit, callback) {
  const output = new Array(values.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, values.length) }, async () => {
    while (next < values.length) {
      const index = next++;
      output[index] = await callback(values[index], index);
    }
  });
  await Promise.all(workers);
  return output;
}

async function queryOsv(packages, fetchImpl) {
  const results = new Map();
  const queries = uniquePackages(packages);
  for (let start = 0; start < queries.length; start += 1000) {
    const batch = queries.slice(start, start + 1000);
    const response = await getJson(OSV_API, {
      fetchImpl,
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: { queries: batch.map(({ name, version }) => ({ package: { ecosystem: 'npm', name }, version })) },
    });
    if (response.status !== 'available' || !Array.isArray(response.value.results)) {
      const failure = response.status === 'available' ? inconclusive('OSV response did not include results') : response;
      for (const pkg of batch) results.set(`${pkg.name}@${pkg.version}`, failure);
      continue;
    }
    response.value.results.forEach((result, index) => {
      results.set(`${batch[index].name}@${batch[index].version}`, {
        status: 'available',
        advisories: (result.vulns ?? []).map((vuln) => ({ id: vuln.id, summary: vuln.summary ?? '', url: `https://osv.dev/vulnerability/${encodeURIComponent(vuln.id)}` })),
      });
    });
  }
  return results;
}

function formatAdvisories(result) {
  if (result.status !== 'available') return formatOutcome(result);
  if (!result.advisories.length) return 'None reported by OSV for checked versions';
  return result.advisories.map((item) => `[${item.id}](${item.url})${item.summary ? `: ${cleanText(item.summary)}` : ''}`).join('<br>');
}

async function queryGitHubRepository(repo, fetchImpl) {
  const base = `${GITHUB_API}/repos/${repo}`;
  const headers = githubHeaders();
  const metadata = await getJson(base, { fetchImpl, headers });
  if (metadata.status !== 'available') return { metadata, latest: inconclusive(`GitHub repository lookup: ${metadata.reason}`), behind: inconclusive('commit comparison unavailable'), advisoryResult: inconclusive('GitHub Advisory API unavailable') };

  const branch = metadata.value.default_branch;
  const latestCommit = await getJson(`${base}/commits/${encodeURIComponent(branch)}`, { fetchImpl, headers });
  let latest = latestCommit.status === 'available'
    ? { status: 'available', value: latestCommit.value.sha, url: latestCommit.value.html_url }
    : inconclusive(`latest branch commit: ${latestCommit.reason}`);
  let behind = inconclusive('pinned commit or latest branch commit unavailable');
  const advisories = await getJson(`${base}/security/advisories?per_page=100`, { fetchImpl, headers });
  let advisoryResult = advisories.status === 'available'
    ? { status: 'available', advisories: Array.isArray(advisories.value) ? advisories.value : [] }
    : inconclusive(`GitHub Advisory API: ${advisories.reason}`);

  return { metadata, latest, behind, advisoryResult, branch, latestCommit };
}

async function queryGitSource(source, fetchImpl) {
  const repo = await queryGitHubRepository(source.repo, fetchImpl);
  if (repo.metadata.status !== 'available') {
    return { ...source, latest: repo.latest, behind: repo.behind, advisories: repo.advisoryResult };
  }
  const branch = source.branch || repo.branch;
  let latestCommit = repo.latestCommit;
  if (branch !== repo.branch) {
    latestCommit = await getJson(`${GITHUB_API}/repos/${source.repo}/commits/${encodeURIComponent(branch)}`, { fetchImpl, headers: githubHeaders() });
  }
  const latest = latestCommit.status === 'available'
    ? { status: 'available', value: latestCommit.value.sha, url: latestCommit.value.html_url }
    : inconclusive(`latest commit for ${branch}: ${latestCommit.reason}`);
  let behind = inconclusive('pinned commit unavailable');
  if (!source.commit) behind = inconclusive('upstream file has no 40-character pinned commit');
  else if (latestCommit.status === 'available') {
    const compare = await getJson(`${GITHUB_API}/repos/${source.repo}/compare/${source.commit}...${latestCommit.value.sha}`, { fetchImpl, headers: githubHeaders() });
    if (compare.status === 'available' && ['ahead', 'identical'].includes(compare.value.status)) {
      behind = { status: 'available', value: String(compare.value.ahead_by ?? 0) };
    } else if (compare.status === 'available') {
      behind = inconclusive(`pinned commit is ${compare.value.status} to ${branch}`);
    } else behind = inconclusive(`GitHub compare: ${compare.reason}`);
  }
  return { ...source, branch, latest, behind, advisories: repo.advisoryResult };
}

function formatGitHubAdvisories(result) {
  if (result.status !== 'available') return formatOutcome(result);
  if (!result.advisories.length) return 'None reported by GitHub for this repository';
  return `${result.advisories.length} repo advisory record(s); pinned-version applicability INCONCLUSIVE: ${result.advisories.slice(0, 5).map((item) => item.ghsa_id ?? item.cve_id ?? 'GHSA').join(', ')}`;
}

async function queryGitHubAction(action, fetchImpl) {
  const base = `${GITHUB_API}/repos/${action.name}`;
  const headers = githubHeaders();
  const repo = await getJson(base, { fetchImpl, headers });
  if (repo.status !== 'available') return { ...action, latest: inconclusive(`GitHub repository lookup: ${repo.reason}`), behind: inconclusive('tag comparison unavailable'), advisories: inconclusive('GitHub Advisory API unavailable') };

  let latest = await getJson(`${base}/releases/latest`, { fetchImpl, headers });
  let latestRef = latest.status === 'available' ? latest.value.tag_name : '';
  let latestUrl = latest.status === 'available' ? latest.value.html_url : '';
  if (!latestRef) {
    const tags = await getJson(`${base}/tags?per_page=1`, { fetchImpl, headers });
    latestRef = tags.status === 'available' ? tags.value[0]?.name : '';
    latestUrl = tags.status === 'available' ? tags.value[0]?.commit?.url?.replace('api.github.com/repos/', 'github.com/').replace('/commits/', '/tree/') : '';
    if (!latestRef) latest = tags.status === 'available' ? inconclusive('repository has no tags') : tags;
  }
  const latestOutcome = latestRef ? { status: 'available', value: latestRef, url: latestUrl } : latest;

  let behind = inconclusive('current or latest action ref cannot be resolved');
  if (latestRef) {
    const currentCommit = await getJson(`${base}/commits/${encodeURIComponent(action.ref)}`, { fetchImpl, headers });
    const latestCommit = await getJson(`${base}/commits/${encodeURIComponent(latestRef)}`, { fetchImpl, headers });
    if (currentCommit.status === 'available' && latestCommit.status === 'available') {
      const compare = await getJson(`${base}/compare/${currentCommit.value.sha}...${latestCommit.value.sha}`, { fetchImpl, headers });
      if (compare.status === 'available' && ['ahead', 'identical'].includes(compare.value.status)) behind = { status: 'available', value: String(compare.value.ahead_by ?? 0) };
      else if (compare.status === 'available') behind = inconclusive(`action refs are ${compare.value.status}`);
      else behind = inconclusive(`GitHub compare: ${compare.reason}`);
    } else behind = inconclusive(`resolve action ref: ${currentCommit.status !== 'available' ? currentCommit.reason : latestCommit.reason}`);
  }
  const advisoryResponse = await getJson(`${base}/security/advisories?per_page=100`, { fetchImpl, headers });
  const advisories = advisoryResponse.status === 'available'
    ? { status: 'available', advisories: Array.isArray(advisoryResponse.value) ? advisoryResponse.value : [] }
    : inconclusive(`GitHub Advisory API: ${advisoryResponse.reason}`);
  return { ...action, latest: latestOutcome, behind, advisories };
}

export function parseImageReference(image) {
  if (!image || /[${}]/.test(image)) return null;
  const at = image.lastIndexOf('@');
  const nameAndTag = at >= 0 ? image.slice(0, at) : image;
  const digest = at >= 0 ? image.slice(at + 1) : '';
  const firstSlash = nameAndTag.indexOf('/');
  const firstPart = firstSlash >= 0 ? nameAndTag.slice(0, firstSlash) : '';
  const isRegistry = firstPart.includes('.') || firstPart.includes(':') || firstPart === 'localhost';
  let registry = isRegistry ? firstPart : 'registry-1.docker.io';
  let name = isRegistry ? nameAndTag.slice(firstSlash + 1) : nameAndTag;
  if (registry === 'docker.io') registry = 'registry-1.docker.io';
  const slash = name.lastIndexOf('/');
  const colon = name.lastIndexOf(':');
  const tag = colon > slash ? name.slice(colon + 1) : 'latest';
  if (colon > slash) name = name.slice(0, colon);
  if (registry === 'registry-1.docker.io' && !name.includes('/')) name = `library/${name}`;
  if (!name) return null;
  return { registry, name, tag, digest };
}

function imageUrl({ registry, name }) {
  if (registry === 'registry-1.docker.io') return `https://hub.docker.com/r/${name}`;
  return `https://${registry}/${name}`;
}

async function queryDockerLatest(image, fetchImpl) {
  const ref = parseImageReference(image);
  if (!ref) return { status: 'inconclusive', reason: 'image reference contains unresolved build or deployment variables' };

  let token = '';
  if (ref.registry === 'registry-1.docker.io') {
    const auth = await getJson(`https://auth.docker.io/token?service=registry.docker.io&scope=repository:${ref.name}:pull`, { fetchImpl });
    if (auth.status !== 'available' || !(auth.value.token || auth.value.access_token)) return inconclusive(`Docker Hub token: ${auth.status === 'available' ? 'token missing' : auth.reason}`);
    token = auth.value.token || auth.value.access_token;
  }
  const url = `https://${ref.registry}/v2/${ref.name}/manifests/${encodeURIComponent(ref.tag)}`;
  const accept = 'application/vnd.oci.image.index.v1+json, application/vnd.docker.distribution.manifest.list.v2+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json';
  try {
    let response = await fetchImpl(url, {
      method: 'HEAD',
      headers: { accept, ...(token ? { authorization: `Bearer ${token}` } : {}) },
      signal: AbortSignal.timeout(API_TIMEOUT_MS),
    });
    if (response.status === 401 && ref.registry !== 'registry-1.docker.io') {
      const challenge = response.headers.get('www-authenticate') ?? '';
      const realm = challenge.match(/realm="([^"]+)"/i)?.[1];
      const service = challenge.match(/service="([^"]+)"/i)?.[1];
      const scope = challenge.match(/scope="([^"]+)"/i)?.[1] ?? `repository:${ref.name}:pull`;
      if (!realm || !/^Bearer\s/i.test(challenge)) return inconclusive(`registry authentication required at ${ref.registry}`);
      const authUrl = new URL(realm);
      if (service) authUrl.searchParams.set('service', service);
      authUrl.searchParams.set('scope', scope);
      const auth = await getJson(authUrl.toString(), { fetchImpl });
      if (auth.status !== 'available' || !(auth.value.token || auth.value.access_token)) return inconclusive(`registry token: ${auth.status === 'available' ? 'token missing' : auth.reason}`);
      token = auth.value.token || auth.value.access_token;
      response = await fetchImpl(url, { method: 'HEAD', headers: { accept, authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    }
    if (!response.ok) return inconclusive(`registry HTTP ${response.status} for ${ref.registry}/${ref.name}:${ref.tag}`);
    const digest = response.headers.get('docker-content-digest');
    if (!digest) return inconclusive('registry response omitted Docker-Content-Digest');
    return { status: 'available', value: `${ref.tag}@${digest}`, matchesPinnedDigest: !ref.digest || digest === ref.digest, url: imageUrl(ref) };
  } catch (error) {
    return inconclusive(error?.message ?? 'container registry request failed');
  }
}

function packageInventory(root, files) {
  const manifests = files.packageFiles.filter((file) => file.endsWith(`${path.sep}package.json`));
  const locks = files.packageFiles.filter((file) => /(?:package-lock\.json|pnpm-lock\.yaml|npm-shrinkwrap\.json)$/.test(file));
  const lockByDirectory = new Map();
  const locked = new Map();
  for (const lockFile of locks) {
    const parsed = lockFile.endsWith('pnpm-lock.yaml') ? parsePnpmLock(readFileSync(lockFile, 'utf8')) : parseNpmLock(readFileSync(lockFile, 'utf8'));
    const lockDir = path.dirname(lockFile);
    lockByDirectory.set(lockDir, lockFile);
    for (const pkg of parsed) {
      if (!locked.has(pkg.name)) locked.set(pkg.name, new Set());
      locked.get(pkg.name).add(pkg.version);
    }
  }

  const declared = new Map();
  for (const manifestFile of manifests) {
    const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
    let directory = path.dirname(manifestFile);
    let lockFile = '';
    while (directory.startsWith(root)) {
      lockFile = lockByDirectory.get(directory) ?? '';
      if (lockFile || directory === root) break;
      directory = path.dirname(directory);
    }
    for (const dependency of parsePackageManifest(manifest)) {
      if (!declared.has(dependency.name)) declared.set(dependency.name, []);
      declared.get(dependency.name).push({ ...dependency, path: path.relative(root, manifestFile).replaceAll('\\', '/'), lock: lockFile ? path.relative(root, lockFile).replaceAll('\\', '/') : '' });
    }
  }

  const names = new Set([...locked.keys(), ...declared.keys()]);
  return [...names].sort().map((name) => {
    const declarations = declared.get(name) ?? [];
    const customSource = declarations.find((entry) => /^https?:\/\//i.test(entry.requested));
    const versions = [...(locked.get(name) ?? [])].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return {
      name,
      declarations,
      versions,
      customSource: customSource?.requested ?? '',
      advisoryVersions: versions.filter((version) => /^\d+\.\d+\.\d/.test(version)).map((version) => ({ name, version })),
    };
  });
}

function markdownCell(value) {
  return cleanText(value).replaceAll('|', '\\|');
}

function linked(label, url) {
  return url ? `[${markdownCell(label)}](${url})` : markdownCell(label);
}

function npmUpstream(pkg, latest) {
  const repo = latest.status === 'available' ? latest.repository : '';
  return repo ? linked(repo.replace(/^https?:\/\//, ''), repo) : linked(`npm: ${pkg.name}`, `https://www.npmjs.com/package/${encodeURIComponent(pkg.name)}`);
}

async function buildNpmRows(packages, fetchImpl) {
  const names = [...new Set(packages.map((pkg) => pkg.name))];
  const beforeRequest = createPacer(NPM_REQUEST_INTERVAL_MS);
  const latestResults = await mapLimit(names, 16, async (name) => [name, await queryNpmLatest(name, { fetchImpl, beforeRequest })]);
  return new Map(latestResults);
}

function formatDeclarations(declarations) {
  if (!declarations.length) return 'transitive lockfile package';
  return declarations.map((item) => markdownCell(`${item.path} (${item.section}: ${item.requested})`)).join('<br>');
}

function formatPackageRow(pkg, latest, osv) {
  const installed = pkg.versions.length ? pkg.versions.join(', ') : 'INCONCLUSIVE (not resolved by an associated lockfile)';
  const result = pkg.customSource
    ? inconclusive('custom tarball source; no registry release comparison')
    : latest;
  const upstream = pkg.customSource
    ? linked(pkg.customSource, pkg.customSource)
    : npmUpstream(pkg, latest);
  const advisories = pkg.advisoryVersions.length
    ? pkg.advisoryVersions.map((item) => formatAdvisories(osv.get(`${item.name}@${item.version}`) ?? inconclusive('OSV result missing'))).filter((value, index, values) => values.indexOf(value) === index).join('<br>')
    : 'INCONCLUSIVE (no resolved registry version to check)';
  return `| ${markdownCell(pkg.name)} | ${upstream} | ${markdownCell(formatDeclarations(pkg.declarations))} | ${markdownCell(installed)} | ${markdownCell(formatOutcome(result))} | ${advisories} |`;
}

function imageRows(images, latestByImage) {
  return images.map((item) => {
    const latest = latestByImage.get(item.image) ?? inconclusive('registry result missing');
    let value = formatOutcome(latest);
    if (latest.status === 'available') {
      value = latest.matchesPinnedDigest ? `${latest.value} (tag digest matches)` : `${latest.value} (tag has moved since pinned digest)`;
    }
    const advisory = 'INCONCLUSIVE (no image SBOM is available to map OS package advisories)';
    return `| ${markdownCell(item.source)} | ${linked(item.image, latest.url ?? item.url ?? '')} | ${markdownCell(item.image)} | ${markdownCell(value)} | ${markdownCell(advisory)} |`;
  }).join('\n');
}

function gitRows(results) {
  return results.map((source) => {
    const latest = source.latest.status === 'available' ? linked(source.latest.value, source.latest.url) : formatOutcome(source.latest);
    const behind = source.behind.status === 'available' ? source.behind.value : formatOutcome(source.behind);
    return `| ${markdownCell(source.label)} | ${linked(source.repo, source.url)} | ${markdownCell(source.branch || 'INCONCLUSIVE (branch unavailable)')} | ${markdownCell(source.commit || 'INCONCLUSIVE (no pinned commit)')} | ${latest} | ${markdownCell(behind)} | ${markdownCell(formatGitHubAdvisories(source.advisories))} |`;
  }).join('\n');
}

function actionRows(results) {
  return results.map((action) => {
    const latest = action.latest.status === 'available' ? linked(action.latest.value, action.latest.url) : formatOutcome(action.latest);
    const behind = action.behind.status === 'available' ? action.behind.value : formatOutcome(action.behind);
    return `| ${linked(action.name, `https://github.com/${action.name}`)} | ${markdownCell(action.ref)} | ${latest} | ${markdownCell(behind)} | ${markdownCell(formatGitHubAdvisories(action.advisories))} |`;
  }).join('\n');
}

export async function generateMap(root = process.cwd(), { fetchImpl = globalThis.fetch, now = new Date(), onProgress = () => {} } = {}) {
  const files = findProjectFiles(root);
  const packages = packageInventory(root, files);
  onProgress(`Checking npm latest releases for ${packages.length} package names`);
  const npmLatest = await buildNpmRows(packages, fetchImpl);
  const advisoryPackages = packages.flatMap((pkg) => pkg.advisoryVersions);
  onProgress(`Checking OSV advisories for ${advisoryPackages.length} locked package versions`);
  const osv = await queryOsv(advisoryPackages, fetchImpl);

  const sources = files.upstreamFiles.map((file) => parseUpstream(file, root)).filter(Boolean);
  onProgress(`Checking ${sources.length} GitHub source pins and their repository advisories`);
  const gitSources = await mapLimit(sources, 6, (source) => queryGitSource(source, fetchImpl));

  const actions = files.workflows.flatMap((file) => parseWorkflowUses(readFileSync(file, 'utf8')).map((action) => ({ ...action, file: path.relative(root, file).replaceAll('\\', '/') })));
  const uniqueActions = [...new Map(actions.map((action) => [`${action.name}@${action.ref}`, action])).values()];
  onProgress(`Checking ${uniqueActions.length} GitHub Actions refs and repository advisories`);
  const actionResults = await mapLimit(uniqueActions, 6, (action) => queryGitHubAction(action, fetchImpl));

  const images = [];
  for (const file of files.dockerfiles) {
    const relative = path.relative(root, file).replaceAll('\\', '/');
    for (const from of parseDockerfile(readFileSync(file, 'utf8')).froms) {
      images.push({ source: `${relative}:${from.line} FROM${from.stage ? ` ${from.stage}` : ''}`, image: from.image });
    }
  }
  for (const file of files.composeFiles) {
    const relative = path.relative(root, file).replaceAll('\\', '/');
    for (const image of parseComposeImages(readFileSync(file, 'utf8'))) images.push({ source: `${relative}:${image.line} image`, image: image.image });
  }
  const uniqueImages = [...new Map(images.map((item) => [`${item.source}\0${item.image}`, item])).values()];
  const uniqueImageRefs = [...new Set(uniqueImages.map((item) => item.image))];
  onProgress(`Checking ${uniqueImageRefs.length} container image refs`);
  const dockerResults = await mapLimit(uniqueImageRefs, 8, async (image) => [image, await queryDockerLatest(image, fetchImpl)]);
  const dockerByImage = new Map(dockerResults);

  const packageRows = packages.map((pkg) => formatPackageRow(pkg, npmLatest.get(pkg.name) ?? inconclusive('npm registry result missing'), osv));
  const timestamp = now.toISOString();
  return [
    '# Dependency map',
    '',
    `Generated (UTC): ${timestamp}`,
    '',
    'Generated by `scripts/deps/generate-map.mjs`. Values come from the manifests, lockfiles, Dockerfiles, compose files, upstream notes, GitHub API, npm registry, container registries, and OSV. `INCONCLUSIVE (reason)` means the lookup failed or the source could not be matched safely; it is never reported as current.',
    '',
    '## Update flow',
    '',
    'Routine Renovate updates are grouped weekly; vulnerability alert PRs are separate, created immediately, and bypass that schedule; major updates stay separate and carry the `major` label. Review flow: Renovate PR → CI → `/orcauditor review` on the PR → manual merge. The weekly map workflow only opens or updates a documentation PR. Automatic merging is disabled.',
    '',
    '## Git sources',
    '',
    '| Component | Upstream | Tracked branch | Commit in use | Latest branch commit | Commits behind | Known repository advisories |',
    '|---|---|---|---|---|---:|---|',
    gitRows(gitSources),
    '',
    '## Docker images',
    '',
    'For tagged, digest-pinned images, the latest value checks the current digest of the configured tag. Dynamic deployment references remain inconclusive because their values are supplied outside the repository.',
    '',
    '| Source | Upstream | Image in use | Latest available for configured tag | Known security advisories |',
    '|---|---|---|---|---|',
    imageRows(uniqueImages, dockerByImage),
    '',
    '## GitHub Actions',
    '',
    '| Action | Ref in use | Latest release/tag | Commits behind | Known repository advisories |',
    '|---|---|---|---:|---|',
    actionRows(actionResults),
    '',
    '## npm packages',
    '',
    `The table contains every package resolved in the discovered npm lockfiles plus every dependency declared by discovered package manifests (${packages.length} unique package names). Advisory checks query OSV for each locked package version. Package release comparison uses the npm latest dist-tag; a custom tarball is marked inconclusive because it does not use that registry release channel.`,
    '',
    '| Package | Upstream | Declared in | Version(s) in use | Latest npm release | Known OSV advisories |',
    '|---|---|---|---|---|---|',
    packageRows.join('\n'),
    '',
  ].join('\n');
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const output = path.join(root, 'docs', 'dependencies.md');
  const markdown = await generateMap(root, { onProgress: (message) => process.stdout.write(`${message}\n`) });
  mkdirSync(path.dirname(output), { recursive: true });
  writeFileSync(output, markdown, 'utf8');
  process.stdout.write(`Wrote ${path.relative(root, output)}\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`Dependency map generation failed: ${cleanText(error?.message ?? error)}\n`);
    process.exitCode = 1;
  });
}
