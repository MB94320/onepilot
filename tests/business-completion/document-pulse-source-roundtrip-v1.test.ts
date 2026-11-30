import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {documentCataloguePath} from '../../src/lib/business/documentReferences.ts';
import {documentPulseSearchHref,readDocumentPulseReturn} from '../../src/lib/business/documentContextLinks.ts';

const documentId='11111111-1111-4111-8111-111111111111';

test('an accessible GED record opens a fresh governed Pulse catalogue read and returns to the exact record',()=>{
 const pulse=documentPulseSearchHref('Asteria Industries','PROC-42',1,documentId);
 const pulseUrl=new URL(pulse,'http://localhost');
 assert.equal(pulseUrl.pathname,'/Asteria%20Industries/documents/automatisations');
 assert.deepEqual(Object.fromEntries(pulseUrl.searchParams),{
  assistant_domain:'ged',assistant_intent:'ged-find',assistant_document:'PROC-42',
  assistant_document_search:'open',assistant_search_document:documentId,
 });

 const catalogue=documentCataloguePath('Asteria Industries',documentId,'PROC-42','pulse-search',1);
 const catalogueUrl=new URL(catalogue,'http://localhost');
 assert.equal(readDocumentPulseReturn('Asteria Industries',catalogueUrl.searchParams,false),pulse);
});

test('the active GED drawer exposes the Pulse action only for a current authorized tenant record without a version claim',()=>{
 const page=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 assert.match(page,/const catalogueFresh=query\.isSuccess&&!query\.isFetching&&!query\.isPlaceholderData/);
 assert.match(page,/const pulseSourceId=selected&&!versionAddressPresent\?normalizeDocumentIdentifier\(selected\.id\):null/);
 assert.match(page,/const pulseSourceHref=!pulseReturnHref&&!agents&&catalogueFresh&&pulseSourceId&&pulseSourceQuery/);
 assert.match(page,/!tenantLoading&&!tenantSwitching&&!tenantError&&active&&\(active\.id===orgId\|\|active\.slug===orgId\)&&allowedModules\.includes\('documents'\)/);
 assert.match(page,/documentPulseSearchHref\(orgId,pulseSourceQuery,1,pulseSourceId\)/);
 assert.match(page,/pulseSourceHref&&<Link[^>]+href=\{pulseSourceHref\}[^>]+prefetch=\{false\}/);
 assert.match(page,/openInPulse:'Read this record in P6ONE Pulse'/);
 assert.match(page,/openInPulse:'Lire cette fiche dans P6ONE Pulse'/);
 assert.match(page,/title:'No assistant referenced'/);
 assert.match(page,/title:'Aucun assistant référencé'/);
 assert.match(page,/title=\{registerEmpty\.title\} description=\{registerEmpty\.description\}/);
 const route=readFileSync('src/app/[orgId]/(protected)/documents/automatisations/page.tsx','utf8');
 const canonical=readFileSync('src/components/platform/P6AssistantWorkspace.tsx','utf8');
 assert.match(route,/P6DocumentAutomationWorkspace/);
 assert.match(route,/legacyAutomationDestination\(orgId,await searchParams,true\)/);
 assert.match(canonical,/DocumentToolsPage params=\{params\} mode="automations"/);
});
