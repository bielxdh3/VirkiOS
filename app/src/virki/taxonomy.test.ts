import bento from '../external-tools/bentopdf.json';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, categoryById, classify, classifyTool, groupByTaxonomy, slugify } from './taxonomy';

describe('taxonomy', () => {
  it('classifica PDF por regra de path', () => {
    expect(classify({ path: '/pdf/merge-pdf', category: 'PDF' })).toEqual({ category: 'pdf', subcategory: 'Organizar' });
    expect(classify({ path: '/pdf/encrypt', category: 'PDF' }).subcategory).toBe('Segurança');
    expect(classify({ path: '/pdf/pdf-to-word', category: 'PDF' }).subcategory).toBe('Converter');
  });

  it('classifica demais categorias', () => {
    expect(classify({ path: '/json-prettify', category: 'JSON' })).toEqual({ category: 'dev', subcategory: 'JSON' });
    expect(classify({ path: '/x', category: 'Categoria Nova' })).toEqual({ category: 'dev', subcategory: 'Outros' });
    expect(classify({ path: '/whisper/', category: 'Audio e IA' })).toEqual({ category: 'ia', subcategory: 'Transcrição' });
  });

  it('CATEGORIES é válida', () => {
    expect(CATEGORIES).toHaveLength(9);
    expect(new Set(CATEGORIES.map(c => c.id)).size).toBe(9);
    expect(CATEGORIES.some(c => c.color.toUpperCase() === '#4FA8FF')).toBe(false);
  });

  it('cores exatas por categoria', () => {
    expect(Object.fromEntries(CATEGORIES.map(c => [c.id, c.color]))).toEqual({
      pdf: '#FF6B5E', midia: '#B48CFF', imagem: '#FF9F5A', texto: '#FFB547', dev: '#7CE38B',
      cripto: '#FF7AB6', rede: '#3DD6D0', ia: '#F5D04C', calc: '#9AA0AA',
    });
  });

  it('groupByTaxonomy agrupa', () => {
    const g = groupByTaxonomy([
      { path: '/pdf/merge-pdf', category: 'PDF' },
      { path: '/pdf/split-pdf', category: 'PDF' },
      { path: '/json-prettify', category: 'JSON' },
    ]);
    expect(g.get('pdf')?.get('Organizar')?.length).toBe(2);
    expect(g.get('dev')?.get('JSON')?.length).toBe(1);
  });

  it('slugify', () => {
    expect(slugify('Editar e assinar')).toBe('editar-e-assinar');
    expect(slugify('Segurança')).toBe('seguranca');
  });

  it('regras refinadas de PDF', () => {
    expect(classify({ path: '/pdf/text-color', category: 'PDF' }).subcategory).toBe('Editar e assinar');
    expect(classify({ path: '/pdf/remove-restrictions', category: 'PDF' }).subcategory).toBe('Segurança');
  });

  it('poucos PDFs em Outros', () => {
    const outros = bento.tools.filter(tl => classify(tl).subcategory === 'Outros');
    expect(outros.map(tl => tl.path)).toEqual(expect.any(Array));
    expect(outros.length).toBeLessThanOrEqual(5);
  });

  it('classifyTool prefere rawCategory e cai em Desenvolvimento sem categoria', () => {
    expect(classifyTool({ path: '/hash', category: 'Cripto', rawCategory: 'Crypto' })).toEqual({ category: 'cripto', subcategory: 'Criptografia' });
    expect(classifyTool({ path: '/x', category: '' })).toEqual({ category: 'dev', subcategory: 'Desenvolvimento' });
  });

  it('categoryById devolve a categoria', () => {
    expect(categoryById('pdf').label).toBe('PDF');
    expect(categoryById('calc').color).toBe('#9AA0AA');
  });

  it('text-extract no caminho vira OCR e texto', () => {
    expect(classify({ path: '/pdf/text-extract', category: 'PDF' }).subcategory).toBe('OCR e texto');
  });
});
