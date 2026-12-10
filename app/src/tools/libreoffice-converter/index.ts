import Files from '~icons/tabler/files';
import { defineOfficeTool } from '../_office/define-office-tool';

// ConvertX's LibreOffice converter (https://github.com/C4illin/ConvertX/blob/e5faa6de9d83b87c97c942ae76f6288ae82d251c/src/converters/libreoffice.ts)
// runs soffice on a server; here the same job runs in the browser with the LibreOffice WASM engine BentoPDF uses.
export const tool = defineOfficeTool({
  id: 'libreoffice-converter',
  icon: Files,
  keywords: ['libreoffice', 'soffice', 'office', 'word', 'excel', 'powerpoint', 'docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'csv', 'html', 'pdf', 'converter', 'convert', 'convertx'],
  extensions: ['.doc', '.docx', '.odt', '.rtf', '.txt', '.html', '.htm', '.xls', '.xlsx', '.ods', '.csv', '.ppt', '.pptx', '.odp'],
  outputs: ['pdf', 'docx', 'doc', 'odt', 'rtf', 'txt', 'html', 'xlsx', 'xls', 'ods', 'csv', 'pptx', 'ppt', 'odp'],
  source: { original: 'https://github.com/C4illin/ConvertX/blob/e5faa6de9d83b87c97c942ae76f6288ae82d251c/src/converters/libreoffice.ts', license: 'AGPL-3.0' },
});
