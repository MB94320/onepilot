import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import {businessNavigationRouteVisible, PILOTAGE_ACCESS_REGISTRY_PATH, recentBusinessRoute, visibleBusinessNavigation} from '../../src/lib/business/navigation.ts';
import {getPlatformAccessCopy,platformAccessExpiry,platformAccessState} from '../../src/components/access/platformAccessEditorCopy.ts';

import * as accessRegistry from '../../src/lib/pilotage/accessRegistryRead.ts';
const {AccessRegistryReadError, accessRegistryCoverage, accessRegistryResultState, pilotageAccessRegistryLimit, readAccessRegistryPage, readPilotageAccessProjection, requestAccessRegistry} = accessRegistry;

test('historical access states distinguish archived, scheduled, suspended and expired grants',()=>{
  const now=Date.parse('2026-11-13T12:00:00Z');
  const grant={status:'active',archived_at:null,starts_at:'2026-11-01T12:00:00Z',ends_at:'2026-12-13T12:00:00Z'};
  assert.equal(platformAccessState(grant,now),'active');
  assert.equal(platformAccessExpiry(grant.ends_at,now),'soon');
  assert.equal(platformAccessExpiry('2026-12-13T12:00:01Z',now),'later');
  assert.equal(platformAccessExpiry('2026-11-13T12:00:00Z',now),'expired');
  assert.equal(platformAccessState({...grant,ends_at:'2026-11-13T11:00:00Z'},now),'expired');
  assert.equal(platformAccessState({...grant,status:'suspended'},now),'suspended');
  assert.equal(platformAccessState({...grant,starts_at:'2026-12-01T12:00:00Z'},now),'scheduled');
  assert.equal(platformAccessState({...grant,archived_at:'2026-11-01T12:00:00Z'},now),'archived');
  assert.equal(platformAccessState({...grant,ends_at:'unknown'},now),'unknown');
  assert.equal(platformAccessExpiry(null,now),'unspecified');
});

