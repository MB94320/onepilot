'use client';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {P6Drawer,P6EmptyState,P6Button} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {AuditMetadataForm,type AuditMetadataValues} from './AuditMetadataForm';
import {auditMetadataOptionalPatch} from '@/lib/projects/auditMetadataPolicy';
import type {AuditRegistryEntry} from '@/lib/projects/auditRegistry';
type Row=Record<string,unknown>;
type Project={id:string;code:string;name:string;canWrite:boolean};
export function AuditRegistryRecordDrawer({orgId,projects,editing,onClose,onSaved}:{orgId:string;projects:Project[];editing?:AuditRegistryEntry;onClose:()=>void;onSaved:(id?:string)=>void}){
 const [projectId,setProjectId]=useState(editing?.projectId??''),[newId]=useState(()=>crypto.randomUUID());
 const english=useP6SelectorLanguage()==='EN';
 const text=(fr:string,en:string)=>english?en:fr;
 const url=`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/audits`;
 const query=useQuery<{audits:Row[];people:{id:string;name:string}[];canWrite:boolean}>({queryKey:['quality-target-audits',orgId,projectId],enabled:Boolean(projectId),retry:false,queryFn:async({signal})=>{const response=await fetch(url,{signal,cache:'no-store'}),value=await response.json();if(!response.ok)throw Error(value.message??'Contexte Audit non accessible.');return value;}});
 const record=editing?query.data?.audits.find(a=>a.id===editing.id):undefined;
 const loadingRecord=query.isPending&&!query.error;
 const initial:AuditMetadataValues=record?{project_id:projectId,audit_type:String(record.audit_type),date1:String(record.audit_date),employee_id:String(record.responsible_employee_id??''),owner_name:String(record.responsible_name??''),auditor_name:String(record.auditor_name??''),status:String(record.status),comment:String(record.comments??''),audit_title:String(record.audit_title??''),audit_scope:String(record.audit_scope??''),auditee_employee_ids:Array.isArray(record.auditee_employee_ids)?record.auditee_employee_ids.map(String):[],external_auditees:String(record.external_auditees??'')}:{project_id:'',audit_type:'internal',date1:'',employee_id:'',owner_name:'',auditor_name:'',status:'planned',comment:'',audit_title:'Quality Target — P6ONE',audit_scope:'',auditee_employee_ids:[],external_auditees:''};
 return <P6Drawer size="xl" expandable title={editing?text('Modifier l’audit','Edit audit'):text('Créer un audit','Create an audit')} subtitle={editing?.number??text('Projet existant · Quality Target V1','Existing project · Quality Target V1')} onClose={onClose}>
  {query.error&&!editing&&<p role="alert" className="text-sm">{text('Les droits et responsables du projet n’ont pas pu être confirmés.','Project access and owners could not be confirmed.')}</p>}
  {projectId&&query.isFetching&&<p role="status" className="text-sm">{text('Lecture des responsables et des droits du projet…','Checking project owners and permissions…')}</p>}
  {projectId&&query.data&&!query.data.canWrite&&<p role="note" className="text-sm">{text('Les droits d’écriture Projet et Qualité sont requis.','Write access to both Projects and Quality is required.')}</p>}
  {editing&&!record?<P6EmptyState title={loadingRecord?text('Chargement de l’audit','Loading audit'):text('Audit indisponible','Audit unavailable')} description={loadingRecord?text('Lecture des métadonnées et de la version conservée.','Reading the audit details and saved version.'):text('L’audit demandé n’a pas pu être lu dans le périmètre courant.','The requested audit could not be read in the current scope.')} action={loadingRecord?undefined:<P6Button loading={query.isFetching} onClick={()=>void query.refetch()}>{text('Réessayer','Retry')}</P6Button>}/>:<AuditMetadataForm initial={initial} initialRevision={typeof record?.updated_at==='string'?record.updated_at:undefined} editing={Boolean(editing)} checklistStarted={Boolean(record&&record.checklist_status!=='not_started')} projects={projects.filter(p=>p.canWrite||p.id===projectId).map(p=>({id:p.id,label:`${p.code} · ${p.name}`}))} employees={(query.data?.people??[]).map(p=>({id:p.id,label:p.name}))} contextReady={Boolean(query.data?.canWrite)&&!query.isFetching} onProjectChange={setProjectId} onCancel={onClose} onSave={async (values,source)=>{
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:editing?'metadata':'create',...(editing?{auditId:editing.id,updatedAt:source.revision,status:values.status}:{id:newId}),date:values.date1,type:values.audit_type,auditor:values.auditor_name,ownerId:values.employee_id,responsibleName:values.owner_name,comment:values.comment,...auditMetadataOptionalPatch(values,editing?source.values:undefined)})});
   const result=await response.json();
   if(!response.ok){
    if(response.status===409&&result.error==='AUDIT_RESPONSE_STALE')throw Error(text('L’audit a changé depuis l’ouverture. Conservez votre saisie avant de rouvrir la fiche.','The audit changed after you opened it. Keep a copy of your edits before reopening the record.'));
    if(response.status===403)throw Error(text('Vos droits actuels ne permettent pas cet enregistrement.','Your current permissions do not allow this save.'));
    throw Error(english?'The audit could not be saved. Check the current record and your permissions.':result.message??'Enregistrement Audit refusé.');
   }
   onSaved(editing?undefined:String(result.id));
  }}/>}
 </P6Drawer>;
}
