
import 'server-only';

import { randomUUID } from 'node:crypto';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import type { AssistantProjectFacts } from '@/lib/business/assistantProjectFacts';
import { createClient } from '@/lib/supabase/server';
import { openPulseProviderKey, pulseProviderMasterKey } from './pulseProviderConnections';
import { pulseByokCeiling, pulseByokPrice, runPulseByok } from './pulseByokProvider';

type Provider = 'openai' | 'anthropic' | 'google';
type Input = { provider: Provider; question: string; language: 'FR' | 'EN' };

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const clientAuth = { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false };
const allowedErrors = new Set([
  'PULSE_BYOK_FORBIDDEN', 'PULSE_PROVIDER_NOT_CONFIGURED', 'PULSE_PROVIDER_MODEL_CHANGED',
  'PULSE_QUOTA_EXHAUSTED', 'PULSE_RATE_LIMIT', 'PULSE_REQUEST_EXISTS',
]);

export function pulsePaidByokEnabled() {
  return process.env.P6ONE_PULSE_BYOK_PAID_ENABLED === '1';
}

export async function pulseUsageClient(tenant: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const credential = process.env.P6ONE_PULSE_USAGE_SERVICE_TOKEN;
  if (!url || !credential) throw Error('PULSE_USAGE_UNAVAILABLE');

  const session = await createClient();
  const { data, error } = await session.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims || claims.aal !== 'aal2' ||
    typeof claims.sub !== 'string' || !uuid.test(claims.sub) ||
    typeof claims.session_id !== 'string' || !uuid.test(claims.session_id)) {
    throw Error('PULSE_BYOK_FORBIDDEN');
  }

  const db = createSupabaseClient(url, credential, { auth: clientAuth });
  return async function call(action: string, params: Record<string, unknown> = {}) {
    const result = await db.rpc('p6_pulse_provider_usage', {
      ...params, p_tenant: tenant, p_actor: claims.sub, p_session: claims.session_id,
      p_action: action,
    });
    if (result.error) throw Error(allowedErrors.has(result.error.message) ? result.error.message : 'PULSE_USAGE_UNAVAILABLE');
    if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) throw Error('PULSE_USAGE_UNAVAILABLE');
    return result.data as Record<string, unknown>;
  };
}

export async function executePulseByok(tenant: string, input: Input, source: AssistantProjectFacts | null) {
  if (!pulsePaidByokEnabled()) throw Error('PULSE_BUDGET_APPROVAL_REQUIRED');
  const price = pulseByokPrice(input.provider);
  const master = pulseProviderMasterKey();
  if (!price || !master) throw Error('PULSE_PROVIDER_NOT_CONFIGURED');

  const call = await pulseUsageClient(tenant);
  const requestId = randomUUID();
  const reservedMicros = pulseByokCeiling(price);
  const scope = { p_provider: input.provider, p_request_id: requestId };
  const reservation = await call('reserve', { ...scope, p_model: price.model, p_reserved_micros: reservedMicros });
  if (reservation.status !== 'reserved' || reservation.requestId !== requestId ||
    reservation.provider !== input.provider || reservation.model !== price.model ||
    reservation.reservedMicros !== reservedMicros || typeof reservation.envelope !== 'string') {
    throw Error('PULSE_USAGE_UNAVAILABLE');
  }

  let apiKey: string;
  try {
    apiKey = openPulseProviderKey(master, tenant, input.provider, reservation.envelope);
  } catch {
    await call('release', scope);
    throw Error('PULSE_PROVIDER_NOT_CONFIGURED');
  }

  // Keep the payload to canonical, project-level aggregates. No names, HR records or raw documents.
  const facts: Record<string, unknown> = source ? { project: source.code } : { project: 'P6ONE connectivity test' };
  if (source) {
    if (source.startDate || source.endDate) facts.dates = { start: source.startDate, end: source.endDate };
    if (source.tasks !== null) facts.tasks = source.tasks;
    if (source.qualityReadable && source.risks !== null) facts.risks = source.risks;
    if (source.qualityReadable && source.actions !== null) facts.actions = source.actions;
  }

  let answer: Awaited<ReturnType<typeof runPulseByok>>;
  try {
    answer = await runPulseByok({ ...input, price, apiKey, facts, availableSources: Object.keys(facts) });
  } catch {
    // A timeout or failed response does not prove the provider did not bill.
    await call('uncertain', scope).catch(() => undefined);
    throw Error('PULSE_PROVIDER_UNAVAILABLE');
  }
  const settled = await call('settle', { ...scope, p_input_tokens: answer.usage.inputTokens,
    p_output_tokens: answer.usage.outputTokens, p_actual_micros: answer.usage.actualMicros });
  if (settled.status !== 'settled' || settled.requestId !== requestId) throw Error('PULSE_USAGE_UNAVAILABLE');

  return { provider: input.provider, model: price.model, result: answer.result };
}

export function pulseByokFailure(error: unknown) {
  const code = error instanceof Error ? error.message : '';
  if (code === 'PULSE_BYOK_FORBIDDEN') return { status: 403, code };
  if (code === 'PULSE_QUOTA_EXHAUSTED' || code === 'PULSE_RATE_LIMIT') return { status: 429, code };
  if (code === 'PULSE_BUDGET_APPROVAL_REQUIRED' || code === 'PULSE_PROVIDER_NOT_CONFIGURED' ||
    code === 'PULSE_PROVIDER_MODEL_CHANGED') return { status: 409, code };
  if (code === 'PULSE_PROVIDER_UNAVAILABLE') return { status: 502, code };
  return { status: 503, code: 'PULSE_USAGE_UNAVAILABLE' };
}
