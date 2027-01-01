import { describe, expect, it } from 'vitest';

import { formatApaCitation, formatMlaCitation, formatVancouverCitation } from './citation-generator.service'; // adjust path as needed

describe('formatApaCitation', () => {
  it('uses all initials for a single author', () => {
    expect(
      formatApaCitation({
        authors: [{ first: 'John Michael', last: 'Doe' }],
        year: '2021',
        title: 'Title',
        publisher: 'Publisher',
      }),
    ).toBe('Doe, J. M. (2021). Title. Publisher.');
  });

  it('joins two authors with a comma and ampersand', () => {
    expect(
      formatApaCitation({
        authors: [
          { first: 'John', last: 'Doe' },
          { first: 'Jane', last: 'Smith' },
        ],
        year: '2021',
        title: 'Title',
        publisher: 'Publisher',
      }),
    ).toBe('Doe, J., & Smith, J. (2021). Title. Publisher.');
  });

  it('joins three or more authors with a comma and ampersand before the last', () => {
    expect(
      formatApaCitation({
        authors: [
          { first: 'John', last: 'Doe' },
          { first: 'Jane', last: 'Smith' },
          { first: 'Robert', last: 'Roe' },
        ],
        year: '2021',
        title: 'Title',
        publisher: 'Publisher',
      }),
    ).toBe('Doe, J., Smith, J., & Roe, R. (2021). Title. Publisher.');
  });

  it('keeps an organization author without initials', () => {
    expect(
      formatApaCitation({
        authors: [{ last: 'UNESCO' }],
        year: '2021',
        title: 'Title',
        publisher: 'Publisher',
      }),
    ).toBe('UNESCO. (2021). Title. Publisher.');
  });
});

describe('formatMlaCitation', () => {
  it('does not add a second terminal period to a title inside quotes', () => {
    const entry = {
      authors: [{ first: 'Jane', last: 'Doe' }],
      year: '2021',
      title: 'Title.',
      publisher: 'Publisher.',
    };

    expect(formatMlaCitation(entry)).toBe('Doe, Jane. (2021). "Title." Publisher.');
  });
});

describe('formatVancouverCitation', () => {
  it('does not duplicate a period in a title that already has terminal punctuation', () => {
    const entry = {
      authors: [{ first: 'Jane', last: 'Doe' }],
      year: '2021',
      title: 'Title.',
    };

    expect(formatVancouverCitation(entry)).toBe('Doe J. Title. 2021.');
  });

  it('does not duplicate terminal punctuation for an organization author', () => {
    const entry = {
      authors: [{ last: 'Acme Inc.' }],
      year: '2021',
      title: 'Title',
    };

    expect(formatVancouverCitation(entry)).toBe('Acme Inc. Title. 2021.');
  });

  it('formats a single author with initials', () => {
    const entry = {
      authors: [{ first: 'John', last: 'Doe' }],
      year: '2021',
      title: 'Sample Title',
      publisher: 'Publisher',
      url: 'https://example.com',
    };
    expect(formatVancouverCitation(entry)).toBe(
      'Doe J. Sample Title. Publisher; 2021. Available from: https://example.com',
    );
  });

  it('formats multiple authors correctly', () => {
    const entry = {
      authors: [
        { first: 'John', last: 'Doe' },
        { first: 'Jane', last: 'Smith' },
      ],
      year: '2020',
      title: 'Multi Author Work',
      publisher: 'TechPress',
    };
    expect(formatVancouverCitation(entry)).toBe('Doe J, Smith J. Multi Author Work. TechPress; 2020.');
  });

  it('uses et al. when more than 6 authors', () => {
    const entry = {
      authors: [
        { first: 'A', last: 'One' },
        { first: 'B', last: 'Two' },
        { first: 'C', last: 'Three' },
        { first: 'D', last: 'Four' },
        { first: 'E', last: 'Five' },
        { first: 'F', last: 'Six' },
        { first: 'G', last: 'Seven' },
      ],
      year: '2019',
      title: 'Big Team Paper',
      publisher: 'SciencePub',
    };
    expect(formatVancouverCitation(entry)).toBe(
      'One A, Two B, Three C, Four D, Five E, Six F, et al. Big Team Paper. SciencePub; 2019.',
    );
  });

  it('handles multiple initials in first name', () => {
    const entry = {
      authors: [{ first: 'John Michael', last: 'Doe' }],
      title: 'Initials Test',
    };
    expect(formatVancouverCitation(entry)).toBe('Doe JM. Initials Test.');
  });

  it('falls back to Anonymous if no authors', () => {
    const entry = {
      title: 'No Author Work',
      year: '2022',
    };
    expect(formatVancouverCitation(entry)).toBe('Anonymous. No Author Work. 2022.');
  });

  it('handles missing title gracefully', () => {
    const entry = {
      authors: [{ first: 'Jane', last: 'Smith' }],
      year: '2023',
    };
    expect(formatVancouverCitation(entry)).toBe('Smith J. [No title]. 2023.');
  });

  it('handles missing publisher and year', () => {
    const entry = {
      authors: [{ first: 'Jane', last: 'Smith' }],
      title: 'Untimed Work',
    };
    expect(formatVancouverCitation(entry)).toBe('Smith J. Untimed Work.');
  });
});
