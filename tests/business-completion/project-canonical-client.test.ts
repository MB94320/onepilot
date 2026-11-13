import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {projectClientResolver,projectClientFilterKey,projectClientFilterOptions} from '../../src/lib/projects/projectClientReference.ts';
import {portfolioEditPatch,convertedProjectLockedFields} from '../../src/lib/projects/portfolioEditPatch.ts';
import {sanitizeProjectMutationPatch} from '../../src/lib/projects/projectMutationContract.ts';

test('explicit Commerce client wins, matching historical names do not infer an ID',()=>{
 const label=projectClientResolver([{id:'commerce',legal_name:'Client courant'}],[{id:'old',name:'Client historique'}]);
 assert.equal(label({client_organization_id:'commerce',client_id:'old',client_name:'Snapshot ancien'}),'Client courant');
 assert.equal(label({client_organization_id:'unreadable',client_id:'old',client_name:'Snapshot ancien'}),'Client Commerce non accessible');
 assert.equal(label({client_id:'old'}),'Client historique');
 assert.equal(label({client_name:'Client courant'}),'Client courant');
 assert.equal(projectClientFilterKey({client_name:'Client courant'}),'');
 assert.equal(label({}),'Interne / autonome');
});

test('filter namespaces preserve different identities even if both catalogue UUIDs match',()=>{
 const options=projectClientFilterOptions([{id:'same',legal_name:'Tiers'}],[{id:'same',name:'Ancien tiers'}]);
 assert.deepEqual(options.map(option=>option.id),['commerce:same','historique:same']);
 assert.equal(projectClientFilterKey({client_organization_id:'same',client_id:'same'}),'commerce:same');
 assert.equal(projectClientFilterKey({client_id:'same'}),'historique:same');
});

test('unrelated edits do not reset the canonical client and approved source identity stays locked',()=>{
 const initial={name:'Projet',client_organization_id:'ref'},current={...initial,name:'Projet corrigé'};
 assert.deepEqual(portfolioEditPatch({name:'Projet corrigé',client_organization_id:'ref'},initial,current),{name:'Projet corrigé'});
 assert.ok(convertedProjectLockedFields.includes('client_organization_id'));
 assert.equal(sanitizeProjectMutationPatch('project_projects',{client_organization_id:'libellé libre'}).ok,false);
 assert.equal(sanitizeProjectMutationPatch('project_projects',{client_organization_id:null}).ok,true);
});

test('the server validates the canonical client against the authorized tenant and active catalogue',()=>{
 const source=readFileSync('src/app/api/organizations/[orgId]/projects/[id]/mutations/route.ts','utf8');
 assert.match(source,/from\('external_organizations'\)[^\n]*eq\('organization_id',access.organizationId\)[^\n]*eq\('status','ACTIVE'\)/);
 assert.match(source,/CLIENT_REFERENCE_SCOPE_MISMATCH/);
 const migration=readFileSync('supabase/migrations/20261016120000_p6one_project_canonical_client_reference.sql','utf8');
 assert.match(migration,/FOREIGN KEY \(organization_id, client_organization_id\)/);
 assert.doesNotMatch(migration,/\b(?:GRANT|REVOKE|UPDATE|INSERT|DELETE FROM|CREATE POLICY|ALTER POLICY)\s/im);
});
