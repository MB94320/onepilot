import {commerceRecordId} from '../business/commerceContinuity.ts';
import {dateDay} from '../business/calendar.ts';
import {billingBdfReference, billingBlReference} from './billingBlAcceptance.ts';
import type {BillingDraftKind} from './billingDraftRead.ts';

export const billingRegisterQueryKey = (actorId:string|undefined, organizationId:string, kind:BillingDraftKind) =>
  ['finance-billing-register',actorId,organizationId,kind] as const;

const monetaryCents = /^\d{1,19}$/;
const monthKey = /^\d{4}-(0[1-9]|1[0-2])$/;
const statuses = ['draft', 'issued', 'unavailable'] as const;
type RegisterStatus = typeof statuses[number];
const lifecycleStatuses=['cancelled','archived'] as const;

type BillingRegisterLine = {lineNumber:number; projectId?:string; orderId?:string; lotLabel?:string; totalCents:string};
export type BillingRegisterDocument = {
  id:string; kind:BillingDraftKind; version:number; clientId:string; projectId?:string;
  currency:string; createdAt:string; periodStart?:string; periodEnd?:string; observations?:string;
  status:RegisterStatus; reference?:string; issuedAt?:string; totalCents?:string; lines:BillingRegisterLine[];
  relatedDeliveryReferences?:string[]; relatedOrderReferences?:string[]; lifecycleStatus?:typeof lifecycleStatuses[number];
};
export type BillingRegisterPage = {rows:BillingRegisterDocument[]; nextCursor:string|null};

export function billingRegisterError(code: string | undefined) {
  if (code==='PGRST202'||code==='42883') return 'unavailable';
  if (code==='42501'||code==='PGRST301') return 'restricted';
  if (code==='54000') return 'bounded';
  if (code==='22023') return 'cursor';
  return 'failed';
}

export function readBillingRegisterPage(value: unknown, kind: BillingDraftKind, limit: number, after: string|null): BillingRegisterPage {
  function invalid():never {throw new Error('BILLING_REGISTER_RESPONSE_INVALID');}
  function record(value:unknown) {
    return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:invalid();
  }
  function id(value:unknown) {return commerceRecordId(value)??invalid();}
  function optionalText(value:unknown) {return value===undefined?undefined:typeof value==='string'?value:invalid();}
  function optionalId(value:unknown) {return value===undefined?undefined:id(value);}
  function optionalCents(value:unknown) {
    return value===undefined?undefined:typeof value==='string'&&monetaryCents.test(value)?value:invalid();
  }
  function optionalDay(value:unknown) {
    if (value===undefined) return undefined;
    if (typeof value!=='string') return invalid();
    try {dateDay(value);} catch {return invalid();}
    return value;
  }
  function timestamp(value:unknown) {
    return typeof value==='string'&&Number.isFinite(Date.parse(value))?value:invalid();
  }
  const response=record(value);
  if (!Array.isArray(response.rows)||response.rows.length>limit) invalid();
  const seen=new Set<string>();
  const rows=response.rows.map((value):BillingRegisterDocument=>{
    const row=record(value);
    const rowId=id(row.id);
    const status=statuses.find(status=>status===row.status);
    const lifecycleStatus=lifecycleStatuses.find(status=>status===row.lifecycleStatus);
    if (row.kind!==kind||rowId===after||seen.has(rowId)||!status||typeof row.version!=='number'
      ||!Number.isSafeInteger(row.version)||row.version<1||typeof row.currency!=='string'||!(/^[A-Z]{3}$/.test(row.currency))
      ||!Array.isArray(row.lines)||row.lines.length>200
      ||(row.lifecycleStatus!==undefined&&(!lifecycleStatus||status!=='issued'))) invalid();
    seen.add(rowId);
    const reference=optionalText(row.reference);
    const issuedAt=row.issuedAt===undefined?undefined:timestamp(row.issuedAt);
    const validReference=reference&&(kind==='bl'?billingBlReference(reference):billingBdfReference(reference))===reference;
    if (status==='issued' ? !validReference||!issuedAt : reference!==undefined||issuedAt!==undefined) invalid();
    const lines=row.lines.map((value,index):BillingRegisterLine=>{
      const line=record(value);
      if (line.lineNumber!==index+1) invalid();
      return {lineNumber:index+1,projectId:optionalId(line.projectId),orderId:optionalId(line.orderId),
        lotLabel:optionalText(line.lotLabel),totalCents:optionalCents(line.totalCents)??invalid()};
    });
    let relatedDeliveryReferences:string[]|undefined;
    if(row.relatedDeliveryReferences!==undefined) {
      const references=row.relatedDeliveryReferences;
      if(kind!=='bdf'||status!=='issued'||!Array.isArray(references)||references.length>lines.length) return invalid();
      relatedDeliveryReferences=references.map(reference=>
        typeof reference==='string'&&billingBlReference(reference)===reference?reference:invalid());
      if(new Set(relatedDeliveryReferences).size!==relatedDeliveryReferences.length) invalid();
    }
    let relatedOrderReferences:string[]|undefined;
    if (row.relatedOrderReferences!==undefined) {
      const references=row.relatedOrderReferences;
      const linkedOrders=new Set(lines.flatMap(line=>line.orderId?[line.orderId]:[]));
      if (!Array.isArray(references)||references.length>linkedOrders.size) return invalid();
      relatedOrderReferences=references.map(reference=>
        typeof reference==='string'&&reference.trim().length>0?reference:invalid());
      if (new Set(relatedOrderReferences).size!==relatedOrderReferences.length) invalid();
    }
    const totalCents=optionalCents(row.totalCents);
    const periodStart=optionalDay(row.periodStart),periodEnd=optionalDay(row.periodEnd);
    if ((periodStart===undefined)!==(periodEnd===undefined)||periodStart&&periodEnd&&periodEnd<periodStart) invalid();
    if (lines.length
      ? totalCents===undefined||lines.reduce((sum,line)=>sum+BigInt(line.totalCents),BigInt(0))!==BigInt(totalCents)
      : totalCents!==undefined) invalid();
    return {id:rowId,kind,version:row.version,clientId:id(row.clientId),projectId:optionalId(row.projectId),
      currency:row.currency,createdAt:timestamp(row.createdAt),periodStart,periodEnd,
      observations:optionalText(row.observations),status,reference,issuedAt,totalCents,lines,relatedDeliveryReferences,relatedOrderReferences,...(lifecycleStatus?{lifecycleStatus}:{})};
  });
  const nextCursor=response.nextCursor===null?null:id(response.nextCursor);
  if (nextCursor!==null&&(rows.length!==limit||rows.at(-1)?.id!==nextCursor)) invalid();
  return {rows,nextCursor};
}

