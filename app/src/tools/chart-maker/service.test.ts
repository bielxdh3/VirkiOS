import { describe, expect, it } from 'vitest';
import { buildChartConfig, parseChartData } from './service';
import type { ChartOptions } from './service';

const base: ChartOptions = { type: 'bar', title: 'Sales', color: '#4e79a7', width: 800, height: 500, showValues: true };

describe('parseChartData', () => {
  it('reads label and value with a comma', () => {
    expect(parseChartData('Jan, 10\nFeb, 20.5\nMar,30')).toEqual({ labels: ['Jan', 'Feb', 'Mar'], values: [10, 20.5, 30], skipped: [] });
  });

  it('reads semicolons and tabs, with a decimal comma', () => {
    expect(parseChartData('Jan;10,5\nFeb\t7')).toEqual({ labels: ['Jan', 'Feb'], values: [10.5, 7], skipped: [] });
  });

  it('reads Brazilian and US grouped numbers after a semicolon', () => {
    expect(parseChartData('Vendas;1.234,56\nSales, 1,234.56')).toEqual({
      labels: ['Vendas', 'Sales'],
      values: [1234.56, 1234.56],
      skipped: [],
    });
  });

  it('a label may contain commas: the last separator counts', () => {
    expect(parseChartData('Rio, RJ, 12')).toEqual({ labels: ['Rio, RJ'], values: [12], skipped: [] });
  });

  it('negative numbers are fine; blank lines are ignored; unreadable lines are listed', () => {
    const data = parseChartData('A, -3\n\nnot a number\nB, 4\nC, x');
    expect(data.values).toEqual([-3, 4]);
    expect(data.skipped).toEqual([3, 5]);
  });

  it('nothing to draw gives empty lists', () => {
    expect(parseChartData('   ')).toEqual({ labels: [], values: [], skipped: [] });
  });
});

describe('buildChartConfig', () => {
  const data = { labels: ['A', 'B'], values: [1, 2], skipped: [] };

  it('bar: one colour, axes from zero, title shown', () => {
    const c = buildChartConfig(data, base);
    expect(c.type).toBe('bar');
    expect(c.data.datasets[0].backgroundColor).toBe('#4e79a7');
    expect(c.options.scales).toMatchObject({ y: { beginAtZero: true } });
    expect(c.options.plugins.title).toMatchObject({ display: true, text: 'Sales' });
    expect(c.options.plugins.legend.display).toBe(false);
  });

  it('pie: a colour per slice, a legend, no axes', () => {
    const c = buildChartConfig(data, { ...base, type: 'pie' });
    expect(c.data.datasets[0].backgroundColor).toHaveLength(2);
    expect(c.options.plugins.legend.display).toBe(true);
    expect(c.options.scales).toEqual({});
  });

  it('line has a thick line and no title when empty', () => {
    const c = buildChartConfig(data, { ...base, type: 'line', title: '' });
    expect(c.data.datasets[0].borderWidth).toBe(3);
    expect(c.options.plugins.title.display).toBe(false);
  });

  it('draws without animation or scaling, so the picture is the size that was asked for', () => {
    const c = buildChartConfig(data, base);
    expect(c.options).toMatchObject({ animation: false, responsive: false, devicePixelRatio: 1 });
  });
});
