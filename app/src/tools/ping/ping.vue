<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { expandCidr } from 'cidr-tools';
import { postServerApi, serverApiErrorMessage } from '../_server-api/server-api';

const { t } = useI18n();

interface PingResult {
  target: string;
  ip?: string;
  reachable: boolean;
  avg_rtt_ms?: number | null;
  packet_loss?: number | null;
  error?: string | null;
  ok: boolean;
}

const MAX_PING_TARGETS = 4;

const rawTargets = ref('');
const count = ref(1);
const timeout = ref(2);

const loading = ref(false);
const results = ref<PingResult[]>([]);
const progress = ref(0);
const announcement = ref('');

import { getMatch } from 'ip-matching';

function getAllIPs(range: string, limit: number) {
  const match = getMatch(range);
  if (!match) {
    throw new Error('Not an IP address or CIDR range');
  }
  const matchMasks = match.convertToMasks();
  if (matchMasks.length === 0) {
    throw new Error('Not an IP address or CIDR range');
  }
  const ips: string[] = [];
  for (const mask of matchMasks) {
    const subnet = mask.convertToSubnet();
    if (!subnet) {
      continue;
    }
    for (const ip of expandCidr(subnet.toString())) {
      ips.push(ip);
      if (ips.length > limit) {
        return ips;
      }
    }
  }
  return ips;
}

function parseTargets(): string[] {
  const raw = rawTargets.value
    .split(/\n|,|;/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  const expanded: string[] = [];
  let limitErrorAdded = false;

  for (const v of raw) {
    if (expanded.length >= MAX_PING_TARGETS) {
      if (!limitErrorAdded) {
        results.value.push({
          ok: false,
          target: v,
          reachable: false,
          error: t('tools.ping.texts.too-many-targets', [MAX_PING_TARGETS]),
        });
        limitErrorAdded = true;
      }
      break;
    }
    try {
      const remaining = MAX_PING_TARGETS - expanded.length;
      const ips = getAllIPs(v, remaining);
      if (ips.length > remaining) {
        results.value.push({
          ok: false,
          target: v,
          reachable: false,
          error: t('tools.ping.texts.too-many-targets', [MAX_PING_TARGETS]),
        });
        limitErrorAdded = true;
        continue;
      }
      expanded.push(...ips);
    } catch (ex: any) {
      if (expanded.length < MAX_PING_TARGETS) {
        expanded.push(v);
      }
    }
  }

  return expanded;
}

async function pingTarget(target: string): Promise<PingResult> {
  try {
    return await postServerApi<PingResult>('ping', {
      target,
      timeout: timeout.value,
      count: count.value,
    });
  } catch (err: any) {
    return {
      ok: false,
      target,
      reachable: false,
      error: serverApiErrorMessage(err, t),
    };
  }
}

async function runPingBatch() {
  results.value = []; // reset including synthetic CIDR errors

  const targets = parseTargets();
  if (!targets.length) {
    return;
  }

  loading.value = true;
  announcement.value = '';
  progress.value = 0;

  const total = targets.length;
  let processed = 0;

  for (const target of targets) {
    const r = await pingTarget(target);
    results.value.push(r);
    processed++;
    progress.value = Math.round((processed / total) * 100);
  }

  loading.value = false;
  announcement.value = results.value.some(r => !r.ok || !r.reachable)
    ? t('tools.ping.texts.announcement-errors')
    : t('tools.ping.texts.announcement-complete');
}
</script>

<template>
  <div>
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</div>
    <c-input-text
      :label="t('tools.ping.texts.label-targets-ips-cidrs-hostnames-one-per-line-or-or')"
      multiline
      rows="5"
      v-model:value="rawTargets"
      :placeholder="t('tools.ping.texts.placeholder-192-168-1-1-10-google-com-10-10-0-0-0-24')"
      mb-1
    />

    <NSpace justify="center" mb-1>
      <NFormItem :label="t('tools.ping.texts.label-count')" label-placement="left">
        <NInputNumber v-model:value="count" :min="1" :max="5" />
      </NFormItem>
      <NFormItem :label="t('tools.ping.texts.label-timeout-seconds')" label-placement="left">
        <NInputNumber v-model:value="timeout" :min="1" :max="3" />
      </NFormItem>
    </NSpace>
    <NSpace justify="center">
      <NButton type="primary" :loading="loading" @click="runPingBatch" :disabled="!rawTargets">{{
        t('tools.ping.texts.tag-ping-all')
      }}</NButton>
    </NSpace>

    <div v-if="loading">
      <NProgress type="line" :percentage="progress" />
    </div>

    <NDivider />

    <!-- Only the table scrolls sideways on narrow screens, not the whole tool. -->
    <div v-if="results.length" overflow-x-auto max-w-full>
      <NTable>
        <thead>
          <tr>
            <th>{{ t('tools.ping.texts.tag-target') }}</th>
            <th>{{ t('tools.ping.texts.tag-ip') }}</th>
            <th>{{ t('tools.ping.texts.tag-status') }}</th>
            <th>{{ t('tools.ping.texts.tag-avg-rtt-ms') }}</th>
            <th>{{ t('tools.ping.texts.tag-packet-loss') }}</th>
            <th>{{ t('tools.ping.texts.tag-error') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in results" :key="r.target">
            <td>{{ r.target }}</td>
            <td>{{ r.ip ?? '-' }}</td>
            <td>
              <NTag :type="r.reachable ? 'success' : 'error'">
                {{ r.reachable ? t('tools.ping.texts.tag-reachable') : t('tools.ping.texts.tag-unreachable') }}
              </NTag>
            </td>
            <td>{{ r.avg_rtt_ms ?? '-' }}</td>
            <td>{{ r.packet_loss ?? '-' }}</td>
            <td>{{ r.error ?? '-' }}</td>
          </tr>
        </tbody>
      </NTable>
    </div>
  </div>
</template>
