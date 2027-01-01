import { formatContent } from 'nginx-config-formatter';

const formatOptions = {
  indentStyle: 'space' as const,
  dontJoinCurlyBracket: false,
  align: true,
  trailingBlankLines: false,
  extension: 'conf',
};

const fullCommentTokenPrefix = '#__ITTOOLS_NGINX_FULL_COMMENT_';
const attachedCommentTokenPrefix = '#__ITTOOLS_NGINX_ATTACHED_COMMENT_';

function startsComment(previous: string | undefined): boolean {
  return previous === undefined || /\s/.test(previous) || previous === ';' || previous === '{' || previous === '}';
}

function splitComment(line: string): { code: string; comment?: string } {
  let quote: "'" | '"' | null = null;
  let escaped = false;

  for (let index = 0; index < line.length; index++) {
    const character = line[index];

    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === quote) {
        quote = null;
      }
      continue;
    }

    if (character === "'" || character === '"') {
      quote = character;
      continue;
    }

    if (character === '#' && startsComment(line[index - 1])) {
      return {
        code: line.slice(0, index).trimEnd(),
        comment: line.slice(index).trimEnd(),
      };
    }
  }

  return { code: line };
}

export function isValidNginxConfig(value: string): boolean {
  let depth = 0;
  let quote: "'" | '"' | null = null;
  let escaped = false;

  for (let index = 0; index < value.length; index++) {
    const character = value[index];

    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === quote) {
        quote = null;
      }
      continue;
    }

    if (character === "'" || character === '"') {
      quote = character;
      continue;
    }

    if (character === '#' && startsComment(value[index - 1])) {
      while (index < value.length && value[index] !== '\n' && value[index] !== '\r') {
        index++;
      }
      continue;
    }

    if (character === '{') {
      depth++;
    } else if (character === '}') {
      if (depth === 0) {
        return false;
      }
      depth--;
    }
  }

  return depth === 0 && quote === null;
}

export function formatNginxConfig(value: string): string {
  if (value.trim() === '' || !isValidNginxConfig(value)) {
    return '';
  }

  const comments = new Map<string, string>();
  const lines: string[] = [];
  let fullCommentIndex = 0;
  let attachedCommentIndex = 0;

  for (const line of value.split(/\r\n|\r|\n/)) {
    const { code, comment } = splitComment(line);

    if (comment === undefined) {
      lines.push(line);
    } else if (code.trim() === '') {
      const token = `${fullCommentTokenPrefix}${fullCommentIndex++}__`;
      comments.set(token, comment);
      lines.push(token);
    } else {
      const token = `${attachedCommentTokenPrefix}${attachedCommentIndex++}__`;
      comments.set(token, comment);
      lines.push(code, token);
    }
  }

  const formattedLines = formatContent(lines.join('\n'), formatOptions).split('\n');
  const restoredLines: string[] = [];

  for (const line of formattedLines) {
    const token = line.trim();
    const comment = comments.get(token);

    if (comment === undefined) {
      restoredLines.push(line);
    } else if (token.startsWith(fullCommentTokenPrefix)) {
      restoredLines.push(`${line.slice(0, line.indexOf('#'))}${comment}`);
    } else if (restoredLines.length > 0) {
      restoredLines[restoredLines.length - 1] = `${restoredLines[restoredLines.length - 1]} ${comment}`;
    } else {
      restoredLines.push(comment);
    }
  }

  return restoredLines.join('\n');
}