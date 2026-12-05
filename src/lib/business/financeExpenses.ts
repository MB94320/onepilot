type ExpenseSummaryInput={month:string;status:string;total:unknown;reimbursable:unknown;paidAt?:unknown};
type ExpenseBucket={month:string;count:number;inReview:number;approved:number;rejected:number;total:number|null;paid:number|null};

type ExpenseReconciliationReport={total_amount?:unknown;reimbursable_amount?:unknown};
type ExpenseReconciliationLine={amount_eur?:unknown;amount_including_tax?:unknown;currency?:unknown;exchange_rate?:unknown;is_compliant?:unknown;receipt_status?:unknown};
export type FinanceExpenseReconciliationState='empty'|'incomplete'|'mismatch'|'receipt_gap'|'reconciled';

const emptyBucket=(month:string):ExpenseBucket=>({month,count:0,inReview:0,approved:0,rejected:0,total:0,paid:0});
const amount=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?value:typeof value==="string"&&value.trim()&&Number.isFinite(Number(value))?Number(value):null;
const add=(left:number|null,right:number|null)=>left===null||right===null?null:left+right;
const rounded=(value:number)=>Math.round((value+Number.EPSILON)*100)/100;

function expenseLineAmount(line:ExpenseReconciliationLine){
 // FINANCE_FX_CANONICAL_CONTRACT is not closed: amount_eur is currently copied
 // by the editor and exchange_rate defaults to 1. Neither proves a conversion.
 // Only an explicitly EUR-denominated source amount is measurable here.
 if(line.currency!=='EUR')return null;
 const includingTax=amount(line.amount_including_tax);
 return includingTax===null?null:rounded(includingTax);
}

export function financeExpenseReconciliation(report:ExpenseReconciliationReport,lines:readonly ExpenseReconciliationLine[]){
 const declaredTotal=amount(report.total_amount),declaredReimbursable=amount(report.reimbursable_amount);
 const measured=lines.map(expenseLineAmount);
 const measuredLines=measured.filter((value):value is number=>value!==null).length;
 const partialLineTotal=rounded(measured.reduce<number>((sum,value)=>sum+(value??0),0));
 const lineTotal=lines.length>0&&measuredLines===lines.length?partialLineTotal:null;
 const unknownComplianceLines=lines.filter(line=>typeof line.is_compliant!=='boolean').length;
 const reimbursableTotal=lineTotal===null||unknownComplianceLines>0?null:rounded(measured.reduce<number>((sum,value,index)=>
  sum+(lines[index].is_compliant===true?value??0:0),0));
 const totalVariance=declaredTotal===null||lineTotal===null?null:rounded(declaredTotal-lineTotal);
 const reimbursableVariance=declaredReimbursable===null||reimbursableTotal===null?null:rounded(declaredReimbursable-reimbursableTotal);
 const receipts=lines.reduce((coverage,line)=>{
  const status=typeof line.receipt_status==='string'?line.receipt_status:'';
  if(status==='verified'||status==='received')coverage.available++;
  else if(status==='rejected')coverage.rejected++;
  else coverage.missing++;
  return coverage;
 },{available:0,missing:0,rejected:0});
 const state:FinanceExpenseReconciliationState=!lines.length?'empty'
  :lineTotal===null||reimbursableTotal===null||declaredTotal===null||declaredReimbursable===null?'incomplete'
  :totalVariance!==0||reimbursableVariance!==0?'mismatch'
  :receipts.missing>0||receipts.rejected>0?'receipt_gap':'reconciled';
 const foreignCurrencyLines=lines.filter(line=>typeof line.currency==='string'&&line.currency!=='EUR').length;
 const unknownCurrencyLines=lines.filter(line=>line.currency!=='EUR'&&!(typeof line.currency==='string'&&line.currency!=='EUR')).length;
 return {state,lines:lines.length,measuredLines,declaredTotal,lineTotal,partialLineTotal,totalVariance,
  declaredReimbursable,reimbursableTotal,reimbursableVariance,receipts,foreignCurrencyLines,unknownCurrencyLines,unknownComplianceLines};
}

export function financeExpenseDeclaredAmounts(
 report:Pick<ReturnType<typeof financeExpenseReconciliation>,'lineTotal'|'reimbursableTotal'|'declaredTotal'|'declaredReimbursable'>,
){
 return {
  total:report.lineTotal===null?null:report.declaredTotal,
  reimbursable:report.reimbursableTotal===null?null:report.declaredReimbursable,
 };
}

export function summarizeFinanceExpenseReconciliations(reconciliations:readonly ReturnType<typeof financeExpenseReconciliation>[]){
 return reconciliations.reduce((summary,item)=>{
  summary[item.state]++;
  summary.total++;
  summary.measuredLines+=item.measuredLines;
  summary.lines+=item.lines;
  return summary;
 },{total:0,empty:0,incomplete:0,mismatch:0,receipt_gap:0,reconciled:0,measuredLines:0,lines:0});
}

