import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=(file:string)=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
test('newest started review is the sole effective approval for quotation, conversion, launch and delivery',()=>{
 const sql=read('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql');assert.match(sql,/revision bigint GENERATED ALWAYS AS IDENTITY/);assert.match(sql,/ORDER BY r.revision DESC LIMIT 1/);assert.match(sql,/gate_approved\(p_tenant,'quote',doc.id,'QUOTE'\)/);assert.match(sql,/gate_approved\(p_tenant,'opportunity',o.id,'AVV'\)/);assert.match(sql,/gate_approved\(NEW.organization_id,'project',NEW.id,'LAUNCH'\)/);assert.match(sql,/gate_approved\(NEW.organization_id,'deliverable',NEW.id,level,p.producer_id,p.segregated\)/);
});
test('accepted/reviewed documents cannot be physically deleted and direct acceptance requires evidence',()=>{
 const sql=read('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql');assert.match(sql,/IF TG_OP='DELETE' THEN/);assert.match(sql,/BEFORE INSERT OR UPDATE OR DELETE ON public.commercial_documents/);assert.match(sql,/btrim\(coalesce\(NEW.client_acceptance_reference,''\)\)=''/);assert.match(sql,/'client_evidence_reference',NEW.client_acceptance_reference/);
});
test('decision UI only exposes waiver when the saved template allows it, and passes reason/override to the actual command',()=>{
 const ui=read('src/components/p6/P6GateDecision.tsx');assert.match(ui,/policy.allowWaiver&&/);assert.match(ui,/authorizeGateDecision\(evaluation,decision,reason,true,override\)/);assert.match(ui,/evaluation.missing.length/);assert.match(ui,/Motif décision/);assert.match(read('src/components/p6/P6BusinessWorkspace.tsx'),/command\('DECIDE_GATE',selected.id,\{decision,override\},why\)/);
});
test('review mutations lock the business object before the review and approval observes post-wait state',()=>{
 const sql=read('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql');assert.match(sql,/RETURNS boolean LANGUAGE sql VOLATILE/);assert.match(sql,/lock_target\(p_tenant,g.target_type,g.target_id\)/);assert.match(sql,/lock_target\(p_tenant,p_payload->>'targetType',p_target\)/);assert.match(sql,/Recheck after acquiring the quote lock/);
});
test('conversion visibility uses the accepted current quote review, and does not depend on editing a frozen opportunity',()=>{
 const sql=read('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql');assert.match(sql,/c.client_accepted_at IS NOT NULL AND c.status='ACTIVE' AND \(c.valid_until IS NULL OR c.valid_until>=current_date\) AND p6one_delivery.gate_approved\(p_tenant,'quote',c.id,'QUOTE'\)/);const ui=read('src/components/p6/P6BusinessWorkspace.tsx');assert.match(ui,/r\.canConvert\?\[\{label:text\('Créer le projet issu de l’AVV','Create the project from presales'\)[\s\S]*?onSelect:\(\)=>\{setConversion\(r\)/);assert.doesNotMatch(ui,/(?:r\.canWrite\s*&&\s*r\.canConvert|r\.canConvert\s*&&\s*r\.canWrite)/);
});
