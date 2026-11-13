import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, symlink, unlink } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { founderDevEnvironment, founderNeedsSignalForwarding } from './p6one-founder-dev.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const host = '127.0.0.1';
const port = 3014;
const snapshotPrefix = 'p6one-founder-recipe-';
const publicKeys = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
];
const runtimeFiles = [
  'src', 'public', 'next.config.ts', 'package.json', 'package-lock.json',
  'postcss.config.mjs', 'tsconfig.json', 'scripts/p6one-founder-artifact-read.cjs',
];

async function checkPort() {
  const probe = createServer();
  probe.listen({ port, host, exclusive: true });
  await once(probe, 'listening');
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
}

async function recipeEnvironment() {
  const config = parseEnv(await readFile(path.join(repo, '.env.local'), 'utf8'));
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(P6ONE_|NEXT_PUBLIC_|SUPABASE_|VERCEL|NODE_OPTIONS$|NODE_ENV$|PORT$)/i.test(key)) delete env[key];
  }
  for (const key of publicKeys) {
    if (!config[key]) throw new Error('Variable publique manquante dans .env.local : ' + key);
    env[key] = config[key];
  }
  const privateDocumentBucket = config.P6ONE_DOCUMENT_PRIVATE_BUCKET?.trim();
  if (privateDocumentBucket) {
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(privateDocumentBucket)) {
      throw new Error('Nom de bucket GED privé invalide dans .env.local.');
    }
    env.P6ONE_DOCUMENT_PRIVATE_BUCKET = privateDocumentBucket;
  }
  return { ...env, NEXT_TELEMETRY_DISABLED: '1' };
}

async function run() {
  if (process.argv.length !== 2) throw new Error('Ce lanceur utilise uniquement le port de recette 3014.');
  await checkPort();
  const env = await recipeEnvironment();
  const tempRoot = path.resolve(tmpdir());
  const snapshot = await mkdtemp(path.join(tempRoot, snapshotPrefix));
  if (path.dirname(snapshot) !== tempRoot || !path.basename(snapshot).startsWith(snapshotPrefix)) {
    throw new Error('Emplacement de recette inattendu.');
  }

  try {
    const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
    const archive = path.join(snapshot, 'snapshot.tar');
    execFileSync('git', ['archive', '--format=tar', '--output=' + archive, revision, '--', ...runtimeFiles], { cwd: repo });
    execFileSync('tar', ['-xf', archive, '-C', snapshot], { cwd: snapshot });
    await unlink(archive);
    await symlink(path.join(repo, 'node_modules'), path.join(snapshot, 'node_modules'), 'junction');

    console.log('Recette P6ONE — http://' + host + ':' + port + ' — ' + revision.slice(0, 7) + ' — ' + snapshot);
    const child = spawn(process.execPath, [
      path.join(repo, 'node_modules/next/dist/bin/next'),
      'dev', '--webpack', '--hostname', host, '--port', String(port),
    ], { cwd: snapshot, env: founderDevEnvironment(env, snapshot), stdio: 'inherit', windowsHide: true });

    let stopping = false;
    const forward = signal => {
      stopping = true;
      if (founderNeedsSignalForwarding(signal, process.platform, process.stdin.isTTY)) child.kill(signal);
    };
    const interrupt = () => forward('SIGINT');
    const terminate = () => forward('SIGTERM');
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', terminate);
    try {
      const [code] = await once(child, 'exit');
      process.exitCode = stopping ? 0 : code ?? 1;
    } finally {
      process.removeListener('SIGINT', interrupt);
      process.removeListener('SIGTERM', terminate);
    }
  } finally {
    await rm(snapshot, { recursive: true, force: true, maxRetries: 3 });
  }
}

run().catch(error => {
  console.error(error.code === 'EADDRINUSE' ? 'Le port de recette 3014 est déjà occupé.' : error.message);
  process.exitCode = 1;
});
