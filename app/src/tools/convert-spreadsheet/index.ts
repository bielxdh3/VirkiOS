import Table from '~icons/tabler/table';
import { defineOfficeTool } from '../_office/define-office-tool';

// LibreOffice WASM, the engine BentoPDF already uses (it keeps formatting and formulas, which SheetJS does not).
export const tool = defineOfficeTool({
  id: 'convert-spreadsheet',
  icon: Table,
  keywords: ['excel', 'xls', 'xlsx', 'ods', 'csv', 'planilha', 'spreadsheet', 'pdf', 'libreoffice', 'converter', 'convert'],
  extensions: ['.xls', '.xlsx', '.ods', '.csv'],
  outputs: ['xlsx', 'ods', 'csv', 'pdf'],
  source: { original: 'https://github.com/alam00000/bentopdf/blob/f1d685bcf607c904f0c6fb385e8048974a2bc8b0/src/js/utils/libreoffice-loader.ts', license: 'AGPL-3.0' },
});
