import { pulseDeliverableReference, pulseDeliveryEvidenceReply } from '@/lib/business/pulseDeliveryEvidenceAnswer';
import { pulseChatIsFollowUp } from '@/lib/business/pulseChatContext';
import { deliverableEvidenceCode } from '@/lib/projects/deliverableDocumentEvidence';
import { PILOT_ROUTE_POLICIES } from '@/lib/server/authorization/pilotRoutes';
import { requireOrganizationAccess } from '@/lib/server/authorization/requireOrganizationAccess';
import { readProjectCatalogueEvidence } from './projectCatalogueEvidenceRead';
import { readPulseScopedProject } from './pulseProjectChainSource';
import type { PulseSourceContext, PulseSourceOutcome } from './pulseOperationalSources';

export async function readPulseDeliveryEvidence(context: PulseSourceContext, signal?: AbortSignal): Promise<PulseSourceOutcome> {
  const { db, input, tenant, allowedModules } = context;
  if (!allowedModules.includes('documents')) return { kind: 'denied' };
  const scope = await readPulseScopedProject(context, {
    FR: 'Sélectionnez un seul projet pour vérifier la preuve GED de son livrable.',
    EN: 'Select one project to check a deliverable’s document evidence.',
  });
  if (scope.kind !== 'project') return scope;
  const { project } = scope;
  const access = await requireOrganizationAccess({
    orgId: tenant.id, ...PILOT_ROUTE_POLICIES.projectDetail, resource: { type: 'project', id: project.id },
  });
  if (access.organizationId !== tenant.id) return { kind: 'denied' };

  const reference = pulseDeliverableReference(input.question, pulseChatIsFollowUp(input.question) ? input.previousQuestion : undefined);
  const tenantSlug = tenant.slug ?? tenant.id;
  const selectDeliverable = (): PulseSourceOutcome => ({
    kind: 'reply',
    reply: {
      status: 'insufficient',
      answer: input.language === 'EN'
        ? 'Select one deliverable with its exact reference, for example DEL-2026-001.'
        : 'Indiquez un seul livrable par sa référence exacte, par exemple DEL-2026-001.',
      links: [{
        label: input.language === 'EN' ? 'Project deliverables' : 'Livrables du projet',
        href: '/' + encodeURIComponent(tenantSlug) + '/projects/' + encodeURIComponent(project.id) + '?view=quality',
      }],
    },
  });
  if (reference === false) return selectDeliverable();
  let query = db.from('project_deliverables')
    .select('id,code,organization_id,project_id,archived_at,evidence_url,acceptance_decision,acceptance_comment')
    .eq('organization_id', tenant.id).eq('project_id', project.id).is('archived_at', null);
  if (reference) query = query.eq('code', reference);
  query = query.order('id').limit(2);
  const result = await (signal ? query.abortSignal(signal) : query);
  if (result.error) return result.error.code === '42501' ? { kind: 'denied' } : { kind: 'unavailable' };
  if (!result.data?.length) return { kind: 'denied' };
  if (result.data.length !== 1) return selectDeliverable();
  const [delivery] = result.data;
  if (delivery.organization_id !== tenant.id || delivery.project_id !== project.id || delivery.archived_at !== null
    || reference && delivery.code !== reference) return { kind: 'denied' };

  const lookup = (code: string | null) => code
    ? readProjectCatalogueEvidence(db, tenant.id, code, signal).catch((error: unknown) => {
        const cause = error instanceof Error ? error.cause : null;
        return { state: cause && typeof cause === 'object' && 'code' in cause && cause.code === '42501'
          ? 'restricted' as const : 'unavailable' as const };
      })
    : { state: 'not-recorded' as const };
  const transmissionCode = deliverableEvidenceCode(delivery, 'recorded');
  const decisionCode = deliverableEvidenceCode(delivery, 'decision');
  const transmission = lookup(transmissionCode);
  const [deliveryProof, decisionProof] = await Promise.all([
    transmission, decisionCode === transmissionCode ? transmission : lookup(decisionCode),
  ]);
  return { kind: 'reply', reply: pulseDeliveryEvidenceReply({
    language: input.language, organization: tenant.name, tenantSlug, projectCode: project.code,
    delivery, evidence: { transmission: deliveryProof, decision: decisionProof },
  }) };
}
