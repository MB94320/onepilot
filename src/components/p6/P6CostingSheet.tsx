'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {goldenInputClassName,goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {formatP6Currency,formatP6Percent,formatP6DateTime} from '@/lib/p6-ui/formatters';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {CostTypes,costingLineAmounts,totalCosting,marginTone,compareCostingVersions,type CostingLine,type CostingVersion,type MarginPolicy} from '@/lib/business/costing';
import {P6DataTable} from './P6DataTable';
import {P6Button,P6Drawer,P6EmptyState,P6ActionMenu,P6Accordion} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6SemanticBadge} from './P6BusinessBadge';
import {P6MarginPolicyEditor} from './P6MarginPolicyEditor';
import {P6CommercialTerms} from './P6CommercialTerms';
import {P6GeneratedDocumentButton} from './P6GeneratedDocumentButton';
import type {CommercialTerms} from '@/lib/business/orders';
import {commerceQuoteOrderReturnHref,commerceRecordId,readCommerceCostingReference} from '@/lib/business/commerceContinuity';
import {commerceGeneratedCatalogueHref,commerceGeneratedDocumentsCopy,commerceGeneratedPulseHref,costingGeneratedDocuments} from '@/lib/business/commerceGeneratedDocuments';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {useWorkspaceQuery} from './useWorkspaceQuery';
type Version={id:string;organization_id:string;quote_id:string;version:number;quote_version:number;currency:string;lines:CostingLine[];scope:string;planning:string;assumptions:string[];risks:string[];commercial_terms:CommercialTerms;status:'DRAFT'|'PUBLISHED';margin_policy:MarginPolicy;totals:ReturnType<typeof totalCosting>;canPublish:boolean;canGenerate:boolean};
type Detail={quote:{id:string;reference:string;title:string;amount:number};currency:string;versions:Version[];versionsTotal:number;vendors:{id:string;label:string}[];canCreate:boolean;marginPolicy:MarginPolicy;canConfigureMargin:boolean;canGenerateClient:boolean;canGenerateInternal:boolean;generatedDocuments:{id:string;kind:string;costingVersionId:string;generatedAt:string;classification:string}[]};
type Metadata={scope:string;planning:string;assumptions:string;risks:string};
const emptyMetadata:Metadata={scope:'',planning:'',assumptions:'',risks:''};
const englishCostTypes={ACHAT:'Purchase',MATIERE:'Materials',RESSOURCE_INTERNE:'Internal resource',
 PRESTATION:'Services',SOUS_TRAITANCE:'Subcontracting',FREELANCE:'Freelance',LICENCE:'License',
 OUTIL:'Tool',DEPLACEMENT:'Travel',LOGISTIQUE:'Logistics',FRAIS_DIRECTS:'Direct expenses',
 PROVISION_RISQUE:'Risk provision',AUTRE:'Other'} satisfies Record<keyof typeof CostTypes,string>;
