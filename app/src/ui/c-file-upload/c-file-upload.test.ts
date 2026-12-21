// @vitest-environment jsdom
import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import { i18nPlugin, setup } from '../../virki/templates/parts/test-utils';
import CFileUpload from './c-file-upload.vue';

describe('CFileUpload', () => {
  it('localizes its default upload prompts and paste instruction in Portuguese', () => {
    setup();
    const wrapper = mount(CFileUpload, { props: { pasteImage: true }, global: { plugins: [i18nPlugin()] } });
    const text = wrapper.text().replace(/\s+/g, ' ');

    expect(text).toContain('Arraste e solte arquivos aqui ou clique para selecionar');
    expect(text).toContain('ou');
    expect(text).toContain('Selecionar arquivos');
    expect(text).toContain('Cole uma imagem da área de transferência');
    expect(text).not.toContain('Browse files');
    expect(text).not.toContain('Paste an image from clipboard');

    wrapper.unmount();
  });
});
