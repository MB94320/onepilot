"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {P6OrganizationContactForm} from "@/components/p6/P6OrganizationContactForm";
import { ArrowLeft, Building2, ContactRound, Globe2, Handshake, Pencil, Plus } from "lucide-react";

import { P6DataTable } from "@/components/p6/P6DataTable";
import { GoldenFilterPanel, goldenDatasetSelectClassName, goldenSectionTitleClassName, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6ActionMenu, P6Button, P6CoverageNotice, P6Drawer, P6EmptyState, P6PageActions, P6PageShell, P6EntityCard, P6PropertyGrid, P6SearchField, P6SemanticBadge, P6KpiCard, P6KpiGroup } from "@/components/p6/P6Primitives";
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import { P6OverflowList } from "@/components/p6/P6OverflowList";
import { EXTERNAL_ORGANIZATION_ROLES, type ExternalOrganizationRole } from "@/lib/canonical/models";
import {thirdPartyStatus,thirdPartyIsActive,contactStatus} from "@/lib/business/thirdPartyPresentation";
import {commerceMapPartyReturnHref,commercePartyOpportunityHref,commerceRecordId,type CommercePartyOpportunity} from '@/lib/business/commerceContinuity';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';
import {commerceContactParty,commerceContactSelection,commercePartyOriginContact} from '@/lib/business/commerceContactNavigation';
import {getThirdPartyWorkspaceCopy,type ThirdPartyWorkspaceCopy} from './thirdPartyWorkspaceCopy';
import {formatP6Number} from '@/lib/p6-ui/formatters';


export type ThirdPartyWorkspaceParty = Readonly<{
  id: string;
  name: string;
  tradeName: string | null;
  address?:Record<string,unknown>|null;
  registrationIdentifier?:string|null;
  vatNumber?:string|null;
  email?:string|null;
  phone?:string|null;
  roles: readonly ExternalOrganizationRole[];
  city: string | null;
  country: string | null;
  industry: string | null;
  status: string;
  contactCount: number;
  reviewRequired: boolean;
}>;

export type ThirdPartyWorkspaceContact = Readonly<{
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  organizationName: string;
  externalOrganizationId?: string;
  relationship: string;
  status?:string;
}>;

type WorkspaceProps = Readonly<{
  header: ReactNode;
  readStatus: ReactNode;
  mode: "canonical" | "legacy-bridge";
  orgId:string;
  onChanged:()=>Promise<unknown>;
  parties: readonly ThirdPartyWorkspaceParty[];
  contacts: readonly ThirdPartyWorkspaceContact[];
  reviewCount: number;
  excludedCount: number;
  initialRole?: string;
  initialTab?: string;
  canExport:boolean;
}>;

function PartyOpportunities({orgId,partyId,role}:{orgId:string;partyId:string;role:string}){
  const origin=useSearchParams();
  const english=useP6SelectorLanguage()==='EN';
  const query=useQuery<CommercePartyOpportunity[]>({queryKey:['commerce-party-opportunities',orgId,partyId],retry:false,queryFn:async({signal})=>{
    const response=await fetch(`/api/organizations/${encodeURIComponent(orgId)}/business?module=commerce&partyOpportunities=${encodeURIComponent(partyId)}`,{signal,cache:'no-store'});
    const result=await response.json();
    if(!response.ok||!Array.isArray(result.rows))throw Error('PARTY_OPPORTUNITIES_UNAVAILABLE');
    return result.rows;
  }});
  const title=english?'Linked opportunities':'Opportunités liées';
  return <section>
    <P6DataTable contextKey="party-opportunities" minWidthClassName="min-w-[28rem]" heightMode="content" stickyActions label={title} rows={query.data??[]} loading={query.isPending} error={query.isError?(english?'Linked opportunities could not be read.':'La lecture des opportunités liées a échoué.'):undefined} onRetry={()=>void query.refetch()}
      canCopy={false} canExport={false} emptyTitle={english?'No accessible opportunities':'Aucune opportunité accessible'} columns={[
        {key:'code',label:english?'Reference':'Référence',value:row=>row.code},
        {key:'title',label:english?'Opportunity':'Opportunité',value:row=>row.title},
      ]} actions={row=>{const href=commercePartyOpportunityHref(orgId,partyId,row.id,origin,role);return href&&<Link className={goldenSecondaryButtonClassName} href={href} prefetch={false}>{english?'Open opportunity':'Ouvrir l’opportunité'}</Link>;}}/>
  </section>;
}

