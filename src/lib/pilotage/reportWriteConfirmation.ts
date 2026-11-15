export const pilotageReportConfirmationColumns = 'id,title,report_type,frequency,status,owner_name,period_start,period_end,reliability_percent,executive_summary,decisions,recommended_actions';

export type PilotageReportWriteFields = Readonly<{
  title:string;
  report_type:string;
  frequency:string;
  status:string;
  owner_name:string|null;
  period_start:string|null;
  period_end:string|null;
  reliability_percent:number;
  executive_summary:string|null;
  decisions:string|null;
  recommended_actions:string|null;
}>;

export type PendingPilotageReportWrite = Readonly<{
  id:string;
  organizationId:string;
  fields:PilotageReportWriteFields;
}>;

const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?value:
  typeof value==='string'&&value.trim()!==''&&Number.isFinite(Number(value))?Number(value):null;

/** A write response is not sufficient evidence. The RLS-scoped row must carry
 * the exact submitted report facts before the editor can discard its draft. */
export function pilotageReportWriteConfirmed(expected:PendingPilotageReportWrite,row:unknown) {
  if(!row||typeof row!=='object'||Array.isArray(row))return false;
  const value=row as Record<string,unknown>;
  if(value.id!==expected.id)return false;
  return (Object.keys(expected.fields) as (keyof PilotageReportWriteFields)[]).every(key=>
    key==='reliability_percent'?number(value[key])===expected.fields[key]:value[key]===expected.fields[key]);
}
