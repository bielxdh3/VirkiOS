// Patches the pinned BentoPDF LibreOffice WASM files in place.
// The upstream worker deadlocks on some browser imports (notably XLSX) unless these three exact
// replacements are made; BentoPDF's own build applies the same patch to its served copy.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export { patchLibreOfficeAssets };

function replaceExactlyOnce(file, contents, from, to) {
  const first = contents.indexOf(from);
  if (first < 0 || contents.indexOf(from, first + from.length) >= 0) {
    throw new Error(`${file}: expected source text exactly once: ${from}`);
  }
  return `${contents.slice(0, first)}${to}${contents.slice(first + from.length)}`;
}

function patchOrKeep(file, contents, from, to) {
  if (contents.includes(to)) {
    return contents;
  }
  return replaceExactlyOnce(file, contents, from, to);
}

function patchLibreOfficeAssets(directory) {
  const mainFile = path.join(directory, 'soffice.js');
  let main = fs.readFileSync(mainFile, 'utf8');
  // Keep enough pthread workers available for synchronous LOK file reads while import filters block.
  main = patchOrKeep(mainFile, main, 'var pthreadPoolSize=4;', 'var pthreadPoolSize=8;');
  main = patchOrKeep(
    mainFile,
    main,
    '__emscripten_thread_init(tb,!ENVIRONMENT_IS_WORKER,1,!ENVIRONMENT_IS_WEB,2097152,false);',
    '__emscripten_thread_init(tb,1,1,0,2097152,false);',
  );
  fs.writeFileSync(mainFile, main);

  const workerFile = path.join(directory, 'browser.worker.global.js');
  let worker = fs.readFileSync(workerFile, 'utf8');
  // Force the XLSX/ODG filters where LibreOffice's import detection blocks the WASM worker.
  worker = patchOrKeep(
    workerFile,
    worker,
    'o?d=c.documentLoadWithOptions(i,`,Password=${o}`):d=c.documentLoad(i)',
    'o?d=c.documentLoadWithOptions(i,`,Password=${o}`):t?.toLowerCase()==="xlsx"?d=c.documentLoadWithOptions(i,"FilterName=Calc MS Excel 2007 XML"):t?.toLowerCase()==="odg"?d=c.documentLoadWithOptions(i,"FilterName=draw8"):d=c.documentLoad(i)',
  );
  fs.writeFileSync(workerFile, worker);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2];
  if (!directory) {
    throw new Error('usage: node patch-libreoffice-assets.mjs <libreoffice-wasm-directory>');
  }
  patchLibreOfficeAssets(path.resolve(directory));
}