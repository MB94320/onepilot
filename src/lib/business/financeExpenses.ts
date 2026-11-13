type ExpenseSummaryInput={month:string;status:string;total:unknown;reimbursable:unknown};
type ExpenseBucket={month:string;count:number;inReview:number;approved:number;rejected:number;total:number|null;paid:number|null};

const emptyBucket=(month:string):ExpenseBucket=>({month,count:0,inReview:0,approved:0,rejected:0,total:0,paid:0});
const amount=(value:unknown)=>typeof value==="number"&&Number.isFinite(value)?value:typeof value==="string"&&value.trim()&&Number.isFinite(Number(value))?Number(value):null;
const add=(left:number|null,right:number|null)=>left===null||right===null?null:left+right;

export function summarizeFinanceExpenses(rows:readonly ExpenseSummaryInput[]){
 const totals=emptyBucket("");
 const byMonth=new Map<string,ExpenseBucket>();
 for(const row of rows){
  const monthly=byMonth.get(row.month)??emptyBucket(row.month);
  byMonth.set(row.month,monthly);
  const declared=amount(row.total);
  const paid=row.status==="paid"?amount(row.reimbursable):0;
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
  return {
    expense_date: line.expense_date,
    nature: line.nature,
    justification: line.justification || null,
    supplier_name: line.supplier_name || null,
    project_id: line.project_id || context.projectId,
    client_name: context.clientName,
    billable_to_client: context.billable,
    amount_excluding_tax: Number(line.amount_excluding_tax || 0),
    vat_amount: Number(line.vat_amount || 0),
    amount_including_tax: total,
    amount_eur: total,
    receipt_status: line.receipt_status,
  };
}

export function confirmFinanceExpenseWrite(expected: readonly string[], response: { data: readonly { id: string }[] | null; error: { message: string } | null }) {
  if (response.error) throw new Error(response.error.message);
  const ids = new Set(response.data?.map(row => row.id));
  if (ids.size !== expected.length || response.data?.length !== expected.length || expected.some(id => !ids.has(id))) {
    throw new Error("FINANCE_EXPENSE_WRITE_UNCONFIRMED");
  }
}
