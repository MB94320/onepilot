import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import {getPilotageReportsCopy} from '../../src/components/pilotage/pilotageReportsCopy.ts';
import * as history from '../../src/lib/pilotage/objectiveMeasurementHistory.ts';
import * as projectScope from '../../src/lib/pilotage/projectScope.ts';
import {pilotageReportFinanceSourceCoverage} from '../../src/lib/pilotage/reportFinanceSources.ts';
import {
  pilotageObjectiveReportReturnHref,
  pilotageReportObjectiveFinanceProofHref,
  pilotageReportObjectiveSources,
  pilotageReportUsesObjectives,
  readPilotageObjectiveReportOrigin,
} from '../../src/lib/pilotage/reportObjectiveSources.ts';

const reportId='11111111-1111-4111-8111-111111111111';
const objectiveId='22222222-2222-4222-8222-222222222222';
const otherObjectiveId='33333333-3333-4333-8333-333333333333';
const projectId='44444444-4444-4444-8444-444444444444';
const otherProjectId='55555555-5555-4555-8555-555555555555';
const measurementId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';

const report={
  id:reportId,period_start:'2026-10-01',period_end:'2026-10-31',source_modules:['objectives'],
  scope_filter:{project_id:projectId},
};
const objective={id:objectiveId,code:'OBJ-01',title:'Marge',unit:'%',source_module:'projects',source_entity_id:projectId,archived_at:null};

