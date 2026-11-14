// Windows can briefly refuse reads of Webpack output during recompilation.
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { syncBuiltinESMExports } = require('node:module');

const delays = [25, 75, 200, 500];
const transient = new Set(['UNKNOWN', 'EBUSY', 'EPERM']);
const root = path.join(__dirname, '..', '.next-founder-dev', 'dev');

function artifactType(file, root) {
  if (typeof file !== 'string') return;
  const relative = path.relative(root, path.resolve(file)).replaceAll('\\', '/');
  if (/^server\/(?:app\/.+_client-reference-manifest\.js|(?:.+\/)?[\w-]+manifest\.json)$/.test(relative)
    || /^[\w-]+manifest\.json$/.test(relative)) return 'manifest';
  if (relative === 'server/next-font-manifest.js') return 'manifest';
  if (/^static\/development\/_(?:build|ssg)Manifest\.js$/.test(relative)) return 'manifest';
  if (/^static\/chunks\/.+\.js$/.test(relative)) return 'chunk';
}

function protectArtifactReads(read, root, wait) {
  return function readArtifact(file, ...options) {
    const kind = artifactType(file, root);
    if (!kind) return read(file, ...options);

    for (let attempt = 0; ; attempt++) {
      try {
        const result = read(file, ...options);
        if (result.length > 0 || attempt === delays.length) return result;
      } catch (error) {
        if (attempt === delays.length || !transient.has(error?.code)) throw error;
      }
      wait(delays[attempt]);
    }
  };
}

// Publish generated manifests as complete bytes. Browser chunks stay on
// Webpack's native emitter: Windows readers can allow writes and deny rename.
function publishArtifactWrites(write, rename, remove, root, wait) {
  return function writeArtifact(file, data, ...args) {
    if (artifactType(file, root) !== 'manifest' || args.length !== 1 || !Buffer.isBuffer(data)) {
      return write(file, data, ...args);
    }
    const [callback] = args;
    const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
    const finish = error => remove(temporary, () => callback(error));
    function publish(attempt) {
      rename(temporary, file, error => {
        if (!error) return callback(null);
        if (attempt === delays.length || !transient.has(error.code)) return finish(error);
        wait(() => publish(attempt + 1), delays[attempt]);
      });
    }
    function writeTemporary(attempt) {
      write(temporary, data, error => {
        if (!error) return publish(0);
        if (attempt === delays.length || !transient.has(error.code)) return finish(error);
        wait(() => writeTemporary(attempt + 1), delays[attempt]);
      });
    }
    writeTemporary(0);
  };
}

// Next can generate route types more than once as the watcher settles. Each
// write must publish a whole file so concurrent writers cannot mix their bytes.
function publishFounderTypeWrites(write, rename, remove, root, wait) {
  return async function writeTypeArtifact(file, data, ...options) {
    const relative = typeof file === 'string' ? path.relative(root, path.resolve(file)).replaceAll('\\', '/') : '';
    if (!/^types\/(?:routes\.d\.ts|validator\.ts|link\.d\.ts)$/.test(relative)) {
      return write(file, data, ...options);
    }

    const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await write(temporary, data, ...options);
      for (let attempt = 0; ; attempt++) {
        try {
          await rename(temporary, file);
          return;
        } catch (error) {
          if (attempt === delays.length || !transient.has(error?.code)) throw error;
          await wait(delays[attempt]);
        }
      }
    } catch (error) {
      await remove(temporary).catch(() => {});
      throw error;
    }
  };
}

class FounderArtifactPublisher {
  apply(compiler) {
    const original = compiler.outputFileSystem;
    const output = Object.create(original);
    output.writeFile = publishArtifactWrites(
      original.writeFile.bind(original),
      fs.rename,
      fs.unlink,
      root,
      setTimeout,
    );
    compiler.outputFileSystem = output;
  }
}

if (process.platform === 'win32' && process.env.P6ONE_FOUNDER_DEV === '1') {
  const waitCell = new Int32Array(new SharedArrayBuffer(4));
  fs.readFileSync = protectArtifactReads(fs.readFileSync, root, ms => Atomics.wait(waitCell, 0, 0, ms));
  const promises = fs.promises;
  promises.writeFile = publishFounderTypeWrites(
    promises.writeFile, promises.rename, promises.unlink, root,
    milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds)),
  );
  syncBuiltinESMExports();
}

module.exports = {protectArtifactReads,publishArtifactWrites,publishFounderTypeWrites,FounderArtifactPublisher};
