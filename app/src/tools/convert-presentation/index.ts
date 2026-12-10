import Presentation from '~icons/tabler/presentation';
import { defineOfficeTool } from '../_office/define-office-tool';

// LibreOffice WASM, the engine BentoPDF already uses; the wrapper follows BentoPDF's libreoffice-loader.
export const tool = defineOfficeTool({
  id: 'convert-presentation',
  icon: Presentation,
  keywords: ['powerpoint', 'ppt', 'pptx', 'odp', 'slides', 'pdf', 'libreoffice', 'apresentação', 'presentation', 'converter', 'convert'],
  extensions: ['.ppt', '.pptx', '.odp'],
  outputs: ['pdf', 'pptx'],
  source: { original: 'https://github.com/alam00000/bentopdf/blob/f1d685bcf607c904f0c6fb385e8048974a2bc8b0/src/js/utils/libreoffice-loader.ts', license: 'AGPL-3.0' },
});