function PartyDetail({party,contacts,onClose,onEdit,orgId,canOpenOpportunities,role,copy,english,returnContact,returnMap}:Readonly<{
 party:ThirdPartyWorkspaceParty;contacts:readonly ThirdPartyWorkspaceContact[];onClose:()=>void;onEdit?:()=>void;
 orgId:string;canOpenOpportunities:boolean;role:string;copy:ThirdPartyWorkspaceCopy;english:boolean;returnContact?:()=>void;returnMap?:string|null;
}>) {
  const linkedContacts = contacts.filter((contact) => contact.externalOrganizationId === party.id);
  return <P6Drawer size="large" expandable title={party.name} subtitle={copy.organizationDetails} onClose={onClose}
    footer={<>
      {returnMap&&<Link href={returnMap} prefetch={false} className={goldenSecondaryButtonClassName}><ArrowLeft aria-hidden size={16}/>{copy.mapBack}</Link>}
      <P6Button onClick={returnContact??onClose}>{returnContact?copy.contactBack:copy.back}</P6Button>
    </>}>
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">{party.roles.length
      ?party.roles.map(role=><P6SemanticBadge key={role} label={copy.roles[role]} tone="info"/>)
      :<span className="text-xs font-semibold text-amber-600">{copy.pendingRole}</span>}</div>
      {onEdit&&<P6Button onClick={onEdit}><Pencil aria-hidden className="h-4 w-4" />{copy.edit}</P6Button>}</div>
    <P6PropertyGrid items={[
      {label:copy.legalName,value:party.name},{label:copy.tradeName,value:party.tradeName},
      {label:copy.identifier,value:party.registrationIdentifier},{label:copy.vat,value:party.vatNumber},
      {label:copy.industry,value:party.industry},{label:copy.email,value:party.email},{label:copy.phone,value:party.phone},
      {label:copy.street,value:typeof party.address?.street==='string'?party.address.street:null},
      {label:copy.postalCode,value:typeof party.address?.postal_code==='string'?party.address.postal_code:null},
      {label:copy.city,value:party.city},{label:copy.region,value:typeof party.address?.region==='string'?party.address.region:null},
      {label:copy.country,value:party.country},{label:copy.status,value:<P6SemanticBadge {...thirdPartyStatus(party,english)}/>},
    ]}/>
    <section><h3 className={goldenSectionTitleClassName}>{copy.contacts}</h3><div className="mt-3 space-y-2">{linkedContacts.length
      ?linkedContacts.map(contact=><P6EntityCard key={contact.id} title={contact.displayName} badges={<P6SemanticBadge {...contactStatus(contact,english)}/>}
        description={[contact.jobTitle,contact.email||contact.phone].filter(Boolean).join(' · ')||copy.missing}/>)
      :<P6EmptyState title={copy.noContacts}/>}</div></section>
    {canOpenOpportunities&&<PartyOpportunities key={party.id} orgId={orgId} partyId={party.id} role={role}/>}
    {[copy.documents,copy.actions].map(label=><section key={label}><h3 className={goldenSectionTitleClassName}>{label}</h3><P6EmptyState title={copy.noData}/></section>)}
  </P6Drawer>;
}

