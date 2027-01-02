// Fixes textToPdf in @bentopdf/pymupdf-wasm, which the browser loads at run time:
// the text color was ignored, small page sizes looped forever,
// Tabloid and 11x17 were unknown and Ledger came out portrait.
import fs from 'node:fs';

const file = process.argv[2];
const source = fs.readFileSync(file, 'utf8');
const start = source.indexOf('async textToPdf(text, options) {');
const end = source.indexOf("base64.b64encode(pdf_bytes).decode('ascii')", start);
if (start < 0 || end < 0) throw new Error(`${file}: textToPdf not found`);
let body = source.slice(start, end);

function replaceOnce(from, to) {
  if (body.split(from).length !== 2) throw new Error(`${file}: expected source text exactly once: ${from}`);
  body = body.replace(from, () => to);
}

// The generic serif family is Charis SIL; Tiro (Times Roman) and Times need the Times name.
replaceOnce('"tiro": "serif",', '"tiro": "Times",');
replaceOnce('"times": "serif"', '"times": "Times"');
replaceOnce(
  'const fontFamily = fontMap[fontName] || "sans-serif";',
  'const fontFamily = fontMap[fontName] || "sans-serif";\n    const textColor = /^#[0-9a-fA-F]{6}$/.test(options?.textColor) ? options.textColor : "#000000";',
);
replaceOnce(
  'css_content = "* { font-family: ${fontFamily}; font-size: ${fontSize}pt; }"',
  'css_content = "* { font-family: ${fontFamily}; font-size: ${fontSize}pt; color: ${textColor}; }"',
);
replaceOnce(
  'mediabox = pymupdf.paper_rect("${pageSize}")\nmargin = ${margins}',
  'sizes = {"tabloid": (792, 1224), "11x17": (792, 1224), "ledger": (1224, 792)}\nmediabox = pymupdf.Rect(0, 0, *sizes["${pageSize}".lower()]) if "${pageSize}".lower() in sizes else pymupdf.paper_rect("${pageSize}")\nmargin = min(${margins}, min(mediabox.width, mediabox.height) / 6)',
);
replaceOnce(
  'def rectfn(rect_num, filled):\n',
  'def rectfn(rect_num, filled):\n    if rect_num > len(html_content):\n        raise ValueError("VIRKI_TEXT_DOES_NOT_FIT")\n',
);

fs.writeFileSync(file, source.slice(0, start) + body + source.slice(end));
