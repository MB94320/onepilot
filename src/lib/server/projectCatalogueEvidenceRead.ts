import type { createClient } from '@/lib/supabase/server';
import { projectCatalogueEvidence } from '../projects/deliverableDocumentEvidence.ts';

export async function readProjectCatalogueEvidence(
  db: Awaited<ReturnType<typeof createClient>>, organizationId: string, reference: string, signal?: AbortSignal,
) {
  const query = db.from('platform_document_catalog')
    .select('id,organization_id,code,title,status,download_url,archived_at', { count: 'exact' })
    .eq('organization_id', organizationId).eq('code', reference).is('archived_at', null).order('id').limit(2);
  const result = await (signal ? query.abortSignal(signal) : query);
  if (result.error || !result.data || result.count === null || result.data.length !== Math.min(2, result.count)) {
    throw Error('EVIDENCE_SOURCE_UNAVAILABLE', { cause: result.error });
  }
  return projectCatalogueEvidence(result.data, organizationId, reference);
}
