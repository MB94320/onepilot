import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {projectDetailQuery,projectDetailViewUpdate,projectQualityDetailSelection,readProjectDetailContext} from '../../src/lib/projects/projectDetailNavigation.ts';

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

test('a risk opens only inside the selected risk register and closes when leaving Quality',()=>{
 const params=new URLSearchParams('view=quality&q=vendor&scopeStatus=open&riskExposure=residual&riskCell=2-3&qualityTable=project_risks&qualityRecord=risk-a&qualityAction=action-a');
 const context=readProjectDetailContext(params);
 const risk={id:'risk-a'},other={id:'risk-b'};
 assert.deepEqual(projectQualityDetailSelection(context,[risk,other],[other]),{requested:true,row:null});
 assert.deepEqual(projectQualityDetailSelection(context,[],[risk,other]),{requested:true,row:risk});
 assert.deepEqual(projectQualityDetailSelection({...context,view:'planning'},[],[risk]),{requested:false,row:null});
 const next=new URLSearchParams(projectDetailQuery(params,projectDetailViewUpdate('planning')));
 const refreshed=readProjectDetailContext(next);
 assert.equal(refreshed.view,'planning');
 assert.equal(refreshed.qualityRecord,'');
 assert.equal(refreshed.qualityAction,'');
 assert.equal(refreshed.search,'vendor');
 assert.equal(refreshed.status,'open');
 assert.deepEqual(refreshed.riskMatrixCell,{exposure:'residual',probability:2,impact:3});
 const quality=readProjectDetailContext(new URLSearchParams(projectDetailQuery(next,projectDetailViewUpdate('quality'))));
 assert.deepEqual(projectQualityDetailSelection(quality,[],[risk]),{requested:false,row:null});
});

test('Project resolves the URL selection from the authorized canonical read and fails closed',()=>{
 const page=readFileSync(new URL('../../src/components/projects/ProjectDetailPage.tsx',import.meta.url),'utf8');
 assert.match(page,/const qualityRows=context\.qualityTable==='project_nonconformities'\?data\.nonconformities:[\s\S]*?data\.actions:\[\]/);
 assert.match(page,/const qualityContext=projectDeliverableRequested\?\{\.\.\.context,qualityRecord:''\}:context/);
 assert.match(page,/projectQualityDetailSelection<AnyRow>\(qualityContext,qualityRows,riskRegisterRows\)/);
 assert.match(page,/const setTab=\(view:TabKey\)=>replaceContext\(\{\.\.\.projectDetailViewUpdate\(view\),\s*\.\.\.\(view==='planning'\|\|view==='architecture'\?\{\}:\{\[projectDependencyFromKey\]:''\}\),\s*\}\)/);
 assert.match(page,/replaceContext\(\{view:'quality',qualityTable:table,qualityRecord:String\(row\.id\),qualityAction:'',projectDeliverable:''\}\)/);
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
