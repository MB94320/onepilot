export const pilotageReportDraftSourceKeys=['commerce','projects','resources','quality','finance','objectives'] as const;
export type PilotageReportDraftSourceKey=typeof pilotageReportDraftSourceKeys[number];
export type PilotageReportDraftSourceState='complete'|'empty'|'partial'|'unavailable';
export type PilotageReportDraftSource={key:PilotageReportDraftSourceKey;source:string;count:number;state:PilotageReportDraftSourceState};

export function pilotageReportDraftCoverage(input:{
 unavailableSources:readonly string[];cappedSources:readonly string[];
 counts:Readonly<Record<PilotageReportDraftSourceKey,number>>;
}):PilotageReportDraftSource[]{
 const sources:Readonly<Record<PilotageReportDraftSourceKey,string>>={
  commerce:'commercial_opportunities',projects:'project_projects',resources:'project_staffing_project_overview',
  quality:'project_risks',finance:'project_financial_periods',objectives:'pilotage_objectives',
 };
 const unavailable=new Set(input.unavailableSources),capped=new Set(input.cappedSources);
 return pilotageReportDraftSourceKeys.map(key=>{
  const source=sources[key],count=Math.max(0,Math.trunc(input.counts[key]));
  const state:PilotageReportDraftSourceState=unavailable.has(source)?'unavailable':capped.has(source)?'partial':count===0?'empty':'complete';
  return {key,source,count,state};
 });
}

export type PilotageReportEmptyState='empty'|'filtered'|'unavailable';
export function pilotageReportEmptyState(sourceState:'complete'|'partial'|'unavailable',filtered:boolean,visibleCount:number):PilotageReportEmptyState|null{
 if(visibleCount>0)return null;
 if(sourceState!=='complete')return 'unavailable';
 return filtered?'filtered':'empty';
}
