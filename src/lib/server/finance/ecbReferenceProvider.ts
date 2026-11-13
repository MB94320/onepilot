import {createHash} from 'node:crypto';
import {moneyCurrency,type ExchangeRate} from '../../business/money.ts';
import {readDecimal,roundDecimalRatio,decimalString,type DecimalRounding} from '../../business/decimal.ts';
/** Public provider observations, never an approval or an organisation configuration.
 * ECB quotes foreign currency units per EUR. Contract/accounting/payment rates
 * are separate governed choices. No tenant, person or amount is sent upstream. */
export type EcbObservation={currency:string;date:string;units_per_eur:string;series_key:string;publication_status:string};
export type EcbReferenceBatch={provider:'ECB';request_url:string;retrieved_at:string;content_sha256:string;observations:readonly EcbObservation[];ignored_observations:number};
const dayMs=86400000,maxBytes=5_000_000;
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
function csvRows(text:string){
 if(Buffer.byteLength(text,'utf8')>maxBytes)throw Error('ECB_RESPONSE_TOO_LARGE');
 const rows:string[][]=[];let row:string[]=[],cell='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c==='"'){if(cell||closed)throw Error('ECB_INVALID_CSV');quoted=true;continue;}
  if(c===','||c==='\n'||c==='\r'){row.push(cell);cell='';closed=false;if(c!==','){if(c==='\r'&&text[i+1]==='\n')i++;if(row.some(Boolean))rows.push(row);row=[];}continue;}
  if(closed)throw Error('ECB_INVALID_CSV');cell+=c;
 }
 if(quoted)throw Error('ECB_INVALID_CSV');if(cell||row.length){row.push(cell);if(row.some(Boolean))rows.push(row);}return rows;
}
export function parseEcbReferenceCsv(text:string){
 const rows=csvRows(text.replace(/^\uFEFF/,'')),headers=rows.shift()??[];
 const required=['KEY','FREQ','CURRENCY','CURRENCY_DENOM','EXR_TYPE','EXR_SUFFIX','TIME_PERIOD','OBS_VALUE','OBS_STATUS','UNIT_MULT'];
 if(new Set(headers).size!==headers.length||required.some(key=>!headers.includes(key)))throw Error('ECB_INVALID_COLUMNS');
 const observations:EcbObservation[]=[];let ignored_observations=0;
 for(const row of rows){if(row.length!==headers.length)throw Error('ECB_INVALID_ROW');const get=(key:string)=>row[headers.indexOf(key)];
  if(get('FREQ')!=='D'||get('CURRENCY_DENOM')!=='EUR'||get('EXR_TYPE')!=='SP00'||get('EXR_SUFFIX')!=='A'||get('UNIT_MULT')!=='0'||!moneyCurrency(get('CURRENCY'))||get('CURRENCY')==='EUR'||!validDate(get('TIME_PERIOD'))||get('KEY')!==`EXR.D.${get('CURRENCY')}.EUR.SP00.A`)throw Error('ECB_UNEXPECTED_SERIES');
  if(get('OBS_STATUS')!=='A'||!get('OBS_VALUE')){ignored_observations++;continue;}
  const decimal=readDecimal(get('OBS_VALUE'));if(!decimal||decimal.coefficient<=BigInt(0))throw Error('ECB_INVALID_RATE');
  observations.push({currency:get('CURRENCY'),date:get('TIME_PERIOD'),units_per_eur:get('OBS_VALUE'),series_key:get('KEY'),publication_status:get('OBS_STATUS')});
 }
 return {observations,ignored_observations};
}
export function ecbReferenceUrl(input:{currencies:readonly string[];from:string;to:string}){
 if(!validDate(input.from)||!validDate(input.to)||input.from>input.to||(Date.parse(input.to)-Date.parse(input.from))/dayMs>366||!input.currencies.length||input.currencies.length>12||input.currencies.some(c=>!moneyCurrency(c)||c==='EUR'))throw Error('ECB_INVALID_REQUEST');
 const currencies=[...new Set(input.currencies)].sort();const url=new URL(`https://data-api.ecb.europa.eu/service/data/EXR/D.${currencies.join('+')}.EUR.SP00.A`);url.searchParams.set('startPeriod',input.from);url.searchParams.set('endPeriod',input.to);url.searchParams.set('format','csvdata');return url.toString();
}
/** Explicit invocation only, server-side. This file starts no polling, import,
 * approval or refresh on module load. The caller owns authorization and cache. */