export default function ThirdPartiesWorkspace({header,readStatus,mode,orgId,onChanged,parties,contacts,reviewCount,excludedCount,initialRole,initialTab,canExport}:WorkspaceProps) {
 const english=useP6SelectorLanguage()==='EN';
 const locale=english?'en':'fr';
 const copy=getThirdPartyWorkspaceCopy(english);
 const roleLabels=copy.roles;
 const count=(value:number)=>formatP6Number(value,{locale});
 const cache=useQueryClient();const intents=useRef(new Map<string,string>());
 const businessUrl='/api/organizations/'+encodeURIComponent(orgId)+'/business';
 const capabilities=useQuery<{canWrite:boolean}>({queryKey:['p6-business',orgId,'commerce',0],enabled:mode==='canonical',queryFn:async({signal})=>{const response=await fetch(businessUrl+'?module=commerce&offset=0',{signal,cache:'no-store'});const data=await response.json();if(!response.ok)throw new Error(data.message);return data;},retry:false});
 const canWrite=mode==='canonical'&&Boolean(capabilities.data?.canWrite)&&!capabilities.error;
 async function save(operation:string,targetId:string|null,payload:Record<string,unknown>,reason:string){const key=JSON.stringify([operation,targetId,payload,reason]);let requestId=intents.current.get(key);if(!requestId){requestId=crypto.randomUUID();intents.current.set(key,requestId);}const response=await fetch(businessUrl,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({operation,targetId,payload,reason,requestId})});const data=await response.json();if(!response.ok)throw new Error(data.message);await onChanged();await cache.invalidateQueries({queryKey:['p6-business',orgId]});}
 const workspaceSearch=useSearchParams();
 const selectedTab=workspaceSearch.get('entityView')??initialTab;
 const entityTab=selectedTab==='contacts'?'contacts':'organizations';
 const selectedRole=workspaceSearch.get('partyRole')??initialRole;
 const role:ExternalOrganizationRole|'all'=EXTERNAL_ORGANIZATION_ROLES.includes(selectedRole as ExternalOrganizationRole)?selectedRole as ExternalOrganizationRole:'all';
 const changeWorkspace=(changes:Record<string,string>)=>{
  const next=new URLSearchParams(window.location.search);
  for(const [key,value] of Object.entries(changes)) {
   if(value) next.set(key,value);
   else next.delete(key);
  }
  const query=next.toString();
  window.history.replaceState(null,'',`${window.location.pathname}${query?`?${query}`:''}${window.location.hash}`);
 };
 const setEntityTab=(value:'organizations'|'contacts')=>{
  setLegacyParty(null);setLegacyContact(null);changeWorkspace({entityView:value,partyId:'',contactId:'',contactOrigin:'',mapParty:'',mapScope:''});
 };
 const setRole=(value:ExternalOrganizationRole|'all')=>changeWorkspace({partyRole:value});
 const searchKey=`table.${entityTab}.search`;
 const filtersKey=`table.${entityTab}.filters`;
 const searchControl={value:workspaceSearch.get(searchKey)??'',onChange:(value:string)=>changeWorkspace({[searchKey]:value})};
 const roleActive=entityTab==='organizations'&&role!=='all';
 const resetScope=()=>changeWorkspace({[searchKey]:'',[filtersKey]:'',...(entityTab==='organizations'?{partyRole:'all'}:{})});
 const [legacyParty,setLegacyParty]=useState<ThirdPartyWorkspaceParty|null>(null);
 const requestedParty=workspaceSearch.get('partyId');
 const requestedPartyId=workspaceSearch.getAll('partyId').length===1?commerceRecordId(requestedParty):null;
 const selectedParty=entityTab==='organizations'?(mode==='canonical'?parties.find(party=>party.id===requestedPartyId)??null:legacyParty):null;
 const setSelectedParty=(party:ThirdPartyWorkspaceParty|null)=>{
  if(mode==='canonical')changeWorkspace({partyId:party?.id??'',contactOrigin:'',mapParty:'',mapScope:''});
  else setLegacyParty(party);
 };
 const returnMap=mode==='canonical'&&selectedParty?commerceMapPartyReturnHref(orgId,selectedParty.id,workspaceSearch):null;
 const [legacyContact,setLegacyContact]=useState<ThirdPartyWorkspaceContact|null>(null);
 const contactSelection=commerceContactSelection(workspaceSearch,mode==='canonical'?contacts:[]);
 const selectedContact=entityTab==='contacts'?(mode==='canonical'?contactSelection.contact:legacyContact):null;
 const selectedContactParty=selectedContact&&mode==='canonical'?commerceContactParty(selectedContact,parties):null;
 const originContact=mode==='canonical'&&selectedParty?commercePartyOriginContact(workspaceSearch,selectedParty,contacts):null;
 const setSelectedContact=(contact:ThirdPartyWorkspaceContact|null)=>{
  if(mode==='canonical')changeWorkspace({contactId:contact?.id??'',contactOrigin:''});
  else{
   setLegacyContact(contact);
   changeWorkspace({contactId:'',contactOrigin:''});
  }
 };
 const openContactOrganization=selectedContact&&selectedContactParty?()=>changeWorkspace({
  entityView:'organizations',partyId:selectedContactParty.id,contactOrigin:selectedContact.id,contactId:'',
 }):undefined;
 const returnToContact=originContact?()=>changeWorkspace({
  entityView:'contacts',partyId:'',contactOrigin:'',contactId:originContact.id,
 }):undefined;
 const [formParty,setFormParty]=useState<ThirdPartyWorkspaceParty|null|undefined>(undefined);
 const [formContact,setFormContact]=useState<ThirdPartyWorkspaceContact|null|undefined>(undefined);
 const visibleParties=useMemo(()=>parties.filter(party=>role==="all"||party.roles.includes(role)),[parties,role]);
 const roles=(party:ThirdPartyWorkspaceParty)=>party.roles.map(item=>roleLabels[item]).join(", ");
 const status=(party:ThirdPartyWorkspaceParty)=>thirdPartyStatus(party,english).label;
 // Keep existing URL filter values stable while localizing the visible labels.
 const partyStatusFilter=(party:ThirdPartyWorkspaceParty)=>thirdPartyStatus(party).label;
 const contactStatusFilter=(contact:ThirdPartyWorkspaceContact)=>contactStatus(contact).label;
 const contactOrganizationLabel=(contact:ThirdPartyWorkspaceContact)=>contact.organizationName==='Non rattaché'?copy.unlinked
  :contact.organizationName==='Organisation indisponible'?copy.organizationUnavailable:contact.organizationName==='À rapprocher'?copy.unclassified:contact.organizationName;
 const relationship=(contact:ThirdPartyWorkspaceContact)=>mode==='legacy-bridge'?copy.legacy
  :contact.externalOrganizationId?copy.organizationRelationship:copy.unclassified;
 const partyCard=(party:ThirdPartyWorkspaceParty)=><P6EntityCard title={party.name} description={party.tradeName||copy.missing}
  onView={()=>setSelectedParty(party)} actions={<P6ActionMenu label={party.name} onView={()=>setSelectedParty(party)} onEdit={canWrite?()=>setFormParty(party):undefined}/>}
  badges={<P6SemanticBadge {...thirdPartyStatus(party,english)}/>}><P6OverflowList title={copy.organizationTypes} items={party.roles.map(item=>({id:item,label:roleLabels[item]}))}/>
  <div className="mt-3"><P6PropertyGrid columns={2} items={[{label:copy.location,value:[party.city,party.country].filter(Boolean).join(' · ')||copy.missing},
   {label:copy.industry,value:party.industry||copy.missing}]}/></div></P6EntityCard>;
 const contactCard=(contact:ThirdPartyWorkspaceContact)=><P6EntityCard title={contact.displayName} description={contactOrganizationLabel(contact)}
  badges={<P6SemanticBadge {...contactStatus(contact,english)}/>} onView={()=>setSelectedContact(contact)}
  actions={<P6ActionMenu label={contact.displayName} onView={()=>setSelectedContact(contact)} onEdit={canWrite?()=>setFormContact(contact):undefined}/>}>
  <P6PropertyGrid columns={2} items={[{label:copy.job,value:contact.jobTitle||copy.missing},{label:copy.contactDetailsShort,value:contact.email||contact.phone||copy.missing}]}/></P6EntityCard>;
 return <P6PageShell composition={{
  header,
  form:formParty!==undefined||formContact!==undefined ? <>
   {formParty!==undefined&&<P6OrganizationContactForm kind="organization" party={formParty} parties={parties} onSave={save} onClose={()=>setFormParty(undefined)}/>}
   {formContact!==undefined&&<P6OrganizationContactForm kind="contact" contact={formContact} parties={parties} onSave={save} onClose={()=>setFormContact(undefined)}/>}
  </> : undefined,
  kpis:<P6KpiGroup>
   <P6KpiCard label={copy.activeOrganizations} value={count(parties.filter(thirdPartyIsActive).length)} description={copy.directory} icon={Building2} meaning="completed"/>
   <P6KpiCard label={copy.clients} value={count(parties.filter(p=>p.roles.includes('client')).length)} description={copy.customerRelation} icon={Handshake} meaning="volume"/>
   <P6KpiCard label={copy.suppliers} value={count(parties.filter(p=>p.roles.includes('supplier')).length)} description={copy.supplierRelation} icon={Globe2} meaning="volume"/>
   <P6KpiCard label={copy.contacts} value={count(new Set(contacts.map(c=>c.id.split(':')[0])).size)} description={copy.people} icon={ContactRound} meaning="volume"/>
  </P6KpiGroup>,
  scope:<GoldenFilterPanel title={copy.scope} summary={roleActive?roleLabels[role]:undefined}
   active={roleActive||Boolean(searchControl.value||workspaceSearch.get(filtersKey))} onReset={resetScope}>
   <P6SearchField value={searchControl.value} onChange={searchControl.onChange} label={entityTab==='organizations'?copy.searchOrganizations:copy.searchContacts} showLabel/>
   {entityTab==='organizations'&&<label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
    <span className="mb-1 block">{copy.organizationType}</span>
    <select aria-label={copy.organizationType} value={role} onChange={e=>setRole(e.target.value as ExternalOrganizationRole|'all')} className={goldenDatasetSelectClassName}>
     <option value="all">{copy.all}</option>
     {EXTERNAL_ORGANIZATION_ROLES.map(item=><option key={item} value={item}>{roleLabels[item]}</option>)}
    </select>
   </label>}
  </GoldenFilterPanel>,
  selector:<P6WorkflowSelector label={copy.workflow} description={copy.workflowDescription} value={entityTab} onChange={setEntityTab} items={[{key:'organizations',label:copy.organizations},{key:'contacts',label:copy.contacts}]}/>,
 }}><div data-p6-business-surface="organisations-contacts" className="space-y-4">
  {readStatus}
  <P6PageActions>{canWrite&&<P6Button variant="primary" onClick={()=>entityTab==='organizations'?setFormParty(null):setFormContact(null)}><Plus aria-hidden className="h-4 w-4"/>{entityTab==='organizations'?copy.createOrganization:copy.createContact}</P6Button>}</P6PageActions>
  {mode==='canonical'&&capabilities.error&&<p role="status" className="text-xs text-slate-600 dark:text-slate-300">{copy.noWrite}</p>}
  {(reviewCount+excludedCount>0 || mode==="legacy-bridge")&&<P6CoverageNotice title={english?"Directory coverage":"Couverture du référentiel"} tone={reviewCount+excludedCount>0?"warning":"info"}>
    {mode==="legacy-bridge"&&<p>{english?"The historical directory is available in read-only mode.":"Le référentiel historique est consultable en lecture seule."}</p>}
    {reviewCount+excludedCount>0&&<p>{english?`${reviewCount+excludedCount} records need review. Records are never merged automatically.`:`${reviewCount+excludedCount} fiche(s) à vérifier. Les fiches ne sont jamais fusionnées automatiquement.`}</p>}
  </P6CoverageNotice>}
  {entityTab==='organizations'?<P6DataTable contextKey="organizations" key="organizations" label={copy.organizations} rows={[...visibleParties]} canCopy={canExport} canExport={canExport} searchControl={searchControl} exportConfig={{fileName:'p6one-organisations'}} onSelect={setSelectedParty} selectedId={selectedParty?.id} renderCard={partyCard} emptyTitle={copy.noOrganizations} emptyDescription={copy.noOrganizationsDetail} columns={[
   {key:'name',label:copy.organization,value:p=>p.name,filter:{kind:'text'}},
   {key:'roles',label:copy.type,value:p=>p.roles.map(item=>getThirdPartyWorkspaceCopy(false).roles[item]).join(', '),displayValue:roles,render:p=><P6OverflowList title={copy.organizationTypes} items={p.roles.map(item=>({id:item,label:roleLabels[item]}))}/>,filter:{kind:'text'}},
   {key:'contacts',label:copy.contacts,value:p=>p.contactCount,displayValue:p=>count(p.contactCount),filter:{kind:'number'}},
   {key:'status',label:copy.status,value:partyStatusFilter,displayValue:status,render:p=><P6SemanticBadge {...thirdPartyStatus(p,english)}/>,filter:{kind:'status',
    options:[...new Map(visibleParties.map(p=>[partyStatusFilter(p),status(p)]))].map(([value,label])=>({value,label}))}},
   {key:'country',label:copy.country,value:p=>p.country||copy.missing,filter:{kind:'organization'}},
   {key:'city',label:copy.city,value:p=>p.city||copy.missing,filter:{kind:'text'}},
   {key:'industry',label:copy.industry,value:p=>p.industry||copy.unclassified,filter:{kind:'organization'}},
  ]} actions={party=><P6ActionMenu label={party.name} onView={()=>setSelectedParty(party)} onEdit={canWrite?()=>setFormParty(party):undefined}/> }/>:<P6DataTable contextKey="contacts" key="contacts" label={copy.contacts} rows={[...contacts]} canCopy={canExport} canExport={canExport} searchControl={searchControl} exportConfig={{fileName:'p6one-contacts'}} onSelect={setSelectedContact} selectedId={selectedContact?.id} renderCard={contactCard} columns={[
   {key:'name',label:copy.contact,value:c=>c.displayName,filter:{kind:'text'}},
   {key:'status',label:copy.status,value:contactStatusFilter,displayValue:c=>contactStatus(c,english).label,render:c=><P6SemanticBadge {...contactStatus(c,english)}/>,filter:{kind:'status',
    options:[...new Map(contacts.map(c=>[contactStatusFilter(c),contactStatus(c,english).label]))].map(([value,label])=>({value,label}))}},
   {key:'organization',label:copy.organization,value:c=>c.organizationName,displayValue:contactOrganizationLabel,filter:{kind:'organization',options:[...new Map(contacts.map(c=>[c.organizationName,contactOrganizationLabel(c)]))].map(([value,label])=>({value,label}))}},
   {key:'title',label:copy.job,value:c=>c.jobTitle||copy.unclassified,filter:{kind:'text'}},
   {key:'email',label:copy.email,value:c=>c.email||'',filter:{kind:'text'}},
   {key:'phone',label:copy.phone,value:c=>c.phone||'',filter:{kind:'text'}},
   {key:'relationship',label:copy.relationship,value:c=>c.relationship,displayValue:relationship,filter:{kind:'role',options:[...new Map(contacts.map(c=>[c.relationship,relationship(c)]))].map(([value,label])=>({value,label}))}},
  ]} actions={contact=><P6ActionMenu label={contact.displayName} onView={()=>setSelectedContact(contact)} onEdit={canWrite?()=>setFormContact(contact):undefined}/> }/>}
  {entityTab==='organizations'&&requestedParty&&!selectedParty&&<P6EmptyState title={english?'Organization unavailable':'Organisation indisponible'} description={english?'The requested organization is unavailable in this directory.':'L’organisation demandée est indisponible dans ce référentiel.'} action={<P6Button onClick={()=>changeWorkspace({partyId:'',mapParty:'',mapScope:''})}>{english?'Back to the directory':'Revenir au référentiel'}</P6Button>}/>}
  {entityTab==='contacts'&&contactSelection.requested&&!selectedContact&&<P6EmptyState title={copy.unavailable} description={copy.unavailableDetail}
    action={<P6Button onClick={()=>setSelectedContact(null)}>{copy.back}</P6Button>}/>}
  {selectedParty&&<PartyDetail party={selectedParty} contacts={contacts} orgId={orgId} canOpenOpportunities={mode==='canonical'} role={role} copy={copy} english={english}
    onClose={()=>setSelectedParty(null)} returnContact={returnToContact} returnMap={returnMap}
    onEdit={canWrite?()=>{setFormParty(selectedParty);setSelectedParty(null);}:undefined}/>}
  {selectedContact&&<P6Drawer size="large" expandable title={selectedContact.displayName} subtitle={copy.contactDetails} onClose={()=>setSelectedContact(null)}
    footer={<P6Button onClick={()=>setSelectedContact(null)}>{copy.back}</P6Button>}>
    <P6PropertyGrid columns={2} items={[
      {label:copy.organization,value:contactOrganizationLabel(selectedContact)},
      {label:copy.status,value:<P6SemanticBadge {...contactStatus(selectedContact,english)}/>},
      {label:copy.job,value:selectedContact.jobTitle},{label:copy.email,value:selectedContact.email},
      {label:copy.phone,value:selectedContact.phone},{label:copy.relationship,value:relationship(selectedContact)},
    ]}/>
    <div className="flex flex-wrap gap-2">
      {openContactOrganization&&<P6Button onClick={openContactOrganization}>{copy.openOrganization}</P6Button>}
      {canWrite&&<P6Button onClick={()=>{setFormContact(selectedContact);setSelectedContact(null);}}>{copy.edit}</P6Button>}
    </div>
    {!openContactOrganization&&mode==='canonical'&&<p className="text-sm">{selectedContact.externalOrganizationId?copy.organizationUnavailable:copy.noOrganization}</p>}
  </P6Drawer>}
 </div></P6PageShell>;
}