/** Exact issued-summary contract. Never fall back to the author register or
 * synthesize creation dates and line details from the frozen issue summary. */
export type BillingSupervisionDocument = Omit<BillingRegisterDocument,
  'createdAt' | 'lines' | 'observations' | 'status' | 'reference' | 'issuedAt' | 'totalCents' | 'relatedDeliveryReferences' | 'relatedOrderReferences'> & {
  createdAt?: never; lines: []; observations?: never; relatedDeliveryReferences?: never; relatedOrderReferences?: never;
  status: 'issued'; reference: string; issuedAt: string; totalCents: string;
};

export function readBillingSupervisionPage(value: unknown, kind: BillingDraftKind, limit: number, after: string|null) {
  function invalid():never {throw new Error('BILLING_REGISTER_RESPONSE_INVALID');}
  function record(value:unknown) {
    return value!==null&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:invalid();
  }
  function optionalDay(value:unknown) {
    if (value===undefined) return undefined;
    if (typeof value!=='string') return invalid();
    try {dateDay(value);} catch {return invalid();}
    return value;
  }
  const response=record(value);
  if (!Array.isArray(response.rows)||response.rows.length>limit) invalid();
  const ids=new Set<string>();
  const rows=response.rows.map((value):BillingSupervisionDocument=>{
    const row=record(value);
    const id=commerceRecordId(row.id);
    const clientId=commerceRecordId(row.clientId);
    const projectId=row.projectId===undefined?undefined:commerceRecordId(row.projectId);
    const reference=typeof row.reference==='string'?(kind==='bl'?billingBlReference(row.reference):billingBdfReference(row.reference)):null;
    const periodStart=optionalDay(row.periodStart),periodEnd=optionalDay(row.periodEnd);
    const lifecycleStatus=lifecycleStatuses.find(status=>status===row.lifecycleStatus);
    if (!id||id===after||ids.has(id)||!clientId||projectId===null||row.kind!==kind||row.status!=='issued'
      ||(row.lifecycleStatus!==undefined&&!lifecycleStatus)
      ||row.lines!==undefined||row.createdAt!==undefined||row.observations!==undefined||row.relatedDeliveryReferences!==undefined||row.relatedOrderReferences!==undefined
      ||typeof row.version!=='number'||!Number.isSafeInteger(row.version)||row.version<1
      ||typeof row.currency!=='string'||!(/^[A-Z]{3}$/.test(row.currency))||!reference||reference!==row.reference
      ||typeof row.issuedAt!=='string'||!Number.isFinite(Date.parse(row.issuedAt))
      ||typeof row.totalCents!=='string'||!monetaryCents.test(row.totalCents)
      ||(periodStart===undefined)!==(periodEnd===undefined)||periodStart&&periodEnd&&periodEnd<periodStart) invalid();
    ids.add(id);
    return {id,kind,version:row.version,clientId,projectId,currency:row.currency,periodStart,periodEnd,
      status:'issued',reference,issuedAt:row.issuedAt,totalCents:row.totalCents,lines:[],...(lifecycleStatus?{lifecycleStatus}:{})};
  });
  const nextCursor=response.nextCursor===null?null:commerceRecordId(response.nextCursor)??invalid();
  if (nextCursor!==null&&(rows.length!==limit||rows.at(-1)?.id!==nextCursor)) invalid();
  return {rows,nextCursor};
}

export type BillingRegisterRow = BillingRegisterDocument | BillingSupervisionDocument;

export function billingRegisterProjectIds(document:BillingRegisterRow) {
  return [...new Set([document.projectId,...document.lines.map(line=>line.projectId)]
    .filter((id):id is string=>id!==undefined))];
}

export function matchesBillingRegisterScope(document:BillingRegisterRow,{projectId,month,year}:{
  projectId?:string;month?:string;year?:string;
}) {
  if (projectId&&!billingRegisterProjectIds(document).includes(projectId)) return false;
  const target=month&&monthKey.test(month)?month:year&&/^\d{4}$/.test(year)?year:null;
  if (!target) return true;
  return !!document.periodStart&&!!document.periodEnd
   &&document.periodStart.slice(0,target.length)<=target&&document.periodEnd.slice(0,target.length)>=target;
}
