import {costingLineAmounts,type CostingLine} from './costing.ts';
import {readDecimal} from './decimal.ts';
import {moneyCurrency} from './money.ts';
export const CommercialTermLabels={deliveryDate:'Date de livraison convenue',paymentTerms:'Conditions de paiement',deliverables:'Livrables et critères d’acceptation',quality:'Exigences qualité',clauses:'Clauses contractuelles'} as const;
export type CommercialTerms=Partial<Record<keyof typeof CommercialTermLabels,string>>;
export type OrderLine={id:string;quoteLineId?:string;lot:string;designation:string;reference?:string;quantity:string;unitPrice:string;dueDate:string;deliverable:string;milestone?:string;status:'PENDING'|'ACTIVE'|'DELIVERED'|'CANCELLED';comment?:string};
export type StoredOrderLine=Omit<OrderLine,'status'>&{status?:OrderLine['status']|null};

/** Historical versions may omit status. Use the same default as the canonical order builder. */
export function readOrderLine(line:StoredOrderLine):OrderLine {
 return {...line,status:line.status??'PENDING'};
}

export type OrderVariance={status:'MATCH'|'MINOR_VARIANCE'|'MAJOR_VARIANCE'|'CRITICAL_VARIANCE';items:{lineId?:string;field:string;status:string;reason?:string;quoted?:string;ordered?:string}[]};
export function orderLineTotal(line:OrderLine){return costingLineAmounts({id:line.id,lot:line.lot,designation:line.designation,description:'',costType:'AUTRE',unit:'commande',quantity:line.quantity,unitCost:'0',unitSalePrice:line.unitPrice}).saleMinor;}
export function orderTotal(lines:readonly OrderLine[]){if(!lines.length||lines.length>200||new Set(lines.map(l=>l.id)).size!==lines.length)throw Error('INVALID_ORDER_VERSION');const total=lines.reduce((sum,line)=>sum+BigInt(orderLineTotal(line)),BigInt(0));if(total>BigInt(Number.MAX_SAFE_INTEGER))throw Error('COSTING_AMOUNT_TOO_LARGE');return Number(total);}
function orderRecordedAmountMinor(value:unknown) {
 const amount=readDecimal(typeof value==='number'?String(value):value);
 if(!amount)return null;
 const scaled=amount.coefficient*BigInt(100),divisor=BigInt(10)**BigInt(amount.scale);
 if(scaled%divisor!==BigInt(0))return null;
 const digits=Number(scaled/divisor);
 return Number.isSafeInteger(digits)?digits:null;
}

export function orderAmountReconciliation(lineTotal:number|null,recordedAmount:unknown,lineCurrencyValue:unknown,recordedCurrencyValue:unknown) {
 const minor=orderRecordedAmountMinor(recordedAmount);
 const lineCurrency=moneyCurrency(lineCurrencyValue);
 const recordedCurrency=moneyCurrency(recordedCurrencyValue);
 const currencyDeclared=recordedCurrencyValue!==null&&recordedCurrencyValue!==undefined;
 const difference=lineTotal!==null&&minor!==null?lineTotal-minor:null;
 const state=minor===null?'amount-unavailable'
  :!lineCurrency||currencyDeclared&&!recordedCurrency?'currency-unavailable'
  :recordedCurrency&&recordedCurrency!==lineCurrency?'currency-mismatch'
  :lineTotal===null?'lines-unavailable'
  :difference===0?'matched':'amount-mismatch';
 const delta=(state==='matched'||state==='amount-mismatch')&&Number.isSafeInteger(difference)?difference:null;
 return {minor,lineCurrency,recordedCurrency,currencyDeclared,state,delta} as const;
}

export function orderLinesFromCosting(lines:readonly CostingLine[],terms:CommercialTerms):OrderLine[]{return lines.map(l=>({id:crypto.randomUUID(),quoteLineId:l.id,lot:l.lot,designation:l.designation,reference:l.reference,quantity:l.quantity,unitPrice:l.unitSalePrice,dueDate:terms.deliveryDate??'',deliverable:terms.deliverables??'',status:'PENDING'}));}
