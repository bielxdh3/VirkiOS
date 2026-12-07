// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import en from '../../../../locales/en.yml';
import pt from '../../../../locales/pt.yml';
import { findMissingI18n } from '../../kit/define-vk-tool';
import { galleryConfigs, galleryExamples } from './configs';

describe('template gallery', () => {
  it('has one demo for each of the seven templates', () => {
    expect(galleryConfigs.map((c) => c.template).sort((a, b) => a.localeCompare(b))).toEqual(['arquivos', 'dados', 'juntar', 'paginas', 'texto', 'visual', 'visualizador']);
  });

  it('every demo has all its texts in pt and en', () => {
    const problems = galleryConfigs.flatMap((c) => [['pt', pt], ['en', en]].flatMap(([name, messages]) => findMissingI18n(c, messages).map((k) => `${name as string}: ${k}`)));
    expect(problems).toEqual([]);
  });

  it('the fake logic answers (nothing real is processed)', async () => {
    const texto = galleryConfigs.find((c) => c.template === 'texto')!;
    const r = await texto.run({ id: 'texto', text: 'oi' }, {}, { signal: new AbortController().signal, progress: () => {} });
    expect(r.text).toBe('OI');
  });
});

describe('template gallery extra examples', () => {
  it('has an eyedropper example of the visual template, with a colour option to fill', () => {
    const pick = galleryExamples.find((c) => c.visual?.pick);
    expect(pick?.template).toBe('visual');
    expect(pick?.options.find((o) => o.key === pick.visual?.pick)?.kind).toBe('color');
  });

  it('every extra example has all its texts in pt and en', () => {
    const problems = galleryExamples.flatMap((c) => [['pt', pt], ['en', en]].flatMap(([name, messages]) => findMissingI18n(c, messages).map((k) => `${name as string}: ${k}`)));
    expect(problems).toEqual([]);
  });
});
