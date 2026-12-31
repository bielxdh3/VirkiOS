import { describe, expect, it } from 'vitest';
import { generateLoremIpsum } from './lorem-ipsum-generator.service';

describe('generateLoremIpsum Chinese', () => {
  it('always includes a Han character when one word is requested', () => {
    for (let index = 0; index < 50; index++) {
      const output = generateLoremIpsum({
        paragraphCount: 1,
        sentencePerParagraph: 1,
        wordCount: 1,
        startWithLoremIpsum: false,
        asHTML: false,
        language: 'Chinese',
      });

      expect(output).toMatch(/\p{Script=Han}/u);
      expect(output).not.toMatch(/[A-Za-z]/);
    }
  });
});