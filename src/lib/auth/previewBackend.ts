const founderProjectRef = 'eqoddpmvxxfykumnvill';
const projectRefPattern = /^[a-z]{20}$/;

export function validatePreviewBackend(env: Readonly<Record<string, string | undefined>>) {
  if (env.VERCEL_ENV !== 'preview') return;

  const projectRef = env.P6ONE_PREVIEW_SUPABASE_PROJECT_REF;
  if (!projectRef || !projectRefPattern.test(projectRef)) {
    throw new Error('Preview requires an explicitly identified Supabase recipe project.');
  }
  if (projectRef === founderProjectRef) {
    throw new Error('The Founder project cannot be connected to this Preview.');
  }

  const expectedOrigin = 'https://' + projectRef + '.supabase.co';
  const configuredOrigin = env.NEXT_PUBLIC_SUPABASE_URL;
  if (configuredOrigin !== expectedOrigin && configuredOrigin !== expectedOrigin + '/') {
    throw new Error('Preview Supabase URL does not match the declared recipe project.');
  }
}
