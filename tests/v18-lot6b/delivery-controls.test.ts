import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=(file:string)=>readFileSync(new URL('../../'+file,import.meta.url),'utf8');
test('delivery read-model is project-authorized and current approvals govern transmission',()=>{
 const sql=read('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql');assert.match(sql,/d.organization_id=p_tenant AND public.p6one_authorize\(p_tenant,'projects','READ','project',d.project_id\)/);assert.match(sql,/public.p6one_authorize\(p_tenant,'projects','SHARE','project',d.project_id\)/);assert.match(sql,/NOT EXISTS\(SELECT 1 FROM unnest\(p.required_levels\) level WHERE NOT p6one_delivery.gate_approved/);assert.match(sql,/CLIENT_TRANSMISSION_EVIDENCE_REQUIRED/);
});
test('delivery UI uses actual guarded commands and never simulates email delivery',()=>{
 const ui=read('src/components/p6/P6DeliveryControls.tsx');const workflow=read('src/lib/business/deliveryWorkflow.ts');assert.match(workflow,/row.canConfigure===true/);assert.match(workflow,/row.canSend===true/);assert.match(workflow,/configure:'DELIVERY_POLICY',send:'SEND_DELIVERABLE'/);assert.match(ui,/requiredLevels:\['SELF_CHECK','CROSS_CHECK'/);assert.match(ui,/submit\('send',send,\{evidenceReference:evidence.trim\(\)\}/);assert.match(ui,/Aucun envoi électronique n’est réalisé/);assert.match(ui,/reason.trim\(\)&&evidence.trim\(\)/);assert.match(ui,/P6BusinessForm/);assert.match(ui,/P6DataTable/);
});
