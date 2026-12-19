import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const patch = fileURLToPath(new URL('./patch.mjs', import.meta.url));

test('CyberChef patch inserts Virki navigation, attribution, and license links', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'virki-cyberchef-patch-'));
  const source = path.join(root, 'source');
  const htmlDir = path.join(source, 'src', 'web', 'html');
  mkdirSync(htmlDir, { recursive: true });
  writeFileSync(path.join(htmlDir, 'index.html'), `<!doctype html>
<html><head><title>CyberChef</title>
<link rel="icon" type="image/ico" href="<%- require('../static/images/favicon.ico') %>" />
</head><body><div id="banner" class="row">CyberChef navigation</div>
<div tabindex="0" id="content-wrapper">CyberChef tools</div></body></html>`);

  try {
    const result = spawnSync(process.execPath, [patch, source, path.dirname(patch)], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const html = readFileSync(path.join(htmlDir, 'index.html'), 'utf8');
    assert.match(html, /id="vk-subapp-header"/);
    assert.match(html, /data-vk-pt="Código original"/);
    assert.match(html, /data-vk-pt="Código do Virki"/);
    assert.match(html, /href="\/cyberchef\/LICENSE\.txt"/);
    assert.match(html, /href="\.\/virki-chrome\.css"/);
    assert.match(html, /id="content-wrapper">CyberChef tools/);
    const css = readFileSync(new URL('./virki-chrome.css', import.meta.url), 'utf8');
    assert.match(css, /@media \(max-width: 640px\)[\s\S]*grid-template-areas:[\s\S]*"back title"[\s\S]*"links links"/);
    assert.match(css, /#content-wrapper\s*\{[^}]*position:\s*relative !important;[^}]*flex:\s*1 1 0;/);
    assert.match(css, /#workspace-wrapper\s*\{[^}]*top:\s*0 !important;/);
  }
  finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('CyberChef chrome sets its document title once instead of feeding the mutation observer', () => {
  const chrome = readFileSync(new URL('./virki-chrome.js', import.meta.url), 'utf8');
  let title = '';
  let titleWrites = 0;
  let observedCallback;
  const document = {
    documentElement: { lang: 'en' },
    querySelectorAll: () => [],
  };
  Object.defineProperty(document, 'title', {
    get: () => title,
    set: (value) => {
      title = value;
      titleWrites += 1;
    },
  });

  class MockMutationObserver {
    constructor(callback) {
      observedCallback = callback;
    }
    observe() {}
  }

  runInNewContext(chrome, {
    document,
    window: {
      localStorage: { getItem: () => 'en' },
      navigator: { language: 'en-US' },
    },
    MutationObserver: MockMutationObserver,
  });

  assert.equal(titleWrites, 1);
  observedCallback();
  assert.equal(titleWrites, 1);
});

test('CyberChef Portuguese mode localizes recipe dialogs and keeps the maximize action stateful', () => {
  const chrome = readFileSync(new URL('./virki-chrome.js', import.meta.url), 'utf8');
  const makeTextNode = (value, parentElement = null) => ({ nodeValue: value, parentElement });
  const makeElement = (textNodes = []) => ({
    textNodes,
    attributes: {},
    getAttribute(name) { return this.attributes[name] ?? null; },
    setAttribute(name, value) { this.attributes[name] = value; },
  });
  const saveTexts = [
    'Save recipe',
    'Chef format',
    'Clean JSON',
    'Compact JSON',
    'Recipe name',
    'Save your recipe to local storage using this name, or copy it to load later',
    'Save',
    'Done',
    'Deep link',
    'Include recipe',
    'Include input',
  ].map((text) => makeTextNode(text));
  const loadTexts = [
    'Load recipe',
    'Recipe name',
    'Load your recipe from local storage by selecting its name from the drop-down',
    'Recipe',
    'Load your recipe by pasting it into this box',
    'Load',
    'Delete',
    'Cancel',
  ].map((text) => makeTextNode(text));
  const userRecipeText = makeTextNode('Save', {
    closest: (selector) => selector.includes('textarea') ? {} : null,
  });
  loadTexts.push(userRecipeText);
  const statusBarText = makeTextNode('Raw Bytes');
  const userOutputText = makeTextNode('Raw Bytes', { closest: (selector) => selector.includes('.cm-content') ? {} : null });
  const ioRoot = makeElement([statusBarText, userOutputText]);
  const saveModal = makeElement(saveTexts);
  const loadModal = makeElement(loadTexts);
  const maximiseOutput = makeElement();
  const selectors = new Map([
    ['#operations > .title', []],
    ['#recipe > .title', []],
    ['#IO', [ioRoot]],
    ['#save-modal, #load-modal', [saveModal, loadModal]],
    ['#step', []],
    ['#bake > span', []],
    ['#auto-bake-label', []],
    ['#categories', []],
    ['[aria-label], [title], [placeholder], [data-help-title]', []],
    ['#search', []],
  ]);
  let maximised = false;
  let observedCallback;
  const document = {
    documentElement: { lang: 'en' },
    body: { classList: { contains: (name) => name === 'output-maximised' && maximised } },
    title: '',
    querySelectorAll: (selector) => selectors.get(selector) ?? [],
    querySelector: (selector) => selector === '#maximise-output' ? maximiseOutput : null,
    createTreeWalker: (root) => {
      let index = 0;
      return { nextNode: () => root.textNodes[index++] ?? null };
    },
  };
  class MockMutationObserver {
    constructor(callback) { observedCallback = callback; }
    observe() {}
  }

  runInNewContext(chrome, {
    document,
    window: {
      localStorage: { getItem: () => 'pt' },
      navigator: { language: 'pt-BR' },
    },
    MutationObserver: MockMutationObserver,
    NodeFilter: { SHOW_TEXT: 4 },
  });

  const translated = (nodes) => nodes.map((node) => node.nodeValue);
  assert.deepEqual(translated(saveTexts), [
    'Salvar receita',
    'Formato Chef',
    'JSON limpo',
    'JSON compacto',
    'Nome da receita',
    'Salve sua receita no armazenamento local usando este nome ou copie para carregar depois',
    'Salvar',
    'Conclu\u00eddo',
    'Link direto',
    'Incluir receita',
    'Incluir entrada',
  ]);
  assert.deepEqual(translated(loadTexts.slice(0, -1)), [
    'Carregar receita',
    'Nome da receita',
    'Carregue sua receita do armazenamento local selecionando o nome no menu suspenso',
    'Receita',
    'Carregue sua receita colando-a nesta caixa',
    'Carregar',
    'Excluir',
    'Cancelar',
  ]);
  assert.equal(userRecipeText.nodeValue, 'Save', 'user-entered recipe text should remain unchanged');
  assert.equal(statusBarText.nodeValue, 'Bytes brutos', 'status-bar text should be translated');
  assert.equal(userOutputText.nodeValue, 'Raw Bytes', 'user-entered editor text should remain unchanged');
  assert.equal(maximiseOutput.getAttribute('aria-label'), 'Maximizar painel de sa\u00edda');

  maximised = true;
  observedCallback();
  assert.equal(maximiseOutput.getAttribute('aria-label'), 'Restaurar painel de sa\u00edda');

  maximised = false;
  observedCallback();
  assert.equal(maximiseOutput.getAttribute('aria-label'), 'Maximizar painel de sa\u00edda');
});