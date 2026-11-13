import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {avvProjectHref,commerceAvvHref} from '../../src/lib/business/commerceContinuity.ts';

const opportunity='7464f718-ace7-4090-93f0-8a5abd97699f';
const project='7414c12d-a00e-4450-821f-7f09455b868e';
const read=(path:string)=>readFileSync(new URL(`../../${path}`,import.meta.url),'utf8');

test('active Commerce deep-links only an exact canonical opportunity into the AVV workspace',()=>{
 assert.equal(commerceAvvHref('asteria industries',opportunity),`/asteria%20industries/commerce/workflow?avvOpportunityId=${opportunity}`);
 assert.equal(commerceAvvHref('asteria-industries','OPP-2026-001'),null);
 assert.equal(commerceAvvHref('',opportunity),null);
 const route=read('src/app/[orgId]/(protected)/commerce/workflow/page.tsx');
 const workspace=read('src/components/p6/P6BusinessWorkspace.tsx');
 assert.match(route,/P6BusinessWorkspace[^>]+orgId=\{orgId\} module="commerce"/);
 assert.match(workspace,/onSelect:\(\)=>updateWorkspace\(\{avvOpportunityId:r\.id\}\)/);
 assert.match(workspace,/activeAvvOpportunityId=m\?\.avvV1\?requestedAvvOpportunityId:null/);
 assert.doesNotMatch(workspace,/setAvvOpportunity/);
});

test('commercial documents reuse the canonical projected opportunity without another data read',()=>{
 const documents=read('src/components/p6/P6CommercialDocuments.tsx');
 assert.match(documents,/detailAvvHref=detail\?commerceAvvHref\(orgId,detail\.opportunity_id\):null/);
 assert.match(documents,/href=\{detailAvvHref\}[^>]*>Ouvrir le dossier AVV lié/);
 assert.doesNotMatch(documents,/from\(['"](?:commercial_opportunities|project_projects)['"]\)/);
});

test('AVV opens only the project authorized by the server in the active tenant',()=>{
 const active={id:'tenant-a',slug:'asteria-industries'};
 assert.equal(avvProjectHref('asteria-industries',project,active,['commerce','projects']),`/asteria-industries/projects/${project}`);
 assert.equal(avvProjectHref('orion',project,active,['commerce','projects']),null);
 assert.equal(avvProjectHref('asteria-industries',project,active,['commerce']),null);
 assert.equal(avvProjectHref('asteria-industries','PRJ-2026-001',active,['projects']),null);
 const dossier=read('src/components/p6/P6AvvDossier.tsx');
 assert.match(dossier,/linkedProjectHref=avvProjectHref\(orgId,data\?\.linkedProjectId,active,allowedModules\)/);
 assert.match(dossier,/linkedProjectHref&&<Link[^>]+href=\{linkedProjectHref\}/);
});
