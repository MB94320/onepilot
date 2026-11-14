import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {projectDetailQuery,readProjectDetailContext} from '../../src/lib/projects/projectDetailNavigation.ts';

test('quality record and linked action survive F5 without losing Project filters',()=>{
 const current=new URLSearchParams('view=quality&q=atlas&scopeStatus=open&qualityTable=project_nonconformities&qualityRecord=nc-1&qualityAction=action-1');
 const context=readProjectDetailContext(current);
 assert.deepEqual({table:context.qualityTable,record:context.qualityRecord,action:context.qualityAction},{table:'project_nonconformities',record:'nc-1',action:'action-1'});
 const back=new URLSearchParams(projectDetailQuery(current,{qualityAction:''}));
 assert.equal(back.get('qualityRecord'),'nc-1');
 assert.equal(back.get('q'),'atlas');
 assert.equal(back.get('scopeStatus'),'open');
 assert.equal(back.has('qualityAction'),false);
});

test('an invalid or incomplete quality context cannot reopen a cached record',()=>{
 assert.deepEqual(readProjectDetailContext(new URLSearchParams('qualityTable=unknown&qualityRecord=nc-1&qualityAction=action-1')).qualityRecord,'');
 assert.deepEqual(readProjectDetailContext(new URLSearchParams('qualityAction=action-1')).qualityAction,'');
});

test('Project resolves the URL selection from the authorized canonical read and fails closed',()=>{
 const page=readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx',import.meta.url),'utf8');
 assert.match(page,/const qualityRows=context\.qualityTable==='project_risks'\?data\.risks:[\s\S]*?data\.actions:\[\]/);
 assert.match(page,/qualityRows\.find\(\(row:AnyRow\)=>String\(row\.id\)===context\.qualityRecord\)/);
 assert.match(page,/replaceContext\(\{view:'quality',qualityTable:table,qualityRecord:String\(row\.id\),qualityAction:''\}\)/);
 assert.match(page,/selectedActionId=\{context\.qualityAction\}/);
 assert.match(page,/Objet Qualité non accessible/);
 assert.doesNotMatch(page,/setQualityViewing/);
});

test('linked action navigation uses the authorized Quality query and returns to its parent record',()=>{
 const form=readFileSync(new URL('../../src/components/quality/CanonicalQualityRecordForm.tsx',import.meta.url),'utf8');
 assert.match(form,/linkedActions\.find\(action=>String\(action\.id\)===requestedActionId\)/);
 assert.match(form,/const openAction=\(action:Row\)=>\{\s*if\(action\.id&&onSelectedActionIdChange\)\{onSelectedActionIdChange\(String\(action\.id\)\);return;\}\s*setActionEditor\(action\);/);
 assert.match(form,/const closeAction=\(\)=>\{setActionEditor\(null\);onSelectedActionIdChange\?\.\(''\);\}/);
 assert.match(form,/Action liée non accessible/);
 assert.match(form,/Aucune donnée en cache n’est affichée/);
});
