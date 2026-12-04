import {readDecimal} from './decimal.ts';
import {moneyCurrency} from './money.ts';

type ConsultedOrderLine={
 id:string;lot:string;designation:string;quantity:string;unitPrice:string;
 dueDate:string|null;status:'PENDING'|'ACTIVE'|'DELIVERED'|'CANCELLED';
};
export type OrderConsultation={
 organizationId:string;orderId:string;
 publication:{version:number;publishedAt:string;currency:string};lines:ConsultedOrderLine[];
};

const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const object=(value:unknown):Record<string,unknown>|null=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
const text=(value:unknown,max:number):value is string=>typeof value==='string'&&value.length<=max;
const date=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;

/** Reject an unexpected RPC payload rather than silently accepting a larger projection. */
export function readOrderConsultation(value:unknown,organizationId:string,orderId:string):OrderConsultation|null{
 const data=object(value);
 if(!data||Object.keys(data).length!==4||data.organizationId!==organizationId||data.orderId!==orderId
   ||!uuid.test(organizationId)||!uuid.test(orderId)
   ||!Array.isArray(data.lines)||data.lines.length>200)return null;
 const publication=object(data.publication);
 if(!publication||Object.keys(publication).length!==3||typeof publication.version!=='number'
   ||!Number.isSafeInteger(publication.version)||publication.version<1
   ||typeof publication.publishedAt!=='string'||!Number.isFinite(Date.parse(publication.publishedAt))
   ||!moneyCurrency(publication.currency)||!data.lines.length)return null;
 const seen=new Set<string>();
 for(const raw of data.lines){
  const line=object(raw);
  if(!line||Object.keys(line).length!==7||!text(line.id,150)||!line.id.trim()||seen.has(line.id)
    ||!text(line.lot,150)||!text(line.designation,500)||!line.designation.trim()
    ||(line.dueDate!==null&&!date(line.dueDate))
    ||typeof line.status!=='string'||!['PENDING','ACTIVE','DELIVERED','CANCELLED'].includes(line.status))return null;
  if(typeof line.quantity!=='string'||typeof line.unitPrice!=='string')return null;
  const quantity=readDecimal(line.quantity),unitPrice=readDecimal(line.unitPrice);
  if(!quantity||quantity.coefficient<=BigInt(0)||!unitPrice||unitPrice.coefficient<BigInt(0))return null;
  seen.add(line.id);
 }
 return data as OrderConsultation;
}

type ConsultationArguments={p_tenant:string;p_order:string;p_offset:0;p_projection:'consultation'};
export async function fetchOrderConsultation(
 rpc:(args:ConsultationArguments)=>PromiseLike<{data:unknown;error:{code:string}|null}>,
 organizationId:string,orderId:string,
){
 if(!uuid.test(organizationId)||!uuid.test(orderId))return {status:400,data:null} as const;
 const id=orderId.toLowerCase();
 const reply=await Promise.resolve().then(()=>rpc({p_tenant:organizationId,p_order:id,p_offset:0,p_projection:'consultation'})).catch(()=>null);
 if(!reply)return {status:503,data:null} as const;
 if(reply.error)return {status:reply.error.code==='42501'?403:503,data:null} as const;
 const data=readOrderConsultation(reply.data,organizationId,id);
 return data?{status:200,data} as const:{status:503,data:null} as const;
}
