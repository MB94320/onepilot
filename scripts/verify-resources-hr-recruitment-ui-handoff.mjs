import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {target,project,sql} from './resources-hr-runtime.mjs';
import {fixtures} from './resources-hr-fixtures.mjs';

// Read-only corroboration of the new browser handoff. This is not a substitute
// for UI evidence and never creates/replays a candidate, resource or contract.
const [application,employee,contract,onboarding]=process.argv.slice(2);
for(const id of [application,employee,contract,onboarding])assert.match(id??'',/^[a-f0-9-]{36}$/i);
assert.equal(sql('SELECT current_database()'),target);
const fixture=fixtures(),checks=[];
const read=query=>JSON.parse(sql(query));
const app=read(`SELECT row_to_json(t) FROM (SELECT organization_id,employee_id,contract_id,onboarding_plan_id,stage,evaluations FROM public.hr_recruitment_applications WHERE id='${application}') t`);
assert.equal(app.organization_id,fixture.tenantA);assert.equal(app.employee_id,employee);assert.equal(app.contract_id,contract);checks.push('UI_RETURNED_RESOURCE_CONTRACT_IDS_EXACT');
const person=read(`SELECT row_to_json(t) FROM (SELECT organization_id,user_id FROM public.hr_employees WHERE id='${employee}') t`);
assert.equal(person.organization_id,fixture.tenantA);assert.equal(person.user_id,null);checks.push('NO_ACCOUNT_CREATED_OR_LINKED');
assert.equal(sql(`SELECT count(*) FROM public.hr_employee_contracts WHERE id='${contract}' AND employee_id='${employee}' AND organization_id='${fixture.tenantA}'`),'1');checks.push('CANONICAL_CONTRACT_SAME_RESOURCE_TENANT');
assert.equal(sql(`SELECT count(*) FROM public.hr_resource_commands WHERE employee_id='${employee}' AND contract_id='${contract}'`),'1');checks.push('ONE_RESOURCE_CREATE_COMMAND_AFTER_F5');
assert.equal(app.onboarding_plan_id,onboarding);
const plan=read(`SELECT row_to_json(t) FROM (SELECT employee_id,organization_id,jsonb_array_length(checklist_items) AS steps FROM public.hr_onboarding_plans WHERE id='${onboarding}') t`);
assert.equal(plan.employee_id,employee);assert.equal(plan.organization_id,fixture.tenantA);assert.equal(plan.steps,28);checks.push('EXACT_CANONICAL_ONBOARDING_28_STEPS');
const evaluations=app.evaluations.filter(item=>['technical_1','technical_2','hr_interview'].includes(item.gate));
assert.equal(evaluations.length,3);
const technical=evaluations.filter(item=>item.gate.startsWith('technical_')),hr=evaluations.find(item=>item.gate==='hr_interview');
assert.ok(technical.every(item=>item.actor===fixture.accounts.writer.id));assert.equal(hr.actor,fixture.accounts.platform.id);checks.push('BROWSER_TECHNICAL_HR_ACTORS_INDEPENDENT');
const audit=Number(sql(`SELECT count(*) FROM public.hr_audit_logs WHERE entity_type='recruitment' AND entity_id='${application}' AND performed_by IN ('${fixture.accounts.writer.id}','${fixture.accounts.platform.id}')`));
assert.ok(audit>=12);checks.push('SERVER_AUDIT_LINKS_AND_ACTORS_PRESENT');
writeFileSync(join(project,'recruitment-ui-handoff-proof.json'),JSON.stringify({target,status:'PASS',readOnly:true,checks,ids:{application,employee,contract,onboarding},stage:app.stage,qualification:'Corroborates the separately observed browser flow and F5. Not a global recruitment or RH verdict.'},null,2),{mode:0o600});
console.log(JSON.stringify({status:'PASS',checks:checks.length,readOnly:true}));
