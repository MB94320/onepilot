'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {useQuery} from '@tanstack/react-query';
import {useSearchParams} from 'next/navigation';
import {Calculator,CheckCircle2} from 'lucide-react';
import {P6CostingSheet} from './P6CostingSheet';
import {P6OrderSheet} from './P6OrderSheet';
import {P6PtfSheet} from './P6PtfSheet';
import {P6DataTable} from './P6DataTable';
import {P6ActionMenu,P6Button,P6Drawer,P6PageActions} from './P6Primitives';
import {formatP6Currency,formatP6Date} from '@/lib/p6-ui/formatters';
import {P6BusinessForm} from './P6BusinessForm';
import {P6DateInput} from './P6DateInput';
import {P6SemanticBadge} from './P6BusinessBadge';
import {semanticEntry} from '@/lib/business/taxonomies';
import {useWorkspaceQuery} from './useWorkspaceQuery';
import {commercialDocumentPageSize,commercialDocumentSearchLimit,matchesCommercialDocumentKind,type CommercialDocumentRegister,type CommercialDocumentRow} from '@/lib/business/commercialDocumentRegister';
import {commerceAvvHref} from '@/lib/business/commerceContinuity';
export type {CommercialDocumentRow} from '@/lib/business/commercialDocumentRegister';
type Fields={type:'quote'|'order'|'contract';title:string;clientId:string;opportunityId:string;amount:string;issuedOn:string;validUntil:string};
const blank:Fields={type:'quote',title:'',clientId:'',opportunityId:'',amount:'',issuedOn:'',validUntil:''};
const labels={quote:'Offre / devis',order:'Commande',contract:'Contrat'};
const input=goldenInputClassName+' mt-1';
const documentIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const euro=(value:number)=>formatP6Currency(value,{currency:'EUR'});
export function P6CommercialDocuments({orgId,rows,parties,opportunities,canWrite,total,offset,onOffset,command:executeCommand,document,ptfEnabled=false,sourceReady}:{orgId:string;rows:CommercialDocumentRow[];parties:{id:string;label:string}[];opportunities:{id:string;title:string;third_party_id?:string}[];canWrite:boolean;total:number;offset:number;onOffset:(offset:number)=>void;command:(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>;document?:{id?:string;type:'quote'|'order'|'contract'};ptfEnabled?:boolean;sourceReady:boolean}) {
 const params=useSearchParams(),requested=document?.type??params.get('type');
 const allowedTypes:Fields['type'][]=requested==='quote'?['quote']:requested==='order'?['order','contract']:requested==='contract'?['contract']:['quote','order','contract'];
 const contextLabel=requested==='quote'?'Offres & devis':requested==='order'?'Commandes & contrats':requested==='contract'?'Contrats':'Documents commerciaux';
 const createLabel=requested==='quote'?'Nouveau devis':requested==='order'?'Nouvelle commande / contrat':requested==='contract'?'Nouveau contrat':'Nouveau document commercial';
 const orderRegister=requested==='order'||requested==='contract';
 const registerType=orderRegister?'orders':requested==='quote'?'quotes':null;
 const defaultKind=requested==='quote'||requested==='contract'?requested:'all';
 const [context,updateContext]=useWorkspaceQuery({documentKind:defaultKind,orderSheetId:'',orderVersionId:'',orderVersionOffset:'',costingQuoteId:'',costingVersionId:'',quoteOrigin:'',sourceOrderId:'',sourceOrderVersion:'',sourceOrderOffset:'',documentSearch:'',documentOffset:''});
 const linkedOrderId=requested==='order'&&documentIdPattern.test(context.orderSheetId)?context.orderSheetId.toLowerCase():null;
 const linkedQuoteId=requested==='quote'&&documentIdPattern.test(context.costingQuoteId)?context.costingQuoteId.toLowerCase():null;
 const type:'all'|'quote'|'order'|'contract'=allowedTypes.includes(context.documentKind as Fields['type'])?context.documentKind as Fields['type']:defaultKind;
 const setType=(value:typeof type)=>updateContext({documentKind:value===defaultKind?'':value,...(registerType?{documentOffset:''}:{})});
 const search=context.documentSearch.slice(0,commercialDocumentSearchLimit);
 const searchTerm=search.trim();
 const [debouncedSearch,setDebouncedSearch]=useState(searchTerm);
 useEffect(()=>{
  if(!registerType)return;
  const timer=setTimeout(()=>setDebouncedSearch(searchTerm),300);
  return ()=>clearTimeout(timer);
 },[registerType,searchTerm]);
 const rawOffset=Number(context.documentOffset);
 const registerOffset=Number.isSafeInteger(rawOffset)&&rawOffset>=0&&rawOffset%commercialDocumentPageSize===0?rawOffset:0;
 const canReuseSource=sourceReady&&!searchTerm&&registerOffset===0&&offset===0&&total<=commercialDocumentPageSize&&rows.length===total;
 const sourceDocuments=registerType&&canReuseSource?rows.filter(row=>matchesCommercialDocumentKind(row,registerType,type)):[];
 const register=useQuery<CommercialDocumentRegister>({
  queryKey:['p6-commercial-register',orgId,registerType,type,debouncedSearch,registerOffset],
  enabled:Boolean(registerType)&&sourceReady&&!canReuseSource&&searchTerm===debouncedSearch,
  retry:false,
  queryFn:async({signal})=>{
   if(!registerType)throw Error('Registre commercial indisponible.');
   const params=new URLSearchParams({module:'commerce',documentRegister:registerType,documentKind:type,documentSearch:debouncedSearch,offset:String(registerOffset)});
   const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?${params}`,{signal,cache:'no-store'});
   const result=await response.json();
   if(!response.ok)throw Error(result.message);
   return result;
  },
 });
 const visible=registerType?(canReuseSource?sourceDocuments:register.data?.documents??[]):type==='all'?rows:rows.filter(r=>r.document_type===type);
 const pageSize=commercialDocumentPageSize;
 const pagination=registerType
  ? {page:registerOffset/pageSize,pageSize,total:canReuseSource?sourceDocuments.length:register.data?.total??0,totalScopeLabel:searchTerm||type!==defaultKind?'dans le registre filtré':'dans le registre autorisé',onPageChange:(page:number)=>updateContext({documentOffset:page?String(page*pageSize):''})}
  : {page:offset/pageSize,pageSize,total,totalScopeLabel:'dans l’ensemble des documents autorisés',onPageChange:(page:number)=>onOffset(page*pageSize)};
 const searchControl=registerType?{value:search,onChange:(value:string)=>updateContext({documentSearch:value.slice(0,commercialDocumentSearchLimit),documentOffset:''}),rowsAlreadyFiltered:true}:undefined;
 const command:typeof executeCommand=async(...args)=>{
  const result=await executeCommand(...args);
  if(registerType&&!canReuseSource)await register.refetch();
  return result;
 };
 const [edit,setEdit]=useState<CommercialDocumentRow|null|undefined>(undefined),[selectedDetail,setDetail]=useState<CommercialDocumentRow|null>(null),[accept,setAccept]=useState<CommercialDocumentRow|null>(null);
 const [ptfQuote,setPtfQuote]=useState<string|null>(null);
 const [requestedDetailId,setRequestedDetailId]=useState(document?.id??params.get('documentId'));
 const detail=linkedOrderId||linkedQuoteId?null:selectedDetail??visible.find(row=>row.id===requestedDetailId)??rows.find(row=>row.id===requestedDetailId&&allowedTypes.includes(row.document_type))??null;
 const detailAvvHref=detail?commerceAvvHref(orgId,detail.opportunity_id):null;
 const [fields,setFields]=useState(blank),[initial,setInitial]=useState(blank),[reason,setReason]=useState(''),[evidence,setEvidence]=useState('');
 const openOrderSheet=(orderSheetId:string)=>updateContext({orderSheetId,orderVersionId:'',orderVersionOffset:''});
 const closeOrderSheet=()=>updateContext({orderSheetId:'',orderVersionId:'',orderVersionOffset:''});
 const openCostingSheet=(costingQuoteId:string)=>updateContext({costingQuoteId,costingVersionId:''});
 const closeCostingSheet=()=>updateContext({costingQuoteId:'',costingVersionId:'',quoteOrigin:'',sourceOrderId:'',sourceOrderVersion:'',sourceOrderOffset:''});
 const dirty=JSON.stringify(fields)!==JSON.stringify(initial)||Boolean(reason.trim());
 const valid=Boolean(fields.title.trim()&&fields.clientId&&fields.issuedOn&&fields.amount.trim()&&Number.isFinite(Number(fields.amount))&&Number(fields.amount)>=0&&(!fields.validUntil||fields.validUntil>=fields.issuedOn)&&reason.trim());
 function open(row:CommercialDocumentRow|null){const value=row?{type:row.document_type,title:row.title,clientId:row.third_party_id,opportunityId:row.opportunity_id??'',amount:String(row.amount),issuedOn:row.issued_on,validUntil:row.valid_until??''}:{...blank,type:type==='all'?(orderRegister?'order':'quote'):type};setEdit(row);setFields(value);setInitial(value);setReason('');}
 const moduleLabel=(id:string)=>parties.find(p=>p.id===id)?.label??'Organisation indisponible';
 function field(key:'title'|'amount'|'issuedOn'|'validUntil',label:string,type='text',required=false){return <label className="block text-sm">{label}{required&&<span className="text-rose-600 dark:text-rose-400"> *</span>}{type==='date'?<P6DateInput required={required} aria-label={label} value={fields[key]} onValueChange={value=>setFields({...fields,[key]:value})}/>:<input required={required} type={type} min={type==='number'?0:undefined} step={type==='number'?'0.01':undefined} value={fields[key]} onChange={e=>setFields({...fields,[key]:e.target.value})} className={input}/>}</label>;}
 return <section data-p6-commercial-documents className="space-y-3">
  <p className="text-xs text-slate-600 dark:text-slate-300">{requested==='quote'?`Créez un devis, puis ouvrez « Fiche technique & chiffrage » dans ses actions pour préparer le chiffrage versionné et sa proposition client. ${ptfEnabled?'La PTF guidée en onze chapitres est accessible dans les actions du devis.':'La PTF structurée en onze chapitres n’est pas encore disponible dans cet environnement.'}`:requested==='order'?'Enregistrez une commande reçue ou un contrat ; le rapprochement avec le devis se trouve dans les actions de la commande.':'Sources canoniques · référence attribuée par le serveur · aucun envoi électronique simulé.'}</p><P6PageActions>{canWrite&&<P6Button variant="primary" onClick={()=>open(null)}>{createLabel}</P6Button>}</P6PageActions>
  <P6DataTable contextKey="commercial-documents" label={contextLabel} rows={visible} searchControl={searchControl} serverPagination={pagination}
    loading={!sourceReady||(Boolean(registerType)&&!canReuseSource&&(register.isPending||searchTerm!==debouncedSearch))} error={registerType&&!canReuseSource?register.error?.message:undefined} onRetry={()=>void register.refetch()}
    legend={registerType?'Référence ou titre sur tout le registre autorisé. Les filtres de colonne affinent la page affichée.':'Le type, la recherche et les filtres de colonne affinent la page de documents chargée.'}
    filtersActive={orderRegister&&type!==defaultKind} onResetFilters={orderRegister?()=>setType(defaultKind):undefined}
    filters={<label className="flex items-center gap-2 text-xs">Type de document<select aria-label="Type de document" value={type} onChange={e=>setType(e.target.value as typeof type)} className={goldenDatasetSelectClassName}>{(allowedTypes.length===3||requested==='order')&&<option value="all">{requested==='order'?'Commandes & contrats':'Tous'}</option>}{allowedTypes.map(value=><option key={value} value={value}>{labels[value]}</option>)}</select></label>}
    exportConfig={{fileName:'p6one-documents-commerciaux'}} emptyTitle={registerType?'Aucun résultat dans le registre':'Aucun document commercial accessible'} emptyDescription={registerType?'Modifiez la recherche ou le type de document.':'Créez le document adapté à cette étape dans le tenant actif si vous disposez des droits nécessaires.'} columns={[
   {key:'reference',label:'Référence',value:r=>r.reference,filter:{kind:'text'}},{key:'type',label:'Type',value:r=>labels[r.document_type],render:r=><P6SemanticBadge label={labels[r.document_type]} category="commercial-document-type" categoryValue={r.document_type}/>,filter:{kind:'text'}},{key:'title',label:'Titre',value:r=>r.title,filter:{kind:'text'}},{key:'client',label:'Organisation',value:r=>moduleLabel(r.third_party_id),filter:{kind:'organization'}},{key:'amount',label:'Montant (€)',value:r=>Number(r.amount),render:r=>euro(Number(r.amount)),filter:{kind:'number'}},{key:'issued',label:'Date',value:r=>r.issued_on,render:r=>formatP6Date(r.issued_on),filter:{kind:'date'}},{key:'status',label:'Statut',value:r=>r.status,render:r=><P6SemanticBadge label={r.status}/>,filter:{kind:'status',options:[...new Set(visible.map(r=>r.status))].sort().map(value=>({value,label:semanticEntry(value)?.label??value}))}},{key:'acceptance',label:'Accord client',value:r=>r.client_accepted_at?'Constaté':'Non constaté',filter:{kind:'text'}},
  ]} actions={row=><P6ActionMenu label={row.title} onView={()=>setDetail(row)} onEdit={row.canWrite?()=>open(row):undefined} extraItems={[...(row.document_type==='quote'?[{label:'Fiche technique & chiffrage',icon:Calculator,onSelect:()=>openCostingSheet(row.id)},...(ptfEnabled?[{label:'Proposition technique et financière',icon:Calculator,onSelect:()=>setPtfQuote(row.id)}]:[])]:[]),...(row.document_type==='order'?[{label:'Lignes & rapprochement',icon:Calculator,onSelect:()=>openOrderSheet(row.id)}]:[]),...(row.canAccept?[{label:'Constater l’accord client',icon:CheckCircle2,onSelect:()=>{setAccept(row);setReason('');setEvidence('');}}]:[])]}/>}/>
  {detail&&<P6Drawer title={detail.title} subtitle={labels[detail.document_type]} onClose={()=>{setDetail(null);setRequestedDetailId(null);}} actions={<>{detailAvvHref&&<Link href={detailAvvHref} className={goldenSecondaryButtonClassName}>Ouvrir le dossier AVV lié</Link>}{detail.canWrite&&<P6Button onClick={()=>{open(detail);setDetail(null);setRequestedDetailId(null);}}>Modifier</P6Button>}</>}><dl className="space-y-3 text-sm">{[['Référence',detail.reference],['Organisation',moduleLabel(detail.third_party_id)],['Montant',euro(Number(detail.amount))],['Date d’émission',formatP6Date(detail.issued_on)],['Validité',formatP6Date(detail.valid_until)],['Accord client',detail.client_accepted_at?'Constaté le '+formatP6Date(detail.client_accepted_at):'Non constaté']].map(([label,value])=><div key={label}><dt className="text-xs text-slate-500 dark:text-slate-300">{label}</dt><dd>{value}</dd></div>)}</dl><p className="mt-4 text-xs">Une offre revue ou acceptée n’est pas modifiable silencieusement. La revue et la preuve de l’accord restent dans l’audit.</p></P6Drawer>}
  {edit!==undefined&&<P6Drawer title={edit?`Modifier · ${labels[edit.document_type]}`:createLabel} onClose={()=>setEdit(undefined)}><P6BusinessForm dirty={dirty} valid={valid} onCancel={()=>setEdit(undefined)} onSave={async()=>{const payload={...fields,opportunityId:fields.opportunityId||null,amount:Number(fields.amount),validUntil:fields.validUntil||null};await command(edit?'UPDATE_COMMERCIAL_DOCUMENT':'CREATE_COMMERCIAL_DOCUMENT',edit?.id??null,payload,reason);setEdit(undefined);}}>
   <label className="block text-sm">Type <span className="text-rose-600">*</span><select value={fields.type} disabled={Boolean(edit)||allowedTypes.length===1} onChange={e=>setFields({...fields,type:e.target.value as Fields['type']})} className={input}>{(edit?[edit.document_type]:allowedTypes).map(value=><option key={value} value={value}>{labels[value]}</option>)}</select></label>
   {field('title','Titre','text',true)}<label className="block text-sm">Organisation <span className="text-rose-600">*</span><select required disabled={Boolean(edit)} value={fields.clientId} onChange={e=>setFields({...fields,clientId:e.target.value,opportunityId:''})} className={input}><option value="">Choisir une organisation autorisée</option>{parties.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
   <label className="block text-sm">Opportunité liée<select disabled={Boolean(edit)} value={fields.opportunityId} onChange={e=>setFields({...fields,opportunityId:e.target.value})} className={input}><option value="">Sans rattachement</option>{opportunities.filter(o=>o.third_party_id===fields.clientId).map(o=><option key={o.id} value={o.id}>{o.title}</option>)}</select><span className="text-xs text-slate-500">Objets du lot d’opportunités actuellement chargé. L’accord client exige un rattachement canonique.</span></label>
   {field('amount','Montant (€)','number',true)}{field('issuedOn','Date d’émission','date',true)}{field('validUntil','Valable jusqu’au','date')}
   <label className="block text-sm">Motif <span className="text-rose-600">*</span><input required value={reason} onChange={e=>setReason(e.target.value)} className={input}/><span className="text-xs text-slate-500">Obligatoire et conservé dans l’audit.</span></label>
  </P6BusinessForm></P6Drawer>}
  {accept&&<P6Drawer title="Constater l’accord client" onClose={()=>setAccept(null)}><p className="mb-4 text-sm">Enregistrez uniquement un accord réellement constaté sur {accept.reference}. Cette action ne signe ni n’envoie le document. La revue d’offre GO est requise et le document sera figé.</p><P6BusinessForm dirty={Boolean(reason||evidence)} valid={Boolean(reason.trim()&&evidence.trim())} onCancel={()=>setAccept(null)} onSave={async()=>{await command('ACCEPT_QUOTE',accept.id,{evidenceReference:evidence.trim()},reason);setAccept(null);}}><label className="block text-sm">Référence de la preuve <span className="text-rose-600">*</span><input required value={evidence} onChange={e=>setEvidence(e.target.value)} className={input}/><span className="text-xs text-slate-500">Référence du document ou de la trace d’accord, sans données sensibles inutiles.</span></label><label className="block text-sm">Motif <span className="text-rose-600">*</span><input required value={reason} onChange={e=>setReason(e.target.value)} className={input}/></label></P6BusinessForm></P6Drawer>}
 {linkedQuoteId&&<P6CostingSheet key={linkedQuoteId} orgId={orgId} quoteId={linkedQuoteId} sourceVersionId={context.costingVersionId} onClearSourceVersion={()=>updateContext({costingVersionId:''})} command={command} onClose={closeCostingSheet}/>}
 {linkedOrderId&&<P6OrderSheet key={linkedOrderId} orgId={orgId} orderId={linkedOrderId} command={command} onClose={closeOrderSheet} orderVersionId={context.orderVersionId} orderVersionOffset={context.orderVersionOffset} onOrderVersionChange={(orderVersionId,offset)=>updateContext({orderVersionId,orderVersionOffset:offset?String(offset):''})}/>}
 {ptfQuote&&<P6PtfSheet orgId={orgId} quoteId={ptfQuote} command={command} onClose={()=>setPtfQuote(null)}/>}
 </section>;
}
import {goldenInputClassName,goldenDatasetSelectClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
