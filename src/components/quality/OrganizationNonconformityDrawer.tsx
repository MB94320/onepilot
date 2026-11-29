'use client';

import {useRef,useState} from 'react';
import {P6BusinessForm} from '@/components/p6/P6BusinessForm';
import {P6Drawer} from '@/components/p6/P6Primitives';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {useP6Tenant} from '@/components/p6/P6TenantContext';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {createClient} from '@/lib/supabase/client';
import {formatP6Date} from '@/lib/p6-ui/formatters';

const copy={
 FR:{heading:'Non-conformité de l’organisation',scope:'Périmètre : organisation, sans projet',title:'Intitulé',description:'Description',severity:'Gravité',reference:'Référence',status:'Statut',open:'Ouverte',detected:'Détectée le',none:'Non renseignée', denied:'Vous ne pouvez pas déclarer une non-conformité dans cette organisation.',failure:'La déclaration n’a pas pu être enregistrée.',conflict:'Cette déclaration existe déjà avec un contenu différent.',capacity:'La numérotation des non-conformités est indisponible.',severities:['Observation','Mineure','Majeure','Critique']},
 EN:{heading:'Organization nonconformity',scope:'Scope: organization, without a project',title:'Title',description:'Description',severity:'Severity',reference:'Reference',status:'Status',open:'Open',detected:'Detected on',none:'Not entered',denied:'You cannot report a nonconformity in this organization.',failure:'The report could not be saved.',conflict:'This report already exists with different details.',capacity:'Nonconformity numbering is unavailable.',severities:['Observation','Minor','Major','Critical']},
};
const severities=['observation','minor','major','critical'];
type Row=Record<string,unknown>;

export function OrganizationNonconformityDrawer({row,onClose,onSaved}:{row?:Row;onClose:()=>void;onSaved:()=>void}){
 const language=useP6SelectorLanguage();
 const labels=copy[language==='EN'?'EN':'FR'];
 const tenant=useP6Tenant();
 const [title,setTitle]=useState('');
 const [description,setDescription]=useState('');
 const [severity,setSeverity]=useState('minor');
 const requestId=useRef<string|null>(null);
 async function save(){
  if(!tenant.active?.id)throw Error(labels.denied);
  requestId.current??=crypto.randomUUID();
  const {data,error}=await createClient().rpc('p6_organization_nc_create',{
   p_tenant:tenant.active.id,p_id:requestId.current,p_title:title,p_description:description,p_severity:severity,
  });
  if(error){
   if(error.code==='42501')throw Error(labels.denied);
   if(error.code==='23505')throw Error(labels.conflict);
   if(['NUMBERING_LIMIT_REACHED','QUALITY_ORGANIZATION_NC_NUMBER_UNAVAILABLE'].includes(error.message))throw Error(labels.capacity);
   throw Error(labels.failure);
  }
  const receipt=data as unknown as {id?:string;code?:string}|null;
  if(!receipt||receipt.id!==requestId.current||!receipt.code||!/^NCR-[0-9]{4}-[0-9]{3}$/.test(receipt.code))throw Error(labels.failure);
  onSaved();
 }
 return <P6Drawer title={labels.heading} onClose={onClose}>
  <p className="mb-4 text-sm">{labels.scope}</p>
  {row?<dl className="grid gap-3 text-sm sm:grid-cols-2">
   <div><dt className="font-semibold">{labels.reference}</dt><dd>{String(row.code)}</dd></div>
   <div><dt className="font-semibold">{labels.title}</dt><dd>{String(row.title)}</dd></div>
   <div><dt className="font-semibold">{labels.status}</dt><dd>{row.status==='open'?labels.open:String(row.status)}</dd></div>
   <div><dt className="font-semibold">{labels.severity}</dt><dd>{labels.severities[severities.indexOf(String(row.severity))]??labels.none}</dd></div>
   <div><dt className="font-semibold">{labels.detected}</dt><dd>{formatP6Date(typeof row.detected_at==='string'?row.detected_at:null,{locale:language==='EN'?'en':'fr'})}</dd></div>
   <div className="sm:col-span-2"><dt className="font-semibold">{labels.description}</dt><dd className="whitespace-pre-wrap">{String(row.description??labels.none)}</dd></div>
  </dl>:<P6BusinessForm dirty={Boolean(title||description||severity!=='minor')} valid={Boolean(title.trim())} onSave={save} onCancel={onClose}>
   <label className="block space-y-1 text-sm"><span>{labels.title}</span><input required maxLength={200} className={goldenInputClassName} value={title} onChange={event=>setTitle(event.target.value)}/></label>
   <label className="block space-y-1 text-sm"><span>{labels.description}</span><textarea maxLength={4000} className={goldenInputClassName} value={description} onChange={event=>setDescription(event.target.value)}/></label>
   <label className="block space-y-1 text-sm"><span>{labels.severity}</span><select className={goldenInputClassName} value={severity} onChange={event=>setSeverity(event.target.value)}>
    {severities.map((key,index)=><option key={key} value={key}>{labels.severities[index]}</option>)}
   </select></label>
  </P6BusinessForm>}
 </P6Drawer>;
}
