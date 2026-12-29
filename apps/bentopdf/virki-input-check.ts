// LibreOffice, PapaParse and jsPDF render arbitrary bytes as text, so a broken file would
// download as a junk PDF. Reject content that cannot be the format its extension claims.
const ZIP = [0x50, 0x4b];
const OLE = [0xd0, 0xcf, 0x11, 0xe0];
const RTF = [0x7b, 0x5c, 0x72, 0x74, 0x66];

export function assertDocumentBytes(name: string, bytes: Uint8Array): void {
  const extension = name.split('.').pop()?.toLowerCase() || '';
  const starts = (magic: number[]) => magic.every((value, index) => bytes[index] === value);
  let readable = true;
  if (['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'odg', 'pages'].includes(extension)) {
    readable = starts(ZIP) || starts(OLE); // OLE: password-protected OOXML
  } else if (extension === 'wpd') {
    readable = starts([0xff, 0x57, 0x50, 0x43]); // WordPerfect document header
  } else if (['wps', 'pub'].includes(extension)) {
    readable = starts(OLE);
  } else if (extension === 'vsd') {
    readable = starts(OLE) || starts(ZIP);
  } else if (extension === 'rtf') {
    readable = starts(RTF);
  } else if (['csv', 'doc', 'xls', 'ppt'].includes(extension)) {
    readable = starts(OLE) || starts(ZIP) || starts(RTF) || !bytes.includes(0) || isUtf16(bytes);
  }
  if (readable) return;
  throw new Error(
    isPortuguese()
      ? `Arquivo inválido: o conteúdo não é um .${extension}.`
      : `Invalid file: the content is not a .${extension} document.`
  );
}

function isUtf16(bytes: Uint8Array): boolean {
  return (bytes[0] === 0xff && bytes[1] === 0xfe) || (bytes[0] === 0xfe && bytes[1] === 0xff);
}

function isPortuguese(): boolean {
  let locale: string | null = null;
  try {
    locale = window.localStorage.getItem('locale');
  } catch {
    // Storage may be unavailable; use the browser language.
  }
  return (locale || window.navigator.language || '').toLowerCase().startsWith('pt');
}
