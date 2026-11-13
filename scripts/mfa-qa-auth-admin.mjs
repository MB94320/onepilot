import { createClient } from '@supabase/supabase-js';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const QA_ADMIN_ENV = 'P6ONE_QA_AUTH_ADMIN_TOKEN';
const QA_ORIGIN = 'http://127.0.0.1:56430';
// A read-only synthetic target: never enumerate actual accounts or factors.
const PROBE_USER = '00000000-0000-4000-8000-000000000000';
const PROBE_PATH = `/auth/v1/admin/users/${PROBE_USER}`;

function configuredCredential(env) {
  const value = env[QA_ADMIN_ENV];
  if (typeof value !== 'string' || !value.trim()) return null;
  if (value !== value.trim() || /[\s<>]/u.test(value) || value.length > 16384
      || /VALEUR|PLACEHOLDER|RENSEIGNER/iu.test(value)) return null;
  return value;
}

function safeFailure(status = 503) {
  return new Response(JSON.stringify({ code: 'qa_admin_probe_unavailable', message: 'QA admin probe unavailable' }), {
    status, headers: { 'content-type': 'application/json' },
  });
}

/** Server CLI only. No production URL, browser endpoint, mutation or key output. */
export async function checkQaAuthAdmin({ env = process.env, fetchImpl = globalThis.fetch, presenceOnly = false } = {}) {
  const credential = configuredCredential(env);
  if (!credential) return { configured: false, adminAuthorized: false, reason: 'MISSING_OR_INVALID_CREDENTIAL' };
  if (presenceOnly) return { configured: true, adminAuthorized: null, reason: 'PRESENCE_ONLY' };

  // Contain transport errors: auth-js otherwise console.error()s fetch errors,
  // whose messages could contain request headers from a custom transport.
  const scopedFetch = async (input, init) => {
    try {
      const url = new URL(typeof input === 'string' ? input : input.url);
      if (url.origin !== QA_ORIGIN || url.pathname !== PROBE_PATH || url.search
          || url.username || url.password || init?.method !== 'GET') return safeFailure(403);
      return await fetchImpl(url.href, { ...init, redirect: 'error', signal: AbortSignal.timeout(10000) });
    } catch {
      return safeFailure();
    }
  };

  try {
    const client = createClient(QA_ORIGIN, credential, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, debug: false },
      global: { fetch: scopedFetch },
    });
    const { data, error } = await client.auth.admin.getUserById(PROBE_USER);
    // user_not_found is returned only after the official admin authorization.
    const adminAuthorized = (!error && data?.user?.id === PROBE_USER)
      || (error?.status === 404 && error?.code === 'user_not_found');
    return { configured: true, adminAuthorized, reason: adminAuthorized ? 'ADMIN_AUTHORIZATION_VERIFIED' : 'ADMIN_AUTHORIZATION_NOT_VERIFIED' };
  } catch {
    return { configured: true, adminAuthorized: false, reason: 'ADMIN_AUTHORIZATION_NOT_VERIFIED' };
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--check', '--presence'].includes(args[0])) {
    console.log(JSON.stringify({ configured: null, adminAuthorized: false, reason: 'EXPECTED_CHECK_OR_PRESENCE_ONLY' }));
    process.exitCode = 2;
  } else {
    const result = await checkQaAuthAdmin({ presenceOnly: args[0] === '--presence' });
    console.log(JSON.stringify(result));
    process.exitCode = result.configured && (args[0] === '--presence' || result.adminAuthorized) ? 0 : 2;
  }
}
