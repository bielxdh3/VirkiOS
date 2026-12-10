// The office formats the LibreOffice engine converts, and which target each kind of document can be saved as.
// The tables follow what the bundled LibreOffice can really write (Writer, Calc and Impress export filters).
export { FAMILY_OF, OUTPUTS_OF, MIME_OF, familyOf, extensionOf, inputFormatOf, outputName, checkPair };
export type { OfficeFormat, OfficeFamily, PairCheck };

type OfficeFormat = 'doc' | 'docx' | 'odt' | 'rtf' | 'txt' | 'html' | 'xls' | 'xlsx' | 'ods' | 'csv' | 'ppt' | 'pptx' | 'odp' | 'pdf';
type OfficeFamily = 'text' | 'sheet' | 'slides';
type PairCheck = 'ok' | 'same' | 'unsupported';

const FAMILY_OF: Record<Exclude<OfficeFormat, 'pdf'>, OfficeFamily> = {
  doc: 'text',
  docx: 'text',
  odt: 'text',
  rtf: 'text',
  txt: 'text',
  html: 'text',
  xls: 'sheet',
  xlsx: 'sheet',
  ods: 'sheet',
  csv: 'sheet',
  ppt: 'slides',
  pptx: 'slides',
  odp: 'slides',
};

/** What each family can be saved as (the list the engine documents for Writer, Calc and Impress). */
const OUTPUTS_OF: Record<OfficeFamily, OfficeFormat[]> = {
  text: ['pdf', 'docx', 'doc', 'odt', 'rtf', 'txt', 'html'],
  sheet: ['pdf', 'xlsx', 'xls', 'ods', 'csv', 'html'],
  slides: ['pdf', 'pptx', 'ppt', 'odp', 'html'],
};

const MIME_OF: Record<OfficeFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
  odt: 'application/vnd.oasis.opendocument.text',
  rtf: 'application/rtf',
  txt: 'text/plain',
  html: 'text/html',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  csv: 'text/csv',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppt: 'application/vnd.ms-powerpoint',
  odp: 'application/vnd.oasis.opendocument.presentation',
};

function familyOf(format: OfficeFormat): OfficeFamily | undefined {
  return format === 'pdf' ? undefined : FAMILY_OF[format];
}

/** The ending of a file name, lower case and without the dot ("" when there is none). */
function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

/** The format a file name says it is, when LibreOffice can open that kind of file. */
function inputFormatOf(name: string): Exclude<OfficeFormat, 'pdf'> | undefined {
  const ext = extensionOf(name);
  // `htm` is the same format as `html`.
  const known = ext === 'htm' ? 'html' : ext;
  return Object.hasOwn(FAMILY_OF, known) ? (known as Exclude<OfficeFormat, 'pdf'>) : undefined;
}

/** `report.docx` saved as pdf is `report.pdf`; a name that has no ending only gets one. */
function outputName(name: string, to: OfficeFormat): string {
  const dot = name.lastIndexOf('.');
  return `${dot > 0 ? name.slice(0, dot) : name}.${to}`;
}

function checkPair(from: Exclude<OfficeFormat, 'pdf'>, to: OfficeFormat): PairCheck {
  if (from === to) {
    return 'same';
  }
  return OUTPUTS_OF[FAMILY_OF[from]].includes(to) ? 'ok' : 'unsupported';
}
