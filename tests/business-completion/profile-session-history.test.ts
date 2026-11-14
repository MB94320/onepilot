import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { getProfileSecurityCopy } from '../../src/components/profile/profileSecurityCopy.ts';
import { profileSessionQueryDefaults, readProfileSession } from '../../src/lib/profile/profileSessionHistory.ts';
import * as profileWorkspaceSection from '../../src/lib/profile/profileWorkspaceSection.ts';
import { mergeWorkspaceQuery } from '../../src/lib/p6-ui/workspaceQuery.ts';
import { projectProfileSessions } from '../../src/lib/server/profile/projectProfileSessions.ts';

const session={id:'a1111111-1111-4111-8111-111111111111',created_at:'2026-10-29T14:34:00Z',updated_at:null,aal:'aal2',current:true};
const {profileAliasDestination}=profileWorkspaceSection;
const aliasRoute='src/app/[orgId]/(protected)/profil/route.ts';

test('sessions project only access-authorized fields and an opaque selection key',()=>{
 const projected=projectProfileSessions([{...session,access_token:'unexpected',ip:'unneeded'}],null);
 assert.equal(projected.state,'ready');
 assert.match(projected.rows[0].id,/^[a-f\d]{64}$/);
 assert.notEqual(projected.rows[0].id,session.id);
 assert.deepEqual({...projected.rows[0],id:session.id},{...session,aal:'AAL2'});
 assert.deepEqual(projectProfileSessions([{...session,id:session.id.toUpperCase(),aal:'future',created_at:'broken'}],null).rows,
  [{...projected.rows[0],aal:null,created_at:null}]);
 assert.deepEqual(projectProfileSessions([session,session],null),{state:'unavailable',rows:[]});
});

test('missing MFA, stale session, source error and successful empty remain distinct',()=>{
 assert.deepEqual(projectProfileSessions([session],{code:'42501',message:'MFA_REQUIRED'}),{state:'mfa-required',rows:[]});
 assert.deepEqual(projectProfileSessions([session],{code:'42501',message:'SESSION_REQUIRED'}),{state:'session-required',rows:[]});
 for(const error of [null,{code:'42501',message:'denied'},{code:'OTHER',message:'MFA_REQUIRED'}]){
  assert.deepEqual(projectProfileSessions(null,error),{state:'unavailable',rows:[]});
 }
 assert.deepEqual(projectProfileSessions([],null),{state:'ready',rows:[]});
});

test('the tenant alias forwards validated section context to the self route and a drawer survives reload only for a loaded row',()=>{
 const rows=projectProfileSessions([session],null).rows;
 const [row]=rows;
 const url=profileAliasDestination({profile_section:'security',profile_session:row.id,returnTo:'https://outside.invalid',orgId:'foreign'});
 assert.equal(url,`/profile?profile_section=security&profile_session=${row.id}`);
 assert.equal(profileAliasDestination({profile_section:'preferences'}),'/profile?profile_section=preferences');
 assert.equal(profileAliasDestination({profile_section:['security','security']}),'/profile');
 assert.equal(profileAliasDestination({profile_section:'security',profile_session:session.id}),'/profile?profile_section=security');
 const original=new URL(url,'http://localhost').searchParams;
 original.set('table.profile-sessions.search','AAL2');
 assert.equal(readProfileSession(rows,new URLSearchParams(original.toString()).getAll('profile_session')),row);
 assert.equal(readProfileSession([],original.getAll('profile_session')),null);
 for(const values of [[row.id,row.id],[session.id],['a'.repeat(64)]])assert.equal(readProfileSession(rows,values),null);
 const close=new URLSearchParams(mergeWorkspaceQuery(original,profileSessionQueryDefaults,{profile_session:''}));
 assert.equal(close.has('profile_session'),false);
 assert.equal(close.get('profile_section'),'security');
 assert.equal(close.get('table.profile-sessions.search'),'AAL2');
});

test('the mounted history uses the guarded session snapshot, Golden detail, refresh and bilingual avatar',()=>{
 const source=(path:string)=>readFileSync(path,'utf8');
 const profile=source('src/components/profile/ProfileWorkspace.tsx');
 const read=source('src/lib/server/profile/readProfile.ts');
 const view=source('src/components/profile/ProfileSessionHistory.tsx');
 assert.match(read,/projectProfileSessions\(sessions\.data,sessions\.error\)/);
 assert.match(profile,/<ProfileSessionHistory history=\{model\.sessionHistory\}/);
 assert.match(view,/history\.state==='ready'\?readProfileSession\(history\.rows,selection\):null/);
 assert.match(view,/startRefresh\(\(\)=>router\.refresh\(\)\)/);
 assert.match(view,/contextKey="profile-sessions"/);
 assert.match(view,/selected&&<P6Drawer/);
 assert.match(view,/history\.state==='mfa-required'\?<P6CoverageNotice/);
 assert.match(view,/history\.state==='session-required'\?<P6CoverageNotice/);
 assert.doesNotMatch(view,/fetch\(|signOut\(/);
 const fr=getProfileSecurityCopy('FR'),en=getProfileSecurityCopy('EN');
 assert.equal(fr.avatar.edit,'Modifier la photo');
 assert.equal(en.avatar.edit,'Edit photo');
 assert.equal(en.sessionDetails,'Session details');
 assert.deepEqual(Object.keys(fr),Object.keys(en));
});

test('the profile alias sends a private HTTP redirect after the same visible tenant check as the layout',async()=>{
 const script=ts.transpileModule(readFileSync(aliasRoute,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const getContext=(result:unknown)=>async()=>{if(result instanceof Error)throw result;return result;};
 let getUiContext=getContext(null);
 const NextResponse=Object.assign(function(body:BodyInit|null,init:ResponseInit){return new Response(body,init);},{
  redirect(url:URL|string,init:ResponseInit={}){const headers=new Headers(init.headers);headers.set('Location',String(url));return new Response(null,{...init,headers});},
 });
 const modules:Record<string,unknown>={
  'next/server':{NextResponse},'@/lib/profile/profileWorkspaceSection':profileWorkspaceSection,
  '@/lib/server/auth/uiContext':{getUiContext:()=>getUiContext()},
 };
 const exports={} as {GET:(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>};
 new Function('require','exports',script)((id:string)=>modules[id],exports);
 const request=(orgId:string,search='')=>exports.GET(new Request(`http://localhost:3000/${orgId}/profil${search}`),{params:Promise.resolve({orgId})});
 assert.equal((await request('asteria')).headers.get('location'),'http://localhost:3000/login');
 getUiContext=getContext({tenants:[{id:'known-id',slug:'asteria'}]});
 assert.equal((await request('other')).headers.get('location'),'http://localhost:3000/access-denied?code=TENANT_DENIED');
 const result=await request('asteria','?profile_section=security&returnTo=https%3A%2F%2Fforeign.invalid');
 assert.equal(result.status,307);
 assert.equal(result.headers.get('location'),'http://localhost:3000/profile?profile_section=security');
 assert.equal(result.headers.get('cache-control'),'private, no-store');
 assert.equal(result.headers.get('vary'),'Cookie');
 assert.equal((await request('known-id','?profile_section=preferences')).headers.get('location'),'http://localhost:3000/profile?profile_section=preferences');
 assert.equal((await request('asteria','?profile_section=security&profile_section=security')).headers.get('location'),'http://localhost:3000/profile');
 getUiContext=getContext(Error('SOURCE_OF_TRUTH_UNAVAILABLE'));
 assert.equal((await request('asteria')).status,503);
});
