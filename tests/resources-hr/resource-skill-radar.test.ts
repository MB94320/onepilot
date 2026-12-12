import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resourceSkillRadar,resourceSkillRadarDefaultComparison,resourceSkillRadarDefaultSeries,resourceSkillRadarDrillDown,resourceSkillRadarProjectScope,resourceSkillRadarView} from '../../src/lib/hr/resourceSkillRadar.ts';
import {resourceSkillRadarCopy} from '../../src/components/hr/resourceSkillRadarCopy.ts';
import {mergeWorkspaceQuery} from '../../src/lib/p6-ui/workspaceQuery.ts';
const catalog=[{id:'a',family:'Engineering',category:'Automation'},{id:'b',family:'Delivery',category:'Quality'},{id:'same-name-other-id',family:'Other'}];
const needs=[{id:'need',project_id:'project',title:'Need',staffing_status:'open',end_date:'2027-03-31'}];
const links=[{staffing_need_id:'need',canonical_skill_id:'a',required_level:3}];
const attested={id:'one',employee_id:'person',canonical_skill_id:'a',current_level:0,target_level:4,validation_status:'manager_validated',validated_at:'2026-10-01',validated_by_employee_id:'independent',valid_until:'2027-06-30'};
test('radar keeps N0, unknown, declarations and independent validation distinct at the need horizon',()=>{
 const result=resourceSkillRadar({catalog,needs,links,rows:[attested,{...attested,id:'two',employee_id:'other',current_level:4,validation_status:'declared'},{...attested,id:'three',employee_id:'expired',current_level:3,valid_until:'2027-01-01'}],asOf:'2026-10-27'});
 assert.equal(result[0].current,0);assert.equal(result[0].target,4);assert.equal(result[0].required,3);
 assert.equal(result[0].currentCount,1);assert.equal(result[0].unvalidated,2);assert.equal(result[0].requiredCount,1);
 assert.equal(result[0].recorded,2.33);assert.equal(result[0].recordedCount,3);
 assert.equal(resourceSkillRadar({catalog,needs,links,rows:[{...attested,validation_status:'declared'}],asOf:'2026-10-27'})[0].current,null);
});
test('conflicting canonical pairs are unavailable; archived rows and unrelated IDs never contribute',()=>{
 const result=resourceSkillRadar({catalog,needs,links,rows:[attested,{...attested,id:'conflict',current_level:4},{...attested,id:'archived',employee_id:'archived',archived_at:'2026-10-26'},{...attested,id:'unmapped',employee_id:'unknown',canonical_skill_id:'missing'}],asOf:'2026-10-27'});
 assert.equal(result[0].current,null);assert.equal(result[0].target,null);assert.equal(result[0].conflicts,1);assert.equal(result[0].observations,1);
});
test('project/chapter scopes and requirement-only axes do not borrow other projects or invent a population',()=>{
 const result=resourceSkillRadar({catalog,needs:[...needs,{...needs[0],id:'other',project_id:'other'}],links:[...links,{staffing_need_id:'other',canonical_skill_id:'b',required_level:4}],projectId:'project',chapter:'Engineering',dimension:'category',rows:[],asOf:'2026-10-27'});
 assert.equal(result.length,1);assert.equal(result[0].axis,'Automation');assert.equal(result[0].observations,0);assert.equal(result[0].current,null);assert.equal(result[0].required,3);
});

test('the global detail retains catalogue axes without observations and proves coverage on a common population',()=>{
 const rows=[{...attested,current_level:3,self_assessed_level:0},{...attested,id:'two',employee_id:'other',current_level:4,self_assessed_level:2,validation_status:'declared'}];
 const axes=resourceSkillRadar({catalog,rows,needs,links,dimension:'skill',includeCatalog:true,population:2,asOf:'2026-10-27'});
 const a=axes.find(axis=>axis.id==='a')!;
 assert.equal(a.declared,1); assert.equal(a.current,3); assert.equal(a.gap,0);
 assert.equal(a.expected,2); assert.equal(a.comparable,1); assert.equal(a.coverage,50);
 const unobserved=axes.find(axis=>axis.id==='same-name-other-id')!;
 assert.equal(unobserved.declared,null); assert.equal(unobserved.current,null); assert.equal(unobserved.coverage,null);
});

