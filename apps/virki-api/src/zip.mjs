import { ServiceError, invalidInput } from './errors.mjs';

const LOCAL_FILE_SIGNATURE = 0x04034b50;
const DATA_DESCRIPTOR_SIGNATURE = 0x08074b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;
const UTF8_AND_DESCRIPTOR_FLAGS = 0x0808;
const MAX_ZIP32_SIZE = 0xffffffff;

const CRC32_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function safeEntryName(input) {
  if (typeof input !== 'string') {
    throw invalidInput('The downloaded file name is invalid.');
  }
  const name = input
    .normalize('NFC')
    .replaceAll('\\', '/')
    .split('/')
    .at(-1)
    .replace(/[\u0000-\u001f\u007f]/g, '_')
    .trim();
  const encoded = Buffer.from(name || 'downloaded_file', 'utf8');
  if (encoded.length > 255) {
    throw invalidInput('A downloaded file name is too long.');
  }
  return encoded.length ? encoded : Buffer.from('downloaded_file');
}

function localFileHeader(name) {
  const header = Buffer.alloc(30 + name.length);
  header.writeUInt32LE(LOCAL_FILE_SIGNATURE, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(UTF8_AND_DESCRIPTOR_FLAGS, 6);
  header.writeUInt16LE(0, 8);
  header.writeUInt16LE(0, 10);
  header.writeUInt16LE(0x21, 12);
  header.writeUInt16LE(0, 14);
  header.writeUInt32LE(0, 18);
  header.writeUInt32LE(0, 22);
  header.writeUInt16LE(name.length, 26);
  header.writeUInt16LE(0, 28);
  name.copy(header, 30);
  return header;
}

function dataDescriptor(crc, size) {
  const descriptor = Buffer.alloc(16);
  descriptor.writeUInt32LE(DATA_DESCRIPTOR_SIGNATURE, 0);
  descriptor.writeUInt32LE(crc, 4);
  descriptor.writeUInt32LE(size, 8);
  descriptor.writeUInt32LE(size, 12);
  return descriptor;
}

function centralDirectoryEntry({ name, crc, size, offset }) {
  const header = Buffer.alloc(46 + name.length);
  header.writeUInt32LE(CENTRAL_DIRECTORY_SIGNATURE, 0);
  header.writeUInt16LE(20, 4);
  header.writeUInt16LE(20, 6);
  header.writeUInt16LE(UTF8_AND_DESCRIPTOR_FLAGS, 8);
  header.writeUInt16LE(0, 10);
  header.writeUInt16LE(0, 12);
  header.writeUInt16LE(0x21, 14);
  header.writeUInt32LE(crc, 16);
  header.writeUInt32LE(size, 20);
  header.writeUInt32LE(size, 24);
  header.writeUInt16LE(name.length, 28);
  header.writeUInt16LE(0, 30);
  header.writeUInt16LE(0, 32);
  header.writeUInt16LE(0, 34);
  header.writeUInt16LE(0, 36);
  header.writeUInt32LE(0, 38);
  header.writeUInt32LE(offset, 42);
  name.copy(header, 46);
  return header;
}

function endOfCentralDirectory(fileCount, directorySize, directoryOffset) {
  const end = Buffer.alloc(22);
  end.writeUInt32LE(END_OF_CENTRAL_DIRECTORY_SIGNATURE, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(fileCount, 8);
  end.writeUInt16LE(fileCount, 10);
  end.writeUInt32LE(directorySize, 12);
  end.writeUInt32LE(directoryOffset, 16);
  end.writeUInt16LE(0, 20);
  return end;
}

async function writeChunk(output, chunk) {
  if (output.destroyed || output.writableEnded) {
    throw new Error('The download stream closed.');
  }
  if (output.write(chunk)) {
    return;
  }
  if (output.destroyed || output.writableEnded) {
    throw new Error('The download stream closed.');
  }
  await new Promise((resolve, reject) => {
    const cleanup = () => {
      output.off('drain', onDrain);
      output.off('close', onClose);
      output.off('error', onError);
    };
    const onDrain = () => {
      cleanup();
      resolve();
    };
    const onClose = () => {
      cleanup();
      reject(new Error('The download stream closed.'));
    };
    const onError = (error) => {
      cleanup();
      reject(error);
    };
    output.once('drain', onDrain);
    output.once('close', onClose);
    output.once('error', onError);
    if (output.destroyed || output.writableEnded) onClose();
  });
}

function updateCrc32(crc, chunk) {
  let value = crc;
  for (const byte of chunk) {
    value = CRC32_TABLE[(value ^ byte) & 0xff] ^ (value >>> 8);
  }
  return value >>> 0;
}

export async function writeZip(entries, output, { maxBytes = 20 * 1024 * 1024, maxFileBytes = maxBytes } = {}) {
  const isArray = Array.isArray(entries);
  const isAsyncIterable = entries && typeof entries[Symbol.asyncIterator] === 'function';
  if ((!isArray && !isAsyncIterable) || (isArray && (entries.length < 1 || entries.length > 20))) {
    throw invalidInput('Enter between 1 and 20 links.');
  }
  const directoryEntries = [];
  let archiveOffset = 0;
  let totalSourceBytes = 0;

  for await (const entry of entries) {
    if (directoryEntries.length >= 20) {
      throw new ServiceError('DOWNLOAD_LIMIT', 'The ZIP file contains too many entries.', 413);
    }
    const name = safeEntryName(entry.name);
    const localOffset = archiveOffset;
    const header = localFileHeader(name);
    await writeChunk(output, header);
    archiveOffset += header.length;

    let fileSize = 0;
    let crc = 0xffffffff;
    for await (const value of entry.body) {
      const chunk = Buffer.from(value);
      fileSize += chunk.length;
      totalSourceBytes += chunk.length;
      if (fileSize > maxFileBytes || totalSourceBytes > maxBytes) {
        throw new ServiceError('DOWNLOAD_LIMIT', 'The download is larger than the allowed size.', 413);
      }
      if (fileSize > MAX_ZIP32_SIZE || archiveOffset + chunk.length > MAX_ZIP32_SIZE) {
        throw new ServiceError('DOWNLOAD_LIMIT', 'The download is too large for a ZIP file.', 413);
      }
      crc = updateCrc32(crc, chunk);
      if (chunk.length > 0) {
        await writeChunk(output, chunk);
        archiveOffset += chunk.length;
      }
    }

    const crcValue = (crc ^ 0xffffffff) >>> 0;
    const descriptor = dataDescriptor(crcValue, fileSize);
    await writeChunk(output, descriptor);
    archiveOffset += descriptor.length;
    directoryEntries.push({ name, crc: crcValue, size: fileSize, offset: localOffset });
  }

  if (directoryEntries.length === 0) {
    throw invalidInput('Add at least one file to the ZIP.');
  }
  if (directoryEntries.length > 0xffff) {
    throw new ServiceError('DOWNLOAD_LIMIT', 'The ZIP file contains too many entries.', 413);
  }
  const directoryOffset = archiveOffset;
  for (const entry of directoryEntries) {
    const record = centralDirectoryEntry(entry);
    await writeChunk(output, record);
    archiveOffset += record.length;
  }
  const directorySize = archiveOffset - directoryOffset;
  if (archiveOffset > MAX_ZIP32_SIZE) {
    throw new ServiceError('DOWNLOAD_LIMIT', 'The ZIP file is too large.', 413);
  }
  await writeChunk(output, endOfCentralDirectory(directoryEntries.length, directorySize, directoryOffset));
  output.end();
}
