import FileText from '~icons/tabler/file-text';
import { defineOfficeTool } from '../_office/define-office-tool';

// LibreOffice WASM, the engine BentoPDF already uses; the wrapper follows BentoPDF's libreoffice-loader.
export const tool = defineOfficeTool({
  id: 'convert-document',
  icon: FileText,
  keywords: ['word', 'doc', 'docx', 'odt', 'rtf', 'pdf', 'libreoffice', 'documento', 'document', 'converter', 'convert', 'texto'],
  extensions: ['.doc', '.docx', '.odt', '.rtf'],
  outputs: ['pdf', 'docx', 'odt'],
  source: { original: 'https://github.com/alam00000/bentopdf/blob/f1d685bcf607c904f0c6fb385e8048974a2bc8b0/src/js/utils/libreoffice-loader.ts', license: 'AGPL-3.0' },
});
