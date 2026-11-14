import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';
import { getProfileSecurityCopy } from '../../src/components/profile/profileSecurityCopy.ts';
import { migrateProfileSessionFilters, profileSessionInspection, profileSessionQueryDefaults, profileSessionTableKey, readProfileSession } from '../../src/lib/profile/profileSessionHistory.ts';
import * as profileWorkspaceSection from '../../src/lib/profile/profileWorkspaceSection.ts';
import { mergeWorkspaceQuery, readWorkspaceColumnFilters } from '../../src/lib/p6-ui/workspaceQuery.ts';
import { matchesColumnFilter } from '../../src/lib/p6-ui/columnFilters.ts';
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
 assert.equal(readProfileSession([row,row],original.getAll('profile_session')),null);
 for(const values of [[row.id,row.id],[session.id],['a'.repeat(64)]])assert.equal(readProfileSession(rows,values),null);
 const close=new URLSearchParams(mergeWorkspaceQuery(original,profileSessionQueryDefaults,{profile_session:''}));
 assert.equal(close.has('profile_session'),false);
 assert.equal(close.get('profile_section'),'security');
 assert.equal(close.get('table.profile-sessions.search'),'AAL2');
});

test('an open session stays dismissible without old data during refresh and resolves only against the new snapshot',()=>{
 const [row]=projectProfileSessions([session],null).rows;
 const snapshot={state:'ready',rows:[row]};
 assert.deepEqual(profileSessionInspection(snapshot,[row.id],false),{selected:row,showDrawer:true,missing:false});
 assert.deepEqual(profileSessionInspection(snapshot,[row.id],true),{selected:null,showDrawer:true,missing:false});
 const refreshed={...row,updated_at:'2026-10-29T15:00:00Z'};
 assert.deepEqual(profileSessionInspection({state:'ready',rows:[refreshed]},[row.id],false),
  {selected:refreshed,showDrawer:true,missing:false});
 assert.deepEqual(profileSessionInspection({state:'ready',rows:[]},[row.id],false),{selected:null,showDrawer:false,missing:true});
 for(const state of ['mfa-required','session-required','unavailable']){
  assert.deepEqual(profileSessionInspection({state,rows:[row]},[row.id],false),{selected:null,showDrawer:false,missing:false});
 }
});

