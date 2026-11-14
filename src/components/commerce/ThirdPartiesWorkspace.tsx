"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import {useSearchParams} from 'next/navigation';
import Link from 'next/link';
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {P6OrganizationContactForm} from "@/components/p6/P6OrganizationContactForm";
import { Building2, ContactRound, Globe2, Handshake, Pencil, Plus } from "lucide-react";

import { P6DataTable } from "@/components/p6/P6DataTable";
import { GoldenFilterPanel, goldenDatasetSelectClassName, goldenSectionTitleClassName, goldenSecondaryButtonClassName } from '@/components/golden/GoldenPage';
import { P6ActionMenu, P6Button, P6CoverageNotice, P6Drawer, P6EmptyState, P6PageActions, P6PageShell, P6EntityCard, P6PropertyGrid, P6SearchField, P6SemanticBadge, P6KpiCard, P6KpiGroup } from "@/components/p6/P6Primitives";
import { P6WorkflowSelector } from "@/components/p6/P6LocalSectionSelect";
import { P6OverflowList } from "@/components/p6/P6OverflowList";
import { EXTERNAL_ORGANIZATION_ROLES, type ExternalOrganizationRole } from "@/lib/canonical/models";
import {thirdPartyStatus,thirdPartyIsActive,contactStatus} from "@/lib/business/thirdPartyPresentation";
import {commercePartyOpportunityHref,commerceRecordId,type CommercePartyOpportunity} from '@/lib/business/commerceContinuity';
import {useP6SelectorLanguage} from '@/components/p6/p6SelectorLanguage';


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

const roleLabels: Record<ExternalOrganizationRole, string> = {
  prospect: "Prospect", client: "Client", supplier: "Fournisseur",
  partner: "Partenaire", subcontractor: "Sous-traitant", provider: "Prestataire",
};
function RoleBadge({ role }: Readonly<{ role: ExternalOrganizationRole }>) {
  return <P6SemanticBadge label={roleLabels[role]} tone="info"/>;
}

function Drawer({title,eyebrow,onClose,children}:Readonly<{title:string;eyebrow:string;onClose:()=>void;children:React.ReactNode}>){
 return <P6Drawer size="large" expandable title={title} subtitle={eyebrow} onClose={onClose}>{children}</P6Drawer>;
}

function EmptyDetail({ label }: Readonly<{ label: string }>) {
  return <P6EmptyState title="Aucune donnée liée" description={`Aucune donnée ${label.toLocaleLowerCase("fr")} raccordée à cette organisation dans la source active.`} />;
}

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

function PartyDetail({ party, contacts, onClose, onEdit, orgId, canOpenOpportunities, role }: Readonly<{ party: ThirdPartyWorkspaceParty; contacts: readonly ThirdPartyWorkspaceContact[]; onClose: () => void; onEdit?: () => void; orgId:string; canOpenOpportunities:boolean; role:string }>) {
  const linkedContacts = contacts.filter((contact) => contact.externalOrganizationId === party.id);
  return <Drawer title={party.name} eyebrow="Détail de l’organisation" onClose={onClose}>
    <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap gap-2">{party.roles.length ? party.roles.map((role) => <RoleBadge key={role} role={role} />) : <span className="text-xs font-semibold text-amber-600">Rôle à qualifier</span>}</div>{onEdit&&<P6Button onClick={onEdit}><Pencil aria-hidden className="h-4 w-4" />Modifier</P6Button>}</div>
    <P6PropertyGrid items={[{label:"Raison sociale",value:party.name},{label:"Nom commercial",value:party.tradeName},{label:"Identifiant légal",value:party.registrationIdentifier},{label:"N° TVA",value:party.vatNumber},{label:"Secteur",value:party.industry},{label:"E-mail",value:party.email},{label:"Téléphone",value:party.phone},{label:"Adresse",value:typeof party.address?.street==="string"?party.address.street:null},{label:"Code postal",value:typeof party.address?.postal_code==="string"?party.address.postal_code:null},{label:"Ville",value:party.city},{label:"Région",value:typeof party.address?.region==="string"?party.address.region:null},{label:"Pays",value:party.country},{label:"Statut",value:<P6SemanticBadge {...thirdPartyStatus(party)}/>}]}/>
    <section><h3 className={goldenSectionTitleClassName}>Contacts</h3><div className="mt-3 space-y-2">{linkedContacts.length ? linkedContacts.map((contact) => <P6EntityCard key={contact.id} title={contact.displayName} badges={<P6SemanticBadge {...contactStatus(contact)}/>} description={`${contact.jobTitle || "Fonction à préciser"} · ${contact.email || contact.phone || "Coordonnées à compléter"}`} />) : <EmptyDetail label="contact" />}</div></section>
    {canOpenOpportunities&&<PartyOpportunities key={party.id} orgId={orgId} partyId={party.id} role={role}/>}
    {(["Documents", "Actions"] as const).map((label) => <section key={label}><h3 className={goldenSectionTitleClassName}>{label}</h3><div className="mt-3"><EmptyDetail label={label} /></div></section>)}
  </Drawer>;
}