export async function loadEcbReferenceBatch(input:{currencies:readonly string[];from:string;to:string},fetcher:typeof fetch=fetch):Promise<{status:'READY';batch:EcbReferenceBatch}|{status:'UNAVAILABLE';reason:string}>{
 const request_url=ecbReferenceUrl(input);
 try{const response=await fetcher(request_url,{headers:{Accept:'text/csv'},redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok)return {status:'UNAVAILABLE',reason:'ECB_HTTP_'+response.status};
  if(Number(response.headers.get('content-length'))>maxBytes)return {status:'UNAVAILABLE',reason:'ECB_RESPONSE_TOO_LARGE'};
  if(!response.body)return {status:'UNAVAILABLE',reason:'ECB_EMPTY_RESPONSE'};
  const reader=response.body.getReader(),chunks:Uint8Array[]=[];let bytes=0;
  for(;;){const next=await reader.read();if(next.done)break;bytes+=next.value.byteLength;if(bytes>maxBytes){await reader.cancel();return {status:'UNAVAILABLE',reason:'ECB_RESPONSE_TOO_LARGE'};}chunks.push(next.value);}
  const content=Buffer.concat(chunks),text=new TextDecoder('utf-8',{fatal:true}).decode(content),parsed=parseEcbReferenceCsv(text);
  if(parsed.observations.some(row=>!input.currencies.includes(row.currency)||row.date<input.from||row.date>input.to))return {status:'UNAVAILABLE',reason:'ECB_RESPONSE_OUTSIDE_REQUEST'};
  return {status:'READY',batch:{provider:'ECB',request_url,retrieved_at:new Date().toISOString(),content_sha256:createHash('sha256').update(content).digest('hex'),...parsed}};
 }catch(error){return {status:'UNAVAILABLE',reason:error instanceof Error&&error.message.startsWith('ECB_')?error.message:'ECB_SOURCE_UNAVAILABLE'};}
}
/** A proposal only. Exact cross/inverse ratio is retained alongside explicitly
 * rounded decimal quotation. Persistence/independent approval stays canonical. */
export function proposeEcbReportingRate(input:{batch:EcbReferenceBatch;organization_id:string;id:string;version:number;source_currency:string;target_currency:string;applicable_date:string;max_age_days:number;rate_decimal_places:number;rounding:DecimalRounding}){
 if(!input.organization_id||!input.id||!Number.isInteger(input.version)||input.version<1||!validDate(input.applicable_date)||!moneyCurrency(input.source_currency)||!moneyCurrency(input.target_currency)||!Number.isInteger(input.max_age_days)||input.max_age_days<0||input.max_age_days>31||!Number.isInteger(input.rate_decimal_places)||input.rate_decimal_places<6||input.rate_decimal_places>24||!['HALF_UP','HALF_EVEN'].includes(input.rounding)||!/^https:\/\/data-api\.ecb\.europa\.eu\//.test(input.batch.request_url)||!/^[a-f0-9]{64}$/.test(input.batch.content_sha256))throw Error('ECB_INVALID_PROPOSAL');
 if(input.batch.provider!=='ECB'||input.batch.observations.some(row=>!validDate(row.date)||!moneyCurrency(row.currency)||row.currency==='EUR'||row.publication_status!=='A'||row.series_key!==`EXR.D.${row.currency}.EUR.SP00.A`||!readDecimal(row.units_per_eur)||readDecimal(row.units_per_eur)!.coefficient<=BigInt(0)))throw Error('ECB_INVALID_OBSERVATION');
 if(input.source_currency===input.target_currency)return {status:'SAME_CURRENCY' as const};
 const dates=[...new Set(input.batch.observations.filter(row=>row.date<=input.applicable_date).map(row=>row.date))].sort().reverse();
 let selected:{date:string;source:string;target:string;references:EcbObservation[]}|null=null;
 for(const date of dates){const refs=input.batch.observations.filter(row=>row.date===date),quote=(currency:string)=>currency==='EUR'?['1']:[...new Set(refs.filter(row=>row.currency===currency).map(row=>row.units_per_eur))];const a=quote(input.source_currency),b=quote(input.target_currency);
  if(a.length>1||b.length>1)return {status:'UNAVAILABLE' as const,reason:'ECB_AMBIGUOUS_OBSERVATION'};
  if(a.length===1&&b.length===1){selected={date,source:a[0],target:b[0],references:refs.filter(row=>[input.source_currency,input.target_currency].includes(row.currency))};break;}
 }
 if(!selected)return {status:'UNAVAILABLE' as const,reason:'ECB_PAIR_NOT_COVERED'};
 if((Date.parse(input.applicable_date)-Date.parse(selected.date))/dayMs>input.max_age_days)return {status:'UNAVAILABLE' as const,reason:'ECB_REFERENCE_STALE'};
 const a=readDecimal(selected.source)!,b=readDecimal(selected.target)!,numerator=b.coefficient*BigInt(10)**BigInt(a.scale),denominator=a.coefficient*BigInt(10)**BigInt(b.scale);
 const rate=decimalString(roundDecimalRatio(numerator*BigInt(10)**BigInt(input.rate_decimal_places),denominator,input.rounding),input.rate_decimal_places);
 const draft:ExchangeRate={id:input.id,organization_id:input.organization_id,version:input.version,source_currency:input.source_currency,target_currency:input.target_currency,rate,applicable_date:selected.date,valid_from:input.applicable_date,valid_to:input.applicable_date,source:'ECB reference · '+selected.references.map(r=>r.series_key+'@'+r.date).join(' / ')+' · sha256:'+input.batch.content_sha256,status:'DRAFT',rate_type:'ecb_reference_reporting'};
 return {status:'DRAFT_READY' as const,rate:draft,provenance:{request_url:input.batch.request_url,content_sha256:input.batch.content_sha256,retrieved_at:input.batch.retrieved_at,observations:selected.references,exact_rate_numerator:numerator.toString(),exact_rate_denominator:denominator.toString(),rate_decimal_places:input.rate_decimal_places,rounding:input.rounding,requires_independent_approval:true}};
}
