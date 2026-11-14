import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {pulseCommerceOpportunitySelection,pulseCommerceRead,pulseCommerceReadFailure,pulseCommerceSource} from '../../src/lib/business/assistantCommerceSource.ts';
import {ambiguousPulseParameters,pulseWorkspaceDefaults} from '../../src/lib/business/assistantPreparationContext.ts';
import {commerceOpportunityReturn} from '../../src/lib/business/commerceContinuity.ts';
import {assistantSelection} from '../../src/lib/business/assistantTopics.ts';

const organizationId='asteria-id',org='asteria';
const id=(suffix:number)=>'00000000-0000-4000-8000-'+String(suffix).padStart(12,'0');
const opportunity=(suffix:number,fields:Record<string,unknown>={})=>({
 id:id(suffix),title:'Dossier '+suffix,stage:'proposal',status:'ACTIVE',currency:'EUR',third_party_id:null,
 estimated_revenue:1000,probability_percent:25,target_date:'2026-10-16',created_at:'2026-08-01',...fields,
});
const read=(rows:unknown[],overrides:Record<string,unknown>={})=>pulseCommerceSource({
 organizationId,rows,count:rows.length,truncated:false,...overrides,
},organizationId,org);

test('only the two commerce intents request live sources with tenant and module permission',()=>{
 const modules=['documents','commerce'];
 for(const name of ['pipeline','forecast']){
  const {intent}=assistantSelection('commerce',name,org,modules);
  assert.equal(pulseCommerceRead({canReadPulse:true,modules,read:intent?.read,requested:'open'}),true);
 }
 assert.equal(pulseCommerceRead({canReadPulse:true,modules,read:'commerce',requested:''}),false);
 assert.equal(pulseCommerceRead({canReadPulse:false,modules,read:'commerce',requested:'open'}),false);
 assert.equal(pulseCommerceRead({canReadPulse:true,modules:['documents'],read:'commerce',requested:'open'}),false);
 assert.equal(pulseCommerceRead({canReadPulse:true,modules,read:'project',requested:'open'}),false);
 assert.equal(pulseWorkspaceDefaults.assistant_commerce_read,'');
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams('assistant_commerce_read=open&assistant_commerce_read=closed')),['assistant_commerce_read']);
});

test('weighted EUR figures retain zero and exact opportunity routes without combining currencies',()=>{
 const result=read([
  opportunity(1),opportunity(2,{probability_percent:0}),opportunity(3,{currency:'USD'}),
  opportunity(4,{status:'CANCELLED'}),opportunity(5,{commercial_outcome:'won'}),opportunity(6,{stage:'perdu'}),
 ]);
 assert.ok(result);
 assert.equal(result.weighted,250);
 assert.equal(result.openCount,3);
 assert.equal(result.outsideEur,1);
 assert.equal(result.entries[0].href,'/asteria/commerce/workflow?opportunityId='+id(1)+'&sourcePulseIntent=pipeline');
 assert.equal(result.entries[0].target,'2026-10-16');
 assert.equal(read([opportunity(1,{estimated_revenue:0})])?.weighted,0);
 assert.equal(read([opportunity(1,{currency:'USD'})])?.weighted,null);
});

test('incomplete coverage keeps accessible rows but suppresses a consolidated value',()=>{
 for(const result of [
  read([opportunity(1)],{count:550}),
  read([opportunity(1)],{truncated:true}),
  read([opportunity(1),opportunity(2,{estimated_revenue:null})]),
  read([opportunity(1),opportunity(2,{probability_percent:101})]),
  read([opportunity(1),opportunity(2,{currency:null})]),
 ]){
  assert.ok(result);
  assert.equal(result.weighted,null);
  assert.equal(result.entries[0].id,id(1));
  assert.ok(result.truncated||result.amountIncomplete);
 }
 assert.deepEqual(read([]),{openCount:0,forecast:null,truncated:false,outsideEur:0,amountIncomplete:false,weighted:null,entries:[]});
 assert.equal(read([],{count:12})?.truncated,true);
 const preview=read(Array.from({length:10},(_,index)=>opportunity(index+1)));
 assert.equal(preview?.openCount,10);
 assert.equal(preview?.entries.length,6);
});

test('rejects foreign, invalid and duplicate records without resolving another fallback opportunity',()=>{
 assert.equal(read([opportunity(1)],{organizationId:'nexa'}),null);
 assert.equal(read([opportunity(1)],{count:0}),null);
 assert.equal(read([opportunity(1,{id:'https://example.invalid/'})]),null);
 assert.equal(read([opportunity(1),opportunity(1)]),null);
 assert.equal(read([opportunity(1,{stage:null})]),null);
 assert.equal(pulseCommerceReadFailure(401),'COMMERCE_AUTH');
 assert.equal(pulseCommerceReadFailure(403),'COMMERCE_FORBIDDEN');
 assert.equal(pulseCommerceReadFailure(500),'COMMERCE_UNAVAILABLE');
});

