import {readDecimal,decimalString,roundDecimalRatio,type DecimalRounding} from './decimal.ts';
/** Canonical cross-domain valuation contract. No remote rate lookup and no currency inferred from locale. */
export type MoneyNature='operational_cost'|'budget'|'forecast'|'invoice'|'payment'|'historical_reporting';
export type MoneyAmount={amount_decimal:string|null;currency_code:string|null};
export type CurrencyContext={organization_id:string;transaction_currency:string|null;contract_currency:string|null;accounting_currency:string|null;reporting_currency:string|null};
export type ConversionPolicy={id:string;version:number;organization_id:string;reporting_currency:string;effective_from:string;effective_to:string|null;rounding:DecimalRounding;decimal_places:number;allow_negative:boolean;rate_type_by_nature:Partial<Record<MoneyNature,string>>;max_rate_age_days:number|null};
export type ExchangeRate={id:string;organization_id:string;source_currency:string;target_currency:string;rate:string;applicable_date:string;valid_from:string;valid_to:string|null;source:string;version:number;status:'DRAFT'|'APPROVED'|'REVOKED';rate_type:string};
export type ClosedMoneySnapshot={organization_id:string;source_id:string;source_amount:string;source_currency:string;applicable_date:string;target_amount:string;target_currency:string;rate_used:string|null;rate_date:string|null;rate_source:string|null;rate_reference:string|null;rate_version:number|null;policy_reference:string;policy_version:number;closed_at:string;closure_reference:string};
export type MoneySource=MoneyAmount&{closed_snapshot?:Readonly<ClosedMoneySnapshot>;id:string;organization_id:string;applicable_date:string;nature:MoneyNature;project_id?:string|null;resource_id?:string|null;component?:string;label?:string};
export type MoneyStatus='CONVERTED'|'SAME_CURRENCY'|'REPORTING_NOT_CONFIGURED'|'POLICY_MISSING'|'SOURCE_AMOUNT_MISSING'|'SOURCE_CURRENCY_UNKNOWN'|'INVALID_DATE'|'NEGATIVE_NOT_ALLOWED'|'RATE_MISSING'|'RATE_AMBIGUOUS'|'POLICY_NOT_APPLICABLE'|'HISTORIC_CONVERSION_REQUIRED';
export type ConvertedMoney=MoneySource&{target_amount:string|null;target_currency:string|null;rate_used:string|null;rate_date:string|null;rate_source:string|null;rate_reference:string|null;rate_version:number|null;policy_reference:string|null;policy_version:number|null;conversion_status:MoneyStatus;coverage:number};
export type MoneyValuationContext={organization_id:string;reporting_currency:string|null;policy:ConversionPolicy|null;rates:readonly ExchangeRate[];configuration_status:'CONFIGURED'|'NOT_CONFIGURED'|'UNAVAILABLE'};
export const moneyCurrencyCodes=Object.freeze(Intl.supportedValuesOf('currency'));
const currencyCodes=new Set(moneyCurrencyCodes);
export function moneyCurrency(value:unknown){return typeof value==='string'&&currencyCodes.has(value)?value:null;}
const validDate=(date:string)=>/^\d{4}-\d{2}-\d{2}$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date;
export function convertMoney(source:MoneySource,context:MoneyValuationContext):ConvertedMoney{
 if(source.organization_id!==context.organization_id)throw Error('MONEY_TENANT_MISMATCH');
 const target=moneyCurrency(context.reporting_currency),policy=context.policy;
 const result:ConvertedMoney={...source,target_amount:null,target_currency:target,rate_used:null,rate_date:null,rate_source:null,rate_reference:null,rate_version:null,policy_reference:policy?.id??null,policy_version:policy?.version??null,conversion_status:'REPORTING_NOT_CONFIGURED',coverage:0};
 const fail=(conversion_status:MoneyStatus):ConvertedMoney=>({...result,conversion_status});
 const amount=readDecimal(source.amount_decimal);if(!amount)return fail('SOURCE_AMOUNT_MISSING');
 if(!moneyCurrency(source.currency_code))return fail('SOURCE_CURRENCY_UNKNOWN');
 if(!validDate(source.applicable_date))return fail('INVALID_DATE');
 if(!target||context.configuration_status!=='CONFIGURED')return fail('REPORTING_NOT_CONFIGURED');
 if(source.closed_snapshot){
  const snapshot=source.closed_snapshot;
  if(snapshot.organization_id!==source.organization_id||snapshot.source_id!==source.id||snapshot.source_amount!==source.amount_decimal||snapshot.source_currency!==source.currency_code||snapshot.applicable_date!==source.applicable_date||!readDecimal(snapshot.target_amount)||!snapshot.policy_reference||!snapshot.closure_reference||!snapshot.closed_at)throw Error('MONEY_CLOSED_SNAPSHOT_MISMATCH');
  if(snapshot.target_currency!==target)return fail('HISTORIC_CONVERSION_REQUIRED');
  return {...result,target_amount:snapshot.target_amount,rate_used:snapshot.rate_used,rate_date:snapshot.rate_date,rate_source:snapshot.rate_source,rate_reference:snapshot.rate_reference,rate_version:snapshot.rate_version,policy_reference:snapshot.policy_reference,policy_version:snapshot.policy_version,conversion_status:snapshot.source_currency===snapshot.target_currency?'SAME_CURRENCY':'CONVERTED',coverage:1};
 }
 if(!policy)return fail('POLICY_MISSING');
 if(policy.organization_id!==context.organization_id)throw Error('MONEY_POLICY_TENANT_MISMATCH');
 if(!policy.id||!Number.isInteger(policy.version)||policy.version<1||policy.max_rate_age_days!==null&&(!Number.isFinite(policy.max_rate_age_days)||policy.max_rate_age_days<0)||policy.reporting_currency!==target||!Number.isInteger(policy.decimal_places)||policy.decimal_places<0||policy.decimal_places>6||!['HALF_UP','HALF_EVEN'].includes(policy.rounding)||!validDate(policy.effective_from)||policy.effective_to!==null&&!validDate(policy.effective_to)||policy.effective_from>source.applicable_date||policy.effective_to!==null&&policy.effective_to<source.applicable_date)return fail('POLICY_NOT_APPLICABLE');
 if(amount.coefficient<BigInt(0)&&!policy.allow_negative)return fail('NEGATIVE_NOT_ALLOWED');
 if(source.currency_code===target)return {...result,target_amount:decimalString(roundDecimalRatio(amount.coefficient*BigInt(10)**BigInt(policy.decimal_places),BigInt(10)**BigInt(amount.scale),policy.rounding),policy.decimal_places),conversion_status:'SAME_CURRENCY',coverage:1};
 const rateType=policy.rate_type_by_nature[source.nature];if(!rateType)return fail('POLICY_MISSING');
 const rates=context.rates.filter(rate=>rate.organization_id===context.organization_id&&rate.source_currency===source.currency_code&&rate.target_currency===target&&rate.status==='APPROVED'&&rate.rate_type===rateType&&Boolean(rate.id&&rate.source.trim())&&Number.isInteger(rate.version)&&rate.version>0&&validDate(rate.applicable_date)&&validDate(rate.valid_from)&&(rate.valid_to===null||validDate(rate.valid_to))&&rate.applicable_date<=source.applicable_date&&rate.valid_from<=source.applicable_date&&(rate.valid_to===null||rate.valid_to>=source.applicable_date)&&(policy.max_rate_age_days===null||(Date.parse(source.applicable_date)-Date.parse(rate.applicable_date))/86400000<=policy.max_rate_age_days)&&Boolean(readDecimal(rate.rate)&&readDecimal(rate.rate)!.coefficient>BigInt(0))).toSorted((a,b)=>b.valid_from.localeCompare(a.valid_from)||b.version-a.version);
 const rate=rates[0];if(!rate)return fail('RATE_MISSING');
 if(rates[1]?.valid_from===rate.valid_from&&rates[1]?.version===rate.version)return fail('RATE_AMBIGUOUS');
 const value=readDecimal(rate.rate)!;
 return {...result,target_amount:decimalString(roundDecimalRatio(amount.coefficient*value.coefficient*BigInt(10)**BigInt(policy.decimal_places),BigInt(10)**BigInt(amount.scale+value.scale),policy.rounding),policy.decimal_places),rate_used:rate.rate,rate_date:rate.applicable_date,rate_source:rate.source,rate_reference:rate.id,rate_version:rate.version,conversion_status:'CONVERTED',coverage:1};
}
/** Rows remain individually traced. A partial subtotal is never returned as a complete total. */
export function valueMoneyScope(sources:readonly MoneySource[],context:MoneyValuationContext){
 const ids=new Set(sources.map(source=>source.id));if(ids.size!==sources.length)throw Error('MONEY_DUPLICATE_SOURCE');
 const lines=sources.map(source=>convertMoney(source,context)),converted=lines.filter(line=>line.target_amount!==null);
 const policyScale=context.policy?.decimal_places;
 const scale=Math.max(Number.isInteger(policyScale)&&policyScale!>=0&&policyScale!<=6?policyScale!:0,...converted.map(line=>readDecimal(line.target_amount)!.scale));
 const subtotal=converted.length?decimalString(converted.reduce((sum,line)=>{const amount=readDecimal(line.target_amount)!;return sum+amount.coefficient*BigInt(10)**BigInt(scale-amount.scale);},BigInt(0)),scale):null;
 return {lines,currency:moneyCurrency(context.reporting_currency),total_amount:lines.length>0&&converted.length===lines.length?subtotal:null,partial_amount:subtotal,total_count:lines.length,converted_count:converted.length,missing_count:lines.length-converted.length,coverage:lines.length?converted.length/lines.length:null,status:!moneyCurrency(context.reporting_currency)||context.configuration_status!=='CONFIGURED'?'REPORTING_NOT_CONFIGURED':!lines.length?'NO_DATA':converted.length===lines.length?'COMPLETE':converted.length?'PARTIAL':'UNAVAILABLE'} as const;
}
export const moneyStatusLabel:Record<MoneyStatus,string>={CONVERTED:'Converti',SAME_CURRENCY:'Même devise',REPORTING_NOT_CONFIGURED:'Devise de reporting non configurée',POLICY_MISSING:'Règle de valorisation manquante',SOURCE_AMOUNT_MISSING:'Coût source absent',SOURCE_CURRENCY_UNKNOWN:'Devise source inconnue',INVALID_DATE:'Date de référence invalide',NEGATIVE_NOT_ALLOWED:'Montant négatif non autorisé',RATE_MISSING:'Conversion manquante',RATE_AMBIGUOUS:'Taux ambigus',POLICY_NOT_APPLICABLE:'Règle hors période',HISTORIC_CONVERSION_REQUIRED:'Conversion historique distincte requise'};
export function formatConvertedMoney(value:{total_amount:string|null;currency:string|null;status:string},locale:'fr-FR'|'en-GB'='fr-FR'){
 if(value.total_amount===null||!value.currency)return value.status==='NO_DATA'?'—':value.status==='REPORTING_NOT_CONFIGURED'?(locale==='en-GB'?'Not configured':'Non configuré'):(locale==='en-GB'?'Cannot be valued':'Non valorisable');
 // Modern Intl uses the exact decimal-string input. No Number conversion or monetary arithmetic in display.
 const defaultDigits=new Intl.NumberFormat(locale,{style:'currency',currency:value.currency}).resolvedOptions().maximumFractionDigits??2;
 const meaningfulDecimals=value.total_amount.split('.')[1]?.replace(/0+$/,'').length??0;
 return new Intl.NumberFormat(locale,{style:'currency',currency:value.currency,minimumFractionDigits:defaultDigits,maximumFractionDigits:Math.max(defaultDigits,meaningfulDecimals)}).format(value.total_amount as unknown as number);
}
/** Provider seam: persisted policies/rates must be permission checked before entering this pure service. */
export interface ExchangeRateProvider{load(context:{organization_id:string;source_currency:string;target_currency:string;applicable_date:string;rate_type:string}):Promise<readonly ExchangeRate[]>;}

/** Secondary source-currency breakdown. This is not a consolidated reporting total. */
export function groupSourceMoney(sources:readonly MoneySource[]){
 const groups=new Map<string,{coefficient:bigint;scale:number;count:number}>();let unknown=0;
 for(const source of sources){const amount=readDecimal(source.amount_decimal),currency=moneyCurrency(source.currency_code);if(!amount||!currency){unknown++;continue;}const current=groups.get(currency)??{coefficient:BigInt(0),scale:amount.scale,count:0};const scale=Math.max(current.scale,amount.scale);groups.set(currency,{coefficient:current.coefficient*BigInt(10)**BigInt(scale-current.scale)+amount.coefficient*BigInt(10)**BigInt(scale-amount.scale),scale,count:current.count+1});}
 return {groups:[...groups].toSorted(([a],[b])=>a.localeCompare(b)).map(([currency,value])=>({currency,amount_decimal:decimalString(value.coefficient,value.scale),count:value.count})),unknown};
}
