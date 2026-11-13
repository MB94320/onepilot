import {multiplyDecimal,readDecimal} from '../business/decimal.ts';
import {valueMoneyScope,type MoneyValuationContext,type MoneySource,type MoneyAmount} from '../business/money.ts';
import type {ResourceTimeMoneyKind} from './resourceMoney.ts';
const labour=['avv','management','production','rework','training','intercontract'] as const;
const amount=(value:unknown)=>{const text=typeof value==='number'&&Number.isFinite(value)?String(value):typeof value==='string'?value:null;return readDecimal(text)?text:null;};
/** Adapt persisted dated Time snapshots, never today's employee remuneration. */
export function timeMoneySources(rows:readonly Record<string,unknown>[],kind:ResourceTimeMoneyKind='total'):MoneySource[]{
 return rows.filter(row=>!row.is_availability_row&&!row.archived_at&&row.status!=='archived').flatMap(row=>{
  const parts:Array<MoneyAmount&{component:string}>=[];
  for(const key of labour){if(kind!=='total'&&kind!==key)continue;const hours=amount(row[key+'_hours']);if(hours!==null&&readDecimal(hours)!.coefficient===BigInt(0))continue;
   const stored=amount(row[key+'_cost']),rate=amount(row.loaded_hourly_rate);
   parts.push({component:key,amount_decimal:stored??(hours!==null&&rate!==null?multiplyDecimal(hours,rate,12,'HALF_UP'):null),currency_code:typeof row.cost_currency==='string'?row.cost_currency:null});
  }
  for(const key of ['purchase','expense']){if(kind!=='total'&&kind!==key)continue;const value=amount(row[key+'_cost']),currency=typeof row[key+'_currency']==='string'?row[key+'_currency'] as string:null;if(value!==null&&readDecimal(value)!.coefficient===BigInt(0)&&!currency)continue;parts.push({component:key,amount_decimal:value,currency_code:currency});}
  return parts.map(part=>({...part,id:String(row.id)+':'+part.component,organization_id:String(row.organization_id),applicable_date:String(row.activity_date??''),nature:'operational_cost' as const,project_id:typeof row.canonical_project_id==='string'?row.canonical_project_id:null,resource_id:typeof row.employee_id==='string'?row.employee_id:null,label:String(row.full_name??'')+' · '+String(row.project_number??'Activité hors projet')}));
 });
}
export function valueTimeScope(rows:readonly Record<string,unknown>[],context:MoneyValuationContext&{source_currency_filter?:string|null},kind:ResourceTimeMoneyKind='total'){const sources=timeMoneySources(rows,kind);if(sources.some(source=>source.organization_id!==context.organization_id))throw Error('MONEY_TENANT_MISMATCH');return valueMoneyScope(context.source_currency_filter?sources.filter(source=>source.currency_code===context.source_currency_filter):sources,context);}
/** No reporting policy is present in the audited schema. Never reinterpret hr_settings.default_currency. */
export function unconfiguredMoneyContext(organization_id:string):MoneyValuationContext{return {organization_id,reporting_currency:null,policy:null,rates:[],configuration_status:'NOT_CONFIGURED'};}