test('the mounted history uses the guarded session snapshot, Golden detail, refresh and bilingual avatar',()=>{
 const source=(path:string)=>readFileSync(path,'utf8');
 const profile=source('src/components/profile/ProfileWorkspace.tsx');
 const read=source('src/lib/server/profile/readProfile.ts');
 const view=source('src/components/profile/ProfileSessionHistory.tsx');
 assert.match(read,/projectProfileSessions\(sessions\.data,sessions\.error\)/);
 assert.match(profile,/<ProfileSessionHistory history=\{model\.sessionHistory\}/);
 assert.match(view,/profileSessionInspection\(history,selection,refreshing\)/);
 assert.match(view,/startRefresh\(\(\)=>router\.refresh\(\)\)/);
 assert.equal(profileSessionTableKey,'profile-sessions');
 assert.match(view,/contextKey=\{profileSessionTableKey\}/);
 assert.match(view,/showDrawer&&<P6Drawer/);
 assert.match(view,/refreshing\?<p role="status" className="text-sm">\{copy\.refreshingSessions\}<\/p>:selected&&<P6PropertyGrid/);
 assert.match(view,/disabled=\{refreshing\} onClick=\{refreshHistory\}>\{copy\.refreshDetail\}/);
 assert.match(view,/previousHistory!==history&&!refreshing&&history\.state==='ready'/);
 assert.match(view,/history\.state==='mfa-required'\?<P6CoverageNotice/);
 assert.match(view,/history\.state==='session-required'\?<P6CoverageNotice/);
 assert.doesNotMatch(view,/fetch\(|signOut\(/);
 const fr=getProfileSecurityCopy('FR'),en=getProfileSecurityCopy('EN');
 assert.equal(fr.avatar.edit,'Modifier la photo');
 assert.equal(en.avatar.edit,'Edit photo');
 assert.equal(en.sessionDetails,'Session details');
 assert.equal(fr.refreshDetail,'Actualiser cette session');
 assert.equal(en.refreshDetail,'Refresh this session');
 assert.deepEqual(Object.keys(fr),Object.keys(en));
});

test('session filter links keep their results across FR/EN and reload, including the old translated values',()=>{
 const key=`table.${profileSessionTableKey}.filters`;
 const canonical={current:{values:['current','other']},aal:{text:'unknown'},created_at:{min:'2026-10-01'}};
 for (const [current,other,unknown] of [['Actuelle','Autre session','Non disponible'],['Current','Other session','Unavailable']]) {
  const query=new URLSearchParams({profile_section:'security',[key]:JSON.stringify({
   current:{values:[current,other,'current']},aal:{text:unknown},created_at:{min:'2026-10-01'},
  })});
  const serialized=query.get(key)!;
  const migrated=migrateProfileSessionFilters(serialized);
  assert.ok(migrated);
  query.set(key,migrated);
  const reloaded=new URLSearchParams(query.toString());
  const filters=readWorkspaceColumnFilters(reloaded.get(key)!,['current','aal','created_at']);
  assert.deepEqual(filters,canonical);
  assert.equal(migrateProfileSessionFilters(reloaded.get(key)!),null);
  assert.equal(matchesColumnFilter('current',{kind:'status'},filters.current),true);
  assert.equal(matchesColumnFilter('unknown',{kind:'status'},filters.aal),true);
  assert.equal(matchesColumnFilter('AAL2',{kind:'status'},filters.aal),false);
  assert.equal(reloaded.get('profile_section'),'security');
 }
 assert.equal(migrateProfileSessionFilters('malformed'),null);
 const view=readFileSync('src/components/profile/ProfileSessionHistory.tsx','utf8');
 assert.match(view,/params.get\(sessionFilterQueryKey\)!==legacyFilters/);
 assert.match(view,/value:row=>row.current\?'current':'other',displayValue:sessionLabel/);
 assert.match(view,/value:row=>row.aal\?\?'unknown',displayValue:assuranceLabel/);
 assert.match(view,/params.set\(sessionFilterQueryKey,migrated\)/);
});

test('the profile alias sends a private HTTP redirect after the same visible tenant check as the layout',async()=>{
 const script=ts.transpileModule(readFileSync(aliasRoute,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const getContext=(result:unknown)=>async()=>{if(result instanceof Error)throw result;return result;};
 let getUiContext=getContext(null);
 const NextResponse=Response;
 const modules:Record<string,unknown>={
  'next/server':{NextResponse},'@/lib/profile/profileWorkspaceSection':profileWorkspaceSection,
  '@/lib/server/auth/uiContext':{getUiContext:()=>getUiContext()},
 };
 const exports={} as {GET:(request:Request,context:{params:Promise<{orgId:string}>})=>Promise<Response>};
 new Function('require','exports',script)((id:string)=>modules[id],exports);
 const request=(orgId:string,search='')=>exports.GET(new Request(`http://localhost:3000/${orgId}/profil${search}`),{params:Promise.resolve({orgId})});
 assert.equal((await request('asteria')).headers.get('location'),'/login');
 getUiContext=getContext({tenants:[{id:'known-id',slug:'asteria'}]});
 assert.equal((await request('other')).headers.get('location'),'/access-denied?code=TENANT_DENIED');
 const result=await request('asteria','?profile_section=security&returnTo=https%3A%2F%2Fforeign.invalid');
 assert.equal(result.status,307);
 assert.equal(result.headers.get('location'),'/profile?profile_section=security');
 assert.equal(result.headers.get('cache-control'),'private, no-store');
 assert.equal(result.headers.get('vary'),'Cookie');
 assert.equal((await request('known-id','?profile_section=preferences')).headers.get('location'),'/profile?profile_section=preferences');
 assert.equal((await request('asteria','?profile_section=security&profile_section=security')).headers.get('location'),'/profile');
 getUiContext=getContext(Error('SOURCE_OF_TRUTH_UNAVAILABLE'));
 assert.equal((await request('asteria')).status,503);
});