test('le radar préfère un niveau déclaré mesuré et sélectionne une autre source si la déclaration est vide',()=>{
 const keys=['declared','current','target'] as const;
 assert.equal(resourceSkillRadarDefaultSeries(keys,[{declared:null,current:1},{current:0},{current:3}]),'current');
 assert.equal(resourceSkillRadarDefaultSeries(keys,[{declared:0,current:1},{declared:1,current:3},{declared:2,current:4}]),'declared');
 assert.equal(resourceSkillRadarDefaultSeries(keys,[{declared:null,target:0}]),'target');
 assert.equal(resourceSkillRadarDefaultSeries(keys,[{declared:null,current:null}]),'declared');
});

test('only detailed skill axes carry the exact catalogue identifier into the active workflow',()=>{
 const radar=readFileSync('src/components/hr/ResourceSkillRadarPanel.tsx','utf8');
 const axes=resourceSkillRadar({catalog,rows:[attested],needs,links,dimension:'skill',includeCatalog:true});
 assert.equal(axes.find(axis=>axis.id==='a')?.id,attested.canonical_skill_id);
 assert.match(radar,/actions=\{dimension==='skill'&&onOpenSkill\?row=><P6Button onClick=\{\(\)=>onOpenSkill\(row.id\)\}/);
});

test('radar chapter and subchapter drill-down are URL-backed and retain the existing project and people scope',()=>{
 const defaults={radar_dimension:'family',radar_chapter:'all',radar_subchapter:'all',radar_page:'0',radar_detail:'0'};
 const start=new URLSearchParams('radar_project=project&resource=person&radar_page=2');
 const intoChapter=resourceSkillRadarDrillDown('family','Engineering','all');
 assert.ok(intoChapter);
 const chapter=new URLSearchParams(mergeWorkspaceQuery(start,defaults,intoChapter));
 assert.equal(chapter.get('radar_dimension'),'category');
 assert.equal(chapter.get('radar_chapter'),'Engineering');
 assert.equal(chapter.get('radar_page'),'0');
 const intoSubchapter=resourceSkillRadarDrillDown('category','Automation','Engineering');
 assert.ok(intoSubchapter);
 const skill=new URLSearchParams(mergeWorkspaceQuery(chapter,defaults,intoSubchapter));
 assert.equal(skill.get('radar_dimension'),'skill');
 assert.equal(skill.get('radar_chapter'),'Engineering');
 assert.equal(skill.get('radar_subchapter'),'Automation');
 assert.equal(skill.get('radar_detail'),'1');
 assert.equal(skill.get('resource'),'person');
 assert.equal(skill.get('radar_project'),'project');
 assert.equal(resourceSkillRadarDrillDown('skill','a','Engineering'),null);
 assert.equal(resourceSkillRadarDrillDown('category','Automation','all'),null);
});

test('a project with no readable open needs never falls back to all projects implicitly',()=>{
 const closed={...needs[0],project_id:'closed',staffing_status:'closed'};
 assert.deepEqual(resourceSkillRadarProjectScope('project',[...needs,closed],true),{projects:['project'],available:true});
 for(const project of ['closed','foreign'])assert.equal(resourceSkillRadarProjectScope(project,[...needs,closed],true).available,false);
 assert.deepEqual(resourceSkillRadarProjectScope('project',needs,false),{projects:[],available:false});
 assert.deepEqual(resourceSkillRadarProjectScope('all',needs,false),{projects:[],available:true});
 const panel=readFileSync('src/components/hr/ResourceSkillRadarPanel.tsx','utf8');
 assert.match(panel,/projectAvailable\?resourceSkillRadar/);
 assert.match(panel,/!projectAvailable&&<P6CoverageNotice/);
 assert.ok(panel.includes('onSelect={selectAxis?row=>selectAxis(row.id):undefined}'));
 assert.ok(panel.includes('plotData.length>=3&&p6RadarComplete'));
 assert.match(panel,/radarUnavailableTitle[^\n]+onClick=\{showBars\}/);
 assert.match(panel,/onClick=\{\(\)=>openAxis\(row\.id\)\}/);
 assert.match(panel,/<P6ChartCard[^>]+width="full"[^>]+canExport=\{cap\.canExport\}/);
 assert.equal(resourceSkillRadarCopy(true).series.required,'Staffing requirement');
 assert.equal(resourceSkillRadarCopy(false).columns.coverage,'Couverture prouvée (%)');
 assert.deepEqual(Object.keys(resourceSkillRadarCopy(true)),Object.keys(resourceSkillRadarCopy(false)));
});


test('a single validated N1 against required N2 is shown as a project comparison',()=>{
 const axes=resourceSkillRadar({catalog,rows:[{...attested,current_level:1}],needs,links:[{...links[0],required_level:2}],projectId:'project',dimension:'skill',asOf:'2026-11-25'});
 assert.equal(axes.length,1);
 assert.deepEqual([axes[0].current,axes[0].required,axes[0].gap],[1,2,1]);
 const panel=readFileSync('src/components/hr/ResourceSkillRadarPanel.tsx','utf8');
 assert.match(panel,/compareRequirement\?item\.key==='current'\|\|item\.key==='required'/);
 assert.equal(resourceSkillRadarView('auto','project',false),'bar');
});

test('the historical radar opens on the global scope and explicit selections are preserved',()=>{
 assert.equal(resourceSkillRadarView('auto','all',false),'radar');
 assert.equal(resourceSkillRadarView('auto','project',true),'radar');
 assert.equal(resourceSkillRadarView('radar','project',false),'radar');
 assert.equal(resourceSkillRadarView('bar','all',true),'bar');
});

test('exact staffing comparison exposes the selected levels and keeps missing observations unknown',()=>{
 const scope={catalog,needs,links,projectId:'project',includeCatalog:true,dimension:'skill' as const,asOf:'2026-10-27'};
 const measured=resourceSkillRadar({...scope,rows:[{...attested,current_level:1}]})[0];
 const missing=resourceSkillRadar({...scope,rows:[]})[0];
 assert.deepEqual([measured.current,measured.required,measured.gap],[1,3,2]);
 assert.deepEqual([missing.current,missing.required,missing.gap],[null,3,null]);
 const panel=readFileSync('src/components/hr/ResourceSkillRadarPanel.tsx','utf8');
 assert.ok(panel.includes("['current','required','gap'] as const"));
 assert.ok(panel.includes('label:copy.series[key]'));
 assert.ok(panel.includes('...levelColumns,...sourceColumns'));
 assert.ok(panel.indexOf('aria-label={copy.seriesLegend}')<panel.indexOf('<GoldenFilterPanel title={copy.visualization}'));
 assert.ok(panel.includes("need,'needs',new URLSearchParams()"));
});

test('automatic radar compares real series only when they share three supported axes',()=>{
 const observations=[
  {current:0,declared:1,initial:0,target:3},
  {current:1,declared:null,initial:1,target:3},
  {current:2,declared:3,initial:2,target:null},
  {current:null,declared:4,initial:2,target:3},
 ];
 assert.deepEqual(resourceSkillRadarDefaultComparison('current',['declared','initial','target'],observations),['current','initial']);
 assert.equal(resourceSkillRadarDefaultComparison('current',['declared'],observations),null);
 assert.deepEqual(resourceSkillRadarDefaultComparison('current',['declared'],[...observations,{current:2,declared:0}]),['current','declared']);
});