export function summarizeFinanceExpenses(rows:readonly ExpenseSummaryInput[]){
 const totals=emptyBucket("");
 const byMonth=new Map<string,ExpenseBucket>();
 for(const row of rows){
  const monthly=byMonth.get(row.month)??emptyBucket(row.month);
  byMonth.set(row.month,monthly);
  const declared=amount(row.total);
  const hasPaymentDate=typeof row.paidAt==='string' && Number.isFinite(Date.parse(row.paidAt));
  const paid=row.status==='paid'?(hasPaymentDate?amount(row.reimbursable):null):0;
  for(const bucket of [totals,monthly]){
   bucket.count++;
   if(row.status==="submitted"||row.status==="manager_approved")bucket.inReview++;
   if(row.status==="finance_approved")bucket.approved++;
   if(row.status==="rejected")bucket.rejected++;
   bucket.total=add(bucket.total,declared);
   bucket.paid=add(bucket.paid,paid);
  }
 }
 return {...totals,months:[...byMonth.values()].sort((a,b)=>a.month.localeCompare(b.month))};
}

type ExpenseLineValues = {
  expense_date: string;
  currency: string | null;
  nature: string;
  justification: string;
  supplier_name: string;
  project_id: string;
  amount_excluding_tax: string;
  vat_amount: string;
  amount_including_tax: string;
  receipt_status: string;
};

export function financeExpenseLineValues(line: ExpenseLineValues, context: { projectId: string | null; clientName: string | null; billable: boolean }) {
  const total = Number(line.amount_including_tax || 0);
  const measured = line.currency === 'EUR' ? {
    amount_excluding_tax: Number(line.amount_excluding_tax || 0),
    vat_amount: Number(line.vat_amount || 0),
    amount_including_tax: total,
    amount_eur: total,
  } : {};
  return {
    expense_date: line.expense_date,
    nature: line.nature,
    justification: line.justification || null,
    supplier_name: line.supplier_name || null,
    project_id: line.project_id || context.projectId,
    client_name: context.clientName,
    billable_to_client: context.billable,
    ...measured,
    receipt_status: line.receipt_status,
  };
}

export function financeExpenseEditorTotal(lines:readonly Pick<ExpenseLineValues,'currency'|'amount_including_tax'>[]){
  if(!lines.length)return null;
  let sum=0;
  for(const line of lines){
    const gross=amount(line.amount_including_tax);
    if(line.currency!=='EUR'||gross===null||gross<=0)return null;
    sum+=rounded(gross);
  }
  return rounded(sum);
}

type ExpenseObservedFields = Readonly<Partial<Record<string, string | number | boolean | null>>>;
type ExpenseObservedRow = { id: string; organization_id: string; updated_at: string; archived_at: string | null };
type ExpenseObservedLine = ExpenseObservedRow & { report_id: string };

export type FinanceExpenseObservation = Readonly<{
  reportId: string;
  organizationId: string;
  previousReportRevision: string | null;
  header: ExpenseObservedFields;
  lines: readonly {
    id: string;
    previousRevision: string | null;
    fields: ExpenseObservedFields;
  }[];
}>;

function expenseObservationMatches(row: ExpenseObservedRow, fields: ExpenseObservedFields, previous: string | null) {
  const revision = Date.parse(row.updated_at);
  if (row.archived_at !== null || !Number.isFinite(revision) || (previous !== null && !(revision > Date.parse(previous)))) return false;
  const values = row as ExpenseObservedRow & Record<string, unknown>;
  return Object.entries(fields).every(([key, value]) => value === undefined || (Object.hasOwn(values, key)
    && (typeof value === 'number' ? amount(values[key]) === value : values[key] === value)));
}

/** Compare the observed active register with the frozen submission. A match is
 * evidence of current saved values, not a receipt from the original writes. */
export function financeExpenseObservationMatches(
  expected: FinanceExpenseObservation,
  reports: readonly ExpenseObservedRow[],
  items: readonly ExpenseObservedLine[],
) {
  const matching = reports.filter(row => row.id === expected.reportId);
  if (matching.length !== 1 || matching[0].organization_id !== expected.organizationId
    || !expenseObservationMatches(matching[0], expected.header, expected.previousReportRevision)) return false;

  const lines = items.filter(row => row.report_id === expected.reportId);
  const byId = new Map(lines.map(row => [row.id, row]));
  if (!expected.lines.length || lines.length !== expected.lines.length || byId.size !== lines.length
    || new Set(expected.lines.map(row => row.id)).size !== expected.lines.length) return false;
  return expected.lines.every(line => {
    const observed = byId.get(line.id);
    return observed?.organization_id === expected.organizationId
      && expenseObservationMatches(observed, line.fields, line.previousRevision);
  });
}

export function confirmFinanceExpenseWrite(expected: readonly string[], response: { data: readonly { id: string }[] | null; error: { message: string } | null }) {
  if (response.error) throw new Error(response.error.message);
  const ids = new Set(response.data?.map(row => row.id));
  if (ids.size !== expected.length || response.data?.length !== expected.length || expected.some(id => !ids.has(id))) {
    throw new Error("FINANCE_EXPENSE_WRITE_UNCONFIRMED");
  }
}
