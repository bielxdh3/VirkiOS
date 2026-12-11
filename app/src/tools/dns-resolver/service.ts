import { formatAnswer } from '../_net-utils/doh';
import { checkPropagation, type PropagationResult } from '../dns-propagation-tester/service';
import type { FetchLike } from '../_net-utils/net';

export { resolveEverywhere, formatResolvers };

/** The same question to every public resolver (DNS over HTTPS), kept per resolver and country. */
function resolveEverywhere(input: string, type: string, opts: { fetchFn?: FetchLike; signal?: AbortSignal } = {}): Promise<PropagationResult> {
  return checkPropagation(input, type, opts);
}

/** One block per resolver, ordered by country, with the time it took. */
function formatResolvers(result: PropagationResult, failed: string): string {
  const sorted = [...result.replies].sort((a, b) => a.provider.country.localeCompare(b.provider.country) || a.provider.name.localeCompare(b.provider.name));
  return [
    `${result.name}  ${result.type}`,
    '',
    ...sorted.map((r) => {
      const head = `[${r.provider.country}] ${r.provider.name}`;
      if (r.failed) {
        return `${head}: ${failed}`;
      }
      return `${head}: ${r.rcode} (${r.ms} ms)${r.answers.length ? `\n${r.answers.map((a) => `    ${formatAnswer(a)}`).join('\n')}` : ''}`;
    }),
  ].join('\n');
}
