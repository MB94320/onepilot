export type ResourceMoneyPart={amount:number|null;currency:string|null};
/** RH supplies dated monetary source amounts, never FX, a ledger or margin.
 * Unknown currency is not EUR. Different currencies never form a grand total. */
export function resourceCurrency(value:unknown){return typeof value==='string'&&/^[A-Z]{3}$/.test(value)?value:null;}
export function resourceMoneySummary(parts:readonly ResourceMoneyPart[]){
 const amounts=new Map<string,number>();let unknown=0;
 for(const part of parts){const currency=resourceCurrency(part.currency);if(part.amount===null||!Number.isFinite(part.amount)||currency===null){unknown++;continue;}amounts.set(currency,(amounts.get(currency)??0)+part.amount);}
 const groups=[...amounts].sort(([a],[b])=>a.localeCompare(b)).map(([currency,amount])=>({currency,amount}));
 const single=parts.length>0&&unknown===0&&groups.length===1?groups[0]:null;
 return {groups,unknown,mixed:groups.length>1,complete:parts.length>0&&unknown===0,single};
}
export function formatResourceMoney(amount:unknown,currency:unknown=null){
 if(amount===null||amount===undefined||amount===''||!Number.isFinite(Number(amount)))return 'Non renseigné';
 const code=resourceCurrency(currency),number=Number(amount);
 return code?new Intl.NumberFormat('fr-FR',{style:'currency',currency:code,maximumFractionDigits:2}).format(number):new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format(number)+' · devise non renseignée';
}
export function formatResourceMoneySummary(summary:ReturnType<typeof resourceMoneySummary>){
 const known=summary.groups.map(group=>formatResourceMoney(group.amount,group.currency)).join(' · ');
 return known?(known+(summary.unknown?' · '+summary.unknown+' montant(s) incomplet(s)':'')):'Non renseigné';
}
export type ResourceTimeMoneyKind='total'|'purchase'|'expense'|'avv'|'management'|'production'|'rework'|'training'|'intercontract';
const labourKinds=['avv','management','production','rework','training','intercontract'] as const;
const amount=(value:unknown)=>value===null||value===undefined||value===''||!Number.isFinite(Number(value))?null:Number(value);
/** Read persisted Time snapshots. This is a unit/coverage adapter, not a
 * repricing calculation from today's contract. A stored rubric cost takes
 * precedence; the snapshot rate is the only fallback. No currency inference. */
export function resourceTimeMoneyParts(row:Record<string,unknown>,kind:ResourceTimeMoneyKind='total'):ResourceMoneyPart[]{
 if(row.is_availability_row)return [];
 const parts:ResourceMoneyPart[]=[];
 for(const key of labourKinds){
  if(kind!=='total'&&kind!==key)continue;
  const hours=amount(row[key+'_hours']);if(hours===0)continue;
  const stored=amount(row[key+'_cost']),rate=amount(row.loaded_hourly_rate);
  parts.push({amount:stored??(hours!==null&&rate!==null?hours*rate:null),currency:resourceCurrency(row.cost_currency)});
 }
 for(const key of ['purchase','expense'] as const){
  if(kind!=='total'&&kind!==key)continue;
  const value=amount(row[key+'_cost']),currency=resourceCurrency(row[key+'_currency']);
  if(value===0&&currency===null)continue; // No expense amount, not a default EUR.
  parts.push({amount:value,currency});
 }
 return parts;
}
export function resourceTimeMoney(rows:readonly Record<string,unknown>[],kind:ResourceTimeMoneyKind='total'){
 return resourceMoneySummary(rows.filter(row=>!row.archived_at&&row.status!=='archived').flatMap(row=>resourceTimeMoneyParts(row,kind)));
}