export default function ThirdPartiesWorkspace({header,readStatus,mode,orgId,onChanged,parties,contacts,reviewCount,excludedCount,initialRole,initialTab,canExport}:WorkspaceProps) {
 const english=useP6SelectorLanguage()==='EN';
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
 const setEntityTab=(value:'organizations'|'contacts')=>{setLegacyParty(null);changeWorkspace({entityView:value,partyId:''});};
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
  if(mode==='canonical')changeWorkspace({partyId:party?.id??''});
  else setLegacyParty(party);
 };
 const [selectedContact,setSelectedContact]=useState<ThirdPartyWorkspaceContact|null>(null);
 const [formParty,setFormParty]=useState<ThirdPartyWorkspaceParty|null|undefined>(undefined);
 const [formContact,setFormContact]=useState<ThirdPartyWorkspaceContact|null|undefined>(undefined);
 const visibleParties=useMemo(()=>parties.filter(party=>role==="all"||party.roles.includes(role)),[parties,role]);
 const roles=(party:ThirdPartyWorkspaceParty)=>party.roles.map(item=>roleLabels[item]).join(", ");
 const status=(party:ThirdPartyWorkspaceParty)=>thirdPartyStatus(party).label;
 const partyCard=(party:ThirdPartyWorkspaceParty)=><P6EntityCard title={party.name} description={party.tradeName || "Nom commercial à compléter"} onView={()=>setSelectedParty(party)} actions={<P6ActionMenu label={party.name} onView={()=>setSelectedParty(party)} onEdit={canWrite?()=>setFormParty(party):undefined}/>} badges={<P6SemanticBadge {...thirdPartyStatus(party)}/>}><P6OverflowList title="Types d’organisation" items={party.roles.map(item=>({id:item,label:roleLabels[item]}))}/><div className="mt-3"><P6PropertyGrid columns={2} items={[{label:"Localisation",value:[party.city,party.country].filter(Boolean).join(" · ")||"Non renseignée"},{label:"Secteur",value:party.industry||"Non renseigné"}]}/></div></P6EntityCard>;
 const contactCard=(contact:ThirdPartyWorkspaceContact)=><P6EntityCard title={contact.displayName} description={contact.organizationName} badges={<P6SemanticBadge {...contactStatus(contact)}/>} onView={()=>setSelectedContact(contact)} actions={<P6ActionMenu label={contact.displayName} onView={()=>setSelectedContact(contact)} onEdit={canWrite?()=>setFormContact(contact):undefined}/>}><P6PropertyGrid columns={2} items={[{label:"Fonction",value:contact.jobTitle||"Non renseignée"},{label:"Coordonnées",value:contact.email||contact.phone||"Non renseignées"}]}/></P6EntityCard>;
 return <P6PageShell composition={{
  header,
  form:formParty!==undefined||formContact!==undefined ? <>
   {formParty!==undefined&&<P6OrganizationContactForm kind="organization" party={formParty} parties={parties} onSave={save} onClose={()=>setFormParty(undefined)}/>}
   {formContact!==undefined&&<P6OrganizationContactForm kind="contact" contact={formContact} parties={parties} onSave={save} onClose={()=>setFormContact(undefined)}/>}
  </> : undefined,
  kpis:<P6KpiGroup>
   <P6KpiCard label="Organisations actives" value={String(parties.filter(thirdPartyIsActive).length)} description="Référentiel unique" icon={Building2} meaning="completed"/>
   <P6KpiCard label="Clients" value={String(parties.filter(p=>p.roles.includes("client")).length)} description="Relation client" icon={Handshake} meaning="volume"/>
   <P6KpiCard label="Fournisseurs" value={String(parties.filter(p=>p.roles.includes("supplier")).length)} description="Relation fournisseur" icon={Globe2} meaning="volume"/>
   <P6KpiCard label="Contacts" value={String(new Set(contacts.map(c=>c.id.split(":")[0])).size)} description="Personnes du référentiel" icon={ContactRound} meaning="volume"/>
  </P6KpiGroup>,
  scope:<GoldenFilterPanel title="Périmètre d’analyse" summary={roleActive?roleLabels[role]:undefined}
   active={roleActive||Boolean(searchControl.value||workspaceSearch.get(filtersKey))} onReset={resetScope}>
   <P6SearchField value={searchControl.value} onChange={searchControl.onChange} label={entityTab==='organizations'?'Recherche dans les organisations':'Recherche dans les contacts'} showLabel/>
   {entityTab==='organizations'&&<label className="block text-xs font-medium text-slate-700 dark:text-slate-200">
    <span className="mb-1 block">Type d’organisation</span>
    <select aria-label="Type d’organisation" value={role} onChange={e=>setRole(e.target.value as ExternalOrganizationRole|'all')} className={goldenDatasetSelectClassName}>
     <option value="all">Tous</option>
     {EXTERNAL_ORGANIZATION_ROLES.map(item=><option key={item} value={item}>{roleLabels[item]}</option>)}
    </select>
   </label>}
  </GoldenFilterPanel>,
  selector:<P6WorkflowSelector label="Section du workflow" description="Référentiel organisations et contacts" value={entityTab} onChange={setEntityTab} items={[{key:"organizations",label:"Organisations"},{key:"contacts",label:"Contacts"}]}/>,
 }}><div data-p6-business-surface="organisations-contacts" className="space-y-4">
  {readStatus}
  <P6PageActions>{canWrite&&<P6Button variant="primary" onClick={()=>entityTab==="organizations"?setFormParty(null):setFormContact(null)}><Plus aria-hidden className="h-4 w-4"/>{entityTab==="organizations"?"Nouvelle organisation":"Nouveau contact"}</P6Button>}</P6PageActions>
  {mode==="canonical"&&capabilities.error&&<p role="status" className="text-xs text-slate-600 dark:text-slate-300">Référentiel consultable. Service d’écriture non activé ; aucune sauvegarde simulée.</p>}
  {(reviewCount+excludedCount>0 || mode==="legacy-bridge")&&<P6CoverageNotice title={english?"Directory coverage":"Couverture du référentiel"} tone={reviewCount+excludedCount>0?"warning":"info"}>
    {mode==="legacy-bridge"&&<p>{english?"The historical directory is available in read-only mode.":"Le référentiel historique est consultable en lecture seule."}</p>}
    {reviewCount+excludedCount>0&&<p>{english?`${reviewCount+excludedCount} records need review. Records are never merged automatically.`:`${reviewCount+excludedCount} fiche(s) à vérifier. Les fiches ne sont jamais fusionnées automatiquement.`}</p>}
  </P6CoverageNotice>}
  {entityTab==="organizations"?<P6DataTable contextKey="organizations" key="organizations" label="Organisations" rows={[...visibleParties]} canCopy={canExport} canExport={canExport} searchControl={searchControl} exportConfig={{fileName:"p6one-organisations"}} onSelect={setSelectedParty} selectedId={selectedParty?.id} renderCard={partyCard} emptyTitle="Aucune organisation dans ce périmètre" emptyDescription="Vérifiez le type sélectionné ou qualifiez une nouvelle organisation." columns={[
   {key:"name",label:"Organisation",value:p=>p.name,filter:{kind:"text"}},
   {key:"roles",label:"Type",value:roles,render:p=><P6OverflowList title="Types d’organisation" items={p.roles.map(item=>({id:item,label:roleLabels[item]}))}/>,filter:{kind:"text"}},
   {key:"contacts",label:"Contacts",value:p=>p.contactCount,filter:{kind:"number"}},
   {key:"status",label:"Statut",value:status,render:p=><P6SemanticBadge {...thirdPartyStatus(p)}/>,filter:{kind:"status"}},
   {key:"country",label:"Pays",value:p=>p.country || "Non renseigné",filter:{kind:"organization"}},
   {key:"city",label:"Ville",value:p=>p.city || "Non renseignée",filter:{kind:"text"}},
   {key:"industry",label:"Secteur",value:p=>p.industry || "À qualifier",filter:{kind:"organization"}},
  ]} actions={party=><P6ActionMenu label={party.name} onView={()=>setSelectedParty(party)} onEdit={canWrite?()=>setFormParty(party):undefined}/> }/>:<P6DataTable contextKey="contacts" key="contacts" label="Contacts" rows={[...contacts]} canCopy={canExport} canExport={canExport} searchControl={searchControl} exportConfig={{fileName:"p6one-contacts"}} onSelect={setSelectedContact} selectedId={selectedContact?.id} renderCard={contactCard} columns={[
   {key:"name",label:"Contact",value:c=>c.displayName,filter:{kind:"text"}},
   {key:"status",label:"Statut",value:c=>contactStatus(c).label,render:c=><P6SemanticBadge {...contactStatus(c)}/>,filter:{kind:"status"}},
   {key:"organization",label:"Organisation",value:c=>c.organizationName,filter:{kind:"organization"}},
   {key:"title",label:"Fonction",value:c=>c.jobTitle || "À préciser",filter:{kind:"text"}},
   {key:"email",label:"E-mail",value:c=>c.email || "",filter:{kind:"text"}},
   {key:"phone",label:"Téléphone",value:c=>c.phone || "",filter:{kind:"text"}},
   {key:"relationship",label:"Relation",value:c=>c.relationship,filter:{kind:"role"}},
  ]} actions={contact=><P6ActionMenu label={contact.displayName} onView={()=>setSelectedContact(contact)} onEdit={canWrite?()=>setFormContact(contact):undefined}/> }/>}
  {entityTab==='organizations'&&requestedParty&&!selectedParty&&<P6EmptyState title={english?'Organization unavailable':'Organisation indisponible'} description={english?'The requested organization is unavailable in this directory.':'L’organisation demandée est indisponible dans ce référentiel.'} action={<P6Button onClick={()=>changeWorkspace({partyId:''})}>{english?'Back to the directory':'Revenir au référentiel'}</P6Button>}/>}
  {selectedParty&&<PartyDetail party={selectedParty} contacts={contacts} orgId={orgId} canOpenOpportunities={mode==='canonical'} role={role} onClose={()=>setSelectedParty(null)} onEdit={canWrite?()=>{setFormParty(selectedParty);setSelectedParty(null);}:undefined}/>}
  {selectedContact&&<Drawer title={selectedContact.displayName} eyebrow="Détail du contact" onClose={()=>setSelectedContact(null)}><dl className="space-y-4">{[["Organisation",selectedContact.organizationName],["Statut",contactStatus(selectedContact).label],["Fonction",selectedContact.jobTitle],["E-mail",selectedContact.email],["Téléphone",selectedContact.phone],["Relation",selectedContact.relationship]].map(([label,value])=><div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="text-sm">{label==='Statut'?<P6SemanticBadge {...contactStatus(selectedContact)}/>:value || "À compléter"}</dd></div>)}</dl>{canWrite&&<P6Button onClick={()=>{setFormContact(selectedContact);setSelectedContact(null);}}>Modifier</P6Button>}<P6EmptyState title="Objets liés" description="Aucun autre objet relié dans cette source active."/></Drawer>}
 </div></P6PageShell>;
}
