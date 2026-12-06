import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {recruitmentCopy} from '../../src/lib/hr/resourceRecruitmentCopy.ts';
import {recruitmentAnalytics,recruitmentAssessmentFields,recruitmentGateLabels,recruitmentStageLabels,type RecruitmentRecord} from '../../src/lib/hr/resourceRecruitment.ts';
import {formatP6Date,formatP6DateTime} from '../../src/lib/p6-ui/formatters.ts';

test('recruitment stage titles, interview sections and generated analytics follow the canonical locale',()=>{
  const fr=recruitmentCopy('FR');
  const en=recruitmentCopy('EN');
  assert.equal(en.t(recruitmentStageLabels.contracted),'Contract linked');
  assert.equal(fr.t(recruitmentStageLabels.contracted),'Contrat rattaché');
  const titles=[...Object.values(recruitmentStageLabels),...Object.values(recruitmentGateLabels),
    ...Object.values(recruitmentAssessmentFields).flatMap(fields=>fields.map(field=>field.label))];
  assert.deepEqual(titles.filter(title=>en.t(title)===title),['NOGO']);
  const rows=[{id:'one',stage:'contracted',source:'Candidatures'},{id:'two',stage:'legacy',source:null}] as RecruitmentRecord[];
  const result=recruitmentAnalytics(rows,{locale:en.locale,label:en.t});
  assert.equal(result.pipeline.find(row=>row.name==='Start')?.value,1);
  assert.equal(result.pipeline.find(row=>row.name==='Unspecified or historical stage')?.value,1);
  assert.deepEqual(result.sources,[{name:'Candidatures',value:1},{name:'Not specified',value:1}]);
});

test('record dates and server timestamps follow locale with canonical storage values',()=>{
  const date='2026-12-06';
  const instant='2026-12-06T15:40:00Z';
  assert.equal(formatP6Date(date,recruitmentCopy('FR')),'06/12/2026');
  assert.equal(formatP6Date(date,recruitmentCopy('EN')),'2026/12/06');
  assert.equal(formatP6DateTime(instant,recruitmentCopy('EN')),'2026/12/06 · 15:40');
});

test('the recruitment route retains confidential access and localizes the existing form and workspace',()=>{
  const route=readFileSync('src/app/[orgId]/(protected)/rh/recrutement/page.tsx','utf8');
  assert.match(route,/ResourceDomainLayout params=\{props\.params\} confidential exportSubmodule="recrutement"/);
  const page=readFileSync('src/components/hr/ResourceRecruitmentPage.tsx','utf8');
  assert.match(page,/recruitmentCopy\(useP6SelectorLanguage\(\)\)/);
  assert.match(page,/recruitmentAlerts\(row,iso\)\.map\(t\)/);
  assert.match(page,/scopeStage:'recruit_stage'/);
  const editor=readFileSync('src/components/hr/ResourceRecruitmentEditor.tsx','utf8');
  assert.match(editor,/recruitmentCopy\(useP6SelectorLanguage\(\)\)/);
  assert.match(editor,/p_command:actualAction,p_values:values/);
  assert.match(editor,/formatP6DateTime\(String\(item.at\?\?''\),\{locale\}\)/);
});
