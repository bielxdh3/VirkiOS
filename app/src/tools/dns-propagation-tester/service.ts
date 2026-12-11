import { DOH_PROVIDERS, answersKey, formatAnswer, queryDoh, type DohAnswer, type DohProvider } from '../_net-utils/doh';
import { NetError, isDomain, normalizeHost, type FetchLike } from '../_net-utils/net';

export { checkPropagation, formatPropagation };
export type { PropagationReply, PropagationResult };

interface PropagationReply {
  provider: DohProvider;
  rcode?: string;
  answers: DohAnswer[];
  authenticated?: boolean;
  ms?: number;
  /** The resolver could not be asked (timeout, blocked...). */
  failed?: string;
}

interface PropagationResult {
  name: string;
  type: string;
  replies: PropagationReply[];
  /** Different answer sets among the resolvers that replied (0 when none did). */
  groups: number;
  answered: number;
}

/** Asks the same question to every public resolver and compares what they say. */
async function checkPropagation(input: string, type: string, opts: { fetchFn?: FetchLike; signal?: AbortSignal } = {}): Promise<PropagationResult> {
  const name = normalizeHost(input);
  if (!name || !isDomain(name)) {
    throw new NetError('invalid-input', `Not a domain name: ${input}`);
  }
  const replies = await Promise.all(
    DOH_PROVIDERS.map(async (provider): Promise<PropagationReply> => {
      try {
        const reply = await queryDoh(provider, name, type, opts);
        return { provider, rcode: reply.rcode, answers: reply.answers, authenticated: reply.authenticated, ms: reply.ms };
      }
      catch (error) {
        if (opts.signal?.aborted) {
          throw error;
        }
        return { provider, answers: [], failed: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
  const answered = replies.filter((r) => !r.failed);
  if (answered.length === 0) {
    throw new NetError('network', 'No resolver could be reached');
  }
  const groups = new Set(answered.map((r) => `${r.rcode}|${answersKey(r.answers)}`)).size;
  return { name, type, replies, groups, answered: answered.length };
}

/** The text shown to the person. `label` gives the words (translated by the tool). */
function formatPropagation(result: PropagationResult, label: (key: 'agree' | 'differ' | 'failed' | 'empty', params?: Record<string, unknown>) => string): string {
  const lines = [`${result.name}  ${result.type}`, ''];
  for (const reply of result.replies) {
    const head = `${reply.provider.name} (${reply.provider.country})`;
    if (reply.failed) {
      lines.push(`${head}: ${label('failed')}`);
      continue;
    }
    lines.push(`${head}: ${reply.rcode}, ${reply.ms} ms`);
    if (reply.answers.length === 0) {
      lines.push(`  ${label('empty')}`);
    }
    for (const answer of reply.answers) {
      lines.push(`  ${formatAnswer(answer)}`);
    }
  }
  lines.push('', result.groups === 1 ? label('agree', { n: result.answered }) : label('differ', { n: result.groups }));
  return lines.join('\n');
}
