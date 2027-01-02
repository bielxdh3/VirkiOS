import { parse } from 'yaml';

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function assertValidDockerCompose(content: string, errorMessage: string) {
  const data = parse(content);
  if (!isMapping(data)) {
    throw new Error(errorMessage);
  }

  if ('services' in data) {
    const { services } = data;
    if (!isMapping(services)) {
      throw new Error(errorMessage);
    }
    if (Object.keys(services).length === 0 || !Object.values(services).every(isMapping)) {
      throw new Error(errorMessage);
    }
    return data;
  }

  const entries = Object.values(data);
  if (entries.length === 0 || !entries.every(isMapping)) {
    throw new Error(errorMessage);
  }
  return data;
}