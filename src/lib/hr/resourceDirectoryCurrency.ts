import {resourceCurrency} from './resourceMoney.ts';

type DirectoryReference={id:string;organization_id?:string;primary_contract_id?:string|null};
type ContractCurrencyReference={id:string;organization_id:string;employee_id:string;cost_currency:string|null};

/** Presentation join only: use the very same contract selected by the canonical
 * directory projection. Never choose another contract or infer a country currency. */
export function resourceDirectoryCurrencies<T extends DirectoryReference>(rows:readonly T[],contracts:readonly ContractCurrencyReference[]){
 const byId=new Map(contracts.map(contract=>[contract.id,contract]));
 return rows.map(row=>{
  const contract=row.primary_contract_id?byId.get(row.primary_contract_id):undefined;
  return {...row,cost_currency:contract&&contract.organization_id===row.organization_id&&contract.employee_id===row.id?resourceCurrency(contract.cost_currency):null};
 });
}

/** A source-rate average is meaningful only inside one explicit currency.
 * This is neither workforce weighting nor a financial/FX calculation. */
export function resourceDirectoryCostAverages(rows:readonly {name:string;amount:number|null|undefined;currency:string|null|undefined}[],currency:string){
 const code=resourceCurrency(currency),groups=new Map<string,{total:number;count:number}>();
 if(!code)return [];
 for(const row of rows){if(resourceCurrency(row.currency)!==code||typeof row.amount!=='number'||!Number.isFinite(row.amount)||row.amount<0)continue;const current=groups.get(row.name)??{total:0,count:0};current.total+=row.amount;current.count++;groups.set(row.name,current);}
 return [...groups].map(([name,group])=>({name,value:group.total/group.count,count:group.count})).sort((a,b)=>b.value-a.value);
}
