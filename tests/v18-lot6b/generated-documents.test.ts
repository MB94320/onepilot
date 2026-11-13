import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commercialPdfConfig,type CommercialPdfData} from '../../src/lib/business/commercialPdf.ts';
const data:CommercialPdfData={kind:'CLIENT_PROPOSAL',reference:'QUOTE-2026-000001',version:2,generatedAt:'2026-10-07T10:00:00Z',client:'Client QA',opportunity:'OPP-2026-000001',author:'Auteur QA',currency:'EUR',scope:'Étude',planning:'Deux jours',terms:{paymentTerms:'30 jours'},lines:[{lot:'Étude',designation:'Étude',quantity:'2',unit:'jour',unitSalePrice:'200.00',unitCost:'123.45'}],saleMinor:40000,costMinor:24690,marginMinor:15310,risks:['SECRET_RISK'],assumptions:['SECRET_ASSUMPTION']};
test('client PDF allowlist excludes all internal economics and notes, even from an over-complete input',()=>{
 const config=commercialPdfConfig(data),content=JSON.stringify(config);
 assert.doesNotMatch(content,/123,45|246,90|153,10|Coût|Marge|SECRET|unitCost/);
 assert.match(content,/400,00/);assert.match(content,/30 jours/);assert.equal(config.brand,'p6one');
});
test('internal sheet retains authorized economics and the canonical identifiers',()=>{
 const config=commercialPdfConfig({...data,kind:'TECHNICAL_SHEET'}),text=JSON.stringify(config);
 for(const label of ['Client QA','OPP-2026-000001','QUOTE-2026-000001','Auteur QA','Coût interne','Marge interne','SECRET_RISK'])assert.ok(text.includes(label));
});
test('quote validity is rendered only from its immutable snapshot, with explicit missing state',()=>{
 assert.match(JSON.stringify(commercialPdfConfig({...data,validUntil:'2026-12-31'})),/31\/12\/2026/);
 for(const validUntil of [undefined,null,''])assert.match(JSON.stringify(commercialPdfConfig({...data,validUntil})),/Validité de l’offre : Non renseignée/);
 const candidate=readFileSync('docs/p6one-v18/candidates/P6ONE_V18_LOT6B_CANDIDATE.sql','utf8');
 assert.match(candidate,/'validUntil',q.valid_until/);
 assert.match(candidate,/RETURN jsonb_build_object\('documentId',p_document,'pdfData',dv.metadata->'pdfData'\)/);
});
test('server generation accepts identifiers only and derives tenant/actor before the RPC',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/generated-documents/route.ts','utf8');
 assert.match(route,/getUiContext\(orgId\)/);assert.match(route,/p_tenant:tenant.id/);assert.match(route,/sameOriginBusinessRequest/);assert.match(route,/Object.keys\(body\).some/);assert.doesNotMatch(route,/service_role|SUPABASE_SERVICE/);
});
test('generated PDF GET and POST require a fresh canonical EXPORT decision before parsing or RPC execution',()=>{
 const route=readFileSync('src/app/api/organizations/[orgId]/generated-documents/route.ts','utf8');
 assert.match(route,/requireOrganizationAccess\(\{orgId:tenant.id,module:'documents',submodule:'catalogue',action:'export',authorizeMembershipRoles:false\}\)/);
 const authority=route.indexOf('await requireOrganizationAccess');
 const payload=route.indexOf('const body=');
 const rpc=route.indexOf("db.rpc('");
 assert.ok(authority>0&&authority<payload&&payload<rpc,'EXPORT must be checked before request parsing and every document RPC');
 assert.match(route,/e instanceof OrganizationAuthorizationError\?e.status:null/);
 assert.match(route,/authorityStatus===401\?'Connexion requise\.'/);
});
test('generated document consumers expose the exact canonical GED fiche without leaking storage references',()=>{
 const button=readFileSync('src/components/p6/P6GeneratedDocumentButton.tsx','utf8');
 assert.match(button,/documentCataloguePath\(orgId,documentId\)/);
 assert.match(button,/Ouvrir la fiche dans la GED/);
 assert.doesNotMatch(button,/download_url|storage\.objects|service_role/);
});
test('canonical routes for offers/orders preserve existing URLs but eliminate competing legacy write sources',()=>{
 for(const [route,type]of [['avant-vente','quote'],['commandes','order']]){
 const src=readFileSync(`src/app/[orgId]/(protected)/${route}/page.tsx`,'utf8');assert.match(src,new RegExp(`document=\\{\\{type:'${type}'\\}\\}`));assert.match(src,/getUiContext\(orgId\)/);assert.match(src,/allowedModules.includes\('commerce'\)/);assert.doesNotMatch(src,/CommerceEntityPage|redirect\(`.*commerce\/workflow/);
 }
});
test('deep legacy URLs preserve history but never execute a competing write or infer a canonical match',()=>{
 for(const [route,kind]of [['avant-vente','quote'],['commandes','order']]){
  const source=readFileSync(`src/app/[orgId]/(protected)/${route}/[id]/page.tsx`,'utf8');
  assert.match(source,/P6CommercialHistory/);assert.match(source,new RegExp(`kind="${kind}"`));
 }
 const history=readFileSync('src/components/p6/P6CommercialHistory.tsx','utf8');
 assert.match(history,/p_permission_key:'READ'/);assert.match(history,/p_permission_key:'APPROVE'/);
 assert.match(history,/eq\('organization_id',tenant.id\)/);assert.match(history,/eq\('id',id\)/);
 assert.match(history,/Lecture indisponible/);assert.doesNotMatch(history,/\.insert\(|\.update\(|\.delete\(|service_role/);
});
