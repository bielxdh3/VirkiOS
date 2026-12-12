import assert from 'node:assert/strict';
import test from 'node:test';
import { writeZip } from '../src/zip.mjs';

test('stops writing a ZIP once the response is already destroyed', async () => {
  let writes = 0;
  let timeout;
  const response = {
    destroyed: true,
    writableEnded: false,
    write() {
      writes += 1;
      return false;
    },
    end() {},
    on() {},
    off() {},
    once() {},
  };
  const pending = new Promise((_, reject) => {
    timeout = setTimeout(() => reject(new Error('ZIP writer stayed pending after disconnect')), 100);
  });

  try {
    await assert.rejects(
      Promise.race([writeZip([{ name: 'file.txt', body: [] }], response), pending]),
      /The download stream closed\./,
    );
  } finally {
    clearTimeout(timeout);
  }
  assert.equal(writes, 0);
});
