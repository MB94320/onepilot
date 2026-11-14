import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {resolveAdminContext} from '../../src/lib/admin/adminContext.ts';
import {adminSessionSelection,adminSessionsWorkspaceDefaults,adminSessionValue} from '../../src/lib/admin/adminSessionsWorkspace.ts';
import {adminServerPageHref} from '../../src/lib/admin/adminUsersWorkspace.ts';
import {readAdminModel} from '../../src/lib/server/admin/readModelCore.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';

const rawId='a1111111-1111-4111-8111-111111111111';
const userId='b1111111-1111-4111-8111-111111111111';
const time='2026-11-14T12:34:56Z';
const rawRow={id:rawId,user_id:userId,organization:'A',created_at:time,updated_at:null,aal:'aal2',secret:'unneeded'};

test('the existing Admin session read only serializes useful fields and a stable scope-specific cursor',async()=>{
 const calls:{name:string;args:Record<string,unknown>}[]=[];
 const db={from:()=>{
  const query={select:()=>query,eq:()=>query,order:()=>query,then:(resolve:(result:unknown)=>void)=>resolve({data:[{id:'tenant-a',name:'A'}],error:null})};
  return query;
 },rpc:async(name:string,args:Record<string,unknown>)=>{
  calls.push({name,args});
  return {data:{rows:name==='p6_admin_sessions'?[rawRow]:[{id:userId,full_name:'Authorized person',organization:'A'}],total:1},error:null};
 }} as unknown as Parameters<typeof readAdminModel>[0];
 const context=resolveAdminContext({scope:'tenant',actorId:'actor',founder:true,tenant:{id:'tenant-a',name:'A',reference:'asteria'},membership:null,entitled:true,entitlements:[]});
 const [tenant,repeat,platform]=await Promise.all([readAdminModel(db,context,'sessions',2),readAdminModel(db,context,'sessions',2),readAdminModel(db,{...context,scope:'platform',activeTenantId:null},'sessions',2)]);
 const [row]=tenant.rows;
 assert.match(row.id,/^[a-f0-9]{64}$/);
 assert.equal(row.id,repeat.rows[0].id);
 assert.notEqual(row.id,platform.rows[0].id);
 assert.deepEqual({...row,id:rawId},{id:rawId,organization_id:undefined,organization:'A',account_name:'Authorized person',created_at:time,updated_at:null,aal:'aal2'});
 const serialized=JSON.stringify(tenant.rows);
 for(const excluded of [rawId,userId,'unneeded'])assert.ok(!serialized.includes(excluded));
 assert.ok(calls.some(call=>call.name==='p6_admin_sessions'&&call.args.p_tenant==='tenant-a'&&call.args.p_offset===100));
});

test('session selection and close retain the authorized server page and filters after reloading',()=>{
 const row={id:'a'.repeat(64)};
 const start=new URLSearchParams('page=2&table.admin-sessions.search=AAL2');
 const reopened=new URLSearchParams(mergeWorkspaceQuery(start,adminSessionsWorkspaceDefaults,{admin_session:row.id}));
 assert.equal(adminSessionSelection([row],reopened.getAll('admin_session')),row);
 for(const selections of [[row.id,row.id],[rawId],['b'.repeat(64)]])assert.equal(adminSessionSelection([row],selections),null);
 assert.equal(adminSessionSelection([],reopened.getAll('admin_session')),null);
 assert.equal(adminSessionSelection([row,row],reopened.getAll('admin_session')),null);
 assert.equal(mergeWorkspaceQuery(reopened,adminSessionsWorkspaceDefaults,{admin_session:''}),start.toString());
 const next=new URL(adminServerPageHref('/asteria/admin/sessions',reopened,3),'http://localhost');
 assert.equal(next.searchParams.get('page'),'3');
 assert.equal(next.searchParams.get('table.admin-sessions.search'),'AAL2');
 assert.equal(next.searchParams.has('admin_session'),false);
});

test('both mounted Admin scopes expose the same localized timestamps, assurance and unavailable state',()=>{
 for(const route of ['src/app/[orgId]/(protected)/admin/[section]/page.tsx','src/app/platform/admin/[section]/page.tsx'])assert.match(readFileSync(route,'utf8'),/<AdminRoute[^>]+section=\{section\}/);
 const page=readFileSync('src/components/admin/AdminWorkspace.tsx','utf8');
 assert.match(page,/isSessions&&!model\.unavailable\?adminSessionSelection\(model\.rows,sessionValues\):null/);
 assert.match(page,/isSessions&&sessionValues\.length>0&&!selectedSession&&<P6CoverageNotice/);
 assert.match(page,/isSessions\?sessionCopy\.back/);
 assert.equal(adminSessionValue('created_at',time,'EN'),'2026/11/14 · 12:34');
 assert.equal(adminSessionValue('created_at',time,'FR'),'14/11/2026 · 12:34');
 assert.equal(adminSessionValue('aal','AAL2','EN'),'AAL2 · MFA verified');
 assert.equal(adminSessionValue('aal','unknown','FR'),'Non renseigné');
 assert.equal(adminSessionValue('account_name',null,'EN'),'Authorized account · name unavailable in this page');
});
