import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {avvProjectHref,commerceAvvHref,commerceOpportunityAvvHref,commerceOpportunityHref,commercePartyHref} from '../../src/lib/business/commerceContinuity.ts';
import {avvDossierCopy,avvDossierSaveMessage} from '../../src/lib/business/avvDossierCopy.ts';
import {avvErrors} from '../../src/lib/business/avv.ts';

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

test('returning from presales restores the same opportunity and only recognized source filters',()=>{
 const forecast=new URLSearchParams({forecastOrigin:'1',forecastSearch:'Atlas & Co',forecastIssue:'missingDate',opportunityId:project,returnTo:'https://untrusted.example/'});
 assert.equal(commerceOpportunityAvvHref('nexa',opportunity,forecast),'/nexa/commerce/workflow?avvOpportunityId='+opportunity+'&opportunityId='+opportunity+'&forecastOrigin=1&forecastSearch=Atlas+%26+Co&forecastIssue=missingDate');
 const cockpit=new URLSearchParams({cockpitView:'alerts',cockpitSearch:'Atlas',cockpitIssue:'unexpected',section:'reviews'});
 assert.equal(commerceOpportunityAvvHref('nexa',opportunity,cockpit),'/nexa/commerce/workflow?avvOpportunityId='+opportunity+'&opportunityId='+opportunity+'&cockpitView=alerts&cockpitSearch=Atlas');
 assert.equal(commerceOpportunityAvvHref('nexa','OPP-1',forecast),null);
 const workspace=read('src/components/p6/P6BusinessWorkspace.tsx');
 assert.match(workspace,/requestedAvvOpportunityId===workspaceOpportunityId/);
 assert.match(workspace,/returnsToOpportunity\?\{avvOpportunityId:''\}:\{avvOpportunityId:'',opportunityId:''\}/);
 const dossier=read('src/components/p6/P6AvvDossier.tsx');
 assert.match(dossier,/returnsToOpportunity&&!editor\?<P6Button onClick=\{onClose\}>\{copy.backToOpportunity\}/);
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

test('client directory and AVV keep exact organization identity across navigation and refresh',()=>{
 assert.equal(commercePartyHref('nexa',project.toUpperCase()),`/nexa/commerce/tiers?entityView=organizations&partyId=${project}`);
 assert.equal(commercePartyHref('nexa','third-party:legacy'),null);
 const tiers=read('src/components/commerce/ThirdPartiesWorkspace.tsx');
 assert.match(tiers,/requestedParty=workspaceSearch.get\('partyId'\)/);
 assert.match(tiers,/parties.find\(party=>party.id===requestedPartyId\)/);
 assert.match(tiers,/actions=\{row=>\{const href=commerceOpportunityHref\(orgId,row.id\)/);
 const dossier=read('src/components/p6/P6AvvDossier.tsx');
 assert.match(dossier,/allowedModules.includes\('commerce'\)/);
 assert.match(dossier,/linkedPartyHref=tenantActive\?commercePartyHref\(orgId,data\?\.linkedPartyId\)/);
 assert.match(dossier,/linkedPartyHref&&<Link[^>]+href=\{linkedPartyHref\}/);
});

test('the exact opportunity drawer can open independently of the AVV capability and register pagination',()=>{
 assert.equal(commerceOpportunityHref('nexa',opportunity),`/nexa/commerce/workflow?opportunityId=${opportunity}`);
 assert.equal(commerceOpportunityHref('nexa','OPP-1'),null);
 const workflow=read('src/components/p6/P6BusinessWorkspace.tsx');
 const detail=read('src/components/commerce/CommerceOpportunityDrawer.tsx');
 assert.match(workflow,/requestedOpportunityId&&<CommerceOpportunityDrawer[^>]+canOpenAvv=\{m\?\.avvV1===true&&!query.error\}/);
 assert.match(detail,/opportunityDetail=\$\{encodeURIComponent\(opportunityId\)\}/);
 assert.match(detail,/canOpenAvv\?commerceOpportunityAvvHref\(orgId,data\?\.id,searchParams\):null/);
 assert.match(detail,/commercePartyHref\(orgId,data\?\.linkedPartyId\)/);
 assert.match(detail,/avvProjectHref\(orgId,data\?\.linkedProjectId,active,allowedModules\)/);
 assert.match(detail,/projectHref&&<Link href=\{projectHref\}/);
 const projectDetail=read('src/components/projects/ProjectDetailPage.tsx');
 assert.match(projectDetail,/commerceOpportunityHref\(orgId,sourceOpportunityId\)/);
 assert.match(projectDetail,/sourceOpportunityHref&&<Link[^>]+href=\{sourceOpportunityHref\}/);
});

test('AVV drawer localizes operation types, save refusals, tables and number/date presentation',()=>{
 const fr=avvDossierCopy('FR'),en=avvDossierCopy('EN');
 assert.deepEqual(Object.keys(fr.operation),Object.keys(en.operation));
 assert.equal(en.operation.SAVE_AVV_RISK,'Risk');
 assert.equal(avvDossierSaveMessage(en,Error(avvErrors.AVV_STALE_REVISION)),en.errors.AVV_STALE_REVISION);
 assert.equal(avvDossierSaveMessage(fr,Error('IMMUTABLE_AVV_ORIGIN')),fr.errors.IMMUTABLE_AVV_ORIGIN);
 assert.equal(avvDossierSaveMessage(en,Error('unexpected response')),en.saveError);
 const dossier=read('src/components/p6/P6AvvDossier.tsx');
 assert.match(dossier,/submitLabel=\{copy.save\}/);
 assert.match(dossier,/formatP6Date\(row.review_date,\{locale\}\)/);
 assert.match(dossier,/formatP6Number\(row.planned_hours,\{locale,precision:2\}\)/);
});

test('the three AVV tables require a Commerce EXPORT decision independently of dossier write permission',()=>{
 const dossier=read('src/components/p6/P6AvvDossier.tsx');
 assert.match(dossier,/await requestCommerceExportAuthority\(orgId\)/);
 assert.match(dossier,/CommerceExportPolicy orgId=\{orgId\} allowed=\{canExport\}/);
 assert.equal([...dossier.matchAll(/canCopy=\{canExport\} canExport=\{canExport\}/g)].length,3);
});

test('Commerce workflow exports require tenant READ and the existing fresh EXPORT policy',()=>{
 const route=read('src/app/[orgId]/(protected)/commerce/workflow/page.tsx');
 const workspace=read('src/components/p6/P6BusinessWorkspace.tsx');
 assert.ok(route.indexOf("allowedModules.includes('commerce')")<route.indexOf("p_permission_key:'EXPORT'"));
 assert.match(route,/p_organization_id:tenant.id,p_module_key:'commerce',p_permission_key:'EXPORT'/);
 assert.match(route,/!decision.error&&decision.data===true/);
 assert.match(route,/<CommerceExportPolicy orgId=\{tenant.id\} allowed=\{canExport\}>/);
 assert.match(workspace,/const exportProps=\{canCopy:canExport,canExport\}/);
 assert.match(workspace,/P6ProcessFlow actionPolicy=\{canExport===undefined\?undefined:\{canCopy:canExport,canExport\}\}/);
});
