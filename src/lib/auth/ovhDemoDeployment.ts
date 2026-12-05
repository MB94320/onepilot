export const ovhDemoOrigin = 'https://p6one-qa.test:8443';
export const ovhPublicDemoOrigin = 'https://demo.p6one.com';
const ovhDemoBackend = 'https://rstazhtzkfftspusooqc.supabase.co';

type DeploymentEnvironment = Readonly<Record<string, string | undefined>>;

export function isOvhDemoDeployment(env: DeploymentEnvironment) {
  return env.NODE_ENV === 'production' && !env.NETLIFY && !env.VERCEL && !env.VERCEL_ENV
    && env.NEXT_PUBLIC_SUPABASE_URL === ovhDemoBackend
    && (env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN === ovhDemoOrigin || env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN === ovhPublicDemoOrigin);
}

export function ovhDemoRequestOrigin(env: DeploymentEnvironment, host: string | null) {
  if (!isOvhDemoDeployment(env)) return null;
  if (host === 'p6one-qa.test:8443') return ovhDemoOrigin;
  return host === 'demo.p6one.com' && env.NEXT_PUBLIC_P6ONE_DEMO_ORIGIN === ovhPublicDemoOrigin
    ? ovhPublicDemoOrigin : null;
}

export function ovhDemoInvitationAdmissionOrigin(env: DeploymentEnvironment, host: string | null) {
  const origin = ovhDemoRequestOrigin(env, host);
  return origin === ovhPublicDemoOrigin && Boolean(env.P6ONE_DEMO_INVITATION_AUTH_ADMIN_KEY?.trim()) ? origin : null;
}
