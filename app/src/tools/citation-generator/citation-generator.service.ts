interface Author {
  first?: string;
  last?: string;
}
interface CitationInput {
  authors?: Author[];
  year?: string;
  title?: string;
  publisher?: string;
  url?: string;
}

function withTerminalPeriod(value: string): string {
  return value.endsWith('.') ? value : `${value}.`;
}

export function formatApaCitation(entry: CitationInput): string {
  const authors = (entry.authors ?? [])
    .map((author) => {
      const last = author.last?.trim() ?? '';
      if (!last) {
        return '';
      }
      const first = author.first?.trim() ?? '';
      return first ? `${last}, ${first[0]}.` : withTerminalPeriod(last);
    })
    .filter(Boolean);
  const url = entry.url?.trim();
  const title = withTerminalPeriod(entry.title?.trim() ?? '');
  const publisher = withTerminalPeriod(entry.publisher?.trim() ?? '');
  const citation = `${authors.join(', ')} (${entry.year?.trim() ?? ''}). ${title} ${publisher}`;
  return url ? `${citation} ${url}` : citation;
}

export function formatMlaCitation(entry: CitationInput): string {
  const authors = (entry.authors ?? []).filter((author) => author.last?.trim());
  const firstAuthor = (author: Author) => {
    const last = author.last?.trim() ?? '';
    const first = author.first?.trim() ?? '';
    return first ? `${last}, ${first}` : last;
  };
  const followingAuthor = (author: Author) => {
    const last = author.last?.trim() ?? '';
    const first = author.first?.trim() ?? '';
    return first ? `${first} ${last}` : last;
  };

  let formattedAuthors = 'Anonymous';
  if (authors.length === 1) {
    formattedAuthors = firstAuthor(authors[0]);
  }
  else if (authors.length === 2) {
    formattedAuthors = `${firstAuthor(authors[0])}, and ${followingAuthor(authors[1])}`;
  }
  else if (authors.length > 2) {
    formattedAuthors = `${firstAuthor(authors[0])}, et al`;
  }
  const url = entry.url?.trim();
  const publisher = withTerminalPeriod(entry.publisher?.trim() ?? '');
  const title = withTerminalPeriod(entry.title?.trim() ?? '');
  const citation = `${withTerminalPeriod(formattedAuthors)} (${entry.year?.trim() ?? ''}). "${title}" ${publisher}`;
  return url ? `${citation} ${url}` : citation;
}

export function formatVancouverCitation(entry: CitationInput): string {
  const formatAuthor = (author: Author): string => {
    const last = author.last?.trim() ?? '';
    if (!last) {
      return '';
    }
    const initials = (author.first || '')
      .split(/\s+/)
      .map((name) => name.charAt(0).toUpperCase())
      .join('');
    return `${last}${initials ? ` ${initials}` : ''}`;
  };

  const authors = Array.isArray(entry.authors) ? entry.authors.map(formatAuthor).filter(Boolean) : [];
  let authorStr = 'Anonymous';
  if (authors.length > 0) {
    authorStr = authors.length > 6 ? `${authors.slice(0, 6).join(', ')}, et al` : authors.join(', ');
  }

  const title = withTerminalPeriod(entry.title?.trim() || '[No title]');
  const publisher = entry.publisher?.trim();
  const year = entry.year?.trim();
  const url = entry.url?.trim();

  let citation = `${withTerminalPeriod(authorStr.trim())} ${title}`;
  if (publisher) {
    citation += ` ${publisher};`;
  }
  if (year) {
    citation += ` ${year}.`;
  }
  if (url) {
    citation += ` Available from: ${url}`;
  }

  return citation;
}
