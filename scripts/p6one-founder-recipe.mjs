import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createReadStream } from 'node:fs';
import { mkdtemp, readFile, rm, symlink, unlink } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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

function archiveRuntime(revision, archive, cwd) {
  execFileSync('git', ['archive', '--format=tar', '--output=' + archive, revision, '--', ...runtimeFiles],
    { cwd, stdio: 'pipe' });
}

/** Exports only the committed runtime. No environment is read and no server is started. */
export async function packPreviewSnapshot(revision, cwd = repo, destination = tmpdir()) {
  if (!/^[0-9a-f]{40}$/.test(revision ?? '')) {
    throw new Error('Indiquez le SHA Git complet à empaqueter.');
  }
  const commit = execFileSync('git', ['rev-parse', '--verify', revision + '^{commit}'],
    { cwd, encoding: 'utf8', stdio: 'pipe' }).trim();
  if (commit !== revision) throw new Error('La référence doit désigner directement un commit.');

  const entries = execFileSync('git', ['ls-tree', '-r', '-z', revision, '--', ...runtimeFiles],
    { cwd, encoding: 'utf8', stdio: 'pipe' }).split('\0').filter(Boolean);
  for (const entry of entries) {
    const file = entry.slice(entry.indexOf('\t') + 1);
    if (!/^100(?:644|755) blob /.test(entry)
      || file.split('/').some(part => /^(?:\.env(?:\..*)?|\.npmrc|\.netrc|\.vercel)$/i.test(part))
      || /\.(?:pem|key|pfx|p12)$/i.test(file)) {
      throw new Error('Entrée interdite dans le paquet Preview : ' + file);
    }
  }

  const directory = await mkdtemp(path.join(destination, 'p6one-founder-preview-'));
  const archive = path.join(directory, 'p6one-saas-' + revision + '.tar');
  archiveRuntime(revision, archive, cwd);
  const digest = createHash('sha256');
  for await (const chunk of createReadStream(archive)) digest.update(chunk);
  return { revision, archive, sha256: digest.digest('hex') };
}
async function checkPort() {
  const probe = createServer();
  probe.listen({ port, host, exclusive: true });
  await once(probe, 'listening');
  await new Promise((resolve, reject) => probe.close(error => error ? reject(error) : resolve()));
}

export function isolatedRecipeEnvironment(config, sourceEnvironment, localPulse = false) {
  const env = { ...sourceEnvironment };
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
  if (localPulse) {
    const model = config.P6ONE_PULSE_LOCAL_MODEL?.trim();
    if (config.P6ONE_PULSE_LOCAL_ENABLED !== '1' || !model) {
      throw new Error('Configurez P6ONE_PULSE_LOCAL_ENABLED et P6ONE_PULSE_LOCAL_MODEL dans .env.local avant la recette Pulse.');
    }
    env.P6ONE_PULSE_LOCAL_ENABLED = '1';
    env.P6ONE_PULSE_LOCAL_MODEL = model;
  }
  return { ...env, NEXT_TELEMETRY_DISABLED: '1' };
}

async function recipeEnvironment(localPulse) {
  const config = parseEnv(await readFile(path.join(repo, '.env.local'), 'utf8'));
  return isolatedRecipeEnvironment(config, process.env, localPulse);
}

export function recipeNextCommands(args) {
  const listen = ['--hostname', host, '--port', String(port)];
  // Acceptance runs from a complete build, so a first request cannot race hot compilation.
  if (args.length === 0 || args.length === 1 && args[0] === '--compiled') {
    return { build: ['build', '--webpack'], serve: ['start', ...listen] };
  }
  if (args.length === 1 && ['--dev', '--pulse-local'].includes(args[0])) {
    return { build: null, serve: ['dev', '--webpack', ...listen] };
  }
  throw new Error('Options de recette valides : aucune (compilée), --compiled, --dev ou --pulse-local. Le port reste 3014.');
}

async function run(args) {
  const commands = recipeNextCommands(args);
  await checkPort();
  const env = await recipeEnvironment(args[0] === '--pulse-local');
  const tempRoot = path.resolve(tmpdir());
  const snapshot = await mkdtemp(path.join(tempRoot, snapshotPrefix));
  if (path.dirname(snapshot) !== tempRoot || !path.basename(snapshot).startsWith(snapshotPrefix)) {
    throw new Error('Emplacement de recette inattendu.');
  }

  try {
    const revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim();
    const archive = path.join(snapshot, 'snapshot.tar');
    archiveRuntime(revision, archive, repo);
    execFileSync('tar', ['-xf', archive, '-C', snapshot], { cwd: snapshot });
    await unlink(archive);
    await symlink(path.join(repo, 'node_modules'), path.join(snapshot, 'node_modules'), 'junction');

    const next = path.join(repo, 'node_modules/next/dist/bin/next');
    const childEnv = commands.build ? env : founderDevEnvironment(env, snapshot);
    console.log('Recette P6ONE — http://' + host + ':' + port + ' — ' + revision.slice(0, 7) + ' — ' + (commands.build ? 'compilée' : 'développement') + ' — ' + snapshot);

    let stopping = false;
    let child = null;
    async function runNext(args) {
      child = spawn(process.execPath, [next, ...args], {
        cwd: snapshot, env: childEnv, stdio: 'inherit', windowsHide: true,
      });
      try {
        const [code] = await once(child, 'exit');
        return code ?? 1;
      } finally {
        child = null;
      }
    }
    const forward = signal => {
      stopping = true;
      if (child && founderNeedsSignalForwarding(signal, process.platform, process.stdin.isTTY)) child.kill(signal);
    };
    const interrupt = () => forward('SIGINT');
    const terminate = () => forward('SIGTERM');
    process.once('SIGINT', interrupt);
    process.once('SIGTERM', terminate);
    try {
      if (commands.build) {
        const code = await runNext(commands.build);
        if (stopping || code !== 0) {
          process.exitCode = stopping ? 0 : code;
          return;
        }
        await checkPort();
      }
      if (!stopping) {
        const code = await runNext(commands.serve);
        process.exitCode = stopping ? 0 : code;
      }
    } finally {
      process.removeListener('SIGINT', interrupt);
      process.removeListener('SIGTERM', terminate);
    }
  } finally {
    await rm(snapshot, { recursive: true, force: true, maxRetries: 3 });
  }
}

async function main(args) {
  if (args[0] !== '--pack-preview') return run(args);
  if (args.length !== 2) throw new Error('Usage : npm run recipe:founder -- --pack-preview <SHA Git complet>');
  console.log(JSON.stringify(await packPreviewSnapshot(args[1])));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main(process.argv.slice(2)).catch(error => {
  console.error(error.code === 'EADDRINUSE' ? 'Le port de recette 3014 est déjà occupé.' : error.message);
  process.exitCode = 1;
});
