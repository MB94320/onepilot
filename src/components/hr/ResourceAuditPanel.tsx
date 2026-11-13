'use client';
import {useState} from 'react';
import {Clock3} from 'lucide-react';
import {P6Button,P6Drawer} from '@/components/p6/P6Primitives';
import {useQuery} from '@tanstack/react-query';
import {createClient} from '@/lib/supabase/client';
import {resourceAuditEntityLabel,resourceAuditPresentation,type ResourceAuditRow} from '@/lib/hr/resourceContracts';
import {ResourceDataTable as P6DataTable} from './ResourceDataTable';
const db=createClient();
type AuditScope={organizationId:string;employeeId?:string;entityId?:string;entityTypes?:readonly string[]};

export function ResourceAuditPanel({organizationId,employeeId,entityId,entityTypes}:AuditScope){
 const query=useQuery({queryKey:['resource-server-audit',organizationId,employeeId,entityId,entityTypes],queryFn:async()=>{
  let request=db.from('p6one_hr_resource_activity' as never).select('id,organization_id,employee_id,entity_type,entity_id,action,performed_by,performed_at,performed_by_name').eq('organization_id',organizationId).order('performed_at',{ascending:false}).limit(30);
  if(employeeId)request=request.eq('employee_id',employeeId);if(entityId)request=request.eq('entity_id',entityId);
  if(entityTypes?.length)request=request.in('entity_type',[...entityTypes]);
  const result=await request;if(result.error)throw Error('Le journal serveur n’est pas accessible. Aucun historique local ne le remplace.');
  return (result.data??[]) as unknown as ResourceAuditRow[];
 }});
 return <P6DataTable label="Historique RH serveur" minWidthClassName="min-w-[620px]" rows={query.data??[]} loading={query.isLoading} error={query.error?.message} onRetry={()=>void query.refetch()} canCopy={false} canExport={false} contextKey="rh-server-audit" legend="30 derniers événements des ledgers existants · lecture seule selon vos droits · aucun événement synthétique client." columns={[
  {key:'date',label:'Date',value:row=>row.performed_at.slice(0,10),filter:{kind:'date'},render:row=>new Date(row.performed_at).toLocaleString('fr-FR')},
  {key:'object',label:'Objet',value:row=>resourceAuditEntityLabel(row.entity_type)},
  {key:'action',label:'Action',value:row=>resourceAuditPresentation(row).title},
  {key:'actor',label:'Auteur',value:row=>row.performed_by_name&&row.performed_by_name!=='Utilisateur inconnu'?row.performed_by_name:row.performed_by??'Acteur non disponible'},
 ]}/>;
}

export function ResourceHistoryAction({subtitle="Derniers événements accessibles dans cette organisation.",...scope}:AuditScope & {subtitle?:string}){
 const [open,setOpen]=useState(false);
 return <><P6Button variant="secondary" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}><Clock3 aria-hidden className="h-4 w-4"/>Historique RH</P6Button>
 {open&&<P6Drawer title="Historique RH" subtitle={subtitle} size="xl" onClose={()=>setOpen(false)}><ResourceAuditPanel {...scope}/></P6Drawer>}</>;
}
