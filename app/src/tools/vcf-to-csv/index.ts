import AddressBook from '~icons/tabler/address-book';
import { defineVkTool } from '@/virki/kit/define-vk-tool';
import { NoContactsError, convertVcfToCsv } from './service';

export const tool = defineVkTool({
  id: 'vcf-to-csv',
  template: 'arquivos',
  category: 'Data',
  icon: AddressBook,
  keywords: ['vcf', 'vcard', 'csv', 'contacts', 'contatos', 'agenda', 'converter', 'planilha'],
  source: {
    original: 'https://github.com/C4illin/ConvertX/blob/e5faa6de9d83b87c97c942ae76f6288ae82d251c/src/converters/vcf.ts',
    license: 'AGPL-3.0',
  },
  accept: { mime: ['text/vcard', 'text/x-vcard', 'text/directory'], ext: ['.vcf', '.vcard'] },
  options: [],
  errors: ['no-contacts'],
  run: async ({ id, file }) => {
    try {
      const out = await convertVcfToCsv(file!);
      return { id, status: 'ok', blob: out, name: out.name };
    }
    catch (error) {
      if (error instanceof NoContactsError) {
        return { id, status: 'error', error: { code: 'no-contacts' } };
      }
      throw error;
    }
  },
});