test('a report opens the latest attributable measured objective in its exact period',()=>{
  const result=pilotageReportObjectiveSources('ASTERIA',report,[
    objective,
    {id:otherObjectiveId,code:'OBJ-02',title:'Other project',source_module:'projects',source_entity_id:otherProjectId},
  ],[
    {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',objective_id:objectiveId,measured_on:'2026-09-30',measured_value:7},
    {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',objective_id:objectiveId,measured_on:'2026-10-07T12:00:00Z',measured_value:8},
    {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',objective_id:objectiveId,measured_on:'2026-10-21',measured_value:9.5,source_snapshot:{unit:'%'}},
    {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',objective_id:objectiveId,measured_on:'2026-11-01',measured_value:10},
    {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5',objective_id:otherObjectiveId,measured_on:'2026-10-12',measured_value:2},
  ],true);
  assert.equal(result.state,'available');
  if(result.state!=='available')return;
  assert.deepEqual(result.items.map(item=>[item.id,item.measuredOn,item.measuredValue]),[[objectiveId,'2026-10-21',9.5]]);
  assert.equal(result.items[0].unit,'%');
  assert.equal(result.items[0].measurementId,measurementId);
  assert.equal(result.items[0].href,`/ASTERIA/pilotage/objectifs?pilotage_objective=${objectiveId}&pilotage_origin=report&pilotage_report=${reportId}&pilotage_measurement=${measurementId}`);
  assert.equal(pilotageObjectiveReportReturnHref('ASTERIA',new URL(result.items[0].href,'http://localhost').searchParams,report),
    `/ASTERIA/pilotage/rapports?pilotage_report=${reportId}`);
});

test('source declaration, complete coverage and a valid period are mandatory',()=>{
  assert.equal(pilotageReportUsesObjectives({...report,source_modules:['finance']}),false);
  assert.equal(pilotageReportUsesObjectives({...report,source_modules:['PILOTAGE']}),true);
  assert.equal(pilotageReportObjectiveSources('ASTERIA',{...report,source_modules:['finance']},[objective],[],true).state,'not_declared');
  assert.equal(pilotageReportObjectiveSources('ASTERIA',report,[objective],[],false).state,'unavailable');
  assert.equal(pilotageReportObjectiveSources('ASTERIA',{...report,period_end:'2026-09-30'},[objective],[],true).state,'invalid_period');
  assert.equal(pilotageReportObjectiveSources('ASTERIA',{...report,id:'invalid'},[objective],[],true).state,'invalid_period');
});

test('ambiguous objectives and measurements fail closed instead of inventing attribution',()=>{
  const measurement={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',objective_id:objectiveId,measured_on:'2026-10-21',measured_value:9.5,source_snapshot:{unit:'%'}};
  assert.equal(pilotageReportObjectiveSources('ASTERIA',report,[objective,{...objective,title:'Duplicate'}],[measurement],true).state,'empty');
  assert.equal(pilotageReportObjectiveSources('ASTERIA',report,[objective],[measurement,{...measurement,measured_value:11}],true).state,'empty');
  assert.equal(pilotageReportObjectiveSources('ASTERIA',report,[objective],[measurement,{...measurement,id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4',measured_value:11}],true).state,'empty');
  assert.equal(pilotageReportObjectiveSources('ASTERIA',report,[objective],[{...measurement,measured_value:null}],true).state,'empty');
});

test('measurement units are attested by the source snapshot and mismatches fail closed',()=>{
  const base={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',objective_id:objectiveId,measured_on:'2026-10-21',measured_value:9.5};
  const unattested=pilotageReportObjectiveSources('ASTERIA',report,[objective],[base],true);
  assert.equal(unattested.state,'available');
  if(unattested.state==='available')assert.equal(unattested.items[0].unit,'');
  assert.equal(pilotageReportObjectiveSources('ASTERIA',report,[objective],[{...base,source_snapshot:{unit:'EUR'}}],true).state,'empty');
  const matching=pilotageReportObjectiveSources('ASTERIA',report,[objective],[{...base,source_unit:'%',source_snapshot:{unit:'%'}}],true);
  assert.equal(matching.state,'available');
  if(matching.state==='available')assert.equal(matching.items[0].unit,'%');
});

test('a measured objective opens one exact dated Finance proof from the governed report projection',()=>{
  const linkedReport={...report,source_modules:['objectives','finance']};
  const measured=pilotageReportObjectiveSources('ASTERIA',linkedReport,[objective],[{
    id:measurementId,objective_id:objectiveId,measured_on:'2026-10-21',measured_value:9.5,
    source_module:'Finance',source_period:'2026-10',source_snapshot:{unit:'%'},
  }],true);
  assert.equal(measured.state,'available');
  if(measured.state!=='available')return;
  const [source]=measured.items;
  assert.deepEqual([source.projectId,source.sourceModule,source.sourcePeriod],[projectId,'finance','2026-10']);
  const period={id:'66666666-6666-4666-8666-666666666666',project_id:projectId,period_start:'2026-10-01',period_end:'2026-10-31',archived_at:null};
  const finance=pilotageReportFinanceSourceCoverage('ASTERIA',linkedReport,[projectId],[period],true);
  assert.equal(finance.state,'available');
  if(finance.state!=='available')return;
  const href=pilotageReportObjectiveFinanceProofHref(source,finance.items);
  assert.equal(href,finance.items[0].href);
  const url=new URL(href!,'https://p6one.invalid');
  assert.equal(url.searchParams.get('finance_record'),period.id);
  assert.equal(url.searchParams.get('finance_report_origin'),reportId);
  assert.equal(url.searchParams.get('finance_report_project'),projectId);
  assert.equal(pilotageReportObjectiveFinanceProofHref({...source,sourceModule:'projects'},finance.items),null);
  assert.equal(pilotageReportObjectiveFinanceProofHref({...source,sourcePeriod:null},finance.items),null);
  assert.equal(pilotageReportObjectiveFinanceProofHref({...source,projectId:null},finance.items),null);
  const duplicate=pilotageReportFinanceSourceCoverage('ASTERIA',linkedReport,[projectId],[period,{...period,id:otherObjectiveId}],true);
  assert.equal(duplicate.state,'available');
  if(duplicate.state==='available')assert.equal(pilotageReportObjectiveFinanceProofHref(source,duplicate.items),null);
  assert.equal(pilotageReportObjectiveFinanceProofHref(source,[{...finance.items[0],projectId:otherProjectId}]),null);
});

test('the objective returns only to the exact report origin carried by a single valid query',()=>{
  const valid=new URLSearchParams({pilotage_origin:'report',pilotage_report:reportId});
  assert.equal(readPilotageObjectiveReportOrigin(valid),reportId);
  assert.equal(pilotageObjectiveReportReturnHref('ASTERIA',valid,report),`/ASTERIA/pilotage/rapports?pilotage_report=${reportId}&pilotage_project=${projectId}`);
  assert.equal(pilotageObjectiveReportReturnHref('ASTERIA',valid,{...report,id:otherObjectiveId}),null);
  assert.equal(pilotageObjectiveReportReturnHref('ASTERIA',valid,{...report,scope_filter:{project_ids:[projectId,otherProjectId]}}),`/ASTERIA/pilotage/rapports?pilotage_report=${reportId}`);
  assert.equal(readPilotageObjectiveReportOrigin(new URLSearchParams(`pilotage_origin=report&pilotage_report=${reportId}&pilotage_report=${reportId}`)),null);
  assert.equal(readPilotageObjectiveReportOrigin(new URLSearchParams({pilotage_origin:'executive',pilotage_report:reportId})),null);
  assert.equal(pilotageObjectiveReportReturnHref('ASTERIA',new URLSearchParams({pilotage_origin:'report',pilotage_report:'invalid'}),report),null);
});

test('the governed round trip preserves only unambiguous report filters',()=>{
  const context=new URLSearchParams({
    pilotage_search:'margin review',pilotage_owner:'Finance',pilotage_axis:'report-type:executive',pilotage_end:'2026-10-31',pilotage_layout:'table',pilotage_project:projectId,returnTo:'https://example.com',
  });
  context.append('pilotage_status','published');
  context.append('pilotage_status','review');
  const measurement={id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3',objective_id:objectiveId,measured_on:'2026-10-21',measured_value:9.5};
  const sources=pilotageReportObjectiveSources('ASTERIA',report,[objective],[measurement],true,context);
  assert.equal(sources.state,'available');
  if(sources.state!=='available')return;
  const objectiveUrl=new URL(sources.items[0].href,'http://localhost');
  const sourceFilters=new URLSearchParams(objectiveUrl.searchParams.get('pilotage_report_filters')??'');
  assert.equal(sourceFilters.get('pilotage_search'),'margin review');
  assert.equal(sourceFilters.get('pilotage_owner'),'Finance');
  assert.equal(sourceFilters.get('pilotage_axis'),'report-type:executive');
  assert.equal(sourceFilters.get('pilotage_end'),'2026-10-31');
  assert.equal(sourceFilters.get('pilotage_layout'),'table');
  assert.equal(sourceFilters.get('pilotage_project'),projectId);
  assert.equal(sourceFilters.has('pilotage_status'),false);
  assert.equal(sourceFilters.has('returnTo'),false);
  assert.equal(objectiveUrl.searchParams.has('pilotage_search'),false);
  assert.equal(objectiveUrl.searchParams.has('pilotage_axis'),false);
  const returning=new URLSearchParams(objectiveUrl.searchParams);
  returning.set('pilotage_search','objective filter');
  const reportUrl=new URL(pilotageObjectiveReportReturnHref('ASTERIA',returning,report)!,'http://localhost');
  assert.equal(reportUrl.searchParams.get('pilotage_report'),reportId);
  assert.equal(reportUrl.searchParams.get('pilotage_project'),projectId);
  assert.equal(reportUrl.searchParams.get('pilotage_search'),'margin review');
  assert.equal(reportUrl.searchParams.get('pilotage_owner'),'Finance');
  assert.equal(reportUrl.searchParams.get('pilotage_axis'),'report-type:executive');
  assert.equal(reportUrl.searchParams.get('pilotage_end'),'2026-10-31');
  assert.equal(reportUrl.searchParams.get('pilotage_layout'),'table');
  assert.equal(reportUrl.searchParams.has('returnTo'),false);
  sourceFilters.set('pilotage_project',otherProjectId);
  returning.set('pilotage_report_filters',sourceFilters.toString());
  const wrongScopeReturn=new URL(pilotageObjectiveReportReturnHref('ASTERIA',returning,report)!,'http://localhost');
  assert.equal(wrongScopeReturn.searchParams.has('pilotage_project'),false);
});

test('the requested measurement selects only one exact canonical read result',()=>{
  const {objectiveMeasurementSelection,objectiveMeasurementHistory,objectiveMeasurementSourceRow}=history;
  const selection=(query:string)=>objectiveMeasurementSelection(new URLSearchParams(query));
  assert.deepEqual(selection(''),{requested:false,id:null});
  assert.deepEqual(selection('pilotage_measurement=bad'),{requested:true,id:null});
  assert.deepEqual(selection(`pilotage_measurement=${measurementId}&pilotage_measurement=${measurementId}`),{requested:true,id:null});
  assert.deepEqual(selection(`pilotage_measurement=${measurementId.toUpperCase()}`),{requested:true,id:measurementId});
  const row={id:measurementId,measured_on:'2026-10-21',measured_value:0};
  const archive=objectiveMeasurementHistory([row],1);
  assert.equal(objectiveMeasurementSourceRow(archive,measurementId)?.observed,0);
  assert.equal(objectiveMeasurementSourceRow(archive,otherObjectiveId),null);
  assert.equal(objectiveMeasurementSourceRow({...archive,complete:false},measurementId),null);
  assert.equal(objectiveMeasurementSourceRow({...archive,items:[...archive.items,...archive.items]},measurementId),null);
});

test('the GET serves an exact authorized measurement independently of the bounded history',async()=>{
  const routePath='src/app/api/organizations/[orgId]/pilotage/objectives/[objectiveId]/measurements/route.ts';
  const javascript=ts.transpileModule(readFileSync(routePath,'utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  }).outputText;
  const reads:Array<{table:string;filters:Record<string,string|null>;limit?:number}>=[];
  let allowed=true;
  const makeQuery=(table:string)=>{
    const read:{table:string;filters:Record<string,string|null>;limit?:number}={table,filters:{}};
    reads.push(read);
    const query={
      select:()=>query,eq:(key:string,value:string)=>{read.filters[key]=value;return query;},
      is:(key:string,value:null)=>{read.filters[key]=value;return query;},order:()=>query,
      limit:(limit:number)=>{read.limit=limit;return Promise.resolve({data:[],count:101,error:null});},
      maybeSingle:async()=>({data:table==='project_projects'?{id:projectId}:table==='pilotage_objectives'?objective:
        read.filters.id===measurementId?{id:measurementId,measured_on:'2025-05-10',measured_value:0}:null,error:null}),
    };
    return query;
  };
  const dependencies:Record<string,unknown>={
    'next/server':{NextResponse:{json:Response.json}},
    '@/lib/pilotage/authorization':{pilotageReadAuthority:async()=>{if(!allowed)throw Error('PILOTAGE_READ_DENIED');return {organizationId:'tenant-a'};}},
    '@/lib/pilotage/objectiveMeasurementHistory':history,
    '@/lib/pilotage/projectScope':projectScope,
    '@/lib/server/auth/uiContext':{getUiContext:async()=>({allowedModules:['projects']})},
    '@/lib/supabase/server':{createClient:async()=>({from:makeQuery})},
  };
  const route={} as {GET:(request:Request,context:{params:Promise<{orgId:string;objectiveId:string}>})=>Promise<Response>};
  new Function('require','exports',javascript)((key:string)=>dependencies[key],route);
  const run=(query='')=>route.GET(new Request('http://localhost/measurements?'+query),{params:Promise.resolve({orgId:'asteria',objectiveId})});
  const standard=await run();
  assert.equal((await standard.json()).total,101);
  assert.equal(reads.at(-1)?.limit,100);
  const linked=await run(`pilotage_project=${projectId}&pilotage_measurement=${measurementId}`);
  assert.equal(linked.status,200);
  assert.equal(linked.headers.get('cache-control'),'private, no-store');
  assert.equal(history.objectiveMeasurementSourceRow(await linked.json(),measurementId)?.date,'2025-05-10');
  assert.deepEqual(reads.at(-1),{table:'pilotage_objective_measurements',filters:{organization_id:'tenant-a',objective_id:objectiveId,id:measurementId}});
  assert.equal((await run('pilotage_measurement='+otherObjectiveId)).status,404);
  const count=reads.length;
  assert.equal((await run(`pilotage_measurement=${measurementId}&pilotage_measurement=${measurementId}`)).status,400);
  allowed=false;
  assert.equal((await run('pilotage_measurement='+measurementId)).status,403);
  assert.equal(reads.length,count);
});

test('the Reports and Objectives drawers expose the governed round trip in FR and EN',()=>{
  const page=readFileSync('src/components/pilotage/PilotageModulePage.tsx','utf8');
  assert.match(page,/pilotageReportObjectiveSources\(orgId,selectedInScope,data\?\.objectives\?\?\[\],data\?\.objectiveMeasurements\?\?\[\],objectiveHistoryCoverage\.complete,searchParams\)/);
  assert.match(page,/focus\.mode==='objectives'\|\|focus\.mode==='reports'/);
  assert.match(page,/read\('pilotage_objective_measurements',\{archived:false,order:'measured_on',objectiveIds\}\)/);
  assert.match(page,/selectedReportObjectiveSources\.state==='unavailable'/);
  assert.match(page,/pilotageReportObjectiveFinanceProofHref\(source,selectedReportFinanceCoverage\.state==='available'\?selectedReportFinanceCoverage\.items:\[\]\)/);
  assert.match(page,/reportCopy\.detail\.objectiveFinanceProofAction/);
  assert.match(page,/objectiveOriginSources\.items\.some\(source=>source\.id===selectedInScope\.id\)/);
  assert.match(page,/objectiveReportReturnHref && <Link href=\{objectiveReportReturnHref\}/);
  assert.match(page,/prefetch=\{false\}/);
  const fr=getPilotageReportsCopy('FR'),en=getPilotageReportsCopy('EN');
  assert.equal(fr.detail.objectiveSources,'Objectifs mesurés sur la période');
  assert.equal(en.detail.objectiveSources,'Objectives measured in the period');
  assert.equal(fr.detail.backToSourceReport,'Retour au rapport source');
  assert.equal(en.detail.backToSourceReport,'Back to source report');
  assert.equal(fr.detail.objectiveFinanceProofAction,'Ouvrir la preuve Finance datée');
  assert.equal(en.detail.objectiveFinanceProofAction,'Open dated Finance evidence');
});
