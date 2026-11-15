import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ptfChapters,ptfEditableFields,ptfMissingFields,comparePtfContent} from '../../src/lib/business/ptf.ts';
import {businessCommandModules,validateBusinessCommand} from '../../src/lib/business/command.ts';
test('PTF has the eleven requested chapters, including every identification field',()=>{
 assert.deepEqual(ptfChapters.map(c=>c.id),['identification','context','references','technical','organization','resources','planning','quality','management','financial','conditions']);
 assert.equal(ptfChapters[0].fields.length,9);
 assert.equal(new Set(ptfChapters.flatMap(c=>c.fields).map(f=>f.key)).size,ptfChapters.flatMap(c=>c.fields).length);
});
test('every field has guidance, rationale, example, source, required metadata and object link',()=>{
 for(const c of ptfChapters)for(const f of c.fields){for(const key of ['label','what','why','example','source','linkedObject'] as const)assert.ok(f[key].trim(),`${c.id}/${f.key}/${key}`);assert.equal(typeof f.required,'boolean');}
});
test('identity, signatures and canonical prices cannot be edited as free text',()=>{
 for(const key of ['reference','client','opportunity','author','verifier','approver','amount','currency','validity'])assert.equal(ptfEditableFields.some(f=>f.key===key),false);
 const sql=readFileSync(new URL('../../supabase/migrations/20261012095833_p6one_ptf_guided_versions.sql',import.meta.url),'utf8');
 const whitelist=sql.split('e.key<>ALL(ARRAY[')[1].split(']))')[0];
 assert.deepEqual([...whitelist.matchAll(/'([^']+)'/g)].map(m=>m[1]).sort(),ptfEditableFields.map(f=>f.key).sort());
});
test('incomplete draft stays incomplete; examples never become a default',()=>{
 assert.equal(ptfMissingFields({}).length,7);assert.equal(ptfMissingFields({object:'  '}).length,7);
 const complete=Object.fromEntries(ptfEditableFields.filter(f=>f.required).map(f=>[f.key,'Fixture explicitement saisie']));assert.equal(ptfMissingFields(complete).length,0);
});
test('version comparison uses canonical fields and does not mutate snapshots',()=>{
 const before=Object.freeze({object:'Version A',scope:'Lot A'}),after=Object.freeze({object:'Version B',scope:'Lot A'});
 assert.deepEqual(comparePtfContent(before,after),[{key:'object',label:'Objet de la proposition',before:'Version A',after:'Version B'}]);
});
test('PTF actions are backend-capability gated and retain canonical form/tenant boundaries',()=>{
 const docs=readFileSync(new URL('../../src/components/p6/P6CommercialDocuments.tsx',import.meta.url),'utf8');
 const editor=readFileSync(new URL('../../src/components/p6/P6PtfSheet.tsx',import.meta.url),'utf8');
 const route=readFileSync(new URL('../../src/app/api/organizations/[orgId]/business/route.ts',import.meta.url),'utf8');
 assert.match(docs,/ptfEnabled\?/);assert.match(editor,/P6BusinessForm/);assert.match(editor,/revision:selected\.revision/);
 assert.match(editor,/setLockedVersion\(structuredClone\(selected\)\)/);assert.match(editor,/\(editing\|\|pending\)&&lockedVersion\?lockedVersion/);
 assert.match(route,/sameOriginBusinessRequest/);assert.match(route,/p_tenant:tenant.id/);assert.doesNotMatch(editor,/service_role|localStorage/);
});
test('PTF commands use Commerce scope and do not allow actor or tenant substitution',()=>{
 const body={operation:'CREATE_PTF',targetId:'11111111-1111-4111-8111-111111111111',requestId:'22222222-2222-4222-8222-222222222222',payload:{},reason:'Fixture locale'};
 assert.equal(validateBusinessCommand(body).operation,'CREATE_PTF');assert.deepEqual(businessCommandModules('APPROVE_PTF',{}),['commerce']);
 assert.throws(()=>validateBusinessCommand({...body,actorId:'invented'}),/VALIDATION_ERROR/);assert.throws(()=>validateBusinessCommand({...body,tenantId:'invented'}),/VALIDATION_ERROR/);
});
test('PTF creation reloads the latest page, while edits and decisions retain the current page',()=>{
 const editor=readFileSync(new URL('../../src/components/p6/P6PtfSheet.tsx',import.meta.url),'utf8');
 const execute=editor.slice(editor.indexOf('async function execute('),editor.indexOf('function readonlyValue('));
 assert.match(editor,/queryKey:\[\.\.\.ptfQueryKey,offset\]/);
 assert.match(execute,/const createsVersion=operation==='CREATE_PTF'\|\|operation==='CREATE_PTF_VERSION';\s*if\(createsVersion\)await queryClient\.invalidateQueries\(\{queryKey:ptfQueryKey,refetchType:'none'\}\);\s*onHistoryChange\(\{offset:createsVersion\?0:offset,versionId:result\.id,compareId:createsVersion\?null:compareId\}\);/);
 assert.equal(execute.match(/onHistoryChange\(/g)?.length,1);
 assert.match(execute,/if\(!createsVersion\|\|offset===0\)await query\.refetch\(\);/);
 assert.match(editor,/const matchingVersions=selectedId\?data\?\.versions\.filter\(v=>v\.id===selectedId\):undefined;/);
 assert.match(editor,/selectedId\?matchingVersions\?\.length===1\?matchingVersions\[0\]:undefined:data\?\.versions\[0\]/);
});
