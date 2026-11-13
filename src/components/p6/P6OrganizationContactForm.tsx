'use client';
import {useEffect,useRef,useState} from 'react';
import {P6Drawer} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6SearchableSelect} from './P6SearchableSelect';
import {P6Countries,resolveP6Country,p6ContinentLabel} from '@/lib/p6-ui/worldGeography';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {EXTERNAL_ORGANIZATION_ROLES,type ExternalOrganizationRole} from '@/lib/canonical/models';
import type {ThirdPartyWorkspaceParty,ThirdPartyWorkspaceContact} from '@/components/commerce/ThirdPartiesWorkspace';
import {suggestPostalAddress,type PostalSuggestion} from '@/lib/geo/addressProvider';
const labels:Record<ExternalOrganizationRole,string>={prospect:'Prospect',client:'Client',supplier:'Fournisseur',partner:'Partenaire',subcontractor:'Sous-traitant',provider:'Prestataire'};
type Props={kind:'organization'|'contact';party?:ThirdPartyWorkspaceParty|null;contact?:ThirdPartyWorkspaceContact|null;parties:readonly ThirdPartyWorkspaceParty[];onClose:()=>void;onSave:(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<void>};
const input=goldenInputClassName+' mt-1';
export function P6OrganizationContactForm({kind,party,contact,parties,onClose,onSave}:Props){
 const isOrganization=kind==='organization';const row=isOrganization?party:contact;
 const address=(key:string)=>typeof party?.address?.[key]==='string'?String(party.address[key]):'';
 const initial={name:isOrganization?party?.name??'':contact?.displayName??'',tradeName:party?.tradeName??'',registrationIdentifier:party?.registrationIdentifier??'',vatNumber:party?.vatNumber??'',email:isOrganization?party?.email??'':contact?.email??'',phone:isOrganization?party?.phone??'':contact?.phone??'',street:address('street'),postalCode:address('postal_code'),city:party?.city??'',region:address('region'),country:party?.country??'',jobTitle:contact?.jobTitle??'',organizationId:contact?.externalOrganizationId??'',status:(isOrganization?party?.status:contact?.status)?.toUpperCase()??'ACTIVE'};
 const [fields,setFields]=useState(initial);const [roles,setRoles]=useState<ExternalOrganizationRole[]>([...(party?.roles??[])]);const [reason,setReason]=useState('');
 const [suggestions,setSuggestions]=useState<PostalSuggestion[]>([]);const postalRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{let active=true;if(!isOrganization||!fields.postalCode.trim()||!fields.country.trim())return()=>{active=false;};void suggestPostalAddress(fields.country,fields.postalCode).then(items=>{if(active)setSuggestions(items);});return()=>{active=false;};},[fields.postalCode,fields.country,isOrganization]);
 const dirty=JSON.stringify(fields)!==JSON.stringify(initial)||JSON.stringify(roles)!==JSON.stringify(party?.roles??[])||Boolean(reason);
 const valid=Boolean(fields.name.trim()&&reason.trim())&&(!fields.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email));
 function field(key:keyof typeof fields,label:string,type='text',required=false){return <label className="block text-sm">{label}{required&&<span className="text-rose-600 dark:text-rose-400"> *</span>}<input ref={key==='postalCode'?postalRef:undefined} className={input} type={type} required={required} value={fields[key]} onChange={e=>{setFields({...fields,[key]:e.target.value});if(key==='postalCode'||key==='country')setSuggestions([]);}}/></label>;}
 return <P6Drawer title={(row?'Modifier ':'Créer ')+(isOrganization?'une organisation':'un contact')} subtitle="Référentiel canonique · rattachement explicite par identifiant" onClose={onClose}>
  <P6BusinessForm dirty={dirty} valid={valid} onCancel={onClose} onSave={async()=>{
   const payload:Record<string,unknown>=isOrganization?{legalName:fields.name,tradeName:fields.tradeName,roles,registrationIdentifier:fields.registrationIdentifier,vatNumber:fields.vatNumber,email:fields.email,phone:fields.phone,status:fields.status,address:{street:fields.street,postal_code:fields.postalCode,city:fields.city,region:fields.region,country_code:fields.country}}:{displayName:fields.name,jobTitle:fields.jobTitle,email:fields.email,phone:fields.phone,status:fields.status,organizationId:fields.organizationId||null};
   await onSave(isOrganization?(party?'UPDATE_ORGANIZATION':'CREATE_ORGANIZATION'):(contact?'UPDATE_CONTACT':'CREATE_CONTACT'),row?.id??null,payload,reason.trim());onClose();
  }}>
   {field('name',isOrganization?'Raison sociale':'Nom affiché','text',true)}
   {isOrganization?<>
    {field('tradeName','Nom commercial')}
    <fieldset><legend className="text-sm">Types d’organisation</legend><div className="mt-2 flex flex-wrap gap-3">{EXTERNAL_ORGANIZATION_ROLES.map(role=><label key={role} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={roles.includes(role)} onChange={e=>setRoles(e.target.checked?[...roles,role]:roles.filter(value=>value!==role))}/>{labels[role]}</label>)}</div><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Plusieurs relations peuvent appartenir à une seule organisation. Sans type renseigné : à qualifier.</p></fieldset>
    <div className="grid gap-3 sm:grid-cols-2">{field('registrationIdentifier','Identifiant légal')}{field('vatNumber','N° TVA')}</div>
    {field('street','Adresse')}<div className="grid gap-3 sm:grid-cols-2">{field('postalCode','Code postal')}{field('city','Ville')}{field('region','Région')}<P6SearchableSelect label="Pays — code ISO" value={fields.country} options={[{value:'',label:'Non renseigné'},...(fields.country&&!P6Countries.some(country=>country.alpha2===fields.country)?[{value:fields.country,label:resolveP6Country(fields.country)?.name??fields.country+' — valeur historique à vérifier'}]:[]),...P6Countries.map(country=>({value:country.alpha2,label:country.name,group:p6ContinentLabel(country.continent),keywords:country.alpha3})).sort((a,b)=>a.label.localeCompare(b.label,'fr'))]} onChange={country=>{setFields({...fields,country});setSuggestions([]);}}/></div><p className="text-xs text-slate-600 dark:text-slate-300">Choisissez le pays pour les suggestions disponibles. Ville et région restent modifiables manuellement ; aucune proposition n’est appliquée automatiquement.</p>
    {suggestions.length>0&&<section aria-label="Communes proposées — France" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setSuggestions([]);postalRef.current?.focus();}}} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700"><p className="mb-1 text-xs text-slate-600 dark:text-slate-300">Communes proposées — France</p>{suggestions.map(item=><button key={item.label} type="button" className="block w-full rounded px-2 py-2 text-left text-sm hover:bg-blue-50 focus-visible:outline-2 dark:hover:bg-blue-950" onClick={()=>{setFields({...fields,city:item.city,region:item.region,country:item.countryCode});setSuggestions([]);postalRef.current?.focus();}}>{item.label}</button>)}</section>}
   </>:<><label className="block text-sm">Organisation<select className={input} value={fields.organizationId} onChange={e=>setFields({...fields,organizationId:e.target.value})}><option value="">Non rattaché</option>{parties.filter(p=>p.status==='active'||p.id===fields.organizationId).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><span className="text-xs text-slate-500 dark:text-slate-400">Rattachement manuel à une organisation de ce périmètre, sans rapprochement par nom.</span></label>{field('jobTitle','Fonction')}</>}
   <div className="grid gap-3 sm:grid-cols-2">{field('email','E-mail','email')}{field('phone','Téléphone','tel')}</div>
   <label className="block text-sm">Statut<select className={input} value={fields.status} onChange={e=>setFields({...fields,status:e.target.value})}>{[['ACTIVE','Actif'],['PENDING','À qualifier'],['SUSPENDED','Suspendu'],['ARCHIVED','Archivé']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <label className="block text-sm">Motif <span className="text-rose-600 dark:text-rose-400">*</span><input required className={input} value={reason} onChange={e=>setReason(e.target.value)}/><span className="text-xs text-slate-500 dark:text-slate-400">Obligatoire, conservé dans l’audit. Aucun minimum de longueur arbitraire.</span></label>
  </P6BusinessForm>
 </P6Drawer>;
}
