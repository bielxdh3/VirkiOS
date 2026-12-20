// Message protocol adapted from @ffmpeg/ffmpeg 0.12.15 worker.ts (MIT).
const Type = {
  LOAD: 'LOAD',
  EXEC: 'EXEC',
  FFPROBE: 'FFPROBE',
  WRITE_FILE: 'WRITE_FILE',
  READ_FILE: 'READ_FILE',
  DELETE_FILE: 'DELETE_FILE',
  RENAME: 'RENAME',
  CREATE_DIR: 'CREATE_DIR',
  LIST_DIR: 'LIST_DIR',
  DELETE_DIR: 'DELETE_DIR',
  ERROR: 'ERROR',
  PROGRESS: 'PROGRESS',
  LOG: 'LOG',
  MOUNT: 'MOUNT',
  UNMOUNT: 'UNMOUNT',
};

let ffmpeg;

function embeddedBlobURL(value, name) {
  const url = new URL(value);
  if (url.protocol !== 'blob:' || url.origin !== self.location.origin) {
    throw new Error(`FFmpeg ${name} must be an embedded Blob URL`);
  }
  return url.href;
}

async function load({ coreURL, wasmURL, workerURL }) {
  if (!coreURL) {
    throw new Error('FFmpeg core URL is required');
  }
  const first = !ffmpeg;
  const resolvedCoreURL = embeddedBlobURL(coreURL, 'core');
  const resolvedWasmURL = embeddedBlobURL(wasmURL || coreURL.replace(/\.js$/i, '.wasm'), 'WASM');
  const resolvedWorkerURL = workerURL ? embeddedBlobURL(workerURL, 'worker') : resolvedCoreURL;
  if (typeof self.createFFmpegCore !== 'function') {
    importScripts(resolvedCoreURL);
  }
  if (typeof self.createFFmpegCore !== 'function') {
    throw new Error('The classic FFmpeg core did not expose createFFmpegCore');
  }
  ffmpeg = await self.createFFmpegCore({
    mainScriptUrlOrBlob: `${resolvedCoreURL}#${btoa(JSON.stringify({
      wasmURL: resolvedWasmURL,
      workerURL: resolvedWorkerURL,
    }))}`,
  });
  ffmpeg.setLogger((data) => self.postMessage({ type: Type.LOG, data }));
  ffmpeg.setProgress((data) => self.postMessage({ type: Type.PROGRESS, data }));
  return first;
}

function exec({ args, timeout = -1 }) {
  ffmpeg.setTimeout(timeout);
  ffmpeg.exec(...args);
  const result = ffmpeg.ret;
  ffmpeg.reset();
  return result;
}

function ffprobe({ args, timeout = -1 }) {
  ffmpeg.setTimeout(timeout);
  ffmpeg.ffprobe(...args);
  const result = ffmpeg.ret;
  ffmpeg.reset();
  return result;
}

function listDir({ path }) {
  return ffmpeg.FS.readdir(path).map((name) => {
    const stat = ffmpeg.FS.stat(`${path}/${name}`);
    return { name, isDir: ffmpeg.FS.isDir(stat.mode) };
  });
}

function mount({ fsType, options, mountPoint }) {
  const fileSystem = ffmpeg.FS.filesystems[fsType];
  if (!fileSystem) {
    return false;
  }
  ffmpeg.FS.mount(fileSystem, options, mountPoint);
  return true;
}

self.onmessage = async ({ data: { id, type, data } }) => {
  let result;
  try {
    if (type !== Type.LOAD && !ffmpeg) {
      throw new Error('FFmpeg is not loaded');
    }
    switch (type) {
      case Type.LOAD:
        result = await load(data);
        break;
      case Type.EXEC:
        result = exec(data);
        break;
      case Type.FFPROBE:
        result = ffprobe(data);
        break;
      case Type.WRITE_FILE:
        ffmpeg.FS.writeFile(data.path, data.data);
        result = true;
        break;
      case Type.READ_FILE:
        result = ffmpeg.FS.readFile(data.path, { encoding: data.encoding });
        break;
      case Type.DELETE_FILE:
        ffmpeg.FS.unlink(data.path);
        result = true;
        break;
      case Type.RENAME:
        ffmpeg.FS.rename(data.oldPath, data.newPath);
        result = true;
        break;
      case Type.CREATE_DIR:
        ffmpeg.FS.mkdir(data.path);
        result = true;
        break;
      case Type.LIST_DIR:
        result = listDir(data);
        break;
      case Type.DELETE_DIR:
        ffmpeg.FS.rmdir(data.path);
        result = true;
        break;
      case Type.MOUNT:
        result = mount(data);
        break;
      case Type.UNMOUNT:
        ffmpeg.FS.unmount(data.mountPoint);
        result = true;
        break;
      default:
        throw new Error(`Unknown FFmpeg worker message: ${type}`);
    }
  }
  catch (error) {
    self.postMessage({ id, type: Type.ERROR, data: String(error) });
    return;
  }

  const transfer = result instanceof Uint8Array ? [result.buffer] : [];
  self.postMessage({ id, type, data: result }, transfer);
};
