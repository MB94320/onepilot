import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sanitizeProjectMutationPatch} from '../../src/lib/projects/projectMutationContract.ts';
import {projectRiskMatchesMatrixCell,readProjectRiskMatrixCell} from '../../src/lib/projects/projectRiskMatrixSelection.ts';
import {readProjectDetailContext,projectDetailQuery} from '../../src/lib/projects/projectDetailNavigation.ts';

test('risk API uses canonical integer 1–4 scale, residual unknown is nullable',()=>{
 for(const value of [1,2,3,4])assert.equal(sanitizeProjectMutationPatch('project_risks',{probability:value,impact:value,residual_probability:value,residual_impact:value}).ok,true);
 for(const value of [0,5,2.5,'3',null])assert.equal(sanitizeProjectMutationPatch('project_risks',{probability:value}).ok,false);
 assert.equal(sanitizeProjectMutationPatch('project_risks',{residual_probability:null,residual_impact:null}).ok,true);
 assert.equal(sanitizeProjectMutationPatch('project_risks',{organization_id:'foreign'}).ok,false);
});

test('shared risk form and matrix preserve residual uncertainty and real milestone date',()=>{
 const form=readFileSync('src/components/projects/ProjectEntityForm.tsx','utf8');
 const line=form.split('\n').find(line=>line.trimStart().startsWith('project_risks:'))!;
 assert.equal((line.match(/min:1,max:4/g)||[]).length,4);
 assert.doesNotMatch(line,/max:5/);assert.match(line,/Impact coût \(€\)/);
 assert.match(form,/field\("actual_date","Date réelle"/);
 const matrix=readFileSync('src/components/projects/ProjectRiskMatrix.tsx','utf8');
 assert.match(matrix,/projectRiskMatchesMatrixCell\(risk,cell\)/);
 assert.match(matrix,/jamais assimilés à zéro/);
 assert.match(matrix,/P6WorkflowSelector/);
});

test('a risk cell filters its exact authorized rows and survives a detail round-trip',()=>{
 const query=new URLSearchParams('view=quality&q=Vendor&scopeStatus=open');
 const selected=new URLSearchParams(projectDetailQuery(query,{riskExposure:'residual',riskCell:'2-3'}));
 const cell=readProjectDetailContext(selected).riskMatrixCell;
 assert.deepEqual(cell,{exposure:'residual',probability:2,impact:3});
 assert.ok(cell);
 const risks=[
  {id:'visible',probability:3,impact:2,residual_probability:2,residual_impact:3},
  {id:'equal-score',probability:2,impact:3,residual_probability:3,residual_impact:2},
  {id:'unknown',probability:2,impact:3,residual_probability:null,residual_impact:null},
  {id:'archived',archived_at:'2026-11-12',residual_probability:2,residual_impact:3},
 ];
 assert.deepEqual(risks.filter(risk=>projectRiskMatchesMatrixCell(risk,cell)).map(risk=>risk.id),['visible']);
 assert.equal(readProjectRiskMatrixCell('residual','5-3'),null);
 assert.equal(readProjectRiskMatrixCell('unknown','2-3'),null);
 const opened=new URLSearchParams(projectDetailQuery(selected,{qualityTable:'project_risks',qualityRecord:'visible'}));
 const closed=new URLSearchParams(projectDetailQuery(opened,{qualityTable:'',qualityRecord:'',qualityAction:''}));
 assert.deepEqual(readProjectDetailContext(closed).riskMatrixCell,cell);
 assert.equal(closed.get('q'),'Vendor');
 const page=readFileSync('src/components/projects/ProjectDetailPage.tsx','utf8');
 assert.match(page,/riskCell\?scopedRisks\.filter\(\(row:AnyRow\)=>projectRiskMatchesMatrixCell\(row,riskCell\)\):scopedRisks/);
 assert.match(page,/onSelectCell=\{selectRiskCell\}/);
 assert.match(page,/onView=\{row=>openQualityRecord\('project_risks',row\)\}/);
 assert.match(page,/rows=\{riskRegisterRows\}/);
 const matrix=readFileSync('src/components/projects/ProjectRiskMatrix.tsx','utf8');
 assert.match(matrix,/onSelectCell&&cellCount>0/);
 assert.match(matrix,/aria-pressed=\{selected\} onClick=\{\(\)=>onSelectCell\(cell\)\}/);
});
