import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

for (const app of ['bentopdf', 'cyberchef', 'whisper']) {
  test(`${app} keeps the back arrow separate from its localized label`, () => {
    const html = read(`./${app}/virki-navbar.html`);
    const anchor = html.match(/<a class="vk-subapp-back"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? '';
    const openingTag = anchor.match(/<a\b[^>]*>/)?.[0] ?? '';
    const arrow = anchor.match(/<span\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span>/)?.[0] ?? '';
    const label = anchor.match(/<span\b(?=[^>]*data-vk-en=")(?=[^>]*data-vk-pt=")[^>]*>[^<]*<\/span>/)?.[0] ?? '';

    assert.ok(anchor, 'back link exists');
    assert.doesNotMatch(openingTag, /data-vk-(?:en|pt)=/, 'translation attributes must target the label span, not the anchor');
    assert.match(arrow, /(?:\u2190|&larr;|&#8592;)/i, 'the decorative left arrow is preserved');
    assert.ok(label, 'the localized label is a separate span');
    assert.ok(anchor.indexOf(arrow) < anchor.indexOf(label), 'the arrow remains before the localized label');
  });

  test(`${app} exposes the localized back label to assistive technology`, () => {
    const chrome = read(`./${app}/virki-chrome.js`);

    assert.match(
      chrome,
      /const backLink = document\.querySelector\('#vk-subapp-header \.vk-subapp-back'\);[\s\S]{0,300}backLink\.setAttribute\('aria-label', backText\);/,
    );
  });
}

test('Whisper license links open a new tab without exposing the Whisper window', () => {
  const footer = read('./whisper/virki-footer.html');
  const links = [...footer.matchAll(/<a\b(?=[^>]*href="\/whisper\/(?:LICENSE|fonts\/SORA-OFL\.txt)")[^>]*>/g)];

  assert.equal(links.length, 2, 'both Whisper and Sora license links are covered');
  for (const [tag] of links) {
    assert.match(tag, /\btarget="_blank"/, 'license link opens separately');
    const rel = tag.match(/\brel="([^"]+)"/)?.[1]?.split(/\s+/) ?? [];
    assert.ok(rel.includes('noopener'), 'license link blocks access to window.opener');
    assert.ok(rel.includes('noreferrer'), 'license link suppresses the referring page');
  }
});

test('BentoPDF back link always resolves to the Virki portal root', () => {
  const chrome = read('./bentopdf/virki-chrome.js');

  assert.ok(
    chrome.includes("if (element.matches('#vk-subapp-header .vk-subapp-back')) return '/';"),
    'the back link uses an absolute portal-root path at every nested route',
  );
});

test('CyberChef upstream notes disclose build-time modifications', () => {
  const upstream = read('./cyberchef/UPSTREAM.md');

  assert.doesNotMatch(upstream, /sem modifica/i);
  assert.match(upstream, /`patch\.mjs` insere o cabecalho Virki/i);
});
