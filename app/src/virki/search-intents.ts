export interface SearchableTool {
  path: string;
  name: string;
  description?: string;
  keywords?: string[];
  searchTerms?: string[];
}

const stopWords = new Set([
  'a', 'as', 'com', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'eu', 'for', 'i', 'make', 'me', 'my',
  'o', 'os', 'please', 'por', 'para', 'the', 'to', 'um', 'uma', 'want', 'with', 'quero', 'preciso',
  'deixar', 'deixe', 'deixa', 'fazer',
]);

const synonymGroups = [
  ['juntar', 'unir', 'mesclar', 'combinar', 'merge', 'join', 'combine', 'concatenate', 'append'],
  ['foto', 'fotos', 'imagem', 'imagens', 'image', 'images', 'photo', 'photos', 'picture', 'pictures'],
  ['menor', 'menores', 'reduzir', 'diminuir', 'comprimir', 'compactar', 'smaller', 'reduce', 'shrink', 'compress', 'downsize'],
  ['converter', 'conversao', 'transformar', 'transform', 'convert', 'change'],
  ['remover', 'apagar', 'excluir', 'tirar', 'remove', 'delete', 'erase', 'strip'],
  ['redimensionar', 'dimensionar', 'resize', 'scale'],
  ['cortar', 'recortar', 'crop', 'trim'],
  ['descompactar', 'extrair', 'unzip', 'extract'],
  ['codificar', 'encode', 'encoding'],
  ['decodificar', 'decode', 'decoding'],
  ['comparar', 'diff', 'compare'],
  ['gerar', 'criar', 'generate', 'create'],
  ['contar', 'count', 'calculate'],
];

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en')
    .replace(/ß/g, 'ss');
}

function tokenize(value: string): string[] {
  return normalize(value).match(/[\p{L}\p{N}]+/gu) ?? [];
}

const synonymMap = new Map<string, string[]>();
for (const group of synonymGroups) {
  const normalizedGroup = [...new Set(group.map(normalize))];
  for (const term of normalizedGroup) {
    synonymMap.set(term, normalizedGroup);
  }
}

function editDistance(left: string, right: string): number {
  const matrix = Array.from({ length: left.length + 1 }, () => Array<number>(right.length + 1).fill(0));
  for (let i = 0; i <= left.length; i++) {
    matrix[i][0] = i;
  }
  for (let j = 0; j <= right.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= left.length; i++) {
    for (let j = 1; j <= right.length; j++) {
      const substitution = left[i - 1] === right[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + substitution,
      );
      if (i > 1 && j > 1 && left[i - 1] === right[j - 2] && left[i - 2] === right[j - 1]) {
        matrix[i][j] = Math.min(matrix[i][j], matrix[i - 2][j - 2] + 1);
      }
    }
  }

  return matrix[left.length][right.length];
}

function tokenMatchScore(queryToken: string, candidate: string): number {
  if (queryToken === candidate) {
    return 1;
  }
  if (queryToken.length >= 3 && candidate.startsWith(queryToken)) {
    return 0.78;
  }
  if (candidate.length >= 3 && queryToken.startsWith(candidate)) {
    return 0.65;
  }

  const distance = editDistance(queryToken, candidate);
  const maxDistance = queryToken.length >= 8 ? 2 : queryToken.length >= 4 ? 2 : 0;
  if (distance <= maxDistance && Math.abs(queryToken.length - candidate.length) <= 2) {
    return Math.max(0.35, 0.62 - distance * 0.12);
  }

  return 0;
}

function fieldTokens(tool: SearchableTool): { tokens: string[]; phrase: string; weight: number }[] {
  return [
    { value: tool.name, weight: 4 },
    { value: tool.keywords?.join(' ') ?? '', weight: 3.5 },
    { value: tool.searchTerms?.join(' ') ?? '', weight: 3 },
    { value: tool.path.replace(/[/-]+/g, ' '), weight: 2 },
    { value: tool.description ?? '', weight: 1 },
  ].map(({ value, weight }) => ({ tokens: tokenize(value), phrase: normalize(value), weight }));
}

export function searchToolsByIntent<T extends SearchableTool>(query: string, tools: T[]): T[] {
  const normalizedQuery = normalize(query).trim();
  const queryTokens = [...new Set(tokenize(query).filter((token) => !stopWords.has(token)))];
  if (!normalizedQuery || queryTokens.length === 0) {
    return [];
  }

  return tools
    .map((tool, index) => {
      const fields = fieldTokens(tool);
      let score = 0;

      for (const queryToken of queryTokens) {
        const candidates = synonymMap.get(queryToken) ?? [queryToken];
        let best = 0;
        for (const field of fields) {
          for (const candidate of candidates) {
            for (const word of field.tokens) {
              best = Math.max(best, tokenMatchScore(candidate, word) * field.weight);
            }
          }
        }
        if (best === 0) {
          return { tool, index, score: 0 };
        }
        score += best;
      }

      for (const field of fields) {
        if (field.phrase.includes(normalizedQuery)) {
          score += field.weight * 2;
        }
      }

      return { tool, index, score };
    })
    .filter((result) => result.score > 0)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map(({ tool }) => tool);
}
