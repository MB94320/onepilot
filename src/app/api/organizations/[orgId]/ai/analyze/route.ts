
import { NextResponse } from 'next/server';
import { ROLE_SIMULATION_COOKIE, OrganizationAuthorizationError, requireOrganizationAccess } from '@/lib/server/authorization/requireOrganizationAccess';
import { cookies } from 'next/headers';
import { getUiContext } from '@/lib/server/auth/uiContext';
import { isOvhDemo, isBoundDemoTenant } from '@/lib/server/auth/founderDemoReference';
import { createClient } from '@/lib/supabase/server';
import { pulseBoundedJson } from '@/lib/server/pulseProjectAnalysis';
import { sameOriginBusinessRequest } from '@/lib/business/requestSecurity';
import { financeAuthoritySubmodules } from '@/lib/finance/authorization';
import { pulseChatIsFollowUp } from '@/lib/business/pulseChatContext';
import { pulseOperationalTopic } from '@/lib/business/pulseOperationalTopic';
import { pulseBillingRegisterKinds, pulseExplicitBillingRegisterQuestion } from '@/lib/business/pulseBillingRegisterAnswer';
import { readPulseBillingRegister } from '@/lib/server/pulseBillingRegisterSource';
import { readPulseClosure } from '@/lib/server/pulseClosureSource';
import { readPulseDelayCost } from '@/lib/server/pulseDelayCostSource';
import { readPulseRiskCash } from '@/lib/server/pulseRiskCashSource';
import { readPulseSkillWorkload } from '@/lib/server/pulseSkillWorkloadSource';
import { readPulseAudit } from '@/lib/server/pulseAuditSource';
import { readPulseDeliveryEvidence } from '@/lib/server/pulseDeliveryEvidenceSource';
import { readPulseDeliveryBilling } from '@/lib/server/pulseDeliveryBillingSource';
import { readPulseProjectChain } from '@/lib/server/pulseProjectChainSource';
import { readPulseOperationalSource } from '@/lib/server/pulseOperationalSources';
import { resourcePagedCollection } from '@/lib/hr/resourcePagedCollection';
import { pulseBusinessInput, pulseFinanceReply, pulseFinanceScope, type PulseBusinessReply } from '@/lib/business/pulseFinanceAnswer';

