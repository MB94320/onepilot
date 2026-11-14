import {p6MeasuredNumber} from '../p6-ui/formatters.ts';
import {financeCollectionClosureError,financeCollectionClosureReason} from './collectionClosure.ts';
import {financeCollectionsAlertMatches,readFinanceCollectionsAlert,type FinanceCollectionFollowUpRow,type FinanceCollectionsAlert} from './collectionFollowUp.ts';

export type FinanceReceivableReconciliationRow={
 outstandingAmount:unknown;
 invoiced:unknown;
 collected:unknown;
};
export type FinanceReceivableClosureRow={invoiceReference:unknown;comment:unknown;disputeReason:unknown};
export type FinanceReceivableRegisterRow=FinanceCollectionFollowUpRow&FinanceReceivableReconciliationRow&FinanceReceivableClosureRow;
export type FinanceReceivableAlert=FinanceCollectionsAlert|'reconcile'|'closure';
export type FinanceReceivableReconciliationState='complete'|'partial'|'invalid_amount'|'overcollected'|'outstanding_mismatch';

const cents=(value:unknown)=>{
 const measured=p6MeasuredNumber(value);
 return measured===null?null:Math.round(measured*100);
};

/** Reconcile the stored canonical balance against invoicing and collections.
 * A gap is asserted only when all three measures are present. */
export function financeReceivableReconciliation(row:FinanceReceivableReconciliationRow) {
 const outstanding=cents(row.outstandingAmount),invoiced=cents(row.invoiced),collected=cents(row.collected);
 if(outstanding===null||invoiced===null||collected===null)return {state:'partial' as const,amount:null,expected:null};
 if(outstanding<0||invoiced<0||collected<0)return {state:'invalid_amount' as const,amount:null,expected:null};
 const expected=Math.max(invoiced-collected,0);
 if(collected>invoiced)return {state:'overcollected' as const,amount:(collected-invoiced)/100,expected:expected/100};
 const gap=outstanding-expected;
 if(gap!==0)return {state:'outstanding_mismatch' as const,amount:Math.abs(gap)/100,expected:expected/100};
 return {state:'complete' as const,amount:0,expected:expected/100};
}

export function financeReceivableNeedsReconciliation(row:FinanceReceivableReconciliationRow) {
 const state=financeReceivableReconciliation(row).state;
 return state==='invalid_amount'||state==='overcollected'||state==='outstanding_mismatch';
}

export function financeReceivableReconciliationSummary(rows:readonly FinanceReceivableReconciliationRow[]) {
 const results=rows.map(financeReceivableReconciliation);
 const issues=results.filter(result=>result.state==='overcollected'||result.state==='outstanding_mismatch');
 const invalid=results.filter(result=>result.state==='invalid_amount');
 const measured=results.filter(result=>result.state!=='partial'&&result.state!=='invalid_amount').length;
 const amount=measured&&!invalid.length?issues.reduce((sum,result)=>sum+Math.round(result.amount*100),0)/100:null;
 return {count:issues.length+invalid.length,amount,measured,unavailable:rows.length-measured};
}

export function financeReceivableClosureIssue(row:FinanceReceivableRegisterRow) {
 return financeCollectionClosureError({
  status:row.status,invoiceReference:row.invoiceReference,invoiced:row.invoiced,collected:row.collected,
  reason:financeCollectionClosureReason(row.comment,row.disputeReason),
 });
}

export function readFinanceReceivableAlert(value:unknown):FinanceReceivableAlert|null {
 return value==='reconcile'||value==='closure'?value:readFinanceCollectionsAlert(value);
}

export function financeReceivableRegisterAlertMatches(row:FinanceReceivableRegisterRow,alert:FinanceReceivableAlert,today:string) {
 return alert==='reconcile'?financeReceivableNeedsReconciliation(row)
  :alert==='closure'?financeReceivableClosureIssue(row)!==null
  :financeCollectionsAlertMatches(row,alert,today);
}