const input=goldenInputClassName+' mt-1';
const list=(value:string)=>value.split('\n').map(v=>v.trim()).filter(Boolean);
function source(v:Version):CostingVersion{return {id:v.id,tenantId:v.organization_id,quoteId:v.quote_id,version:v.version,currency:v.currency,lines:v.lines,scope:v.scope,planning:v.planning,assumptions:v.assumptions,risks:v.risks};}
export function P6CostingSheet({orgId,quoteId,command,onClose,sourceVersionId,onClearSourceVersion}:{orgId:string;quoteId:string;onClose:()=>void;sourceVersionId:string;onClearSourceVersion:()=>void;command:(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<unknown>}){
 const searchParams=useSearchParams();
 const english=useP6SelectorLanguage()==='EN';
 const locale=english?'en':'fr';
 const costTypes=english?englishCostTypes:CostTypes;
 const text=(fr:string,en:string)=>english?en:fr;
 const documentsCopy=commerceGeneratedDocumentsCopy(english?'EN':'FR');
 const money=(minor:number,currency:string)=>formatP6Currency(minor/100,{locale,currency,precision:2});
 const missing=english?'Unavailable':'Non disponible';
 const [terms,setTerms]=useState<CommercialTerms>({});
 const [history,updateHistory]=useWorkspaceQuery({costingHistoryVersion:'',costingHistoryOffset:''});
 const requestedOffset=Number(history.costingHistoryOffset);
 const offset=Number.isSafeInteger(requestedOffset)&&requestedOffset>=0&&requestedOffset%10===0?requestedOffset:0;
 const versionId=history.costingHistoryVersion;
 const setHistory=(nextOffset:number,nextVersion='')=>updateHistory({
  costingHistoryOffset:nextOffset?String(nextOffset):'',costingHistoryVersion:nextVersion,
 });
 const [editing,setEditing]=useState(false),[lines,setLines]=useState<CostingLine[]>([]),[metadata,setMetadata]=useState(emptyMetadata),[reason,setReason]=useState(''),[line,setLine]=useState<CostingLine|null>(null),[lineInitial,setLineInitial]=useState<CostingLine|null>(null),[publishing,setPublishing]=useState<Version|null>(null);
 const queryClient=useQueryClient();
 const costingQueryKey=['p6-costing',orgId,quoteId] as const;
 const sourceRequested=Boolean(sourceVersionId);
 async function readPage(pageOffset:number,signal:AbortSignal):Promise<Detail>{
  const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=commerce&costingQuote=${encodeURIComponent(quoteId)}&offset=${pageOffset}`,{signal,cache:'no-store'});
  const data=await response.json();
  if(!response.ok)throw Error(data?.message);
  return data;
 }
 const sourceQuery=useQuery({queryKey:[...costingQueryKey,'source',sourceVersionId],enabled:sourceRequested,retry:false,staleTime:0,gcTime:0,queryFn:({signal})=>{
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(12_000)]);
  return readCommerceCostingReference(quoteId,sourceVersionId,pageOffset=>readPage(pageOffset,deadline),deadline);
 }});
 const query=useQuery<Detail>({queryKey:[...costingQueryKey,offset],enabled:!sourceRequested,queryFn:({signal})=>readPage(offset,signal)});
 const data=query.data,selected=versionId?data?.versions.find(v=>v.id===versionId):data?.versions[0],currency=selected?.currency??data?.currency??'EUR';
 const publicationReady=query.isSuccess&&!query.isFetching&&!query.isPlaceholderData&&
  selected?.status==='DRAFT'&&selected.canPublish===true;
 const displayed=editing?lines:selected?.lines??[];let totals:ReturnType<typeof totalCosting>|null=null;let calculationError='';try{totals=totalCosting(displayed,currency);}catch{calculationError='Vérifiez les quantités (6 décimales maximum) et les montants (2 décimales maximum).';}
 const dirty=editing&&(lines.length>0||Object.values(metadata).some(Boolean)||Boolean(reason));
 const orderReturnHref=!editing&&!line&&!publishing&&(!sourceRequested||sourceQuery.isSuccess&&!sourceQuery.isFetching&&!sourceQuery.isPlaceholderData)
  ?commerceQuoteOrderReturnHref(orgId,searchParams):null;
 const returnAction=orderReturnHref&&<Link href={orderReturnHref} className={goldenSecondaryButtonClassName} prefetch={false}>{english?'Return to the order version':'Revenir à la version de commande'}</Link>;
 function begin(){setLines(selected?.lines.map(l=>({...l}))??[]);setTerms(selected?.commercial_terms??{});setMetadata(selected?{scope:selected.scope,planning:selected.planning,assumptions:selected.assumptions.join('\n'),risks:selected.risks.join('\n')}:emptyMetadata);setReason('');setEditing(true);}
 function editLine(current?:CostingLine){const next=current?{...current}:{id:crypto.randomUUID(),lot:'',designation:'',description:'',costType:'PRESTATION' as const,unit:'',quantity:'1',unitCost:'0.00',unitSalePrice:'0.00'};setLine(next);setLineInitial(current??null);}
 function close(){onClose();} // GoldenDrawer checks every active dirty form before closing.
 async function saveVersion(){
  const saved=await command('CREATE_COSTING_VERSION',quoteId,{currency,lines,scope:metadata.scope.trim(),planning:metadata.planning.trim(),assumptions:list(metadata.assumptions),risks:list(metadata.risks),commercialTerms:terms},reason) as {id:string};
  await queryClient.invalidateQueries({queryKey:costingQueryKey,refetchType:'none'});
  setHistory(0,saved.id);
  setEditing(false);
  if(offset===0)await query.refetch();
 }
 const sibling=selected&&data?.versions.find(v=>v.version===selected.version-1);const comparison=selected&&sibling?compareCostingVersions(source(sibling),source(selected)):null;
 const vendor=(id?:string)=>id?data?.vendors.find(v=>v.id===id)?.label??text('Organisation indisponible','Organization unavailable'):missing;
 function catalogueDocuments(documents:ReturnType<typeof costingGeneratedDocuments>,costingId:string,searchQuery:string,withEmpty=false){
  if(!documents.length&&!withEmpty)return null;
  return <section aria-label={documentsCopy.title} className="my-3 space-y-2 text-sm"><h3 className="font-semibold">{documentsCopy.title}</h3>
   {!documents.length?<p>{documentsCopy.empty}</p>:documents.map(doc=><div key={doc.id} className="flex flex-wrap items-center gap-2">
    <P6GeneratedDocumentButton orgId={orgId} documentId={doc.id} kind={doc.kind}
      catalogueHref={commerceGeneratedCatalogueHref(orgId,doc.id,quoteId,costingId,sourceRequested?searchParams:undefined)??undefined}
      pulseHref={commerceGeneratedPulseHref(orgId,doc.id,searchQuery,quoteId,costingId,sourceRequested?searchParams:undefined)??undefined}/>
    <span>{formatP6DateTime(doc.generatedAt,{locale,fallback:documentsCopy.unknownDate})} · {doc.classification==='INTERNAL'?documentsCopy.internal:documentsCopy.client}</span>
   </div>)}
  </section>;
 }
 const generated=!query.isFetching&&!query.isError?costingGeneratedDocuments(data?.generatedDocuments??[],selected?.id):[];
 if(sourceRequested){
  const sourceData=sourceQuery.isSuccess&&!sourceQuery.isFetching&&!sourceQuery.isPlaceholderData?sourceQuery.data:null;
  const selectedSourceVersions=sourceData?.versions.filter(version=>version.id===commerceRecordId(sourceVersionId))??[];
  const confirmedSourceVersion=selectedSourceVersions.length===1?selectedSourceVersions[0]:null;
  const sourceDocuments=costingGeneratedDocuments(sourceData?.generatedDocuments??[],confirmedSourceVersion?.id);
  const requestedDocuments=searchParams.getAll('costingDocumentId');
  const requestedDocument=requestedDocuments.length===1?commerceRecordId(requestedDocuments[0]):null;
  const exactDocumentConfirmed=!requestedDocuments.length||sourceDocuments.some(document=>document.id===requestedDocument);
  const sourceVersion=exactDocumentConfirmed?confirmedSourceVersion:null;
  return <P6Drawer title={english?'Source costing':'Chiffrage de référence'} subtitle={sourceVersion?sourceData?.quote.reference:undefined} onClose={close} actions={sourceVersion?returnAction:undefined}>
   {sourceQuery.isPending||sourceQuery.isFetching?<p role="status">{english?'Reading the source version…':'Lecture de la version de référence…'}</p>:sourceVersion?<section className="space-y-3">
    <h3 className="font-semibold">{english?'Costing version':'Version de chiffrage'} V{sourceVersion.version} · {english?'Quote version':'Version de devis'} V{sourceVersion.quote_version}</h3>
    <p className="whitespace-pre-wrap text-sm">{sourceVersion.scope}</p>
    <P6DataTable label={english?'Source costing lines':'Lignes du chiffrage de référence'} rows={sourceVersion.lines} canCopy={false} canExport={false} columns={[
     {key:'designation',label:english?'Description':text('Désignation','Description'),value:row=>row.designation},
     {key:'quantity',label:english?'Quantity':text('Quantité','Quantity'),value:row=>row.quantity},
     {key:'price',label:english?'Unit sale price':text('Prix de vente unitaire','Unit sale price'),value:row=>row.unitSalePrice},
    ]}/>
    {catalogueDocuments(sourceDocuments,sourceVersion.id,sourceData?.quote.reference??'',true)}
   </section>:<P6EmptyState title={english?'Source version unavailable':'Version de référence indisponible'} description={english?'This version could not be confirmed in the accessible quote history.':'Cette version n’a pas pu être confirmée dans l’historique autorisé du devis.'} action={sourceQuery.isError?<P6Button onClick={()=>void sourceQuery.refetch()}>{english?'Retry':'Réessayer'}</P6Button>:undefined}/>}
   {(!requestedDocuments.length||sourceVersion)&&<P6Button onClick={onClearSourceVersion}>{english?'Browse quote versions':'Consulter les versions du devis'}</P6Button>}
  </P6Drawer>;
 }
 return <P6Drawer title={line?text('Ligne de chiffrage','Costing line'):publishing?text('Publier le chiffrage','Publish costing'):text('Fiche technique · Chiffrage','Technical file · Costing')} subtitle={data?.quote.reference} onClose={close} actions={returnAction}>
 {query.error?<P6EmptyState title={text("Chiffrage indisponible","Costing unavailable")} description={text("Le chiffrage autorisé n’a pas pu être chargé.","The authorized costing data could not be loaded.")} action={<P6Button onClick={()=>void query.refetch()}>{text("Réessayer","Retry")}</P6Button>}/>:query.isPending||(query.isFetching&&versionId&&!selected)?<p role="status">{text("Chargement du dossier économique…","Loading the costing file…")}</p>:versionId&&!selected?<P6EmptyState title={text("Version de chiffrage indisponible","Costing version unavailable")} description={text("La version sélectionnée n’apparaît pas dans la page rechargée.","The selected version is unavailable on the reloaded page.")} action={<P6Button onClick={()=>{setHistory(0);void query.refetch();}}>{text("Voir les versions disponibles","Show available versions")}</P6Button>}/>:line?<P6BusinessForm dirty={!lineInitial||JSON.stringify(line)!==JSON.stringify(lineInitial)} valid={(()=>{try{costingLineAmounts(line);return true;}catch{return false;}})()} onCancel={()=>setLine(null)} onSave={async()=>{setLines(current=>current.some(l=>l.id===line.id)?current.map(l=>l.id===line.id?line:l):[...current,line]);setLine(null);}}>
 <div className="grid gap-3 sm:grid-cols-2">{(['lot','subLot','designation','description','reference','unit','quantity','unitCost','unitSalePrice','comment'] as const).map(key=><label className="text-sm" key={key}>{({lot:'Lot',subLot:text('Sous-lot','Sublot'),designation:text('Désignation','Description'),description:text('Description','Details'),reference:text('Référence','Reference'),unit:text('Unité','Unit'),quantity:text('Quantité','Quantity'),unitCost:`${text("Coût unitaire","Unit cost")} (${currency})`,unitSalePrice:`${text("Prix de vente unitaire","Unit sales price")} (${currency})`,comment:text('Commentaire','Comment')})[key]}{['lot','designation','unit','quantity','unitCost','unitSalePrice'].includes(key)&&<span className="text-rose-600 dark:text-rose-400"> *</span>}<input required={['lot','designation','unit','quantity','unitCost','unitSalePrice'].includes(key)} inputMode={['quantity','unitCost','unitSalePrice'].includes(key)?'decimal':undefined} className={input} value={line[key]??''} onChange={e=>setLine({...line,[key]:e.target.value})}/></label>)}<label className="text-sm">{text("Type de coût","Cost type")} <span className="text-rose-600">*</span><select className={input} value={line.costType} onChange={e=>setLine({...line,costType:e.target.value as CostingLine['costType']})}>{Object.entries(costTypes).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><label className="text-sm">{text("Fournisseur / prestataire","Supplier / contractor")}<select className={input} value={line.vendorId??''} onChange={e=>setLine({...line,vendorId:e.target.value||undefined})}><option value="">{missing}</option>{data?.vendors.map(v=><option key={v.id} value={v.id}>{v.label}</option>)}</select></label></div><p className="text-xs">{text('Quantités à 6 décimales maximum, prix unitaires à 2 décimales. La marge est calculée sur le prix de vente.', 'Use up to 6 decimal places for quantities and 2 for unit prices. Margin is based on sales price.')}</p>
 </P6BusinessForm>:publishing?<P6BusinessForm dirty={Boolean(reason.trim())} valid={Boolean(reason.trim())} disabledReason={!publicationReady||selected?.id!==publishing.id?text('La version à publier doit être confirmée.','The version to publish must be confirmed.'):undefined} onCancel={()=>setPublishing(null)} onSave={async()=>{await command('PUBLISH_COSTING_VERSION',publishing.id,{},reason);await query.refetch();setPublishing(null);setReason('');}}><p className="text-sm">{text('La publication fige les lignes et le dossier économique de la version','Publishing locks the lines and costing data of version')} {publishing.version}. {text('Le serveur vérifie la dernière version du devis et la concordance du montant.','The server checks the latest quote version and matching amount.')}</p><label className="block text-sm">{text("Motif","Reason")} <span className="text-rose-600">*</span><input required className={input} value={reason} onChange={e=>setReason(e.target.value)}/></label></P6BusinessForm>:<>
 <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><p className="text-sm">{data?.quote.title}</p>{!editing&&data?.canCreate&&<P6Button onClick={begin}>{selected?text('Nouvelle version','New version'):text('Créer le chiffrage','Create costing')}</P6Button>}</div>
 {!editing&&<><label className="block text-sm">{text("Version du chiffrage","Costing version")}<select className={input} value={selected?.id??''} onChange={e=>setHistory(offset,e.target.value)}>{data?.versions.map(v=><option key={v.id} value={v.id}>V{v.version} · {v.status==='PUBLISHED'?text('Publiée','Published'):text('Brouillon','Draft')} · {text('devis','quote')} V{v.quote_version}</option>)}</select></label>{!selected&&<P6EmptyState title={text("Aucun chiffrage","No costing versions")} description={data?.canCreate?'Créez un dossier économique avec lignes, périmètre, planning, hypothèses et risques.':'Le chiffrage nécessite les droits appropriés et une qualification AO favorable si une opportunité est liée.'}/>}<div className="my-3 flex items-center justify-end gap-2"><span className="text-xs">{data?.versionsTotal??0} versions</span><P6Button disabled={!offset} onClick={()=>{setHistory(Math.max(0,offset-10));}}>{text("Versions récentes","Newer versions")}</P6Button><P6Button disabled={offset+10>=(data?.versionsTotal??0)} onClick={()=>{setHistory(offset+10);}}>{text("Versions précédentes","Older versions")}</P6Button>{publicationReady&&selected&&<P6Button onClick={()=>{setPublishing(selected);setReason('');}}>{text("Publier la version","Publish version")}</P6Button>}</div></>}
 {!editing&&data?.canConfigureMargin&&<P6MarginPolicyEditor key={data.marginPolicy.version} policy={data.marginPolicy} command={command} onDone={async()=>{await query.refetch();}}/>}
 {!editing&&selected?.canGenerate&&<div className="my-3 flex flex-wrap gap-2">{data?.canGenerateInternal&&<P6GeneratedDocumentButton key={`${selected.id}-internal`} orgId={orgId} costingId={selected.id} kind="TECHNICAL_SHEET" onGenerated={()=>query.refetch()}/>} {data?.canGenerateClient&&<P6GeneratedDocumentButton key={`${selected.id}-client`} orgId={orgId} costingId={selected.id} kind="CLIENT_PROPOSAL" onGenerated={()=>query.refetch()}/>}</div>}
 {!editing&&selected&&catalogueDocuments(generated,selected.id,data?.quote.reference??'')}
 {editing&&<P6Button disabled={lines.length>=200} onClick={()=>editLine()}>{text("Ajouter une ligne","Add line")}</P6Button>}
 <P6DataTable label={text("Lignes de chiffrage","Costing lines")} rows={displayed} exportConfig={{fileName:`p6one-chiffrage-${data?.quote.reference??'offre'}`}} emptyTitle={text("Aucune ligne de chiffrage","No costing lines")} emptyDescription={text("Ajoutez une ligne pour décrire les achats, prestations, ressources, frais ou provisions nécessaires.","Add a line for purchases, services, resources, expenses or provisions.")} columns={[
 {key:'lot',label:'Lot',value:l=>l.lot,filter:{kind:'text'}},{key:'subLot',label:text('Sous-lot','Sublot'),value:l=>l.subLot??'',filter:{kind:'text'}},{key:'designation',label:text('Désignation','Description'),value:l=>l.designation,filter:{kind:'text'}},{key:'description',label:text('Description','Details'),value:l=>l.description,filter:{kind:'text'}},{key:'costType',label:text('Type de coût','Cost type'),value:l=>costTypes[l.costType],filter:{kind:'text'}},{key:'vendor',label:text('Fournisseur / prestataire','Supplier / contractor'),value:l=>vendor(l.vendorId),filter:{kind:'text'}},{key:'unit',label:text('Unité','Unit'),value:l=>l.unit,filter:{kind:'text'}},{key:'quantity',label:text('Quantité','Quantity'),value:l=>Number(l.quantity),filter:{kind:'number'}},{key:'unitCost',label:text('Coût unitaire','Unit cost'),value:l=>l.unitCost,render:l=>money(Math.round(Number(l.unitCost)*100),currency)},{key:'cost',label:text('Coût total','Total cost'),value:l=>costingLineAmounts(l).costMinor/100,render:l=>money(costingLineAmounts(l).costMinor,currency)},{key:'unitSale',label:text('Prix de vente unitaire','Unit sale price'),value:l=>l.unitSalePrice,render:l=>money(Math.round(Number(l.unitSalePrice)*100),currency)},{key:'sale',label:text('Prix de vente total','Total sales price'),value:l=>costingLineAmounts(l).saleMinor/100,render:l=>money(costingLineAmounts(l).saleMinor,currency)},{key:'margin',label:text('Marge brute','Gross margin'),value:l=>costingLineAmounts(l).marginMinor/100,render:l=>money(costingLineAmounts(l).marginMinor,currency)},{key:'marginPercent',label:text('Marge %','Margin %'),value:l=>costingLineAmounts(l).grossMarginPercent??missing,render:l=>formatP6Percent(costingLineAmounts(l).grossMarginPercent,{locale,precision:2,fallback:missing})},{key:'reference',label:text('Référence','Reference'),value:l=>l.reference??'',filter:{kind:'text'}},{key:'comment',label:text('Commentaire','Comment'),value:l=>l.comment??'',filter:{kind:'text'}},
 ]} actions={editing?l=><P6ActionMenu label={l.designation} onEdit={()=>editLine(l)} onDelete={()=>setLines(current=>current.filter(item=>item.id!==l.id))}/>:undefined}/>
 {calculationError&&<p role="alert">{calculationError}</p>}{totals&&(editing||selected)&&<section className="my-4 space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700"><h3 className="font-semibold">{text("Synthèse économique","Costing summary")}{editing?text(' · aperçu recalculé',' · recalculated preview'):''}</h3><dl className="grid grid-cols-2 gap-2 text-sm">{[[text('Coût total','Total cost'),money(totals.costMinor,currency)],[text('Prix de vente total','Total sales price'),money(totals.saleMinor,currency)],[text('Marge brute','Gross margin'),money(totals.marginMinor,currency)],[text('Marge brute %','Gross margin %'),formatP6Percent(totals.grossMarginPercent,{locale,precision:2,fallback:missing})]].map(([label,value])=><div key={label}><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl><p className="text-xs">{text('Gouvernance :','Governance:')} <P6SemanticBadge tone={marginTone(totals.grossMarginPercent,selected?.margin_policy)} label={({success:text('Marge conforme','Margin meets policy'),warning:text('Marge à surveiller','Margin needs monitoring'),danger:text('Marge sous le seuil','Margin below threshold'),neutral:text('Marge non calculable','Margin unavailable')})[marginTone(totals.grossMarginPercent,selected?.margin_policy)]}/> {text('· seuils de la politique versionnée. La publication exige le prix du devis (','· versioned policy thresholds. Publishing requires the quoted price (')}{formatP6Currency(data?.quote.amount,{locale,currency,precision:2,fallback:missing})}).</p><P6Accordion title={text("Répartition par type de coût","Breakdown by cost type")}><dl className="mt-2 grid grid-cols-2 gap-2 text-xs">{Object.entries(totals.breakdown).filter(([,amount])=>amount!==0).map(([key,amount])=><div key={key}><dt>{costTypes[key as keyof typeof costTypes]}</dt><dd>{money(amount,currency)}</dd></div>)}</dl></P6Accordion></section>}
 {comparison&&<p className="my-3 text-xs">Écarts avec V{selected!.version-1} : coût {money(comparison.costMinor,currency)}, prix {money(comparison.saleMinor,currency)}, marge {money(comparison.marginMinor,currency)}. Périmètre {comparison.scopeChanged?'modifié':'inchangé'}, planning {comparison.planningChanged?'modifié':'inchangé'}, hypothèses {comparison.assumptionsChanged?'modifiées':'inchangées'}, risques {comparison.risksChanged?'modifiés':'inchangés'}.</p>}
 {editing?<P6BusinessForm dirty={dirty} valid={Boolean(lines.length&&totals&&!calculationError&&metadata.scope.trim()&&metadata.planning.trim()&&reason.trim())} onCancel={()=>setEditing(false)} onSave={saveVersion}><div className="grid gap-3 sm:grid-cols-2">{Object.keys(emptyMetadata).map(key=><label key={key} className="text-sm">{({scope:text('Périmètre et exclusions','Scope and exclusions'),planning:text('Planning et ressources','Schedule and resources'),assumptions:text('Hypothèses — une par ligne','Assumptions — one per line'),risks:text('Risques et sous-traitance — un par ligne','Risks and subcontracting — one per line')})[key as keyof Metadata]}{['scope','planning'].includes(key)&&<span className="text-rose-600"> *</span>}<textarea required={['scope','planning'].includes(key)} className={input} value={metadata[key as keyof Metadata]} onChange={e=>setMetadata({...metadata,[key]:e.target.value})}/></label>)}</div><P6CommercialTerms value={terms} onChange={setTerms}/><label className="block text-sm">{text("Motif","Reason")} <span className="text-rose-600">*</span><input required className={input} value={reason} onChange={e=>setReason(e.target.value)}/></label><p className="text-xs">{text('L’enregistrement crée une nouvelle version immuable et invalide le GO précédent. Le serveur calcule les totaux et applique la politique de marge.','Saving creates an immutable version and invalidates the previous approval. The server calculates totals and applies the margin policy.')}</p></P6BusinessForm>:selected&&<dl className="mt-4 space-y-3 text-sm">{[[text('Périmètre','Scope'),selected.scope],[text('Planning et ressources','Schedule and resources'),selected.planning],[text('Hypothèses','Assumptions'),selected.assumptions.join(' · ')||missing],[text('Risques','Risks'),selected.risks.join(' · ')||missing]].map(([label,value])=><div key={label}><dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap">{value}</dd></div>)}</dl>}
 {!editing&&selected&&<P6CommercialTerms value={selected.commercial_terms??{}}/>}
 </>}
 </P6Drawer>;
}
