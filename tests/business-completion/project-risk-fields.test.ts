import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {sanitizeProjectMutationPatch} from '../../src/lib/projects/projectMutationContract.ts';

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
 assert.match(matrix,/residual \? risk.residual_probability : risk.probability/);
 assert.match(matrix,/jamais assimilés à zéro/);
 assert.match(matrix,/P6WorkflowSelector/);
});
