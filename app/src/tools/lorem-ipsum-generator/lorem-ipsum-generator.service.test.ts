import { describe, expect, it } from 'vitest';
import { generateLoremIpsum } from './lorem-ipsum-generator.service';

describe('generateLoremIpsum', () => {
  it('keeps a Chinese one-word sentence as a Han character instead of punctuation only', () => {
    const result = generateLoremIpsum({
      language: 'Chinese',
      startWithLoremIpsum: false,
      wordCount: 1,
      sentencePerParagraph: 1,
    });
    expect(result).toMatch(/\p{Script=Han}/u);
    expect(result).not.toMatch(/[A-Za-z]/);
  });
});