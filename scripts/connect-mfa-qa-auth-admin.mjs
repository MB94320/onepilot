import { spawnSync } from 'node:child_process';
import { readFile, writeFile, lstat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { checkQaAuthAdmin, QA_ADMIN_ENV } from './mfa-qa-auth-admin.mjs';

const REPO = 'C:\\projets\\onepilot';
const DESTINATION = `${REPO}\\.env.qa.mfa.local`;
const KONG = 'supabase_kong_p6one-v18-lot0-restore';
const KONG_FILE = '/home/kong/kong.yml';
const QA_AUTH = 'p6one_business_qa_auth_20261012';
const QA_DATABASE = 'p6one_business_completion_20261012a';

function capture(command, args) {
  const result = spawnSync(command, args, {
    cwd: REPO, encoding: 'utf8', timeout: 10000, maxBuffer: 2 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
  });
  // Never throw/print raw stdout, stderr, command errors or container config.
  if (result.status !== 0 || result.error) throw new Error('QA_SOURCE_COMMAND_UNAVAILABLE');
  return result.stdout;
}

/** Consume an existing declarative key, never derive/sign/generate one. */
export function existingServiceRoleCredential(configuration) {
  const document = yaml.load(configuration, { schema: yaml.JSON_SCHEMA });
  if (!document || typeof document !== 'object') return null;
  const keys = new Set();
  const consumers = Object.hasOwn(document, 'consumers') && Array.isArray(document.consumers) ? document.consumers : [];
  for (const consumer of consumers) {
    if (!consumer || !Object.hasOwn(consumer, 'username') || consumer.username !== 'service_role'
        || !Object.hasOwn(consumer, 'keyauth_credentials') || !Array.isArray(consumer.keyauth_credentials)) continue;
    for (const entry of consumer.keyauth_credentials) {
      if (entry && Object.hasOwn(entry, 'key') && typeof entry.key === 'string' && entry.key.length > 0
          && !/[\s<>$]/u.test(entry.key)) keys.add(entry.key);
    }
  }
  // CLI-local Kong also stores existing JWT literals in request-transformer
  // headers/query parameters, without consumers. Decode only to select a
  // service credential; the official QA Auth request verifies its authority.
  const services = Object.hasOwn(document, 'services') && Array.isArray(document.services) ? document.services : [];
  for (const service of services) {
    const plugins = service && Object.hasOwn(service, 'plugins') && Array.isArray(service.plugins) ? service.plugins : [];
    for (const plugin of plugins) {
      if (!plugin || !Object.hasOwn(plugin, 'name') || plugin.name !== 'request-transformer'
          || !Object.hasOwn(plugin, 'config') || !plugin.config) continue;
      for (const operation of ['add', 'replace']) {
        if (!Object.hasOwn(plugin.config, operation) || !plugin.config[operation]) continue;
        const settings = plugin.config[operation];
        for (const field of ['headers', 'querystring']) {
          if (!Object.hasOwn(settings, field) || !Array.isArray(settings[field])) continue;
          for (const value of settings[field]) {
            if (typeof value !== 'string') continue;
            for (const token of value.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/gu) ?? []) {
              try {
                const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
                if (claims && Object.hasOwn(claims, 'role') && claims.role === 'service_role' && !Object.hasOwn(claims, 'sub')) keys.add(token);
              } catch { /* A token-shaped string is not proof of an admin credential. */ }
            }
          }
        }
      }
    }
  }
  if (keys.size > 1) throw new Error('QA_SOURCE_AMBIGUOUS');
  return keys.size === 1 ? [...keys][0] : null;
}

export async function connectExistingQaAdmin({ run = capture, verify = checkQaAuthAdmin, persist = persistCredential } = {}) {
  let credential;
  try {
    // Check the destination Auth binding without disclosing the DB URL/password.
    const connection = new URL(run('docker', ['exec', QA_AUTH, 'printenv', 'GOTRUE_DB_DATABASE_URL']).trim());
    if (connection.pathname !== `/${QA_DATABASE}` || connection.hostname !== 'supabase_db_p6one-v18-lot0-restore') {
      return { source: 'UNVERIFIED_QA_BINDING', configured: false, adminAuthorized: false };
    }
    const path = run('docker', ['exec', KONG, 'printenv', 'KONG_DECLARATIVE_CONFIG']).trim();
    if (path !== KONG_FILE) return { source: 'UNVERIFIED_DECLARATIVE_PATH', configured: false, adminAuthorized: false };
    credential = existingServiceRoleCredential(run('docker', ['exec', KONG, 'cat', KONG_FILE]));
    if (!credential) return { source: 'NONE', configured: false, adminAuthorized: false };
    const result = await verify({ env: { [QA_ADMIN_ENV]: credential } });
    if (!result.configured || !result.adminAuthorized) {
      return { source: 'EXISTING_KONG_SERVICE_ROLE_NOT_AUTHORIZED_BY_QA_AUTH', configured: Boolean(result.configured), adminAuthorized: false };
    }
    await persist(credential);
    return {
      source: `${KONG}:${KONG_FILE}#existing_service_role_credential`,
      configured: true, adminAuthorized: true, connected: true,
    };
  } catch {
    return { source: 'NOT_VERIFIED', configured: false, adminAuthorized: false, connected: false };
  } finally {
    credential = undefined;
  }
}

async function persistCredential(credential) {
  capture('git', ['-C', REPO, 'check-ignore', '--quiet', '--', '.env.qa.mfa.local']);
  const stat = await lstat(DESTINATION);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('QA_DESTINATION_INVALID');
  const current = await readFile(DESTINATION, 'utf8');
  const prepared = `${QA_ADMIN_ENV}=`;
  const next = `${prepared}${credential}`;
  if (![prepared, next].includes(current.trim())) throw new Error('QA_DESTINATION_NOT_EMPTY_OR_ALREADY_CONNECTED');
  if (current.trim() === prepared) await writeFile(DESTINATION, `${next}\n`, { encoding: 'utf8', mode: 0o600 });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    console.log(JSON.stringify({ source: 'INVALID_INVOCATION', configured: false, adminAuthorized: false }));
    process.exitCode = 2;
  } else {
    const result = await connectExistingQaAdmin();
    console.log(JSON.stringify(result));
    process.exitCode = result.connected ? 0 : 2;
  }
}
