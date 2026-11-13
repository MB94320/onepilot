import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {auditMetadataStatusAllowed,auditMetadataStatusOptions,auditMetadataOptionalPatch} from '../../src/lib/projects/auditMetadataPolicy.ts';

test('ordinary metadata can change administrative status but cannot manufacture completion',()=>{
 for(const next of auditMetadataStatusOptions)assert.equal(auditMetadataStatusAllowed(next.value,'planned'),true);
 for(const next of ['completed','validated','closed','arbitrary',null])assert.equal(auditMetadataStatusAllowed(next,'planned'),false);
});

test('legacy completion stays exactly completed during metadata edits, not silently downgraded',()=>{
 assert.equal(auditMetadataStatusAllowed('completed','completed'),true);
 for(const next of auditMetadataStatusOptions)assert.equal(auditMetadataStatusAllowed(next.value,'completed'),false);
});

test('create displays its actual planned server status and metadata route uses the shared predicate',()=>{
 const ui=readFileSync('src/components/quality/AuditMetadataForm.tsx','utf8');
 const route=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/audits/route.ts','utf8');
 assert.match(ui,/disabled=\{!editing\|\|initial.status==='completed'\}/);
 assert.match(ui,/Créé au statut Planifié/);
 assert.match(route,/auditMetadataStatusAllowed\(input.status,audit.status\)/);
});

test('editing a note preserves null legacy metadata and explicit edits remain writable',()=>{
 const previous={audit_title:null,audit_scope:null,external_auditees:null,auditee_employee_ids:[]};
 const values={audit_title:'',audit_scope:'',external_auditees:'',auditee_employee_ids:[]};
 assert.deepEqual(auditMetadataOptionalPatch(values,previous),{});
 assert.deepEqual(auditMetadataOptionalPatch({...values,audit_scope:'Périmètre explicite'},previous),{auditScope:'Périmètre explicite'});
 assert.deepEqual(auditMetadataOptionalPatch(values,{...previous,audit_scope:'Ancien périmètre'}),{auditScope:''});
});

test('historical results never offer a retroactive template or an editable response',()=>{
 const ui=readFileSync('src/components/quality/QualityTargetAuditPanel.tsx','utf8');
 const migration=readFileSync('supabase/migrations/20261016150000_p6one_audit_legacy_metadata_preservation.sql','utf8');
 assert.match(ui,/const locked=!snapshot\|\|current.status==='completed'/);
 assert.match(ui,/Résultat historique conservé/);
 assert.match(ui,/busy\|\|model.historicalResultUnavailable/);
 assert.match(migration,/a.status=''completed'' OR a.workflow_stage/);
 assert.doesNotMatch(migration,/\b(?:GRANT|REVOKE|CREATE POLICY|ALTER POLICY|ALTER ROLE)\s/im);
});
