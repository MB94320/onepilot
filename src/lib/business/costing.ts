import {readDecimal} from './decimal.ts';
/** Canonical economic calculations, cents for money and six decimals for quantities.
 * Persistence, authorization and version publication remain server responsibilities.
 */
export const CostTypes={ACHAT:'Achat',MATIERE:'Matière',RESSOURCE_INTERNE:'Ressource interne',PRESTATION:'Prestation',SOUS_TRAITANCE:'Sous-traitance',FREELANCE:'Freelance',LICENCE:'Licence',OUTIL:'Outil',DEPLACEMENT:'Déplacement',LOGISTIQUE:'Logistique',FRAIS_DIRECTS:'Frais directs',PROVISION_RISQUE:'Provision risque',AUTRE:'Autre'} as const;
export type CostType=keyof typeof CostTypes;
export type CostingLine=Readonly<{id:string;lot:string;subLot?:string;designation:string;description:string;costType:CostType;vendorId?:string;unit:string;quantity:string;unitCost:string;unitSalePrice:string;reference?:string;comment?:string}>;
export type MarginPolicy=Readonly<{version:number;greenFrom:number;amberFrom:number}>;
export const defaultMarginPolicy:MarginPolicy={version:1,greenFrom:35,amberFrom:25};
function decimal(value:string,places:number){
 if(typeof value!=='string'||!new RegExp(`^\\d{1,12}(?:\\.\\d{1,${places}})?$`).test(value))throw Error('INVALID_COSTING_NUMBER');
 const parsed=readDecimal(value)!;return parsed.coefficient*BigInt(10)**BigInt(places-parsed.scale);
}
function safe(value:bigint){if(value>BigInt(Number.MAX_SAFE_INTEGER)||value<BigInt(Number.MIN_SAFE_INTEGER))throw Error('COSTING_AMOUNT_TOO_LARGE');return Number(value);}
function weightedPrice(quantity:bigint,price:bigint){return safe((quantity*price+BigInt(500000))/BigInt(1000000));}
export function costingLineAmounts(line:CostingLine){
 if(!line.id.trim()||!line.designation.trim()||!line.lot.trim()||!line.unit.trim()||!Object.hasOwn(CostTypes,line.costType))throw Error('INVALID_COSTING_LINE');
 const q=decimal(line.quantity,6);if(q<=BigInt(0))throw Error('INVALID_COSTING_QUANTITY');
 const costMinor=weightedPrice(q,decimal(line.unitCost,2)),saleMinor=weightedPrice(q,decimal(line.unitSalePrice,2));
 const marginMinor=safe(BigInt(saleMinor)-BigInt(costMinor));
 return {costMinor,saleMinor,marginMinor,grossMarginPercent:saleMinor?Math.round(10000*marginMinor/saleMinor)/100:null,markupPercent:costMinor?Math.round(10000*marginMinor/costMinor)/100:null};
}
export function marginTone(percent:number|null,policy:MarginPolicy=defaultMarginPolicy):'success'|'warning'|'danger'|'neutral'{
 if(!Number.isInteger(policy.version)||policy.version<1||!Number.isFinite(policy.greenFrom)||!Number.isFinite(policy.amberFrom)||policy.greenFrom<=policy.amberFrom||policy.greenFrom>100||policy.amberFrom<0)throw Error('INVALID_MARGIN_POLICY');
 if(percent===null)return 'neutral';if(!Number.isFinite(percent))throw Error('INVALID_MARGIN_VALUE');
 return percent>=policy.greenFrom?'success':percent>=policy.amberFrom?'warning':'danger';
}
export function totalCosting(lines:readonly CostingLine[],currency:string){
 if(!/^[A-Z]{3}$/.test(currency)||new Set(lines.map(l=>l.id)).size!==lines.length)throw Error('INVALID_COSTING_VERSION');
 const breakdown=Object.fromEntries(Object.keys(CostTypes).map(key=>[key,0])) as Record<CostType,number>;
 let cost=BigInt(0),sale=BigInt(0);
 for(const l of lines){const a=costingLineAmounts(l);cost+=BigInt(a.costMinor);sale+=BigInt(a.saleMinor);breakdown[l.costType]=safe(BigInt(breakdown[l.costType])+BigInt(a.costMinor));}
 const costMinor=safe(cost),saleMinor=safe(sale),marginMinor=safe(sale-cost);
 return {currency,lineCount:lines.length,costMinor,saleMinor,marginMinor,breakdown,grossMarginPercent:saleMinor?Math.round(10000*marginMinor/saleMinor)/100:null,markupPercent:costMinor?Math.round(10000*marginMinor/costMinor)/100:null};
}
export type CostingVersion=Readonly<{id:string;tenantId:string;quoteId:string;version:number;currency:string;lines:readonly CostingLine[];scope:string;planning:string;assumptions:readonly string[];risks:readonly string[]}>;
export function compareCostingVersions(before:CostingVersion,after:CostingVersion){
 if(before.tenantId!==after.tenantId||before.quoteId!==after.quoteId||before.currency!==after.currency)throw Error('COSTING_COMPARISON_SCOPE_DENIED');
 const a=totalCosting(before.lines,before.currency),b=totalCosting(after.lines,after.currency);
 return {costMinor:safe(BigInt(b.costMinor)-BigInt(a.costMinor)),saleMinor:safe(BigInt(b.saleMinor)-BigInt(a.saleMinor)),marginMinor:safe(BigInt(b.marginMinor)-BigInt(a.marginMinor)),scopeChanged:before.scope!==after.scope,planningChanged:before.planning!==after.planning,assumptionsChanged:JSON.stringify(before.assumptions)!==JSON.stringify(after.assumptions),risksChanged:JSON.stringify(before.risks)!==JSON.stringify(after.risks)};
}
/** Detached JSON-compatible economic decision snapshot; not an audit write. */
export function economicSnapshot(source:CostingVersion,gateScore:number){
 if(!Number.isInteger(source.version)||source.version<1||!source.id||!source.tenantId||!source.quoteId||!Number.isFinite(gateScore)||gateScore<0||gateScore>100)throw Error('INVALID_ECONOMIC_SNAPSHOT');
 return structuredClone({costingId:source.id,tenantId:source.tenantId,quoteId:source.quoteId,costingVersion:source.version,...totalCosting(source.lines,source.currency),scope:source.scope,planning:source.planning,assumptions:source.assumptions,risks:source.risks,gateScore});
}
