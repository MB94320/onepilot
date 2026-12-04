import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {commerceDetailResourceBelongs} from '../../src/lib/server/authorization/commerceDetailResource.ts';
import {createOrganizationAccessGuard, OrganizationAuthorizationError, type AuthorizationPort} from '../../src/lib/server/authorization/requireOrganizationAccessCore.ts';
import {PILOT_ROUTE_POLICIES} from '../../src/lib/server/authorization/pilotRoutes.ts';
import {commerceOrderQuoteHref,commerceOrderVersionOffset,commerceQuoteOrderReturnHref,readCommerceCostingReference} from '../../src/lib/business/commerceContinuity.ts';

for (const [name,type,kind,legacy] of [['presaleDetail','presale_offer','quote','offres'],['orderDetail','order','order','commandes']] as const) {
 test(`${name}: canonical tenant identity retains edit, role denial and cross-tenant denial`,async()=>{
  const events:string[]=[];
  const makePort=(role:string,tenant='tenant-a'):AuthorizationPort=>({
   getInvitationModuleVeto: async () => false,
   getVerifiedUser:async()=>({id:'actor'}),resolveOrganizationId:async()=>tenant,
   getMembership:async()=>({role,status:'active'}),getPlatformSuperadmin:async()=>null,
   getGrants:async()=>[{moduleKey:'commerce',accessLevel:'view',status:'active'}],
   resourceBelongsToOrganization:async({organizationId,type,id})=>commerceDetailResourceBelongs(type,async(table,documentType)=>table==='commercial_documents'&&documentType===kind&&organizationId==='tenant-a'&&id==='canonical-a'),
   audit:async event=>{events.push(`${event.action}:${event.decision}:${event.reason}`);},
  });
  const request={orgId:'tenant-a',...PILOT_ROUTE_POLICIES[name],resource:{type,id:'canonical-a'}};
  assert.equal((await createOrganizationAccessGuard(makePort('owner'))(request)).action,'edit');
  await assert.rejects(createOrganizationAccessGuard(makePort('owner','tenant-b'))(request),(e:unknown)=>e instanceof OrganizationAuthorizationError&&e.code==='RESOURCE_TENANT_MISMATCH');
  await assert.rejects(createOrganizationAccessGuard(makePort('member'))(request),(e:unknown)=>e instanceof OrganizationAuthorizationError&&e.code==='GRANT_DENIED');
  assert.ok(events.includes('edit:allow:ALLOWED'));assert.ok(events.includes('edit:deny:GRANT_DENIED'));
 });
 test(`${name}: exact legacy fallback only after successful canonical absence`,async()=>{
  const calls:string[]=[];
  assert.equal(await commerceDetailResourceBelongs(type,async(table,documentType)=>{calls.push(`${table}:${documentType??''}`);return table===legacy;}),true);
  assert.deepEqual(calls,[`commercial_documents:${kind}`,`${legacy}:`]);
  await assert.rejects(commerceDetailResourceBelongs(type,async()=>{throw new Error('CANONICAL_UNAVAILABLE');}),/CANONICAL_UNAVAILABLE/);
 });
}
test('both detail layouts retain their original policies and resource identifiers; adapter is authenticated and tenant-filtered',()=>{
 for(const [route,policy,type]of [['avant-vente','presaleDetail','presale_offer'],['commandes','orderDetail','order']]){
  const text=readFileSync(`src/app/[orgId]/(protected)/${route}/[id]/layout.tsx`,'utf8');
  assert.match(text,new RegExp(`PILOT_ROUTE_POLICIES.${policy}`));assert.match(text,new RegExp(`type: "${type}"`));
 }
 const source=readFileSync('src/lib/server/authorization/requireOrganizationAccess.ts','utf8');
 assert.match(source,/eq\("organization_id", input.organizationId\)/);assert.match(source,/eq\("id", input.id\)/);assert.match(source,/eq\("document_type", documentType\)/);
 assert.doesNotMatch(source,/service_role|SUPABASE_SERVICE/);
 const guard=readFileSync('src/components/p6/P6CommerceDetailGuard.tsx','utf8');
 assert.match(guard,/await requireOrganizationAccess\(request\)/);assert.match(guard,/Accès refusé/);
 assert.ok(guard.indexOf('await requireOrganizationAccess(request)')<guard.indexOf('return children'));
});

