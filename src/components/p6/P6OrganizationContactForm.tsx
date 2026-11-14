'use client';
import {useEffect,useRef,useState} from 'react';
import {P6Drawer} from './P6Primitives';
import {P6BusinessForm} from './P6BusinessForm';
import {P6SearchableSelect} from './P6SearchableSelect';
import {P6Countries,resolveP6Country,p6ContinentLabel,p6CountryLabel,p6RegionResolver} from '@/lib/p6-ui/worldGeography';
import franceRegions from '@/lib/p6-ui/data/france-regions-simplified.json';
import {goldenInputClassName} from '@/components/golden/GoldenPage';
import {EXTERNAL_ORGANIZATION_ROLES,type ExternalOrganizationRole} from '@/lib/canonical/models';
import type {ThirdPartyWorkspaceParty,ThirdPartyWorkspaceContact} from '@/components/commerce/ThirdPartiesWorkspace';
import {suggestPostalAddress,type PostalSuggestion} from '@/lib/geo/addressProvider';
import {getThirdPartyWorkspaceCopy} from '@/components/commerce/thirdPartyWorkspaceCopy';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import {getP6SurfaceCopy} from '@/lib/p6-ui/surfaceCopy';
type Props={kind:'organization'|'contact';party?:ThirdPartyWorkspaceParty|null;contact?:ThirdPartyWorkspaceContact|null;parties:readonly ThirdPartyWorkspaceParty[];onClose:()=>void;onSave:(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string)=>Promise<void>};
const input=goldenInputClassName+' mt-1';
const franceRegionOptions=franceRegions.features.map(({properties})=>({code:properties.code,name:properties.nom}));
const resolveFrenchRegion=p6RegionResolver('FRA',franceRegionOptions);
export function P6OrganizationContactForm({kind,party,contact,parties,onClose,onSave}:Props){
 const language=useP6SelectorLanguage();
 const copy=getThirdPartyWorkspaceCopy(language==='EN');
 const surface=getP6SurfaceCopy(language);
 const isOrganization=kind==='organization';const row=isOrganization?party:contact;
 const address=(key:string)=>typeof party?.address?.[key]==='string'?String(party.address[key]):'';
 const initial={name:isOrganization?party?.name??'':contact?.displayName??'',tradeName:party?.tradeName??'',registrationIdentifier:party?.registrationIdentifier??'',vatNumber:party?.vatNumber??'',email:isOrganization?party?.email??'':contact?.email??'',phone:isOrganization?party?.phone??'':contact?.phone??'',street:address('street'),postalCode:address('postal_code'),city:party?.city??'',region:address('region'),country:party?.country??'',jobTitle:contact?.jobTitle??'',organizationId:contact?.externalOrganizationId??'',status:(isOrganization?party?.status:contact?.status)?.toUpperCase()??'ACTIVE'};
 const [fields,setFields]=useState(initial);const [roles,setRoles]=useState<ExternalOrganizationRole[]>([...(party?.roles??[])]);const [reason,setReason]=useState('');
 const historicalCountry=resolveP6Country(fields.country);
 const useFrenchRegions=historicalCountry?.alpha3==='FRA';
 const recognizedRegionCode=useFrenchRegions?resolveFrenchRegion(fields.region):null;
 const [suggestions,setSuggestions]=useState<PostalSuggestion[]>([]);const postalRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{let active=true;if(!isOrganization||!fields.postalCode.trim()||!fields.country.trim())return()=>{active=false;};void suggestPostalAddress(fields.country,fields.postalCode).then(items=>{if(active)setSuggestions(items);});return()=>{active=false;};},[fields.postalCode,fields.country,isOrganization]);
 const dirty=JSON.stringify(fields)!==JSON.stringify(initial)||JSON.stringify(roles)!==JSON.stringify(party?.roles??[])||Boolean(reason);
 const valid=Boolean(fields.name.trim()&&reason.trim())&&(!fields.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email));
 function field(key:keyof typeof fields,label:string,type='text',required=false){return <label className="block text-sm">{label}{required&&<span className="text-rose-600 dark:text-rose-400"> *</span>}<input ref={key==='postalCode'?postalRef:undefined} className={input} type={type} required={required} value={fields[key]} onChange={e=>{setFields({...fields,[key]:e.target.value});if(key==='postalCode'||key==='country')setSuggestions([]);}}/></label>;}
 const title=isOrganization?(row?copy.form.editOrganization:copy.form.createOrganization):(row?copy.form.editContact:copy.form.createContact);
 return <P6Drawer title={title} subtitle={copy.form.subtitle} onClose={onClose}>
  <P6BusinessForm dirty={dirty} valid={valid} onCancel={onClose} onSave={async()=>{
   const payload:Record<string,unknown>=isOrganization?{legalName:fields.name,tradeName:fields.tradeName,roles,registrationIdentifier:fields.registrationIdentifier,vatNumber:fields.vatNumber,email:fields.email,phone:fields.phone,status:fields.status,address:{street:fields.street,postal_code:fields.postalCode,city:fields.city,region:fields.region,country_code:fields.country}}:{displayName:fields.name,jobTitle:fields.jobTitle,email:fields.email,phone:fields.phone,status:fields.status,organizationId:fields.organizationId||null};
   await onSave(isOrganization?(party?'UPDATE_ORGANIZATION':'CREATE_ORGANIZATION'):(contact?'UPDATE_CONTACT':'CREATE_CONTACT'),row?.id??null,payload,reason.trim());onClose();
  }}>
   {field('name',isOrganization?copy.legalName:copy.form.name,'text',true)}
   {isOrganization?<>
    {field('tradeName',copy.tradeName)}
    <fieldset><legend className="text-sm">{copy.organizationTypes}</legend><div className="mt-2 flex flex-wrap gap-3">{EXTERNAL_ORGANIZATION_ROLES.map(role=><label key={role} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={roles.includes(role)} onChange={e=>setRoles(e.target.checked?[...roles,role]:roles.filter(value=>value!==role))}/>{copy.roles[role]}</label>)}</div><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{copy.form.rolesHelp}</p></fieldset>
    <div className="grid gap-3 sm:grid-cols-2">{field('registrationIdentifier',copy.identifier)}{field('vatNumber',copy.vat)}</div>
    {field('street',copy.street)}<div className="grid gap-3 sm:grid-cols-2">
     {field('postalCode',copy.postalCode)}{field('city',copy.city)}
     {useFrenchRegions?<P6SearchableSelect label={copy.region} value={fields.region} options={[
      {value:'',label:copy.missing},
      ...(fields.region&&!recognizedRegionCode
       ?[{value:fields.region,label:fields.region+' · '+copy.form.historicalRegion}]:[]),
      ...franceRegionOptions.map(region=>({
       value:region.code===recognizedRegionCode?fields.region:region.name,label:region.name,keywords:region.code,
      }))
       .sort((a,b)=>a.label.localeCompare(b.label,language==='EN'?'en':'fr')),
     ]} onChange={region=>setFields(current=>({...current,region}))}/>:field('region',copy.region)}
     <P6SearchableSelect label={copy.form.country} value={fields.country} options={[
      {value:'',label:copy.missing},
      ...(fields.country&&!P6Countries.some(country=>country.alpha2===fields.country)?[{
       value:fields.country,label:historicalCountry?p6CountryLabel(historicalCountry,language):fields.country+' · '+copy.form.historicalCountry,
      }]:[]),
      ...P6Countries.map(country=>({value:country.alpha2,label:p6CountryLabel(country,language),group:p6ContinentLabel(country.continent,language),keywords:country.alpha3})).sort((a,b)=>a.label.localeCompare(b.label,language==='EN'?'en':'fr')),
     ]} onChange={country=>{
      setFields(current=>{
       const previous=resolveP6Country(current.country);
       const next=resolveP6Country(country);
       const sameCountry=country===current.country||Boolean(previous&&next&&previous.alpha2===next.alpha2);
       return {...current,country,region:sameCountry?current.region:''};
      });
      setSuggestions([]);
     }}/>
    </div><p className="text-xs text-slate-600 dark:text-slate-300">{copy.form.countryHelp}</p>
    {suggestions.length>0&&<section aria-label={copy.form.suggestions} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setSuggestions([]);postalRef.current?.focus();}}} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700"><p className="mb-1 text-xs text-slate-600 dark:text-slate-300">{copy.form.suggestions}</p>{suggestions.map(item=><button key={item.label} type="button" className="block w-full rounded px-2 py-2 text-left text-sm hover:bg-blue-50 focus-visible:outline-2 dark:hover:bg-blue-950" onClick={()=>{setFields({...fields,city:item.city,region:item.region,country:item.countryCode});setSuggestions([]);postalRef.current?.focus();}}>{item.label}</button>)}</section>}
   </>:<><label className="block text-sm">{copy.organization}<select className={input} value={fields.organizationId} onChange={e=>setFields({...fields,organizationId:e.target.value})}><option value="">{copy.unlinked}</option>{parties.filter(p=>p.status==='active'||p.id===fields.organizationId).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select><span className="text-xs text-slate-500 dark:text-slate-400">{copy.form.organizationHelp}</span></label>{field('jobTitle',copy.job)}</>}
   <div className="grid gap-3 sm:grid-cols-2">{field('email',copy.email,'email')}{field('phone',copy.phone,'tel')}</div>
   <label className="block text-sm">{copy.status}<select className={input} value={fields.status} onChange={e=>setFields({...fields,status:e.target.value})}>{Object.entries(copy.form.statuses).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
   <label className="block text-sm">{surface.auditReason} <span className="text-rose-600 dark:text-rose-400">*</span><input required className={input} value={reason} onChange={e=>setReason(e.target.value)}/><span className="text-xs text-slate-500 dark:text-slate-400">{surface.auditReasonHelp}</span></label>
  </P6BusinessForm>
 </P6Drawer>;
}
