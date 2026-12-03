import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rmdir, unlink, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [commit, image, expectedImageId, rollbackImageId, destination, ...extra] = process.argv.slice(2);
assert.ok(destination && extra.length === 0,
  'Usage: node deploy/qa/prepare-release.mjs <commit> <image> <image-id> <rollback-image-id> <new-private-directory>');
assert.match(commit, /^[a-f0-9]{40}$/);
assert.match(image, /^p6one-v1-integrated-qa:[a-z0-9][a-z0-9._-]+$/);
assert.ok(image.endsWith(`-${commit.slice(0, 7)}`) || image.endsWith(`-${commit}`),
  'The QA image tag must reference the commit');
for (const id of [expectedImageId, rollbackImageId]) assert.match(id, /^sha256:[a-f0-9]{64}$/);
assert.notEqual(expectedImageId, rollbackImageId, 'Rollback image must be distinct');

const root = fileURLToPath(new URL('../..', import.meta.url));
function execute(command, args) {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) {
    throw new Error(result.error?.message ?? `${command} failed (${result.status}): ${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

execute('git', ['merge-base', '--is-ancestor', commit, 'refs/remotes/origin/codex/v18-reconciliation']);
assert.equal(execute('docker', ['image', 'inspect', image, '--format', '{{.Id}}']), expectedImageId,
  'The local tag does not identify the expected image');
const verifier = fileURLToPath(new URL('./verify-image.mjs', import.meta.url));
const compose = JSON.parse(execute(process.execPath, [verifier, expectedImageId, '--compose-only']));
const smoke = JSON.parse(execute(process.execPath, [verifier, expectedImageId]));
assert.equal(compose.imageId, expectedImageId);
assert.equal(smoke.imageId, expectedImageId);

const output = resolve(destination);
const archive = join(output, 'p6one-qa-image.tar');
const checksum = `${archive}.sha256`;
const receipt = join(output, 'p6one-qa-release.json');
await mkdir(output, { mode: 0o700 });
try {
  // Export by content identity so that retagging cannot change the image in the package.
  execute('docker', ['image', 'save', '--output', archive, expectedImageId]);
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(archive)) digest.update(chunk);
  const archiveSha256 = digest.digest('hex');
  await writeFile(checksum, `${archiveSha256}  p6one-qa-image.tar\n`, { flag: 'wx', mode: 0o600 });
  const evidence = { commit, image, imageId: expectedImageId, rollbackImageId, archiveSha256, compose, smoke };
  await writeFile(receipt, `${JSON.stringify(evidence, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ output, ...evidence }));
} catch (error) {
  await Promise.allSettled([archive, checksum, receipt].map(file => unlink(file)));
  await rmdir(output).catch(() => {});
  throw error;
}
