'use client';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {P6Drawer,P6EmptyState,P6Button} from '@/components/p6/P6Primitives';
import {AuditMetadataForm,type AuditMetadataValues} from './AuditMetadataForm';
import {auditMetadataOptionalPatch} from '@/lib/projects/auditMetadataPolicy';
import type {AuditRegistryEntry} from '@/lib/projects/auditRegistry';
type Row=Record<string,unknown>;
type Project={id:string;code:string;name:string;canWrite:boolean};
export function AuditRegistryRecordDrawer({orgId,projects,editing,onClose,onSaved}:{orgId:string;projects:Project[];editing?:AuditRegistryEntry;onClose:()=>void;onSaved:(id?:string)=>void}){
 const [projectId,setProjectId]=useState(editing?.projectId??''),[newId]=useState(()=>crypto.randomUUID());
 const url=`/api/organizations/${encodeURIComponent(orgId)}/projects/${encodeURIComponent(projectId)}/audits`;
 const query=useQuery<{audits:Row[];people:{id:string;name:string}[];canWrite:boolean}>({queryKey:['quality-target-audits',orgId,projectId],enabled:Boolean(projectId),retry:false,queryFn:async({signal})=>{const response=await fetch(url,{signal,cache:'no-store'}),value=await response.json();if(!response.ok)throw Error(value.message??'Contexte Audit non accessible.');return value;}});
 const record=editing?query.data?.audits.find(a=>a.id===editing.id):undefined;
 const initial:AuditMetadataValues=record?{project_id:projectId,audit_type:String(record.audit_type),date1:String(record.audit_date),employee_id:String(record.responsible_employee_id??''),owner_name:String(record.responsible_name??''),auditor_name:String(record.auditor_name??''),status:String(record.status),comment:String(record.comments??''),audit_title:String(record.audit_title??''),audit_scope:String(record.audit_scope??''),auditee_employee_ids:Array.isArray(record.auditee_employee_ids)?record.auditee_employee_ids.map(String):[],external_auditees:String(record.external_auditees??'')}:{project_id:'',audit_type:'internal',date1:'',employee_id:'',owner_name:'',auditor_name:'',status:'planned',comment:'',audit_title:'Quality Target — P6ONE',audit_scope:'',auditee_employee_ids:[],external_auditees:''};
 return <P6Drawer size="xl" expandable title={editing?'Modifier l’audit':'Créer un audit'} subtitle={editing?.number??'Projet existant · Quality Target V1 · aucune réponse présumée'} onClose={onClose}>
  {query.error&&<p role="alert" className="text-sm">{query.error.message}</p>}
  {projectId&&query.isFetching&&<p role="status" className="text-sm">Lecture des responsables et des droits du projet…</p>}
  {projectId&&query.data&&!query.data.canWrite&&<p role="note" className="text-sm">L’écriture requiert les droits Projet et Qualité existants. Aucun droit n’est ajouté depuis ce formulaire.</p>}
  {editing&&!record?<P6EmptyState title={query.isPending&&!query.error?'Chargement de l’audit':'Audit indisponible'} description={query.isPending&&!query.error?'Lecture des métadonnées et de la version conservée ; aucun résultat n’est recalculé.':'L’audit demandé n’a pas pu être lu dans le périmètre courant. Aucun résultat ni droit n’est déduit de cette absence.'} action={!query.isPending||query.error?<P6Button onClick={()=>void query.refetch()}>Réessayer</P6Button>:undefined}/>:<AuditMetadataForm initial={initial} editing={Boolean(editing)} checklistStarted={Boolean(record&&record.checklist_status!=='not_started')} projects={projects.filter(p=>p.canWrite||p.id===projectId).map(p=>({id:p.id,label:`${p.code} · ${p.name}`}))} employees={(query.data?.people??[]).map(p=>({id:p.id,label:p.name}))} contextReady={Boolean(query.data?.canWrite)&&!query.isFetching} onProjectChange={setProjectId} onCancel={onClose} onSave={async values=>{
   const response=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation:editing?'metadata':'create',...(editing?{auditId:editing.id,updatedAt:record?.updated_at,status:values.status}:{id:newId}),date:values.date1,type:values.audit_type,auditor:values.auditor_name,ownerId:values.employee_id,responsibleName:values.owner_name,comment:values.comment,...auditMetadataOptionalPatch(values,record)})});
   const result=await response.json();if(!response.ok)throw Error(result.message??'Enregistrement Audit refusé.');onSaved(editing?undefined:String(result.id));
  }}/>}
 </P6Drawer>;
}