test('mounted commerce reader gets a fresh governed response and has localized distinct states',()=>{
 const route=readFileSync('src/app/[orgId]/(protected)/documents/automatisations/page.tsx','utf8');
 const workspace=readFileSync('src/components/platform/DocumentToolsPage.tsx','utf8');
 const page=readFileSync('src/components/platform/P6AssistantPreparation.tsx','utf8');
 assert.match(route,/mode="automations"/);
 assert.match(workspace,/<P6AssistantPreparation/);
 assert.match(page,/queryKey:\['assistant-commerce-source',tenant\?\.id,intent\?\.id,requestedOpportunity\],enabled:commerceOpen/);
 assert.match(page,/commerce\/reporting',\{\s*cache:'no-store',credentials:'same-origin',signal/);
 assert.match(page,/pulseCommerceSource\(await response\.json\(\),tenant\?\.id\?\?'',orgId,intent\?\.id==='forecast',requestedOpportunity\)/);
 assert.match(page,/commerce\.isSuccess&&!commerce\.isFetching&&!commerce\.isPlaceholderData/);
 for(const label of ['Lire les sources Commerce','Read Sales sources','Opportunités ouvertes dans l’extrait','Open opportunities in the excerpt','Aucune opportunité ouverte','No open opportunities','La lecture des sources Commerce n’est pas autorisée','You do not have permission to read Sales sources']){
  assert.ok(page.includes(label),label);
 }
});

test('forecast intent separates exact months and unavailable measurements without changing pipeline totals',()=>{
 const rows=[
  opportunity(1),opportunity(2,{estimated_revenue:0,target_date:'2026-11-08'}),
  opportunity(3,{probability_percent:null,target_date:'2026-12-01'}),
  opportunity(4,{target_date:null}),opportunity(5,{target_date:'2026-02-30'}),
  opportunity(6,{currency:'USD',target_date:'2026-09-01'}),
 ];
 const payload={organizationId,rows,count:rows.length,truncated:false};
 const result=pulseCommerceSource(payload,organizationId,org,true);
 assert.equal(result?.forecast?.undated,2);
 const source=new URL(result!.entries[0].href,'http://localhost:3014');
 const expected={href:'/asteria/documents/automatisations?assistant_domain=commerce&assistant_intent=forecast&assistant_commerce_read=open&assistant_commerce_opportunity='+id(1),source:'pulse'};
 assert.deepEqual(commerceOpportunityReturn(org,source.searchParams),expected);
 source.searchParams.append('sourcePulseIntent','pipeline');
 assert.equal(commerceOpportunityReturn(org,source.searchParams),null);
 assert.deepEqual(result?.forecast?.months,[
  {month:'2026-10',weighted:250,href:'/asteria/commerce/previsions?forecastMonth=2026-10'},
  {month:'2026-11',weighted:0,href:'/asteria/commerce/previsions?forecastMonth=2026-11'},
  {month:'2026-12',weighted:null,href:'/asteria/commerce/previsions?forecastMonth=2026-12'},
 ]);
 assert.equal(pulseCommerceSource({...payload,truncated:true},organizationId,org,true)?.forecast?.months[0].weighted,null);
 assert.equal(pulseCommerceSource(payload,organizationId,org)?.forecast,null);
});

test('the exact opportunity returns from the Commerce drawer after F5 and survives a changed preview order',()=>{
 const rows=Array.from({length:9},(_,index)=>opportunity(index+1));
 const original=read([rows[8],...rows.slice(0,8)]);
 assert.ok(original);
 const detail=new URL(original.entries[0].href,'https://test.invalid');
 const origin=commerceOpportunityReturn(org,detail.searchParams);
 assert.equal(origin?.source,'pulse');
 assert.ok(origin?.href);
 const reloaded=new URL(new URL(origin.href,'https://test.invalid').href);
 assert.equal(reloaded.pathname,'/asteria/documents/automatisations');
 const selected=reloaded.searchParams.get('assistant_commerce_opportunity')??'';
 assert.equal(selected,id(9));
 const payload={organizationId,rows,count:rows.length,truncated:false};
 const changed=pulseCommerceSource(payload,organizationId,org,false,selected);
 assert.ok(changed);
 assert.equal(changed.entries.length,7);
 assert.equal(changed.entries[0].id,selected);
 assert.equal(changed.openCount,9);
 assert.deepEqual(pulseCommerceOpportunitySelection(changed,selected),{state:'confirmed',entry:changed.entries[0]});
 const closed=pulseCommerceSource({...payload,rows:[...rows.slice(0,8),{...rows[8],commercial_outcome:'won'}]},organizationId,org,false,selected);
 assert.ok(closed);
 assert.deepEqual(pulseCommerceOpportunitySelection(closed,selected),{state:'missing'});
 const restricted=pulseCommerceSource({...payload,rows:rows.slice(0,8),truncated:true},organizationId,org,false,selected);
 assert.ok(restricted);
 assert.deepEqual(pulseCommerceOpportunitySelection(restricted,selected),{state:'partial'});
 assert.deepEqual(pulseCommerceOpportunitySelection(restricted,'../other'),{state:'invalid'});
 assert.deepEqual(ambiguousPulseParameters(new URLSearchParams(`assistant_commerce_opportunity=${id(9)}&assistant_commerce_opportunity=${id(8)}`)),['assistant_commerce_opportunity']);
 detail.searchParams.append('opportunityId',id(7));
 assert.equal(commerceOpportunityReturn(org,detail.searchParams),null);
 const drawer=readFileSync('src/components/commerce/CommerceOpportunityDrawer.tsx','utf8');
 assert.match(drawer,/pulseAvailable=Boolean\(data&&active.*allowedModules.includes\('documents'\)/);
 assert.match(drawer,/requestedOrigin\?\.source==='pulse'&&!pulseAvailable\?null:requestedOrigin/);
});
