// The pure part of the office converters: checks the pair of formats, asks the engine, names the result.
// The engine itself (LibreOffice in a Worker) is handed in, so everything here runs in node tests.
import { csvToXlsx, decodeCsv } from './csv-sheet';
import { MIME_OF, checkPair, inputFormatOf, outputName } from './formats';
import type { OfficeFormat } from './formats';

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
  // LibreOffice's CSV import never returns in the browser: hand it a workbook with the same cells instead.
  const job: OfficeJob = from === 'csv'
    ? { data: csvToXlsx(decodeCsv(bytes)), name: outputName(file.name, 'xlsx'), from: 'xlsx', to, password: opts.password }
    : { data: bytes, name: file.name, from, to, password: opts.password };
  const out = await engine(job, opts.signal);
  if (out.byteLength === 0) {
    throw new ConvertFailedError('LibreOffice returned an empty file');
  }
  const name = outputName(file.name, to);
  return new File([out as BlobPart], name, { type: MIME_OF[to] });
}
