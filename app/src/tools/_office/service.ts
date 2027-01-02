// The office conversion flow: checks formats, decrypts protected OOXML locally, and delegates conversion.
import { csvToXlsx, decodeCsv } from './csv-sheet';
import { OoxmlDecryptError, decryptOoxml } from './decrypt-ooxml';
import { MIME_OF, checkPair, familyOf, inputFormatOf, outputName } from './formats';
import type { OfficeFamily, OfficeFormat } from './formats';

export { OfficeError, UnknownFormatError, SameFormatError, UnsupportedPairError, LockedError, ConvertFailedError, EngineFailedError, convertOffice };
export type { OfficeEngine, OfficeJob };

interface OfficeJob {
  data: Uint8Array;
  name: string;
  from: Exclude<OfficeFormat, 'pdf'>;
  to: OfficeFormat;
  password?: string;
}

/** Converts one document and returns the bytes of the result. Throws one of the errors below. */
type OfficeEngine = (job: OfficeJob, signal?: AbortSignal) => Promise<Uint8Array>;

class OfficeError extends Error {
  name = 'OfficeError';
}
/** The file name does not say a kind of document LibreOffice opens. */
class UnknownFormatError extends OfficeError {
  name = 'UnknownFormatError';
}
/** The file already is in the wanted format. */
class SameFormatError extends OfficeError {
  name = 'SameFormatError';
}
/** A kind of document that cannot be saved in the wanted format (a spreadsheet as Word, say). */
class UnsupportedPairError extends OfficeError {
  name = 'UnsupportedPairError';
}
/** The document is protected: it needs a password, or the one given is wrong. */
class LockedError extends OfficeError {
  name = 'LockedError';
}
/** LibreOffice started but could not read or write this document. */
class ConvertFailedError extends OfficeError {
  name = 'ConvertFailedError';
}
/** LibreOffice did not start (offline, a blocked Worker): the file was never read. */
class EngineFailedError extends OfficeError {
  name = 'EngineFailedError';
}

function hasZipHeader(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
}

const OLE_HEADER = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];

function hasOleHeader(bytes: Uint8Array): boolean {
  return OLE_HEADER.every((byte, index) => bytes[index] === byte);
}

function isEncryptedOoxml(format: Exclude<OfficeFormat, 'pdf'>, bytes: Uint8Array): boolean {
  return (format === 'docx' || format === 'xlsx' || format === 'pptx') && hasOleHeader(bytes);
}

/** The first bytes of every file of this kind; a file that does not have them cannot be opened by LibreOffice. */
function hasInputContent(format: Exclude<OfficeFormat, 'pdf'>, bytes: Uint8Array): boolean {
  const zip = hasZipHeader(bytes);
  // Legacy Office files are OLE containers; an encrypted OOXML file is also stored in one.
  const ole = hasOleHeader(bytes);
  switch (format) {
    case 'docx':
    case 'xlsx':
    case 'pptx':
      return zip || ole;
    case 'doc':
    case 'xls':
    case 'ppt':
      return ole;
    case 'odt':
    case 'ods':
    case 'odp':
      return zip;
    case 'rtf': {
      const head = new TextDecoder().decode(bytes.subarray(0, 256)).replace(/^\uFEFF/, '').trimStart();
      return /^\{\\rtf/i.test(head);
    }
    case 'html': {
      const head = new TextDecoder().decode(bytes.subarray(0, 65536)).replace(/^\uFEFF/, '');
      return /<[a-z!/][^>]*>/i.test(head);
    }
    case 'txt':
    case 'csv':
      return true;
    default:
      return false;
  }
}

const HTML_MIDDLE_OF: Record<OfficeFamily, Exclude<OfficeFormat, 'pdf'>> = {
  text: 'docx',
  sheet: 'xlsx',
  slides: 'pptx',
};

async function convertOffice(
  file: File,
  to: OfficeFormat,
  engine: OfficeEngine,
  opts: { password?: string; signal?: AbortSignal } = {},
): Promise<File> {
  const from = inputFormatOf(file.name);
  if (!from) {
    throw new UnknownFormatError(file.name);
  }
  const pair = checkPair(from, to);
  if (pair === 'same') {
    throw new SameFormatError(`${from} to ${to}`);
  }
  if (pair === 'unsupported') {
    throw new UnsupportedPairError(`${from} to ${to}`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!hasInputContent(from, bytes)) {
    throw new ConvertFailedError(`${file.name} is not a readable ${from} file`);
  }
  const encryptedOoxml = isEncryptedOoxml(from, bytes);
  if (encryptedOoxml && !opts.password) {
    throw new LockedError('This Office document needs a password');
  }
  let sourceBytes = bytes;
  if (encryptedOoxml) {
    try {
      sourceBytes = new Uint8Array(await decryptOoxml(bytes, opts.password!));
    }
    catch (error) {
      if (error instanceof OoxmlDecryptError && error.reason === 'invalid-password') {
        throw new LockedError('The password is incorrect');
      }
      throw new ConvertFailedError(error instanceof Error ? error.message : String(error));
    }
  }
  const enginePassword = encryptedOoxml ? undefined : opts.password;
  // LibreOffice's CSV import never returns in the browser: hand it a workbook with the same cells instead.
  const working = from === 'csv'
    ? { data: csvToXlsx(decodeCsv(bytes)), name: outputName(file.name, 'xlsx'), from: 'xlsx' as const }
    : { data: sourceBytes, name: file.name, from };
  if (to === 'html') {
    const middle = HTML_MIDDLE_OF[familyOf(from)!];
    let middleBytes: Uint8Array;
    if (working.from === middle && hasZipHeader(working.data)) {
      middleBytes = working.data;
    }
    else {
      middleBytes = await engine({ ...working, to: middle, password: enginePassword }, opts.signal);
      if (middleBytes.byteLength === 0) {
        throw new ConvertFailedError('LibreOffice returned an empty file');
      }
    }
    let html: Uint8Array;
    try {
      // Kept out of the startup bundle: the HTML builders (mammoth, SheetJS, markdown-it) only load for this output.
      const { officeToHtml } = await import('./to-html');
      html = await officeToHtml(familyOf(from)!, middleBytes);
    }
    catch (error) {
      throw new ConvertFailedError(error instanceof Error ? error.message : String(error));
    }
    return new File([html as BlobPart], outputName(file.name, to), { type: MIME_OF[to] });
  }
  const job: OfficeJob = { ...working, to, password: enginePassword };
  const out = await engine(job, opts.signal);
  if (out.byteLength === 0) {
    throw new ConvertFailedError('LibreOffice returned an empty file');
  }
  const name = outputName(file.name, to);
  return new File([out as BlobPart], name, { type: MIME_OF[to] });
}
