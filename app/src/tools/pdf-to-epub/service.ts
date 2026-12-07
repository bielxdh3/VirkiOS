// Adapted from OmniTools (https://github.com/iib0011/omni-tools), MIT License, Copyright (c) 2024 Ibrahima Gaye Coulibaly.
// Origin: src/pages/tools/pdf/pdf-to-epub/service.ts
// Changes: text and title are XML-escaped (the original wrote them raw, which breaks the book), the two ids match,
// there is a password, cancel and progress, the language and page headings are no longer fixed in English,
// and a PDF without text is an error instead of an empty book.

// Characters XML 1.0 does not allow at all, not even escaped.
const NOT_XML = /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;
const escapeXml = (text: string) => text.replace(NOT_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function formatTextToParagraphs(raw: string): string {
  return raw
    .split(/\n{2,}|\r{2,}/g) // Split on double line breaks
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .map((p) => `<p>${escapeXml(p.replace(/\n/g, ' '))}</p>`)
    .join('\n');
}

export class NoTextError extends Error {}

interface ConvertOptions {
  /** Used when the PDF does not declare its own language. */
  language?: string;
  pageTitle?: (page: number) => string;
  password?: string;
  signal?: AbortSignal;
  progress?: (fraction: number) => void;
}

async function extractPages(pdfFile: File, { password, signal, progress }: ConvertOptions) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker?url')).default;

  const loadingTask = pdfjs.getDocument({ data: await pdfFile.arrayBuffer(), password });
  try {
    const pdfDoc = await loadingTask.promise;
    const pages: string[] = [];
    for (let i = 1; i <= pdfDoc.numPages; i++) {
      signal?.throwIfAborted();
      const page = await pdfDoc.getPage(i);
      const textContent = await page.getTextContent();
      pages.push(textContent.items.map((item) => ('str' in item ? item.str : '')).join('\n'));
      progress?.(i / pdfDoc.numPages);
    }
    const { info } = await pdfDoc.getMetadata();
    return { pages, declaredLanguage: (info as { Language?: string }).Language };
  }
  finally {
    await loadingTask.destroy();
  }
}

export async function convertPdfToEpub(pdfFile: File, options: ConvertOptions = {}): Promise<File> {
  const { pages, declaredLanguage } = await extractPages(pdfFile, options);
  // A scanned PDF is only pictures of text.
  if (!pages.some((page) => page.trim())) {
    throw new NoTextError('No text in this PDF');
  }
  const language = escapeXml(declaredLanguage || options.language || 'en');
  const pageTitle = (page: number) => escapeXml(options.pageTitle?.(page) ?? `Page ${page}`);
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  zip.folder('META-INF')!.file(
    'container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );

  const oebps = zip.folder('OEBPS')!;
  const bookTitle = escapeXml(pdfFile.name.replace(/\.pdf$/i, ''));
  const bookId = Date.now();

  oebps.file(
    'content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>${bookTitle}</dc:title>
    <dc:creator>Converted by Virki</dc:creator>
    <dc:identifier id="bookid">${bookId}</dc:identifier>
    <dc:language>${language}</dc:language>
  </metadata>
  <manifest>
    <item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>
    ${pages.map((_, i) => `<item id="chapter${i + 1}" href="chapter${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${pages.map((_, i) => `<itemref idref="chapter${i + 1}"/>`).join('\n    ')}
  </spine>
</package>`,
  );

  oebps.file(
    'toc.ncx',
    `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${bookId}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle>
    <text>${bookTitle}</text>
  </docTitle>
  <navMap>
    ${pages
    .map(
      (_, i) => `<navPoint id="navpoint-${i + 1}" playOrder="${i + 1}">
        <navLabel>
          <text>${pageTitle(i + 1)}</text>
        </navLabel>
        <content src="chapter${i + 1}.xhtml"/>
      </navPoint>`,
    )
    .join('\n    ')}
  </navMap>
</ncx>`,
  );

  pages.forEach((pageText, i) => {
    oebps.file(
      `chapter${i + 1}.xhtml`,
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.1//EN" "http://www.w3.org/TR/xhtml11/DTD/xhtml11.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <title>${pageTitle(i + 1)}</title>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
  <style>
    body {
      font-family: serif;
      line-height: 1.6;
      margin: 1em;
    }
    p {
      margin-bottom: 1em;
      text-align: justify;
    }
  </style>
</head>
<body>
  <h1>${pageTitle(i + 1)}</h1>
  ${formatTextToParagraphs(pageText)}
</body>
</html>`,
    );
  });

  const epub = await zip.generateAsync({ type: 'arraybuffer' });

  return new File([epub], pdfFile.name.replace(/(\.pdf)?$/i, '.epub'), { type: 'application/epub+zip' });
}
