import {dateDay} from '../business/calendar.ts';
import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {pilotageRecordProjectIds} from './projectScope.ts';
import {pilotageRegisterFilterDate} from './registerDateFilter.ts';
import {objectiveMeasurementParameter} from './objectiveMeasurementHistory.ts';
import type {PilotageReportFinanceSource} from './reportFinanceSources.ts';

type Row=Record<string,unknown>;

export type PilotageReportObjectiveSource=Readonly<{
  id:string;
  measurementId:string;
  code:string;
  title:string;
  measuredOn:string;
  measuredValue:number;
  unit:string;
  projectId:string|null;
  sourceModule:string|null;
  sourcePeriod:string|null;
  href:string;
}>;

export type PilotageReportObjectiveSources=
  |Readonly<{state:'not_declared'|'unavailable'|'invalid_period'|'empty';items:readonly []}>
  |Readonly<{state:'available';items:readonly PilotageReportObjectiveSource[]}>;

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const returnFilterKeys=['pilotage_search','pilotage_status','pilotage_owner','pilotage_axis'] as const;

function record(value:unknown):Row{
  return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Row:{};
}

function id(value:unknown){
  return typeof value==='string'&&uuid.test(value)?value.toLowerCase():null;
}

function day(value:unknown){
  const candidate=typeof value==='string'?value.slice(0,10):'';
  try{return dateDay(candidate),candidate;}catch{return null;}
}

function active(row:Row){
  return row.archived_at===null||row.archived_at===undefined||row.archived_at==='';
}

function measurementUnit(row:Row){
  const direct=typeof row.source_unit==='string'?row.source_unit.trim():'';
  const snapshotValue=record(row.source_snapshot).unit;
  const snapshot=typeof snapshotValue==='string'?snapshotValue.trim():'';
  if(direct&&snapshot&&direct.toLocaleUpperCase()!==snapshot.toLocaleUpperCase())return {valid:false,unit:''};
  return {valid:true,unit:direct||snapshot};
}

export function pilotageReportUsesObjectives(report:unknown){
  const modules=record(report).source_modules;
  return Array.isArray(modules)&&modules.some(module=>{
    const key=typeof module==='string'?module.trim().toLowerCase():'';
    return key==='objectives'||key==='pilotage';
  });
}

function preserveReportFilters(target:URLSearchParams,search:Pick<URLSearchParams,'getAll'>|undefined,reportProjects:readonly string[]){
  if(!search)return;
  for(const key of returnFilterKeys){
    const values=search.getAll(key);
    if(values.length!==1)continue;
    const value=values[0].trim();
    if(value&&value.length<=200&&!/[\u0000-\u001f\u007f]/.test(value))target.set(key,value);
  }
  const dates=search.getAll('pilotage_end');
  const end=dates.length===1?pilotageRegisterFilterDate(dates[0]):null;
  if(end)target.set('pilotage_end',end);
  const layouts=search.getAll('pilotage_layout');
  if(layouts.length===1&&layouts[0]==='table')target.set('pilotage_layout','table');
  const scope=search.getAll('pilotage_project');
  const project=scope.length===1?id(scope[0]):null;
  if(project&&reportProjects.includes(project))target.set('pilotage_project',project);
}

/** Returns only objective measurements that are both uniquely attributable and
 * dated inside the persisted report period. Missing or capped source reads are
 * never presented as an empty or reconciled result. */
