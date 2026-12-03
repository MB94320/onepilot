import { ovhDemoRequestOrigin } from '../../auth/ovhDemoDeployment.ts';

const demoSlugs = new Set(['asteria-industries', 'nexa-conseil', 'orion-freelance']);
const excludedProjectRefs = new Set([
  'eqoddpmvxxfykumnvill', // ONEPILOT
  'dpmijzyqocrehnnnlwki', // NORYSCI
  'gsbowgifzymiaknrufwi', // Projelys
]);

type PrivateDemoEnvironment = Readonly<Record<string, string | undefined>>;

export type PrivateDemoDeployment = { mode: 'entry' | 'instance'; origin: string; demoOrigin: string };

function technicalOrigin(value: string | undefined) {
  if (!value || !/^https:\/\/[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.(?:netlify\.app|vercel\.app)$/.test(value)) return null;
  return value;
}

export function privateDemoDeployment(env: PrivateDemoEnvironment): PrivateDemoDeployment | null {
  const mode = env.P6ONE_PRIVATE_DEMO_MODE;
  if (mode !== 'entry' && mode !== 'instance') return null;
  const origin = technicalOrigin(env.P6ONE_PRIVATE_APP_ORIGIN);
  const demoOrigin = technicalOrigin(env.P6ONE_PRIVATE_DEMO_ORIGIN);
  if (!origin || !demoOrigin || (mode === 'entry' && origin === demoOrigin)) return null;
  const demoRef = env.P6ONE_PRIVATE_DEMO_PROJECT_REF;
  const backendRef = mode === 'instance' ? demoRef : env.P6ONE_PRIVATE_APP_PROJECT_REF;
  if (!demoRef || !/^[a-z0-9]{20}$/.test(demoRef) || excludedProjectRefs.has(demoRef) ||
      !backendRef || !/^[a-z0-9]{20}$/.test(backendRef) || excludedProjectRefs.has(backendRef) ||
      env.NEXT_PUBLIC_SUPABASE_URL !== `https://${backendRef}.supabase.co`) return null;
  if (mode === 'instance' ? origin !== demoOrigin : demoRef === backendRef) return null;
  return { mode, origin, demoOrigin };
}

export function assertPrivateDemoConfiguration(env: PrivateDemoEnvironment) {
  if (env.P6ONE_PRIVATE_DEMO_MODE && !privateDemoDeployment(env)) throw Error('P6ONE_PRIVATE_DEMO_CONFIGURATION_INVALID');
}

export function privateDemoForHost(env: PrivateDemoEnvironment, host: string | null) {
  const ovhOrigin = ovhDemoRequestOrigin(env, host);
  if (ovhOrigin) return { mode: 'instance', origin: ovhOrigin, demoOrigin: ovhOrigin } as const;
  const deployment = privateDemoDeployment(env);
  return deployment && new URL(deployment.origin).host === host ? deployment : null;
}

export function accessibleDemoTenants<T extends { slug?: string | null }>(tenants: readonly T[]) {
  return tenants.filter((tenant): tenant is T & { slug: string } =>
    typeof tenant.slug === 'string' && demoSlugs.has(tenant.slug));
}

export function selectedDemoTenant<T extends { slug: string }>(tenants: readonly T[], requested: string | string[] | undefined) {
  return typeof requested === 'string' ? tenants.find(tenant => tenant.slug === requested) ?? null : null;
}

export function canOpenPrivateDemo(deployment: PrivateDemoDeployment | null, context: {
  isFounder: boolean; tenants: readonly { slug?: string | null }[];
}) {
  return deployment?.mode === 'entry' ? context.isFounder
    : deployment?.mode === 'instance' && (context.isFounder || accessibleDemoTenants(context.tenants).length > 0);
}

export function assertNetlifyDemoBuild(env: PrivateDemoEnvironment) {
  if (env.NETLIFY !== 'true') return;
  const deployment = privateDemoDeployment(env);
  if (!deployment || deployment.mode !== 'instance' || !deployment.origin.endsWith('.netlify.app')) {
    throw Error('P6ONE_NETLIFY_DEMO_INSTANCE_REQUIRED');
  }
  if (deployment.origin !== env.URL && deployment.origin !== env.DEPLOY_PRIME_URL) {
    throw Error('P6ONE_NETLIFY_DEMO_ORIGIN_MISMATCH');
  }
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key || !/^sb_publishable_[A-Za-z0-9_-]{24,}$/.test(key) || env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== key) {
    throw Error('P6ONE_NETLIFY_DEMO_PUBLISHABLE_KEY_REQUIRED');
  }
}
