import {dateDay} from '../business/calendar.ts';

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export type ObjectiveMeasurementCommand={
 requestId:string;measuredOn:string;measuredValue:number;confidencePercent:number;
 sourceReference:string;comment:string|null;
};

const object=(value:unknown):value is Record<string,unknown>=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const precise=(value:number,decimals:number)=>Number.isFinite(value)&&Number(value.toFixed(decimals))===value;

export function parseObjectiveMeasurementCommand(value:unknown,today=new Date().toISOString().slice(0,10)):ObjectiveMeasurementCommand{
 if(!object(value)||Object.keys(value).some(key=>!['requestId','measuredOn','measuredValue','confidencePercent','sourceReference','comment'].includes(key)))throw Error('PILOTAGE_MEASUREMENT_INVALID');
 const requestId=typeof value.requestId==='string'?value.requestId.trim().toLowerCase():'';
 const measuredOn=typeof value.measuredOn==='string'?value.measuredOn.trim():'';
 const measuredValue=value.measuredValue,confidencePercent=value.confidencePercent;
 const sourceReference=typeof value.sourceReference==='string'?value.sourceReference.trim():'';
 const comment=typeof value.comment==='string'?value.comment.trim()||null:value.comment===null?null:undefined;
 try{dateDay(measuredOn);dateDay(today);}catch{throw Error('PILOTAGE_MEASUREMENT_INVALID');}
 if(!uuid.test(requestId)||measuredOn>today||typeof measuredValue!=='number'||!precise(measuredValue,4)||Math.abs(measuredValue)>=100_000_000_000_000
  ||typeof confidencePercent!=='number'||!precise(confidencePercent,2)||confidencePercent<0||confidencePercent>100
  ||!sourceReference||sourceReference.length>200||comment===undefined||comment!==null&&comment.length>2000)throw Error('PILOTAGE_MEASUREMENT_INVALID');
 return {requestId,measuredOn,measuredValue,confidencePercent,sourceReference,comment};
}

export type ObjectiveMeasurementCommandResult={ok:true;id:string;objectiveId:string;date:string}|{ok:false;status:number;error:string};

type ObjectiveMeasurementCommandReadback=Readonly<{
 complete:unknown;total:unknown;items:readonly Readonly<{
  id:unknown;date:unknown;observed:unknown;confidence:unknown;sourceReference:unknown;comment:unknown;
 }>[];
}>;

export function objectiveMeasurementCommandOutcomeUncertain(result:ObjectiveMeasurementCommandResult){
 return !result.ok&&(result.status===408||result.status>=500||result.error==='PILOTAGE_MEASUREMENT_UNAVAILABLE');
}

/** A command receipt or a transport failure never closes the draft by itself.
 * The exact RLS-scoped objective history must expose the request id with the
 * same user-entered facts before the reading is attributed to this command. */
export function objectiveMeasurementCommandReadback(
 command:ObjectiveMeasurementCommand,
 history:ObjectiveMeasurementCommandReadback|null|undefined,
){
 if(history?.complete!==true||history.total!==1||!Array.isArray(history.items)||history.items.length!==1)return null;
 const row=history.items[0];
 return row?.id===command.requestId
  &&row.date===command.measuredOn
  &&row.observed===command.measuredValue
  &&row.confidence===command.confidencePercent
  &&row.sourceReference===command.sourceReference
  &&row.comment===command.comment?row:null;
}

const commandPath=(organization:string,objectiveId:string)=>'/api/organizations/'+encodeURIComponent(organization)+'/pilotage/objectives/'+encodeURIComponent(objectiveId)+'/measurements/record';

/** Deployment readiness is deliberately separate from WRITE authority. The
 * server flag stays false until the reviewed atomic RPC is installed. */
export async function objectiveMeasurementCommandAvailable(
 organization:string,objectiveId:string,request:typeof fetch=fetch,
):Promise<boolean>{
 try{
  const response=await request(commandPath(organization,objectiveId),{method:'GET',cache:'no-store',credentials:'same-origin'});
  if(!response.ok)return false;
  const body=await response.json().catch(()=>null) as {available?:unknown}|null;
  return body?.available===true;
 }catch{return false;}
}

export async function requestObjectiveMeasurementCommand(
 organization:string,objectiveId:string,command:ObjectiveMeasurementCommand,request:typeof fetch=fetch,
):Promise<ObjectiveMeasurementCommandResult>{
 try{
  const response=await request(commandPath(organization,objectiveId),{
   method:'POST',cache:'no-store',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(command),
  });
  const body=await response.json().catch(()=>null) as Record<string,unknown>|null;
  if(!response.ok)return {ok:false,status:response.status,error:typeof body?.error==='string'?body.error:'PILOTAGE_MEASUREMENT_UNAVAILABLE'};
  if(body?.ok!==true||body.id!==command.requestId||body.objectiveId!==objectiveId.toLowerCase()||body.date!==command.measuredOn)return {ok:false,status:503,error:'PILOTAGE_MEASUREMENT_UNAVAILABLE'};
  return {ok:true,id:body.id,objectiveId:body.objectiveId,date:body.date};
 }catch{return {ok:false,status:503,error:'PILOTAGE_MEASUREMENT_UNAVAILABLE'};}
}
