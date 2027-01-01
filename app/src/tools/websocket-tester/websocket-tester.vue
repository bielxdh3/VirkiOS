<script setup lang="ts">
import { onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';
import { createWebSocketClient, formatWebSocketError } from './websocket-tester.service';
import { useQueryParamOrStorage } from '@/composable/queryParams';

const { t } = useI18n();

const url = useQueryParamOrStorage({ name: 'url', storageName: 'ws-tester:url', defaultValue: 'ws://host:port' });
const token = useQueryParamOrStorage({ name: 'token', storageName: 'ws-tester:token', defaultValue: '*' });
const logs = ref<string[]>([]);
const message = ref('');
const connected = ref(false);
const connecting = ref(false);
let wsc: WebSocket | null = null;

function send() {
  if (!wsc || wsc.readyState !== WebSocket.OPEN) {
    return;
  }
  logs.value.push(`Sent: ${message.value}`);
  wsc.send(message.value);
}

function closeSocket() {
  const socket = wsc;
  wsc = null;
  connected.value = false;
  connecting.value = false;
  if (!socket) {
    return;
  }
  socket.onopen = null;
  socket.onclose = null;
  socket.onmessage = null;
  socket.onerror = null;
  socket.close();
}

function connect() {
  if (connecting.value) {
    return;
  }
  closeSocket();
  connecting.value = true;
  let socket: WebSocket | null = null;
  try {
    socket = createWebSocketClient({
      url: url.value,
      token: token.value,
      open() {
        if (socket !== wsc) {
          return;
        }
        logs.value.push('WebSocket Connection opened');
        connected.value = true;
        connecting.value = false;
      },
      close() {
        if (socket !== wsc) {
          return;
        }
        wsc = null;
        connected.value = false;
        connecting.value = false;
        logs.value.push('WebSocket Connection closed');
      },
      message(data: any) {
        if (socket !== wsc) {
          return;
        }
        logs.value.push(`Received: ${JSON.stringify(data)}`);
      },
      error(err: unknown) {
        if (socket !== wsc) {
          return;
        }
        const errorMessage = formatWebSocketError(err);
        closeSocket();
        logs.value.push(`Error: ${errorMessage}`);
      },
    });
    wsc = socket;
  } catch (err) {
    // an invalid url throws before the socket exists, so it never reaches the error handler above
    wsc = null;
    connecting.value = false;
    logs.value.push(`Error: ${formatWebSocketError(err)}`);
  }
}

onBeforeUnmount(closeSocket);
</script>

<template>
  <div>
    <c-card :title="t('tools.websocket-tester.texts.title-connection')">
      <c-input-text
        v-model:value="url"
        :placeholder="t('tools.websocket-tester.texts.placeholder-enter-url-of-websocket-server-here')"
        :label="t('tools.websocket-tester.texts.label-url')"
        raw-text
      />
      <c-input-text
        v-model:value="token"
        :placeholder="t('tools.websocket-tester.texts.placeholder-enter-token-here')"
        :label="t('tools.websocket-tester.texts.label-token')"
        raw-text
      />
      <div v-if="!connected" mt-5 flex justify-center>
        <c-button :disabled="connecting" @click="connect()">
          {{ t('tools.websocket-tester.texts.tag-connect') }}
        </c-button>
      </div>
    </c-card>
    <c-card v-if="connected" :title="t('tools.websocket-tester.texts.title-send')">
      <c-input-text
        v-model:value="message"
        :placeholder="t('tools.websocket-tester.texts.placeholder-enter-message-to-send-here')"
        :label="t('tools.websocket-tester.texts.label-message')"
        rows="5"
        autosize
        raw-text
        multiline
        monospace
      />
      <div mt-5 flex justify-center>
        <c-button @click="send()">
          {{ t('tools.websocket-tester.texts.tag-send') }}
        </c-button>
      </div>
    </c-card>
    <c-card :title="t('tools.websocket-tester.texts.title-logs')">
      <ul>
        <li v-for="(line, index) in logs" :key="index">
          {{ line }}
        </li>
      </ul>
    </c-card>
  </div>
</template>