const headers = { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' };
const reply = (body: PulseBusinessReply, status = 200) => NextResponse.json(body, { status, headers });
const formattedName = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export async function POST(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const englishFailure = (status: number, fr: string, en: string, language: 'FR' | 'EN' = 'FR') =>
    reply({ status: 'insufficient', answer: language === 'EN' ? en : fr, links: [] }, status);
  if (!sameOriginBusinessRequest(request)) return englishFailure(403, 'Origine de la demande refusée.', 'Request origin denied.');
  const input = await pulseBoundedJson(request.body, 8192).then(pulseBusinessInput, () => null);
  if (!input) return englishFailure(400, 'Choisissez une période ou des références valides.', 'Choose a valid period or reference.');
  const fail = (status: number, fr: string, en: string) => englishFailure(status, fr, en, input.language);
  const denied = () => fail(403, 'Ce périmètre n’est pas autorisé pour votre session.', 'This scope is not permitted for your session.');
  const unavailable = () => fail(503, 'La source métier est indisponible. Réduisez le périmètre ou réessayez.', 'The business source is unavailable. Narrow the scope or try again.');

  try {
    const { orgId } = await params;
    const context = await getUiContext(orgId);
    if (!context) return fail(401, 'Reconnectez-vous pour consulter les données métier.', 'Sign in again to access business data.');
    const tenant = context.tenants.find(row => row.id === orgId || row.slug === orgId);
    if (!tenant || !context.allowedModules.includes('ai')) return denied();
    // The Pulse computation operates on an authenticated real session, not a role-simulation presentation.
    if ((await cookies()).has(ROLE_SIMULATION_COOKIE)) return fail(403,
      'Revenez à votre session réelle pour interroger les sources.', 'Return to your actual session to query business sources.');
    const db = await createClient();
    const assurance = await db.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance.error) return unavailable();
    if (assurance.data.currentLevel !== 'aal2') return fail(403,
      'Vérifiez votre session MFA pour consulter les données métier.', 'Verify your MFA session to access business data.');

    const follows = pulseChatIsFollowUp(input.question);
    const requestedOrg = formattedName(input.question);
    const activeWords = new Set(formattedName(tenant.name).split(/[^a-z0-9]+/));
    const questionWords = new Set(requestedOrg.split(/[^a-z0-9]+/));
    const otherTenant = context.tenants.some(row => row.id !== tenant.id && (
      requestedOrg.includes(formattedName(row.name)) ||
      formattedName(row.name).split(/[^a-z0-9]+/).some((word, index) =>
        index === 0 && word.length >= 4 && !activeWords.has(word) && questionWords.has(word))
    ));
    if (otherTenant) return fail(403, 'Sélectionnez d’abord l’organisation à interroger.', 'Select the organisation you want to query first.');

    const scope = pulseFinanceScope(input);
    const allowDemoExternalFounderFinanceRead = context.isFounder && Boolean(tenant.slug)
      && isOvhDemo(process.env, request.headers.get('host') ?? new URL(request.url).host)
      && isBoundDemoTenant({ id: tenant.id, slug: tenant.slug ?? '' });
    const explicitFinance = follows && pulseFinanceScope({ ...input, previousQuestion: undefined });
    const inheritedQuestion = !explicitFinance && follows ? input.previousQuestion : undefined;
    const directRegisterKinds = pulseBillingRegisterKinds(input.question);
    const classifyOperational = (question:string) => {
      const topic = pulseOperationalTopic(question);
      return topic === 'delivery-billing' && pulseExplicitBillingRegisterQuestion(question) ? null : topic;
    };
    const operational = classifyOperational(input.question)
      ?? (inheritedQuestion && !directRegisterKinds.length ? classifyOperational(inheritedQuestion) : null);
    const registerKinds = directRegisterKinds.length || !inheritedQuestion
      ? directRegisterKinds : pulseBillingRegisterKinds(inheritedQuestion);
    if (operational || registerKinds.length) {
      const nexaDemo = tenant.slug === 'nexa-conseil'
        && isBoundDemoTenant({ id: tenant.id, slug: tenant.slug })
        && isOvhDemo(process.env, request.headers.get('host') ?? new URL(request.url).host);
      const source = { db, input, tenant, allowedModules: context.allowedModules, nexaDemo };
      const result = !operational
        ? await readPulseBillingRegister(source, registerKinds, request.signal)
        : operational === 'project-chain'
        ? await readPulseProjectChain(source)
        : operational === 'delivery-billing'
          ? await readPulseDeliveryBilling(source, allowDemoExternalFounderFinanceRead)
          : operational === 'delivery-evidence'
            ? await readPulseDeliveryEvidence(source, request.signal)
            : operational === 'closure-review'
              ? await readPulseClosure(source, allowDemoExternalFounderFinanceRead, request.signal)
              : operational === 'delay-cost'
                ? await readPulseDelayCost(source, request.signal)
                : operational === 'risk-cash'
                  ? await readPulseRiskCash(source, allowDemoExternalFounderFinanceRead, request.signal)
                  : operational === 'skill-workload'
                    ? await readPulseSkillWorkload(source, request.signal)
                    : operational === 'quality-audit'
                      ? await readPulseAudit(source, request.signal)
                      : await readPulseOperationalSource(source, operational);
      if (result.kind === 'reply') return reply(result.reply);
      if (result.kind === 'denied') return denied();
      if (result.kind === 'invalid') return fail(400, 'Vérifiez les références et la période demandée.', 'Check the requested references and dates.');
      return unavailable();
    }
    if (!scope) return reply({ status: 'unsupported', answer: input.language === 'EN'
      ? 'This question does not match an available calculation. I can check recorded financial periods, evaluated risks, project staffing capacity, the link between a project, its order and its risks, and project delivery and billing.'
      : 'Cette question ne correspond pas à un calcul disponible. Je peux vérifier les périodes financières, les risques évalués, la capacité de staffing, le lien entre un projet, sa commande et ses risques, ainsi que ses livraisons et sa facturation.', links: [] });
    if (!context.allowedModules.includes('finance')) return denied();
    if (scope.refs === null) return fail(400, 'Sélectionnez au maximum six projets distincts.', 'Select up to six distinct projects.');
    const submodule = scope.intent === 'cash' ? financeAuthoritySubmodules.cash : scope.intent === 'billing'
      ? financeAuthoritySubmodules.billing : financeAuthoritySubmodules.overview;

    await requireOrganizationAccess({ orgId: tenant.id, module: 'finance', submodule, action: 'view',
      authorizeMembershipRoles: false, allowDemoExternalFounderFinanceRead });

    let projectsQuery = db.from('project_projects').select('id,code,currency', { count: 'exact' })
      .eq('organization_id', tenant.id).is('archived_at', null);
    if (scope.client) projectsQuery = projectsQuery.eq('client_id', scope.client);
    const projects = await projectsQuery.order('id').limit(128);
    if (projects.error || projects.count === null || !projects.data || projects.count > projects.data.length) return unavailable();
    const matching = scope.refs.length ? projects.data.filter(row => scope.refs!.some(ref =>
      ref === row.code.toUpperCase() || ref === row.id.toUpperCase())) : projects.data;
    if (scope.refs.length && matching.length !== scope.refs.length) return denied();

    const readable: typeof matching = [];
    for (let offset = 0; offset < matching.length; offset += 8) {
      const restricted = await Promise.all(matching.slice(offset, offset + 8).map(async project => {
        const decision = await db.rpc('p6one_authorize' as never, {
          p_organization_id: tenant.id, p_module_key: 'finance', p_permission_key: 'READ',
          p_scope_key: 'project', p_scope_id: project.id,
        } as never);
        if (decision.error || typeof decision.data !== 'boolean') throw Error('FINANCE_PROJECT_AUTHORITY_UNAVAILABLE');
        return decision.data === true ? project : null;
      }));
      for (const project of restricted) if (project) readable.push(project);
    }
    if (scope.refs.length && readable.length !== matching.length) return denied();
    const ids = readable.map(row => row.id);
    const periods = ids.length ? await resourcePagedCollection(async (from, to) => {
      let query = db.from('project_financial_periods').select('id,project_id,period_start,production_amount,actual_cost,invoiced_amount,collected_amount,outstanding_amount,invoice_date,invoice_reference,collection_status,cash_outflow_amount,unbilled_revenue_amount,pca_amount', { count: 'exact' })
        .eq('organization_id', tenant.id).is('archived_at', null).in('project_id', ids);
      if (scope.period) {
        const firstDate = new Date(scope.period + '-01T00:00:00.000Z');
        firstDate.setUTCMonth(firstDate.getUTCMonth() + 1);
        query = query.gte('period_start', scope.period + '-01').lt('period_start', firstDate.toISOString().slice(0,10));
      }
      const result = await query.order('period_start').order('id').range(from, to);
      return { ...result, data: result.data as unknown as import('@/lib/business/pulseFinanceAnswer').PulseFinanceRow[] | null };
    }, row => row.id, 300, 3000) : [];
    return reply(pulseFinanceReply({
      language: input.language, organization: tenant.name, tenantPath: '/' + encodeURIComponent(tenant.slug ?? tenant.id),
      rows: periods, projectCurrencies: new Map(readable.map(row => [row.id, row.currency])), intent: scope.intent,
      selectedMonth: scope.period, client: scope.client, projectIds: scope.refs.length ? ids : [], visibleProjectCount: ids.length,
    }));
  } catch (error) {
    if (error instanceof OrganizationAuthorizationError && [401,403,404].includes(error.status)
      || error instanceof Error && error.message === 'TENANT_DENIED') return denied();
    return unavailable();
  }
}
