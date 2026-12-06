'use client';
import {useState} from 'react';
import {Clock3} from 'lucide-react';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {P6Button,P6Drawer} from '@/components/p6/P6Primitives';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {resourceAuditEntityLabel,resourceAuditPresentation,type ResourceAuditRow} from '@/lib/hr/resourceContracts';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
const db=createClient();
type AuditScope={organizationId:string;employeeId?:string;entityId?:string;entityTypes?:readonly string[];recruitmentRecord?:boolean};

export function ResourceAuditPanel({organizationId,employeeId,entityId,entityTypes,recruitmentRecord}:AuditScope){
 const english = useP6SelectorLanguage() === "EN";
 const locale = english ? "en" : "fr";
 const t = (fr: string, en: string) => english ? en : fr;
 const recruitmentHistory=recruitmentRecord===true;
 const skillAssessmentHistory=entityTypes?.length===1&&entityTypes[0]==='skill_assessment';
 const source=recruitmentHistory?'recruitment':skillAssessmentHistory?'skill-assessment':'resource';
 const exactScope=source==='recruitment'?Boolean(entityId):source==='skill-assessment'?Boolean(employeeId&&entityId):true;
 const query=useQuery({queryKey:['resource-server-audit',source,organizationId,employeeId,entityId,entityTypes],enabled:exactScope,queryFn:async()=>{
  if(source==='recruitment'){
   if(!entityId)return [];
   const result=await db.rpc('p6one_hr_recruitment_history' as never,{p_organization_id:organizationId,p_entity_id:entityId} as never);
   if(result.error)throw Error('HR_AUDIT_READ_FAILED');
   return (result.data??[]) as unknown as ResourceAuditRow[];
  }
  if(source==='skill-assessment'){
   if(!employeeId||!entityId)return [];
   const result=await db.from('hr_audit_logs' as never)
    .select('id,organization_id,employee_id,entity_type,entity_id,action,performed_by,performed_at')
    .eq('organization_id',organizationId).eq('employee_id',employeeId).eq('entity_type','skill_assessment').eq('entity_id',entityId)
    .order('performed_at',{ascending:false}).limit(30);
   if(result.error)throw Error('HR_AUDIT_READ_FAILED');
   return ((result.data??[]) as unknown as Omit<ResourceAuditRow,'performed_by_name'>[])
    .map(row=>({...row,performed_by_name:null}));
  }
  let request=db.from('p6one_hr_resource_activity' as never).select('id,organization_id,employee_id,entity_type,entity_id,action,performed_by,performed_at,performed_by_name').eq('organization_id',organizationId).order('performed_at',{ascending:false}).limit(30);
  if(employeeId)request=request.eq('employee_id',employeeId);if(entityId)request=request.eq('entity_id',entityId);
  if(entityTypes?.length)request=request.in('entity_type',[...entityTypes]);
  const result=await request;if(result.error)throw Error('HR_AUDIT_READ_FAILED');
  return (result.data??[]) as unknown as ResourceAuditRow[];
 }});
 return <P6DataTable label={t("Historique RH serveur", "HR audit history")} minWidthClassName="min-w-[620px]" rows={query.data??[]} loading={query.isLoading} error={query.isError ? t("Journal RH indisponible.", "HR audit history unavailable.") : undefined} onRetry={()=>void query.refetch()} canCopy={false} canExport={false} contextKey="rh-server-audit" legend={t("30 derniers événements accessibles en lecture seule.", "Latest 30 events available in read-only mode.")} columns={[
  {key:'date',label:'Date',value:row=>row.performed_at.slice(0,10),filter:{kind:'date'},render:row=>new Date(row.performed_at).toLocaleString(english ? 'en-GB' : 'fr-FR')},
  {key:'object',label:t("Objet","Record"),value:row=>resourceAuditEntityLabel(row.entity_type, locale)},
  {key:'action',label:'Action',value:row=>resourceAuditPresentation(row, locale).title},
  {key:'actor',label:t('Auteur','Actor'),value:row=>row.performed_by_name&&row.performed_by_name!=='Utilisateur inconnu'?row.performed_by_name:row.performed_by??t('Acteur non disponible','Actor unavailable')},
 ]}/>;
}

export function ResourceHistoryAction({subtitle,...scope}:AuditScope & {subtitle?:string}){
 const [open,setOpen]=useState(false);
 const english = useP6SelectorLanguage() === "EN";
 const title = english ? "HR history" : "Historique RH";
 const defaultSubtitle = english ? "Latest events you can access in this organisation." : "Derniers événements accessibles dans cette organisation.";
 return <><P6Button variant="secondary" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}><Clock3 aria-hidden className="h-4 w-4"/>{title}</P6Button>
 {open&&<P6Drawer title={title} subtitle={subtitle ?? defaultSubtitle} size="xl" onClose={()=>setOpen(false)}><ResourceAuditPanel {...scope}/></P6Drawer>}</>;
}
