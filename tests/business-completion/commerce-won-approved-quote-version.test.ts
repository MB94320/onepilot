import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {businessErrors} from '../../src/lib/business/command.ts';

const migration=readFileSync('supabase/migrations/20261115143000_commerce_won_current_quote_review.sql','utf8');
const governedOutcome=readFileSync('supabase/migrations/20261013040020_p6one_opportunity_governed_outcomes.sql','utf8');
const gateDecisions=readFileSync('supabase/migrations/20261013062046_p6one_conservative_gate_decisions.sql','utf8');
const compact=(value:string)=>value.replace(/\s+/g,' ');
const active=compact(migration.slice(0,migration.indexOf('COMMIT;')));
const rollback=compact(migration.slice(migration.indexOf('LOCAL ROLLBACK')));

test('both governed won transitions recheck the exact latest accepted quote against its effective review',()=>{
 assert.match(active,/CREATE OR REPLACE FUNCTION p6one_delivery\.opportunity_outcome_guard\(\)/);
 assert.match(active,/outcome_changed:=\(NEW\.commercial_outcome,NEW\.outcome_recorded_at,NEW\.outcome_details\) IS DISTINCT FROM \(OLD\.commercial_outcome,OLD\.outcome_recorded_at,OLD\.outcome_details\)/);
 assert.match(active,/IF TG_OP='UPDATE' THEN stage_became_won:=NEW\.stage='won' AND NEW\.stage IS DISTINCT FROM OLD\.stage; END IF/);
 assert.match(active,/IF TG_OP='UPDATE' AND \(\(outcome_changed AND NEW\.commercial_outcome='won'\) OR stage_became_won\) THEN/);
 assert.match(active,/SELECT q\.id INTO approved_quote FROM public\.commercial_documents q WHERE q\.organization_id=NEW\.organization_id AND q\.opportunity_id=NEW\.id AND q\.document_type='quote' AND q\.client_accepted_at IS NOT NULL AND q\.status NOT IN \('ARCHIVED','REVOKED','SUSPENDED'\) ORDER BY q\.client_accepted_at DESC,q\.id LIMIT 1;/);
 assert.match(active,/PERFORM p6one_delivery\.lock_target\(NEW\.organization_id,'quote',approved_quote\); IF NOT p6one_delivery\.gate_approved/);
 assert.match(active,/IF NOT p6one_delivery\.gate_approved\(NEW\.organization_id,'quote',approved_quote,'QUOTE'\) THEN RAISE EXCEPTION 'QUOTE_REVIEW_REQUIRED';/);
 const selection=active.indexOf("ORDER BY q.client_accepted_at DESC,q.id LIMIT 1");
 const quoteLock=active.indexOf("lock_target(NEW.organization_id,'quote',approved_quote)");
 const proof=active.indexOf("gate_approved(NEW.organization_id,'quote',approved_quote,'QUOTE')");
 assert.ok(selection<quoteLock&&quoteLock<proof);
 assert.doesNotMatch(active,/EXISTS\s*\([^)]*gate_approved/);
});

test('the historical stage path keeps WRITE while outcome and post-mortem retain APPROVE',()=>{
 const boundary=active.indexOf("has_table_privilege(current_user,'p6one_delivery.ptf_client_events','SELECT')");
 const authority=active.indexOf("target_guard(NEW.organization_id,'opportunity',NEW.id,'APPROVE')");
 const stage=active.indexOf('IF stage_became_won THEN');
 const quote=active.indexOf('SELECT q.id INTO approved_quote');
 assert.ok(boundary>=0&&boundary<authority&&authority<quote);
 const stageGuard=active.slice(stage,active.indexOf("IF TG_OP='UPDATE' AND",stage));
 assert.match(stageGuard,/USE_GOVERNED_OPPORTUNITY_OUTCOME/);
 assert.doesNotMatch(stageGuard,/target_guard|APPROVE/);
 assert.match(active,/IF NEW\.business_postmortem IS DISTINCT FROM OLD\.business_postmortem THEN.*target_guard\(NEW\.organization_id,'opportunity',NEW\.id,'APPROVE'\)/);
 assert.match(active,/REVOKE ALL ON FUNCTION p6one_delivery\.opportunity_outcome_guard\(\) FROM PUBLIC,anon,authenticated/);
 assert.doesNotMatch(active,/\bGRANT\b|ALTER TABLE|service_role/i);
 const original=compact(governedOutcome);
 assert.match(original,/ORDER BY client_accepted_at DESC,id LIMIT 1/);
 assert.match(original,/ptf\.status<>'APPROVED'.*client_event\.event_type<>'ACCEPTED'.*client_event\.client_id IS DISTINCT FROM before_row\.third_party_id/);
});

test('the quote lock extends the existing opportunity to quote order without a reverse edge',()=>{
 const outcome=compact(governedOutcome),gates=compact(gateDecisions);
 assert.ok(outcome.indexOf("lock_target(p_tenant,'opportunity',p_target)")<outcome.indexOf('UPDATE public.commercial_opportunities SET commercial_outcome='));
 assert.match(gates,/ELSIF p_operation='START_GATE' THEN PERFORM p6one_delivery\.target_guard\(p_tenant,p_payload->>'targetType',p_target,'WRITE'\);PERFORM p6one_delivery\.lock_target\(p_tenant,p_payload->>'targetType',p_target\)/);
 assert.match(gates,/IF t\.kind IN \('AVV','QUOTE','HANDOVER'\) THEN snapshot:=p6one_delivery\.economic_snapshot/);
 assert.match(gates,/IF p_operation IN \('SAVE_GATE','DECIDE_GATE'\) THEN.*PERFORM p6one_delivery\.lock_target\(p_tenant,g\.target_type,g\.target_id\).*IF t\.kind IN \('AVV','QUOTE','ORDER','HANDOVER'\) THEN PERFORM p6one_delivery\.lock_target\(p_tenant,'quote',\(g\.economic_snapshot->>'quote_id'\)::uuid\)/);
});

test('legacy inserts and repeated won rows are not replayed, and rollback restores the enriched historical guard',()=>{
 assert.match(active,/IF TG_OP='UPDATE' THEN stage_became_won:=NEW\.stage='won' AND NEW\.stage IS DISTINCT FROM OLD\.stage/);
 assert.doesNotMatch(active,/TG_OP='INSERT'.*stage_became_won/);
 assert.match(rollback,/CREATE OR REPLACE FUNCTION p6one_delivery\.opportunity_outcome_guard\(\)/);
 assert.match(rollback,/NEW\.business_postmortem IS DISTINCT FROM OLD\.business_postmortem/);
 assert.doesNotMatch(rollback,/approved_quote|stage_became_won|gate_approved/);
});

test('the refusal explains that the approved current quote version is required for both acceptance and sale',()=>{
 assert.match(businessErrors.QUOTE_REVIEW_REQUIRED,/version courante/);
 assert.match(businessErrors.QUOTE_REVIEW_REQUIRED,/vente gagnée/);
});
