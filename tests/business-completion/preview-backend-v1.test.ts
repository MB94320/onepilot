import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validatePreviewBackend } from '../../src/lib/auth/previewBackend.ts';

const ref = 'syntheticrecipealpha';
const url = 'https://' + ref + '.supabase.co';
const preview = {
  VERCEL_ENV: 'preview',
  P6ONE_PREVIEW_SUPABASE_PROJECT_REF: ref,
  NEXT_PUBLIC_SUPABASE_URL: url,
};

test('Preview accepts only its explicitly identified isolated Supabase project', () => {
  assert.doesNotThrow(() => validatePreviewBackend(preview));
  assert.doesNotThrow(() => validatePreviewBackend({ ...preview, NEXT_PUBLIC_SUPABASE_URL: url + '/' }));
  assert.throws(() => validatePreviewBackend({ VERCEL_ENV: 'preview' }), /explicitly identified/);
  assert.throws(() => validatePreviewBackend({ ...preview, P6ONE_PREVIEW_SUPABASE_PROJECT_REF: 'eqoddpmvxxfykumnvill' }), /Founder/);
  for (const unexpected of [url + '/rest/v1', url + '?env=preview', url + '.example.org', 'https://eqoddpmvxxfykumnvill.supabase.co']) {
    assert.throws(() => validatePreviewBackend({ ...preview, NEXT_PUBLIC_SUPABASE_URL: unexpected }), /does not match/);
  }
});

test('Next invokes the backend guard and sets noindex specifically in Preview', () => {
  assert.doesNotThrow(() => validatePreviewBackend({ VERCEL_ENV: 'production' }));
  assert.doesNotThrow(() => validatePreviewBackend({}));
  const config = readFileSync(new URL('../../next.config.ts', import.meta.url), 'utf8');
  assert.match(config, /validatePreviewBackend\(process\.env\)/);
  assert.match(config, /VERCEL_ENV === "preview"[\s\S]+?source: "\/:path\*"[\s\S]+?key: "X-Robots-Tag", value: "noindex"/);
});
