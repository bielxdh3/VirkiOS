import fs from 'node:fs';
import path from 'node:path';

const [sourceRootArg = '/app', patchRootArg = path.dirname(new URL(import.meta.url).pathname)] = process.argv.slice(2);
const sourceRoot = path.resolve(sourceRootArg);
const patchRoot = path.resolve(patchRootArg);

function read(file) {
  return fs.readFileSync(path.join(sourceRoot, file), 'utf8');
}

function replaceExactlyOnce(file, source, from, to) {
  const first = source.indexOf(from);
  if (first < 0 || source.indexOf(from, first + from.length) >= 0) {
    throw new Error(`${file}: expected source marker exactly once: ${from}`);
  }
  return `${source.slice(0, first)}${to}${source.slice(first + from.length)}`;
}

const htmlFile = 'src/web/html/index.html';
let html = read(htmlFile);
for (const marker of ['<title>CyberChef</title>', '<div id="banner" class="row">', '<div tabindex="0" id="content-wrapper">']) {
  if (!html.includes(marker)) throw new Error(`${htmlFile}: expected upstream marker missing: ${marker}`);
}
html = replaceExactlyOnce(htmlFile, html, '<title>CyberChef</title>', '<title>CyberChef | Virki OS</title>');
html = replaceExactlyOnce(
  htmlFile,
  html,
  '<link rel="icon" type="image/ico" href="<%- require(\'../static/images/favicon.ico\') %>" />',
  '<link rel="icon" type="image/ico" href="<%- require(\'../static/images/favicon.ico\') %>" />\n        <link rel="stylesheet" href="./virki-chrome.css" />',
);
const header = fs.readFileSync(path.join(patchRoot, 'virki-navbar.html'), 'utf8').trim();
html = replaceExactlyOnce(htmlFile, html, '<body>', `<body>\n        ${header}`);
fs.writeFileSync(path.join(sourceRoot, htmlFile), html);

const operationFile = 'src/web/HTMLOperation.mjs';
let operationSource = read(operationFile);
operationSource = replaceExactlyOnce(
  operationFile,
  operationSource,
  'this.name        = name;',
  'this.name        = name;\n        this.vkName      = name;',
);
operationSource = replaceExactlyOnce(
  operationFile,
  operationSource,
  'let html = "<li class=\'operation\'";',
  'let html = `<li class=\'operation\' data-vk-operation="${Utils.escapeHtml(this.vkName)}"`;',
);
operationSource = replaceExactlyOnce(
  operationFile,
  operationSource,
  'html += ">" + this.name;',
  'html += "><span class=\'vk-op-label\'>" + this.name + "</span>";',
);
operationSource = replaceExactlyOnce(
  operationFile,
  operationSource,
  'let html = `<div class="op-title">${Utils.escapeHtml(this.name)}</div>',
  'let html = `<div class="op-title" data-vk-operation="${Utils.escapeHtml(this.vkName)}">${Utils.escapeHtml(this.name)}</div>',
);
fs.writeFileSync(path.join(sourceRoot, operationFile), operationSource);

const operationsWaiterFile = 'src/web/waiters/OperationsWaiter.mjs';
let operationsWaiter = read(operationsWaiterFile);
operationsWaiter = replaceExactlyOnce(
  operationsWaiterFile,
  operationsWaiter,
  'this.manager.recipe.addOperation(ops[selected].innerHTML);',
  'this.manager.recipe.addOperation(ops[selected].dataset.vkOperation || ops[selected].innerHTML);',
);
operationsWaiter = replaceExactlyOnce(
  operationsWaiterFile,
  operationsWaiter,
  'const li = e.target;',
  'const li = e.target.closest("li.operation");',
);
operationsWaiter = replaceExactlyOnce(
  operationsWaiterFile,
  operationsWaiter,
  'this.manager.recipe.addOperation(li.textContent);',
  'this.manager.recipe.addOperation(li.dataset.vkOperation || li.textContent);',
);
operationsWaiter = replaceExactlyOnce(
  operationsWaiterFile,
  operationsWaiter,
  'e => e.childNodes[0].textContent',
  'e => e.dataset.vkOperation || e.childNodes[0].textContent',
);
fs.writeFileSync(path.join(sourceRoot, operationsWaiterFile), operationsWaiter);

const recipeWaiterFile = 'src/web/waiters/RecipeWaiter.mjs';
let recipeWaiter = read(recipeWaiterFile);
recipeWaiter = replaceExactlyOnce(
  recipeWaiterFile,
  recipeWaiter,
  'dragEl.querySelector(".op-title").textContent',
  'dragEl.querySelector(".op-title").dataset.vkOperation || dragEl.querySelector(".op-title").textContent',
);
recipeWaiter = replaceExactlyOnce(
  recipeWaiterFile,
  recipeWaiter,
  'dataTransfer.setData("Text", dragEl.textContent);',
  'dataTransfer.setData("Text", dragEl.dataset.vkOperation || dragEl.textContent);',
);
recipeWaiter = replaceExactlyOnce(
  recipeWaiterFile,
  recipeWaiter,
  'operations[i].querySelector(".op-title").textContent',
  'operations[i].querySelector(".op-title").dataset.vkOperation || operations[i].querySelector(".op-title").textContent',
);
recipeWaiter = replaceExactlyOnce(
  recipeWaiterFile,
  recipeWaiter,
  'const opName = el.textContent;',
  'const opName = el.dataset.vkOperation || el.textContent;',
);
fs.writeFileSync(path.join(sourceRoot, recipeWaiterFile), recipeWaiter);

console.log('Patched pinned CyberChef with Virki chrome, localized operation labels, and Sora styles.');