export function pilotageReportObjectiveSources(
  organization:string,
  report:unknown,
  objectives:readonly unknown[],
  measurements:readonly unknown[],
  complete:boolean,
  filterContext?:Pick<URLSearchParams,'getAll'>,
):PilotageReportObjectiveSources{
  const reportRow=record(report);
  if(!pilotageReportUsesObjectives(reportRow))return {state:'not_declared',items:[]};
  if(!complete)return {state:'unavailable',items:[]};
  const reportId=id(reportRow.id),start=day(reportRow.period_start),end=day(reportRow.period_end);
  if(!organization.trim()||!reportId||!start||!end||dateDay(start)>dateDay(end))return {state:'invalid_period',items:[]};

  const reportProjects=new Set(pilotageRecordProjectIds('reports',reportRow));
  const byId=new Map<string,Row[]>();
  for(const value of objectives){
    const row=record(value),objectiveId=id(row.id);
    if(!objectiveId||!active(row))continue;
    const matchesProject=reportProjects.size===0||pilotageRecordProjectIds('objectives',row).some(projectId=>reportProjects.has(projectId));
    if(!matchesProject)continue;
    byId.set(objectiveId,[...(byId.get(objectiveId)??[]),row]);
  }
  const uniqueObjectives=new Map([...byId].filter(([,rows])=>rows.length===1).map(([objectiveId,rows])=>[objectiveId,rows[0]]));
  const candidates=new Map<string,Array<{id:string;measuredOn:string;value:number;unit:string;unitValid:boolean;sourceModule:string|null;sourcePeriod:string|null}>>();
  const ambiguousObjectives=new Set<string>();
  const measurementOwners=new Map<string,string>();
  for(const value of measurements){
    const row=record(value),measurementId=id(row.id),objectiveId=id(row.objective_id),measuredOn=day(row.measured_on);
    const measuredValue=p6MeasuredNumber(row.measured_value);
    if(!measurementId||!objectiveId||!uniqueObjectives.has(objectiveId)||!measuredOn||measuredValue===null||measuredOn<start||measuredOn>end)continue;
    const firstOwner=measurementOwners.get(measurementId);
    if(firstOwner){ambiguousObjectives.add(firstOwner);ambiguousObjectives.add(objectiveId);continue;}
    measurementOwners.set(measurementId,objectiveId);
    const objective=uniqueObjectives.get(objectiveId)!;
    const sourceUnit=measurementUnit(row),objectiveUnit=String(objective.unit??'').trim();
    const unitValid=sourceUnit.valid&&(!sourceUnit.unit||!objectiveUnit||sourceUnit.unit.toLocaleUpperCase()===objectiveUnit.toLocaleUpperCase());
    const sourceModule=typeof row.source_module==='string'&&row.source_module.trim()?row.source_module.trim().toLowerCase():null;
    const sourcePeriod=typeof row.source_period==='string'&&/^\d{4}-(?:0[1-9]|1[0-2])$/.test(row.source_period)?row.source_period:null;
    candidates.set(objectiveId,[...(candidates.get(objectiveId)??[]),{id:measurementId,measuredOn,value:measuredValue,unit:sourceUnit.unit,unitValid,sourceModule,sourcePeriod}]);
  }

  const items=[...candidates].flatMap(([objectiveId,measurements])=>{
    if(ambiguousObjectives.has(objectiveId))return [];
    const latestDay=measurements.reduce((latest,item)=>item.measuredOn>latest?item.measuredOn:latest,'');
    const latest=measurements.filter(item=>item.measuredOn===latestDay);
    // The canonical table permits one objective measurement per day. A
    // projected duplicate is therefore not a version signal and stays hidden.
    if(latest.length!==1||!latest[0].unitValid)return [];
    const measurement=latest[0];
    const objective=uniqueObjectives.get(objectiveId);
    if(!objective)return [];
    const objectiveProjects=pilotageRecordProjectIds('objectives',objective);
    const projectId=objectiveProjects.length===1?objectiveProjects[0]:null;
    const query=new URLSearchParams({pilotage_objective:objectiveId,pilotage_origin:'report',pilotage_report:reportId,[objectiveMeasurementParameter]:measurement.id});
    const filters=new URLSearchParams();
    preserveReportFilters(filters,filterContext,[...reportProjects]);
    if(filters.size)query.set('pilotage_report_filters',filters.toString());
    return [{
      id:objectiveId,
      measurementId:measurement.id,
      code:String(objective.code??'').trim(),
      title:String(objective.title??'').trim(),
      measuredOn:measurement.measuredOn,
      measuredValue:measurement.value,
      unit:measurement.unit,
      projectId,
      sourceModule:measurement.sourceModule,
      sourcePeriod:measurement.sourcePeriod,
      href:`/${encodeURIComponent(organization)}/pilotage/objectifs?${query}`,
    }];
  }).sort((left,right)=>left.code.localeCompare(right.code)||left.title.localeCompare(right.title)||left.id.localeCompare(right.id));
  return items.length?{state:'available',items}:{state:'empty',items:[]};
}

/** A report may expose the exact Finance record behind a measured objective
 * only when the measurement declares Finance, one project and one source month,
 * and the already-authorized report projection resolves a single record. */
export function pilotageReportObjectiveFinanceProofHref(
  source:PilotageReportObjectiveSource,
  financeSources:readonly PilotageReportFinanceSource[],
):string|null{
  if(source.sourceModule!=='finance'||!source.projectId||!source.sourcePeriod)return null;
  const matches=financeSources.filter(item=>item.projectId===source.projectId&&item.periodStart.slice(0,7)===source.sourcePeriod);
  return matches.length===1?matches[0].href:null;
}

/** Reads the report origin carried by the objective link. Repeated or malformed
 * query parameters fail closed so an unrelated report cannot be reopened. */
export function readPilotageObjectiveReportOrigin(search:Pick<URLSearchParams,'getAll'>){
  const origins=search.getAll('pilotage_origin'),reports=search.getAll('pilotage_report');
  if(origins.length!==1||origins[0]!=='report'||reports.length!==1)return null;
  return id(reports[0]);
}

export function pilotageObjectiveReportReturnHref(organization:string,search:Pick<URLSearchParams,'getAll'>,report:unknown){
  const reportId=readPilotageObjectiveReportOrigin(search);
  const reportRow=record(report);
  if(!organization.trim()||!reportId||id(reportRow.id)!==reportId)return null;
  const query=new URLSearchParams({pilotage_report:reportId});
  const projects=pilotageRecordProjectIds('reports',reportRow);
  const filters=search.getAll('pilotage_report_filters');
  if(filters.length===1&&filters[0].length<=4096)preserveReportFilters(query,new URLSearchParams(filters[0]),projects);
  if(!search.getAll(objectiveMeasurementParameter).length&&projects.length===1)query.set('pilotage_project',projects[0]);
  return `/${encodeURIComponent(organization)}/pilotage/rapports?${query}`;
}