test('historical access route mounts a bilingual register and preserves the audited administration boundary',()=>{
  const en=getPlatformAccessCopy('EN');
  const fr=getPlatformAccessCopy('FR');
  assert.equal(en.page.title,'Access and sharing');
  assert.equal(en.register.deny,'Deny');
  assert.equal(en.register.expired,'Expired');
  assert.deepEqual(Object.keys(en.register),Object.keys(fr.register));
  const route=readFileSync('src/app/[orgId]/(protected)/(pilotage-access-registry)/pilotage/acces-partage/page.tsx','utf8');
  const page=readFileSync('src/components/access/PlatformAccessPage.tsx','utf8');
  const model=readFileSync('src/lib/server/authorization/readPilotageAccessRegistry.ts','utf8');
  const api=readFileSync('src/app/api/organizations/[orgId]/pilotage/access-registry/route.ts','utf8');
  assert.match(route,/<PlatformAccessPage params=\{params\}/);
  const guard=readFileSync('src/lib/server/authorization/pilotageRegistryAccess.ts','utf8');
  assert.match(route,/pilotageRegistryAccess\(\{/);
  assert.match(guard,/requireOrganizationAccess\(\{ orgId: organizationId, \.\.\.PILOT_ROUTE_POLICIES\.accessRegistry/);
  assert.match(route,/<P6ModuleDenied orgId=\{orgId\} reason=/);
  assert.doesNotMatch(route,/select-organization/);
  assert.match(page,/organizationId&&canAdmin&&data\?\.delegated===false\?.*\/admin\/utilisateurs/);
  assert.match(guard,/p6_pilotage_access_registry_self_service/);
  assert.match(guard,/assurance\.data\.currentLevel !== "aal2"/);
  assert.match(guard,/readPilotageOwnRegistry\(delegated, organizationId, 0\)/);
  assert.match(route,/<PlatformAccessPage params=\{params\} delegated/);
  assert.match(model,/access === "delegated"[\s\S]*?readPilotageOwnRegistry[\s\S]*?identities: \{\}, delegated: true/);
  assert.match(model,/\.eq\("organization_id",organizationId\)/);
  assert.match(model,/if \(context\.allowedModules\.includes\("resources"\)\) \{[\s\S]*?\.eq\("organization_id",organizationId\)\.in\("id",employeeIds\.slice/);
  assert.match(page,/canCopy=\{false\} canExport=\{false\}/);
  assert.ok(page.includes('query.isError?<P6EmptyState title={errorTitle}'));
  assert.ok(page.includes('!data?<P6Loading'));
  assert.ok(page.includes('scope:view==="pilotage"&&data&&rows.length>0&&'));
  assert.match(page,/access_view:"pilotage",access_state:"soon",access_search:""/);
  assert.doesNotMatch(page,/\.(insert|update|delete|upsert)\(|formOpen|useMutation|platform_access_grants/);
  assert.match(page,/queryKey:\["platform-access-history",rawUser\?\.id,organizationId,delegated\]/);
  assert.match(model,/await getUiContext\(orgId\)/);
  assert.ok(model.indexOf('await pilotageRegistryAccess(')<model.indexOf('db.from("platform_access_grants")'));
  assert.match(api,/"Cache-Control": "private, no-store", Vary: "Cookie"/);
});

test('delegated navigation opens only Accès & partage without parent READ',()=>{
  const modules=['documents'];
  const navigation=visibleBusinessNavigation(modules,true);
  assert.deepEqual(navigation.map(entry=>[entry.key,entry.href]),[
    ['pilotage',PILOTAGE_ACCESS_REGISTRY_PATH],['documents','/documents'],
  ]);
  assert.deepEqual(modules,['documents']);
  for(const path of ['/pilotage','/pilotage/rapports','/pilotage/objectifs']) {
    assert.equal(businessNavigationRouteVisible(path,'pilotage',modules,true),false);
  }
  assert.equal(businessNavigationRouteVisible(PILOTAGE_ACCESS_REGISTRY_PATH,'pilotage',modules,true),true);
  assert.equal(businessNavigationRouteVisible(PILOTAGE_ACCESS_REGISTRY_PATH,'pilotage',['pilotage'],false),false);
  assert.equal(visibleBusinessNavigation(modules).some(entry=>entry.key==='pilotage'),false);
  assert.equal(visibleBusinessNavigation(['pilotage'],true).find(entry=>entry.key==='pilotage')?.href,'/pilotage');
});

test('navigation and direct access use the same tenant-scoped server authority',()=>{
  const context=readFileSync('src/app/api/ui-context/route.ts','utf8');
  const projection=readFileSync('src/lib/server/authorization/scopedWorkspaceNavigation.ts','utf8');
  const page=readFileSync('src/app/[orgId]/(protected)/(pilotage-access-registry)/pilotage/acces-partage/page.tsx','utf8');
  const sidebar=readFileSync('src/components/layout/Sidebar.tsx','utf8');
  const local=readFileSync('src/components/layout/BusinessLocalNav.tsx','utf8');
  const topbar=readFileSync('src/components/layout/Topbar.tsx','utf8');
  assert.match(context,/await readScopedWorkspaceNavigation\(tenant,context\)/);
  assert.match(page,/await pilotageRegistryAccess\(\{\s+organizationId: tenant\.id/);
  assert.match(projection,/pilotageRegistryAccess\(\{\s+organizationId:tenant\.id/);
  assert.match(projection,/sharing\.status === "fulfilled" && \(sharing\.value === "standard" \|\| sharing\.value === "delegated"\)/);
  assert.match(sidebar,/visibleBusinessNavigation\(context\.allowedModules,!simulation\?\.active&&context\.canAccessPilotageRegistry,/);
  assert.match(local,/businessNavigationRouteVisible\(link\.href,active!\.module,modules,canAccessPilotageRegistry\)/);
  assert.match(topbar,/businessNavigationRouteVisible\(chapter\.href/);
});

test('confirmed empty, filtered empty and partial coverage remain distinguishable',()=>{
  const empty=readAccessRegistryPage({data:[],count:0,error:null,status:200});
  const partial=readAccessRegistryPage({data:[],count:null,error:null,status:200});
  assert.equal(accessRegistryResultState(empty.rows.length,0,empty.complete),'empty');
  assert.equal(accessRegistryResultState(partial.rows.length,0,partial.complete),'incomplete');
  assert.equal(accessRegistryResultState(5,0,true),'filtered');
  assert.equal(accessRegistryResultState(5,0,false),'incomplete');
  assert.equal(accessRegistryResultState(5,2,false),'populated');
  assert.equal(readAccessRegistryPage({data:[{}],count:1200,error:null,status:200}).complete,false);
});

test('data-source permission and session failures cannot become an empty register',()=>{
  for(const [status,code,reason] of [[401,'PGRST301','session'],[403,'42501','permission'],[400,'42501','permission'],[400,'42703','source'],[500,'UNKNOWN','source']] as const){
    assert.throws(()=>readAccessRegistryPage({data:null,count:null,error:{code},status}),
      (error:unknown)=>error instanceof AccessRegistryReadError&&error.reason===reason);
  }
  assert.throws(()=>readAccessRegistryPage({data:null,count:0,error:null,status:200}),
    (error:unknown)=>error instanceof AccessRegistryReadError&&error.reason==='source');
  for(const language of ['FR','EN']){
    const copy=getPlatformAccessCopy(language);
    assert.equal(new Set([copy.register.empty,copy.states.error,copy.states.permission,copy.states.filtered,copy.states.incomplete]).size,5);
  }
});

test('registry revalidation distinguishes access withdrawal, missing session and unavailable source from an authorized empty result',async()=>{
  const tenant='00000000-0000-4000-8000-000000000001';
  const empty={organizationId:tenant,rows:[],complete:true,identities:{},delegated:true,scope:'own_pilotage_access'};
  const signal=new AbortController().signal;
  const read=(status:number,result:unknown)=>requestAccessRegistry('orion-freelance',tenant,signal,async(input,init)=>{
    assert.equal(input,'/api/organizations/orion-freelance/pilotage/access-registry');
    assert.equal(init?.cache,'no-store');
    assert.equal(init?.credentials,'same-origin');
    assert.equal(init?.signal,signal);
    return Response.json(result,{status});
  });
  assert.deepEqual(await read(200,empty),empty);
  for(const [status,reason] of [[401,'session'],[403,'permission'],[503,'source']] as const){
    await assert.rejects(read(status,empty),(error:unknown)=>error instanceof AccessRegistryReadError&&error.reason===reason);
  }
  await assert.rejects(read(200,{...empty,organizationId:'foreign-tenant'}),
    (error:unknown)=>error instanceof AccessRegistryReadError&&error.reason==='source');
});
test('delegated navigation is also discoverable in Home and removed from recent visits after withdrawal',()=>{
  const home=readFileSync('src/components/p6/P6HomeWorkspace.tsx','utf8');
  const history=readFileSync('src/components/p6/P6NavigationHistory.tsx','utf8');
  assert.match(home,/visibleBusinessNavigation\(tenant\.allowedModules,tenant\.canAccessPilotageRegistry,/);
  assert.match(history,/recentBusinessRoute\(path\.slice\(base\.length\),search,tenant\.allowedModules,tenant\.canAccessPilotageRegistry,tenant\.scopedProjectNavigation,tenant\.canReadSkillAssessments\)/);
  assert.match(history,/recentBusinessRoute\(path,search,tenant\.allowedModules,tenant\.canAccessPilotageRegistry,tenant\.scopedProjectNavigation,tenant\.canReadSkillAssessments\)/);
  const search=new URLSearchParams({q:'not retained'});
  assert.equal(recentBusinessRoute(PILOTAGE_ACCESS_REGISTRY_PATH,search,[],true,null)?.href,PILOTAGE_ACCESS_REGISTRY_PATH);
  assert.equal(recentBusinessRoute(PILOTAGE_ACCESS_REGISTRY_PATH,search,['pilotage'],false,null),null);
});
test('DEMO access registry never presents a direct RLS count as authoritative coverage',()=>{
  const model=readFileSync('src/lib/server/authorization/readPilotageAccessRegistry.ts','utf8');
  assert.match(model,/isBoundDemoTenant\(\{id: organizationId, slug: tenant.slug\}\)/);
  assert.match(model,/isOvhDemo\(process.env,\(await headers\(\)\).get\("host"\)\)/);
  assert.match(model,/accessRegistryCoverage\(page,restrictedSource\)/);
  assert.throws(()=>accessRegistryCoverage({rows:[],complete:true},true),
    (error:unknown)=>error instanceof AccessRegistryReadError&&error.reason==='source');
  assert.deepEqual(accessRegistryCoverage({rows:[{id:'one'}],complete:true},true),
    {rows:[{id:'one'}],complete:false});
  assert.deepEqual(accessRegistryCoverage({rows:[],complete:true},false),
    {rows:[],complete:true});
});
const projectionTenant = 'd3600000-0000-4000-8003-000000000000';
const firstGrant = {
  id:'30000000-0000-0000-0000-000000000001', employee_id:null, external_name:null, external_email:null,
  module_key:'pilotage', submodule_keys:['accès & partage'], permission_matrix:{}, access_level:'view',
  can_export:false, can_share:false, status:'active', starts_at:'2026-03-03T00:00:00Z',
  ends_at:null, archived_at:null, effect:'allow', justification:null,
};
const projection = (rules: unknown[], complete = true) => ({
  organization_id:projectionTenant, scope:'tenant_pilotage', rules, complete,
});

test('Pilotage projection only accepts the exact tenant, scope, shape and coverage',()=>{
  const read=(data:unknown)=>readPilotageAccessProjection({status:200,data,error:null},projectionTenant);
  assert.deepEqual(read(projection([])),{rows:[],complete:true,scope:'tenant_pilotage'});
  assert.deepEqual(read(projection([firstGrant])),{rows:[firstGrant],complete:true,scope:'tenant_pilotage'});
  const fullPage=Array.from({length:pilotageAccessRegistryLimit},(_,index)=>({...firstGrant,id:String(index)}));
  assert.equal(read(projection(fullPage,false))?.complete,false);
  for(const payload of [
    {...projection([]),organization_id:'foreign'},
    {...projection([]),scope:'tenant'},
    projection([{...firstGrant,module_key:'finance'}]),
    projection([{...firstGrant,granted_by:'unexpected'}]),
    projection([{...firstGrant,submodule_keys:[null]}]),
    projection([firstGrant,firstGrant]),
    projection([firstGrant],false),
    projection([...fullPage,firstGrant]),
  ]) {
    assert.throws(()=>read(payload),(error:unknown)=>error instanceof AccessRegistryReadError&&error.reason==='source');
  }
});

const registryModelPath='src/lib/server/authorization/readPilotageAccessRegistry.ts';
const registryServer=ts.transpileModule(readFileSync(registryModelPath,'utf8'),{
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
}).outputText;
function mountRegistryModel(options:{
  data?:unknown; error?:{code:string;message?:string}; status?:number;
  access?:string; canAdmin?:boolean; demo?:boolean; visible?:unknown[];
}) {
  const events:string[]=[];
  const bindings={
    'server-only':{},
    'next/headers':{headers:async()=>new Headers({host:'p6one-qa.test:8443'})},
    '@/lib/pilotage/accessRegistryRead':accessRegistry,
    '@/lib/server/auth/founderDemoReference':{isBoundDemoTenant:(tenant:{id:string})=>tenant.id===projectionTenant,isOvhDemo:()=>options.demo??true},
    '@/lib/server/auth/uiContext':{getUiContext:async()=>({tenants:[{id:projectionTenant,slug:'orion-freelance'}],allowedModules:['pilotage'],canAdmin:options.canAdmin??true})},
    './pilotageRegistryAccess':{pilotageRegistryAccess:async({organizationId}:{organizationId:string})=>{
      assert.equal(organizationId,projectionTenant);
      events.push('gate');
      return options.access??'standard';
    }},
    '@/lib/supabase/server':{createClient:async()=>({
      rpc:async(name:string,args:unknown)=>{
        const delegated=options.access==='delegated';
        assert.equal(name,delegated?'p6_pilotage_access_registry_self_service':'p6_pilotage_access_registry_projection');
        assert.deepEqual(args,{p_tenant:projectionTenant,p_limit:delegated?accessRegistry.pilotageOwnRegistryLimit:pilotageAccessRegistryLimit});
        events.push(delegated?'personal':'projection');
        return {data:options.data??null,error:options.error??null,status:options.status??200};
      },
      from:(table:string)=>{
        assert.equal(table,'platform_access_grants');
        events.push('legacy');
        const step={
          select:()=>step,
          eq:(field:string,value:string)=>{events.push(field+'='+value);return step;},
          contains:(field:string,values:string[])=>{events.push(field+'='+values.join(','));return step;},
          order:()=>step,
          limit:()=>step,
          overrideTypes:async()=>({data:options.visible??[],count:options.visible?.length??0,error:null,status:200}),
        };
        return step;
      },
    })},
  } as Record<string,unknown>;
  const exports={} as {readPilotageAccessRegistry:(orgId:string)=>Promise<accessRegistry.AccessRegistryPage>};
  new Function('require','exports',registryServer)((specifier:string)=>{
    assert.ok(Object.hasOwn(bindings,specifier),specifier);
    return bindings[specifier];
  },exports);
  return {events,read:()=>exports.readPilotageAccessRegistry('orion-freelance')};
}

test('the GET model gives DEMO admins a genuinely empty Pilotage register only after authorization',async()=>{
  const fixture=mountRegistryModel({data:projection([])});
  assert.deepEqual(await fixture.read(),{
    organizationId:projectionTenant,scope:'tenant_pilotage',rows:[],complete:true,identities:{},delegated:false,
  });
  assert.deepEqual(fixture.events,['gate','projection']);
});

test('denied, expired and invalid projection responses never fall back to table reads',async()=>{
  for (const [status,error,reason] of [
    [403,{code:'42501',message:'ACCESS_REGISTRY_DENIED'},'permission'],
    [403,{code:'42501',message:'SESSION_REQUIRED'},'session'],
    [404,{code:'42883'},'source'],
    [500,{code:'INVALID'},'source'],
  ] as const) {
    const fixture=mountRegistryModel({status,error});
    await assert.rejects(fixture.read(),(failure:unknown)=>failure instanceof AccessRegistryReadError&&failure.reason===reason);
    assert.deepEqual(fixture.events,['gate','projection']);
  }
  const fixture=mountRegistryModel({data:{...projection([]),organization_id:'foreign'}});
  await assert.rejects(fixture.read(),/ACCESS_REGISTRY_READ_FAILED/);
  assert.deepEqual(fixture.events,['gate','projection']);
});

test('a missing administrator DEMO RPC preserves the historical RLS fallback and partial coverage',async()=>{
  const missing={status:404,error:{code:'PGRST202'}};
  const empty=mountRegistryModel(missing);
  await assert.rejects(empty.read(),(failure:unknown)=>failure instanceof AccessRegistryReadError&&failure.reason==='source');
  assert.ok(empty.events.includes('legacy'));
  const visible=mountRegistryModel({...missing,visible:[firstGrant]});
  assert.equal((await visible.read()).complete,false);
  assert.ok(visible.events.includes('legacy'));

  for(const options of [{demo:false},{canAdmin:false,visible:[firstGrant]}]){
    const fixture=mountRegistryModel(options);
    const data=await fixture.read();
    assert.equal(fixture.events.includes('projection'),false);
    assert.ok(fixture.events.includes('organization_id='+projectionTenant));
    assert.equal(data.complete,options.demo===false);
  }

  for(const language of ['FR','EN']){
    assert.ok(getPlatformAccessCopy(language).pilotageScope.includes('Pilotage'));
  }
  assert.match(readFileSync('src/components/access/PlatformAccessPage.tsx','utf8'),/data\.scope==="tenant_pilotage"&&<p[^>]*>\{copy\.pilotageScope\}/);
});

test('delegated registry only returns personal lifecycle metadata and fails closed on unseen scope or extra fields',async()=>{
  const personalRule={id:firstGrant.id,status:'active',effect:'allow',starts_at:firstGrant.starts_at,ends_at:null,archived_at:null};
  const payload={organization_id:projectionTenant,scope:'own_pilotage_access',rules:[personalRule],complete:true};
  const fixture=mountRegistryModel({access:'delegated',data:payload});
  const page=await fixture.read();
  assert.deepEqual(fixture.events,['gate','personal']);
  assert.equal(page.scope,'own_pilotage_access');
  assert.equal(page.delegated,true);
  assert.deepEqual(page.identities,{});
  assert.deepEqual(page.rows[0],{...personalRule,module_key:'pilotage',submodule_keys:['accès & partage'],
    access_level:'view',can_export:false,can_share:false,employee_id:null,external_name:null,external_email:null,justification:null,permission_matrix:{}});

  const asResponse=(body:unknown)=>async()=>Response.json(body);
  assert.deepEqual(await requestAccessRegistry('orion-freelance',projectionTenant,undefined,asResponse(page)),page);
  for(const body of [
    {...page,scope:'tenant_pilotage'},
    {...page,identities:{hidden:{name:'Synthetic',email:null}}},
    {...page,rows:[{...page.rows[0],external_email:'synthetic@example.test'}]},
  ]) await assert.rejects(requestAccessRegistry('orion-freelance',projectionTenant,undefined,asResponse(body)),/ACCESS_REGISTRY_READ_FAILED/);
  for(const response of [
    {status:404,error:{code:'PGRST202'}},
    {status:403,error:{code:'42501'}},
    {data:{...payload,organization_id:'foreign'}},
    {data:{...payload,rules:[{...personalRule,justification:'private'}]}},
  ]){
    const denied=mountRegistryModel({access:'delegated',visible:[firstGrant],...response});
    await assert.rejects(denied.read(),/ACCESS_REGISTRY_READ_FAILED/);
    assert.deepEqual(denied.events,['gate','personal']);
  }
});