test('the project handover order opens the guarded order sheet independently of document list pagination',()=>{
 const project=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 const documents=readFileSync('src/components/p6/P6CommercialDocuments.tsx','utf8');
 const sheet=readFileSync('src/components/p6/P6OrderSheet.tsx','utf8');
 const route=readFileSync('src/app/api/organizations/[orgId]/business/route.ts','utf8');
 assert.match(project,/allowedModules\.includes\("commerce"\) \? projectHandoverOrderId\(project\) : null/);
 assert.match(project,/commerce\/workflow\?section=documents&type=order&orderSheetId=\$\{encodeURIComponent\(handoverOrderId\)\}/);
 assert.match(documents,/requested==='order'&&documentIdPattern.test\(context.orderSheetId\)/);
 assert.match(documents,/orderId=\{linkedOrderId\} command=\{command\} onClose=\{closeOrderSheet\}/);
 assert.match(documents,/updateContext\(\{orderSheetId:'',orderVersionId:'',orderVersionOffset:''\}\)/);
 assert.match(sheet,/module=commerce&orderDocument=\$\{orderId\}/);
 assert.match(route,/db\.rpc\('p6_order_detail' as never,\{p_tenant:tenant\.id,p_order:orderId/);
});

test('the direct order URL redirects only after its scoped canonical check and retains the historical fallback',()=>{
 const history=readFileSync('src/components/p6/P6CommercialHistory.tsx','utf8');
 const canonical=history.indexOf("db.from('commercial_documents').select('id').eq('organization_id',tenant.id).eq('document_type',kind).eq('id',id)");
 const redirect=history.indexOf("if(canonical.data&&kind==='order')redirect(`${destination}?orderSheetId=${encodeURIComponent(canonical.data.id)}`)");
 const legacy=history.indexOf("p_permission_key:'APPROVE'");
 assert.ok(canonical>=0&&redirect>canonical&&legacy>redirect);
 assert.match(history,/kind==='order'\?`\/\$\{encodeURIComponent\(orgId\)\}\/commandes`/);
});

test('a guarded order links to its exact source opportunity and selected version quote',()=>{
 const api=readFileSync('src/app/api/organizations/[orgId]/business/route.ts','utf8');
 const sheet=readFileSync('src/components/p6/P6OrderSheet.tsx','utf8');
 const source=api.indexOf("db.from('commercial_documents').select('opportunity_id').eq('organization_id',tenant.id)");
 assert.ok(source>api.indexOf("db.rpc('p6_order_detail'")&&source>api.indexOf('if(r.error)throw Error(r.error.message)'));
 assert.match(api,/\.eq\('id',orderId\)\.eq\('document_type','order'\)/);
 assert.match(api,/sourceOpportunityId:source.error\?null:source.data\?\.opportunity_id\?\?null/);
 assert.match(sheet,/avvOpportunityId=\$\{encodeURIComponent\(data.sourceOpportunityId\)\}/);
 assert.match(sheet,/commerceOrderQuoteHref\(orgId,selected\.quote_id,orderId,selected\.id,offset,selected\.costing_version_id\)/);
});

test('the exact source quote returns to the same authorized order selection on a version page',()=>{
 const order='11111111-1111-4111-8111-111111111111',version='22222222-2222-4222-8222-222222222222',quote='33333333-3333-4333-8333-333333333333';
 const costing='44444444-4444-4444-8444-444444444444';
 const href=commerceOrderQuoteHref('nexa-conseil',quote,order,version,20,costing);
 assert.ok(href);
 const destination=new URL(href,'http://localhost');
 assert.equal(destination.pathname,'/nexa-conseil/commerce/workflow');
 assert.equal(destination.searchParams.get('costingQuoteId'),quote);
 assert.equal(destination.searchParams.get('costingVersionId'),costing);
 const back=commerceQuoteOrderReturnHref('nexa-conseil',destination.searchParams);
 assert.equal(back,`/nexa-conseil/commerce/workflow?section=documents&type=order&orderSheetId=${order}&orderVersionId=${version}&orderVersionOffset=20`);
 assert.equal(commerceOrderQuoteHref('nexa-conseil','QUOTE-1',order,version,0,costing),null);
 assert.equal(commerceQuoteOrderReturnHref('nexa-conseil',new URLSearchParams('quoteOrigin=order&sourceOrderId=https://example.test&sourceOrderVersion='+version)),null);
 assert.equal(commerceOrderVersionOffset('12'),0);
 assert.equal(commerceOrderVersionOffset('-10'),0);
 assert.equal(commerceOrderVersionOffset('2147483650'),0);
 const sheet=readFileSync('src/components/p6/P6CostingSheet.tsx','utf8');
 assert.match(sheet,/!editing&&!line&&!publishing&&\(!sourceRequested\|\|sourceQuery\.isSuccess&&!sourceQuery\.isFetching&&!sourceQuery\.isPlaceholderData\)\s*\?commerceQuoteOrderReturnHref\(orgId,searchParams\):null/);
 assert.match(sheet,/actions=\{sourceVersion\?returnAction:undefined\}/);
 assert.match(sheet,/href=\{orderReturnHref\}/);
});

test('the source costing resolves an older exact version from bounded authorized pages',async()=>{
 const quoteId='33333333-3333-4333-8333-333333333333';
 const source='44444444-4444-4444-8444-444444444444';
 const page=(offset:number)=>({quote:{id:quoteId},versionsTotal:11,versions:offset===10?[{id:source,quote_id:quoteId}]:Array.from({length:10},(_,index)=>({id:String(index),quote_id:quoteId}))});
 const offsets:number[]=[];
 const readPage=async(offset:number)=>{offsets.push(offset);return page(offset);};
 const signal=new AbortController().signal;
 assert.deepEqual(await readCommerceCostingReference(quoteId,source,readPage,signal),page(10));
 assert.deepEqual(offsets,[0,10]);
 assert.equal(await readCommerceCostingReference(quoteId,'55555555-5555-4555-8555-555555555555',readPage,signal),null);
 await assert.rejects(readCommerceCostingReference(quoteId,source,async(offset)=>({...page(offset),quote:{id:'other-quote'}}),signal),/COSTING_SCOPE_UNAVAILABLE/);
 await assert.rejects(readCommerceCostingReference(quoteId,source,async(offset)=>({...page(offset),versionsTotal:offset?12:11}),signal),/COSTING_SCOPE_UNAVAILABLE/);
 const abort=new AbortController();
 await assert.rejects(readCommerceCostingReference(quoteId,source,async(offset)=>{abort.abort();return page(offset);},abort.signal),{name:'AbortError'});
 const sheet=readFileSync('src/components/p6/P6CostingSheet.tsx','utf8');
 assert.match(sheet,/sourceQuery\.isSuccess&&!sourceQuery\.isFetching&&!sourceQuery\.isPlaceholderData\?sourceQuery\.data:null/);
 assert.match(sheet,/rows=\{sourceVersion.lines\} canCopy=\{false\} canExport=\{false\}/);
});
