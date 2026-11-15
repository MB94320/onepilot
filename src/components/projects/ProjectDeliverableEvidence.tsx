'use client';

import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6Button,P6EmptyState,P6PropertyGrid} from '@/components/p6/P6Primitives';
import {P6DocumentVersionHistory} from '@/components/p6/P6DocumentVersionHistory';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {documentCataloguePath,documentCatalogueStatus} from '@/lib/business/documentReferences';
import {deliverableEvidenceCode,deliverableEvidencePath,readDeliverableEvidenceResponse,type DeliverableEvidenceScope} from '@/lib/projects/deliverableDocumentEvidence';
import {projectPlanningTaskId} from '@/lib/projects/projectDetailNavigation';

function EvidenceLookup({orgId,organizationId,scope,code,label}:{orgId:string;organizationId:string;scope:DeliverableEvidenceScope;code:string;label:string}){
 const [requested,setRequested]=useState(false);
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const query=useQuery({
  queryKey:['delivery-evidence',orgId,organizationId,scope.projectId,scope.recordId,scope.kind,code],
  enabled:requested,retry:false,staleTime:0,gcTime:0,refetchOnMount:'always',
  queryFn:async({signal})=>readDeliverableEvidenceResponse(
   await fetch(deliverableEvidencePath(orgId,scope),{cache:'no-store',credentials:'same-origin',signal}),organizationId,scope,code,
  ),
 });
 const result=query.isSuccess&&query.isFetchedAfterMount&&!query.isFetching&&!query.isPlaceholderData?query.data:null;
 const document=result?.state==='verified'?result.document:null;
 const retryable=query.error?.message!=='EVIDENCE_READ_DENIED'&&query.error?.message!=='EVIDENCE_REFERENCE_CHANGED';
 const errorDescription=query.error?.message==='EVIDENCE_READ_DENIED'
  ?text('La fiche n’est pas accessible avec les droits actuels sur Projet et GED.','The record is unavailable with the current Project and document access.')
  :query.error?.message==='EVIDENCE_REFERENCE_CHANGED'
   ?text('La référence a changé. Rechargez le livrable avant de relancer la vérification.','The reference changed. Reload the deliverable before retrying.')
   :text('La source documentaire est indisponible.','The document source is unavailable.');
 return <section className="space-y-2" aria-label={label}>
  {!requested?<P6Button onClick={()=>setRequested(true)}>{label}</P6Button>:
   query.isFetching||query.isPending?<p role="status">{text('Vérification dans le catalogue GED…','Checking the document catalogue…')}</p>:
   query.isError?<P6EmptyState title={text('Vérification GED interrompue','Document verification interrupted')} description={errorDescription}
    action={retryable?<P6Button onClick={()=>void query.refetch()}>{text('Réessayer','Retry')}</P6Button>:undefined}/>:
   result?.state==='ambiguous'?<P6EmptyState title={text('Référence ambiguë','Ambiguous reference')}
    description={text('Plusieurs fiches accessibles portent le même code. Vérifiez la référence avant de poursuivre.','More than one accessible record uses this code. Confirm the reference before continuing.')}/>:
   result?.state==='unmatched'?<P6EmptyState title={text('Aucune fiche GED correspondante','No matching document record')}
    description={text('Aucune fiche accessible ne porte exactement ce code dans l’organisation active.','No accessible record matches this exact code in the active organization.')}/>:
   document&&<>
    <P6PropertyGrid columns={2} items={[
     {label:text('Fiche GED correspondant au code','Document record matching the code'),value:`${document.code} · ${document.title}`},
     {label:text('Statut de la fiche','Record status'),value:documentCatalogueStatus(document.status,document.fileReferenced,english?'en':'fr')},
     {label:text('Fichier référencé dans la fiche','File reference on record'),value:document.fileReferenced?text('Oui','Yes'):text('Aucun','None')},
    ]}/>
    <p className="text-sm">{text('La correspondance du code confirme la fiche catalogue. La version transmise ou utilisée pour la décision reste à vérifier.','The matching code confirms the catalogue record. The version delivered or used for the decision still needs verification.')}</p>
    <P6DocumentVersionHistory orgId={orgId} documentId={document.id}/>
    <Link href={documentCataloguePath(orgId,document.id)} prefetch={false} className={goldenSecondaryButtonClassName}>
     {text('Ouvrir la fiche GED vérifiée','Open the verified document record')}
    </Link>
   </>}
 </section>;
}

export function ProjectDeliverableEvidence({row,surface}:{row:Record<string,unknown>;surface:'projects'|'quality'}){
 const english=useP6SelectorLanguage()==='EN';
 const {orgId}=useParams<{orgId:string}>();
 const tenant=useP6Tenant();
 const organizationId=typeof row.organization_id==='string'?row.organization_id:'';
 const projectId=projectPlanningTaskId(row.project_id),recordId=projectPlanningTaskId(row.id);
 if(!orgId||!organizationId||!projectId||!recordId||!tenant.active||tenant.active.id!==organizationId||
    (tenant.active.id!==orgId&&tenant.active.slug!==orgId)||tenant.loading||tenant.switching||tenant.error||
    ![surface,'projects','documents'].every(module=>tenant.allowedModules.includes(module)))return null;
 const recorded=deliverableEvidenceCode(row,'recorded'),decision=deliverableEvidenceCode(row,'decision');
 if(!recorded&&!decision)return null;
 const lookups=[
  {kind:'recorded' as const,code:recorded,label:english?'Verify recorded reference in the document catalogue':'Vérifier la référence enregistrée dans la GED'},
  {kind:'decision' as const,code:decision,label:english?'Verify decision reference in the document catalogue':'Vérifier la référence de décision dans la GED'},
 ];
 return <div className="mt-3 space-y-3">{lookups.map(({kind,code,label})=>code&&
  <EvidenceLookup key={`${organizationId}:${projectId}:${recordId}:${kind}:${code}`} orgId={orgId} organizationId={organizationId}
   scope={{projectId,recordId,kind}} code={code} label={label}/>)}</div>;
}
