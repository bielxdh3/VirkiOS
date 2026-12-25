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
  const webDir = path.join(source, 'src', 'web');
  const waitersDir = path.join(webDir, 'waiters');
  mkdirSync(waitersDir, { recursive: true });
  writeFileSync(path.join(htmlDir, 'index.html'), `<!doctype html>
<html><head><title>CyberChef</title>
<link rel="icon" type="image/ico" href="<%- require('../static/images/favicon.ico') %>" />
</head><body><div id="banner" class="row">CyberChef navigation</div>
<div tabindex="0" id="content-wrapper">CyberChef tools</div></body></html>`);
  writeFileSync(path.join(webDir, 'HTMLOperation.mjs'), [
    'this.name        = name;',
    'let html = "<li class=\'operation\'";',
    'html += ">" + this.name;',
    'let html = `<div class="op-title">${Utils.escapeHtml(this.name)}</div>`;',
  ].join('\n'));
  writeFileSync(path.join(waitersDir, 'OperationsWaiter.mjs'), [
    'this.manager.recipe.addOperation(ops[selected].innerHTML);',
    'const li = e.target;',
    'this.manager.recipe.addOperation(li.textContent);',
    'const favouritesList = Array.from(favs, e => e.childNodes[0].textContent);',
  ].join('\n'));
  writeFileSync(path.join(waitersDir, 'RecipeWaiter.mjs'), [
    'dragEl.querySelector(".op-title").textContent',
    'dataTransfer.setData("Text", dragEl.textContent);',
    'operations[i].querySelector(".op-title").textContent',
    'const opName = el.textContent;',
  ].join('\n'));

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
    const operationHtml = readFileSync(path.join(webDir, 'HTMLOperation.mjs'), 'utf8');
    assert.match(operationHtml, /this\.vkName\s*=\s*name/);
    assert.match(operationHtml, /let html = `<li class='operation' data-vk-operation="\$\{Utils\.escapeHtml\(this\.vkName\)\}"`;/);
    assert.match(operationHtml, /data-vk-operation="\$\{Utils\.escapeHtml\(this\.vkName\)\}"/);
    assert.match(operationHtml, /class='vk-op-label'/);
    const operationsWaiter = readFileSync(path.join(waitersDir, 'OperationsWaiter.mjs'), 'utf8');
    assert.match(operationsWaiter, /dataset\.vkOperation \|\| ops\[selected\]\.innerHTML/);
    assert.match(operationsWaiter, /dataset\.vkOperation \|\| li\.textContent/);
    const recipeWaiter = readFileSync(path.join(waitersDir, 'RecipeWaiter.mjs'), 'utf8');
    assert.match(recipeWaiter, /dataset\.vkOperation \|\| el\.textContent/);
    const css = readFileSync(new URL('./virki-chrome.css', import.meta.url), 'utf8');
    assert.match(css, /@media \(max-width: 640px\)[\s\S]*grid-template-areas:[\s\S]*"back title"[\s\S]*"links links"/);
    assert.match(css, /#controls-content\s*\{[^}]*flex-wrap:\s*wrap !important;/);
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
    querySelector: () => null,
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

test('CyberChef Portuguese mode localizes workspace labels and accessible control names', () => {
  const chrome = readFileSync(new URL('./virki-chrome.js', import.meta.url), 'utf8');
  const makeTextNode = (value, parentElement) => ({ nodeValue: value, parentElement });
  const makeElement = (text = '', attributes = {}) => ({
    textContent: text,
    textNodes: text ? [makeTextNode(text)] : [],
    attributes: { ...attributes },
    getAttribute(name) { return this.attributes[name] ?? null; },
    setAttribute(name, value) { this.attributes[name] = value; },
    matches: () => false,
  });

  const operationsTitle = makeElement('Operations');
  const recipeTitle = makeElement('Recipe');
  const input = makeElement();
  const output = makeElement();
  const inputTitle = makeTextNode('Input');
  const outputTitle = makeTextNode('Output');
  const inputStatus = makeTextNode('Raw Bytes');
  const outputStatus = makeTextNode('Raw Bytes');
  const step = makeElement('Step');
  const backLabel = makeElement('Voltar ao Virki', {
    'data-vk-en': 'Back to Virki',
    'data-vk-pt': 'Voltar ao Virki',
  });
  const backLink = makeElement();
  backLink.querySelector = (selector) => selector === '[data-vk-en][data-vk-pt]' ? backLabel : null;
  const bakeText = makeElement('Bake!');
  const autoBake = makeElement('Auto Bake');
  const categories = makeElement('Favorites');
  const categoryTextNodes = [
    'Networking',
    'Language',
    'Utils',
    'Date / Time',
    'Extractors',
    'Compression',
    'Hashing',
    'Code tidy',
    'Forensics',
    'Multimedia',
    'Other',
    'Flow control',
  ].map((text) => makeTextNode(text));
  categories.textNodes.push(...categoryTextNodes);
  const urlDecodeOption = makeTextNode('Treat "+" as space');
  const recipeList = makeElement();
  recipeList.textNodes.push(urlDecodeOption);
  const operationCases = [
    ['Regular expression', 'Expressão regular'],
    ['Entropy', 'Entropia'],
    ['URL Decode', 'Decodificar URL'],
    ['To Base64', 'Codificar para Base64'],
    ['From Base64', 'Decodificar de Base64'],
    ['To Hex', 'Converter para hexadecimal'],
  ];
  const operationElements = operationCases.map(([id]) => {
    const label = { textContent: id };
    return {
      getAttribute(name) { return name === 'data-vk-operation' ? id : null; },
      querySelector(selector) { return selector === '.vk-op-label' ? label : null; },
      label,
    };
  });
  const io = makeElement();
  const search = makeElement('', { placeholder: 'Search...', 'aria-label': 'Search...' });
  const save = makeElement('', { title: 'Save recipe' });
  const openFile = makeElement();
  const bake = makeElement();
  const copyOutput = makeElement();
  const maximiseOutput = makeElement('', {
    'aria-label': 'maximise output pane',
    title: 'Maximise output pane',
    'data-original-title': 'Maximise output pane',
  });
  const userInput = makeTextNode('Raw Bytes', {
    closest: (selector) => selector.split(',').some((candidate) => candidate.trim() === '#input-text .cm-content'),
  });
  const inExcludedUserContent = (selector) =>
    selector.split(',').some((candidate) => candidate.trim() === '#load-name' || candidate.trim() === '#load-text');
  const savedRecipeName = makeTextNode('Save', { closest: inExcludedUserContent });
  const pastedRecipe = makeTextNode('Recipe name', { closest: inExcludedUserContent });
  input.textNodes.push(inputTitle, userInput);
  output.textNodes.push(outputTitle);
  io.textNodes.push(inputTitle, inputStatus, outputTitle, outputStatus, userInput);
  const saveModal = makeElement();
  for (const text of [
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
  ]) saveModal.textNodes.push(makeTextNode(text));
  const loadModal = makeElement();
  for (const text of [
    'Load recipe',
    'Recipe name',
    'Load your recipe from local storage by selecting its name from the drop-down',
    'Recipe',
    'Load your recipe by pasting it into this box',
    'Load',
    'Delete',
    'Cancel',
  ]) loadModal.textNodes.push(makeTextNode(text));
  loadModal.textNodes.push(savedRecipeName, pastedRecipe);
  const bodyClasses = new Set();

  const selectors = new Map([
    ['[data-vk-en][data-vk-pt]', [backLabel]],
    ['#vk-subapp-header .vk-subapp-back', [backLink]],
    ['#operations > .title', [operationsTitle]],
    ['#recipe > .title', [recipeTitle]],
    ['#input', [input]],
    ['#output', [output]],
    ['#step', [step]],
    ['#bake > span', [bakeText]],
    ['#auto-bake-label', [autoBake]],
    ['#categories', [categories]],
    ['#rec-list', [recipeList]],
    ['[data-vk-operation]', operationElements],
    ['#IO', [io]],
    ['#save-modal, #load-modal', [saveModal, loadModal]],
    ['#save-modal', [saveModal]],
    ['#load-modal', [loadModal]],
    ['[aria-label], [title], [placeholder], [data-help-title]', [search, save]],
    ['#save', [save]],
    ['#btn-open-file', [openFile]],
    ['#bake', [bake]],
    ['#copy-output', [copyOutput]],
    ['#maximise-output', [maximiseOutput]],
    ['#operations', [makeElement()]],
    ['#recipe', [recipeTitle]],
    ['#input', [input]],
    ['#output', [output]],
    ['#search', [search]],
  ]);
  const document = {
    documentElement: { lang: 'en' },
    body: { classList: { contains: (name) => bodyClasses.has(name) } },
    title: '',
    querySelectorAll: (selector) => selectors.get(selector) ?? [],
    querySelector: (selector) => selectors.get(selector)?.[0] ?? null,
    createTreeWalker: (root) => {
      let index = 0;
      return { nextNode: () => root.textNodes[index++] ?? null };
    },
  };
  let observedCallback;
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

  assert.equal(document.documentElement.lang, 'pt-BR');
  assert.equal(backLink.getAttribute('aria-label'), 'Voltar ao Virki');
  assert.equal(operationsTitle.textNodes[0].nodeValue, 'Operações');
  assert.equal(recipeTitle.textNodes[0].nodeValue, 'Receita');
  assert.equal(input.textNodes[0].nodeValue, 'Entrada');
  assert.equal(output.textNodes[0].nodeValue, 'Saída');
  assert.equal(inputStatus.nodeValue, 'Bytes brutos');
  assert.equal(outputStatus.nodeValue, 'Bytes brutos');
  assert.equal(userInput.nodeValue, 'Raw Bytes');
  assert.deepEqual(categoryTextNodes.map((node) => node.nodeValue), [
    'Redes',
    'Linguagem',
    'Utilitários',
    'Data / hora',
    'Extração',
    'Compressão',
    'Funções de hash',
    'Formatação de código',
    'Perícia digital',
    'Multimídia',
    'Outros',
    'Controle de fluxo',
  ]);
  assert.equal(urlDecodeOption.nodeValue, 'Tratar "+" como espaço');
  for (const [id, translated] of operationCases) {
    const operation = operationElements.find((element) => element.getAttribute('data-vk-operation') === id);
    assert.equal(operation.getAttribute('data-vk-operation'), id, 'the canonical operation ID should remain unchanged');
    assert.equal(operation.label.textContent, translated);
  }
  assert.equal(search.getAttribute('placeholder'), 'Pesquisar...');
  assert.equal(search.getAttribute('aria-label'), 'Pesquisar operações');
  assert.equal(save.getAttribute('aria-label'), 'Salvar receita');
  assert.equal(openFile.getAttribute('aria-label'), 'Abrir arquivo como entrada');
  assert.equal(bake.getAttribute('aria-label'), 'Processar receita');
  assert.equal(copyOutput.getAttribute('aria-label'), 'Copiar saída para a área de transferência');
  assert.equal(input.getAttribute('role'), 'region');
  assert.equal(input.getAttribute('aria-label'), 'Entrada');
  assert.equal(output.getAttribute('aria-label'), 'Saída');
  assert.equal(saveModal.textNodes[0].nodeValue, 'Salvar receita');
  assert.equal(saveModal.textNodes[1].nodeValue, 'Formato Chef');
  assert.equal(saveModal.textNodes[2].nodeValue, 'JSON limpo');
  assert.equal(saveModal.textNodes[3].nodeValue, 'JSON compacto');
  assert.equal(saveModal.textNodes[4].nodeValue, 'Nome da receita');
  assert.equal(saveModal.textNodes[5].nodeValue, 'Salve sua receita no armazenamento local usando este nome ou copie para carregar depois');
  assert.equal(saveModal.textNodes[6].nodeValue, 'Salvar');
  assert.equal(saveModal.textNodes[7].nodeValue, 'Concluído');
  assert.equal(saveModal.textNodes[8].nodeValue, 'Link direto');
  assert.equal(saveModal.textNodes[9].nodeValue, 'Incluir receita');
  assert.equal(saveModal.textNodes[10].nodeValue, 'Incluir entrada');
  assert.equal(loadModal.textNodes[0].nodeValue, 'Carregar receita');
  assert.equal(loadModal.textNodes[1].nodeValue, 'Nome da receita');
  assert.equal(loadModal.textNodes[2].nodeValue, 'Carregue sua receita do armazenamento local selecionando o nome no menu suspenso');
  assert.equal(loadModal.textNodes[3].nodeValue, 'Receita');
  assert.equal(loadModal.textNodes[4].nodeValue, 'Carregue sua receita colando-a nesta caixa');
  assert.equal(loadModal.textNodes[5].nodeValue, 'Carregar');
  assert.equal(loadModal.textNodes[6].nodeValue, 'Excluir');
  assert.equal(loadModal.textNodes[7].nodeValue, 'Cancelar');
  assert.equal(savedRecipeName.nodeValue, 'Save');
  assert.equal(pastedRecipe.nodeValue, 'Recipe name');
  assert.equal(maximiseOutput.getAttribute('aria-label'), 'Maximizar painel de saída');
  assert.equal(maximiseOutput.getAttribute('title'), 'Maximise output pane');
  assert.equal(maximiseOutput.getAttribute('data-original-title'), 'Maximise output pane');

  bodyClasses.add('output-maximised');
  maximiseOutput.setAttribute('data-original-title', 'Restore output pane');
  observedCallback();
  assert.equal(maximiseOutput.getAttribute('aria-label'), 'Restaurar painel de saída');
  assert.equal(maximiseOutput.getAttribute('title'), 'Maximise output pane');
  assert.equal(maximiseOutput.getAttribute('data-original-title'), 'Restore output pane');

  bodyClasses.delete('output-maximised');
  maximiseOutput.setAttribute('data-original-title', 'Maximise output pane');
  observedCallback();
  assert.equal(maximiseOutput.getAttribute('aria-label'), 'Maximizar painel de saída');
});
