import { describe, expect, it } from 'vitest';
import mergeSource from '../csv-merge/index.ts?raw';
import splitSource from './index.ts?raw';

// Found in the browser: the template draws a `toggle` without its text (it is only read by screen readers), so the
// "first line is a header" switch sat alone with no words next to it. A `checkbox` shows its label. The tool modules are
// read as text because importing them pulls in the whole template (and the i18n plugin) just to look at one option.
describe('the header option shows its words', () => {
  it.each([
    ['csv-split', splitSource],
    ['csv-merge', mergeSource],
  ])('%s uses a checkbox, whose label is visible', (_id, source) => {
    expect(source).toMatch(/kind: 'checkbox', key: 'header'/);
    expect(source).not.toMatch(/kind: 'toggle'/);
  });
});
