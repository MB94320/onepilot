import {commerceRecordId} from '../business/commerceContinuity.ts';
import {dateDay} from '../business/calendar.ts';

export type TreasuryReimbursementPeriod={from:string;until:string};
export type TreasuryReimbursement={
  id:string;reference:string;paidOn:string;amountCents:string;currency:'EUR';auditId:string;evidenceAuditId:string;
};

export function treasuryReimbursementPeriod(asOf:string,year:string,month:string):TreasuryReimbursementPeriod|null {
  dateDay(asOf);
  const scopeYear=year||month.slice(0,4)||asOf.slice(0,4);
  if(!/^[1-9]\d{3}$/.test(scopeYear)||scopeYear==='9999'||month&&(month.slice(0,4)!==scopeYear||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)))return null;
  const from=month?month+'-01':scopeYear+'-01-01';
  const after=new Date(from+'T00:00:00Z');
  if(month) after.setUTCMonth(after.getUTCMonth()+1);
  else after.setUTCFullYear(after.getUTCFullYear()+1);
  return {from,until:after.toISOString().slice(0,10)};
}

export function readTreasuryReimbursements(value:unknown,organizationId:string,period:TreasuryReimbursementPeriod):TreasuryReimbursement[] {
  const fail=():never=>{throw Error('FINANCE_TREASURY_REIMBURSEMENT_UNCONFIRMED');};
  if(!value||typeof value!=='object'||Array.isArray(value))return fail();
  const response=value as {organizationId?:unknown;from?:unknown;until?:unknown;rows?:unknown};
  if(response.organizationId!==organizationId||response.from!==period.from||response.until!==period.until
    ||!Array.isArray(response.rows)||response.rows.length>1000)return fail();
  const ids=new Set<string>(),audits=new Set<string>();
  return response.rows.map((row:unknown)=>{
    if(!row||typeof row!=='object'||Array.isArray(row))return fail();
    const item=row as Record<string,unknown>,id=commerceRecordId(item.id);
    const {reference,paidOn,amountCents,currency,auditId,evidenceAuditId}=item;
    if(!id||ids.has(id)||typeof reference!=='string'||!reference.trim()
      ||typeof paidOn!=='string'||paidOn<period.from||paidOn>=period.until
      ||typeof amountCents!=='string'||!(/^[1-9]\d{0,10}$/.test(amountCents))
      ||currency!=='EUR'||typeof auditId!=='string'||!(/^[1-9]\d{0,18}$/.test(auditId))||audits.has(auditId)
      ||typeof evidenceAuditId!=='string'||!(/^[1-9]\d{0,18}$/.test(evidenceAuditId))||auditId===evidenceAuditId)return fail();
    try {dateDay(paidOn);}catch {return fail();}
    ids.add(id);
    audits.add(auditId);
    return {id,reference,paidOn,amountCents,currency,auditId,evidenceAuditId};
  });
}
