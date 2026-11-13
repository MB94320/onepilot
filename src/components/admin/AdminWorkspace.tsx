"use client";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import { useState } from "react";
import { Activity, Building2, ShieldCheck, Users } from "lucide-react";
import { P6DataTable } from "@/components/p6/P6DataTable";
import { P6Button, P6ActionMenu, P6CoverageNotice, P6Drawer, P6EmptyState, P6KpiCard, P6PageHeader, P6StatusBadge } from "@/components/p6/P6Primitives";
import { useWorkspaceQuery } from "@/components/p6/useWorkspaceQuery";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { P6Domains } from "@/components/p6/P6Domains";
import { adminSections, type AdminContext, type AdminSection } from "@/lib/admin/adminContext";
import {adminServerPageHref,adminUserSelection,adminUsersWorkspaceDefaults} from "@/lib/admin/adminUsersWorkspace";
import type { AdminRow, readAdminSection } from "@/lib/server/admin/readModel";
import type { ColumnFilter } from "@/lib/p6-ui/columnFilters";
import { AdminSubscriptionActions } from "./AdminSubscriptionActions";
import { AdminIdentityActions, AdminInvitationCreateAction, AdminInvitationRowActions, AdminPrivacyRowActions, AdminUserProductActions } from "./AdminProductActions";
import { adminDisplay } from "@/lib/admin/adminPresentation";
import { CurrentSubscription } from "./CurrentSubscription";
import { formatP6Date } from "@/lib/p6-ui/formatters";
import { priceLabel } from "@/lib/subscription/foundation";
import { CommercialCatalogue } from './CommercialCatalogue';
import {adminInvitationExplanation} from '@/lib/admin/adminInvitationGovernance';

type ReadModel=Awaited<ReturnType<typeof readAdminSection>>;
const fields:Partial<Record<AdminSection,Array<[string,string,ColumnFilter["kind"]?]>>>={
 organizations:[["name","Organisation","text"],["status","Statut","status"],["created_at","Création","date"]],
 users:[["full_name","Identité","text"],["email","E-mail","text"],["role","Rôle","role"],["status","État","status"],["modules","Modules","text"],["last_activity","Dernière activité","date"],["mfa","MFA","status"]],
 sessions:[["account_name","Compte","text"],["aal","Niveau d’authentification","status"],["created_at","Création","date"],["updated_at","Dernière activité","date"]],
 security:[["full_name","Compte","text"],["role","Autorité","role"],["status","État","status"],["mfa","Facteur MFA vérifié","status"],["last_activity","Dernière activité","date"]],
 alerts:[["full_name","Compte","text"],["attention","Point d’attention","text"],["priority","Priorité","status"],["status","État","status"]],
 identities:[["first_name","Prénom","text"],["last_name","Nom","text"],["professional_email","E-mail","text"],["employee_number","Matricule","text"],["employment_status","État","status"]],
 invitations:[["email","E-mail","text"],["intended_role","Rôle","role"],["module_keys","Modules préparés","text"],["status","État","status"],["delivery_state","Envoi","status"],["created_at","Création","date"]],
 subscriptions:[["plan_name","Plan actuel","plan"],["plan_version","Version","number"],["billing_cycle","Cycle","status"],["status","État","status"],["starts_at","Début","date"],["ends_at","Échéance","date"]],
 seats:[["plan_code","Plan","plan"],["seats_limit","Limite technique","number"],["seats_reserved","Licences réservées","number"],["seats_used","Licences utilisées","number"]],
 plans:[["plan_name","Plan","plan"],["version","Version","number"],["price_monthly","Mensuel","number"],["price_annual","Annuel","number"],["recommended","Recommandé","status"],["benefits","Bénéfices métier","text"],["included_seats","Limite technique","number"],["trial_days","Essai (jours)","number"],["effective_to","Fin de version","date"]],
 audit:[["occurred_at","Date","date"],["actor_name","Acteur","text"],["authority_source","Autorité de l’acteur","text"],["action_key","Action","text"],["target_type","Cible","text"],["result","Résultat","status"],["reason","Motif","text"]],
 privacy:[["request_type","Demande","status"],["status","État","status"],["created_at","Création","date"]],
 settings:[["name","Organisation","text"],["slug","Identifiant","text"]],
};
const scalar=(value:unknown)=>typeof value === "number" || typeof value === "string" ? value : typeof value === "boolean" ? value ? "Activé" : "Non activé" : value == null ? null : JSON.stringify(value);
const canonicalStatus=(value:unknown)=>({active:"ACTIVE",pending:"PENDING",suspended:"SUSPENDED",revoked:"REVOKED",archived:"ARCHIVED",invited:"INVITED"} as const)[String(value).toLowerCase() as "active"];
const subscriptionWorkspaceDefaults={admin_subscription:"",admin_compare:""};
const subscriptionIdPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const subscriptionCopy={
 FR:{compare:"Comparer les offres",closeComparison:"Fermer la comparaison",details:"Détail du contrat",unavailable:"Contrat indisponible",unavailableDescription:"Ce contrat ne figure pas dans le lot autorisé actuellement chargé.",back:"Retour aux abonnements"},
 EN:{compare:"Compare plans",closeComparison:"Close comparison",details:"Contract details",unavailable:"Contract unavailable",unavailableDescription:"This contract is not present in the currently loaded authorised results.",back:"Back to subscriptions"},
} as const;

const usersCopy={
 FR:{details:"Détail de l’utilisateur",unavailable:"Utilisateur indisponible",description:"Cet utilisateur ne figure pas dans le lot autorisé actuellement chargé.",back:"Retour aux utilisateurs"},
 EN:{details:"User details",unavailable:"User unavailable",description:"This user is not in the currently loaded authorised results.",back:"Back to users"},
} as const;
const paginationCopy={
 FR:{label:"Pagination serveur",previous:"Précédent",next:"Suivant",page:(total:number,lot:number)=>total+" lignes source · lot serveur "+lot+". Filtres et export limités au lot chargé."},
 EN:{label:"Server pagination",previous:"Previous",next:"Next",page:(total:number,lot:number)=>total+" source rows · server page "+lot+". Filters and export apply to the current page."},
} as const;

export function AdminWorkspace({context,section,model}: {context:AdminContext;section:AdminSection;model:ReadModel}) {
 const [localDetail,setLocalDetail]=useState<AdminRow|null>(null);
 const [workspace,updateWorkspace]=useWorkspaceQuery(subscriptionWorkspaceDefaults);
 const [,updateUsersWorkspace]=useWorkspaceQuery(adminUsersWorkspaceDefaults);
 const search=useSearchParams();
 const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
 const copy=subscriptionCopy[language];
 const userCopy=usersCopy[language];
 const pagination=paginationCopy[language];
 if(model.scope !== context.scope || model.activeTenantId !== context.activeTenantId)throw new Error("TENANT_DENIED");
 const isSubscription=section==='subscriptions';
 const isUsers=section==='users';
 const userValues=isUsers?search.getAll('admin_user'):[];
 const selectedUser=isUsers?adminUserSelection(model.rows,userValues):null;
 const compareOpen=isSubscription&&workspace.admin_compare==='1';
 const selectedSubscription=isSubscription&&subscriptionIdPattern.test(workspace.admin_subscription)
  ?model.rows.find(row=>row.id===workspace.admin_subscription.toLowerCase())??null:null;
 const detail=isSubscription?selectedSubscription:isUsers?selectedUser:localDetail;
 const invitationExplanation=section==='invitations'&&detail?adminInvitationExplanation(context.authoritySource,{
  status:detail.status,intended_role:detail.intended_role,revoked_at:detail.revoked_at,delivery_state:detail.delivery_state,
 },language):null;
 const setDetail=(row:AdminRow|null)=>{
  if(isSubscription)updateWorkspace({admin_subscription:row?.id??""});
  else if(isUsers)updateUsersWorkspace({admin_user:row?.id??""});
  else setLocalDetail(row);
 };
 const base=context.scope === "platform" ? "/platform/admin" : `/${encodeURIComponent(context.tenantReference!)}/admin`;
 const sections=adminSections(context.scope);
 const sectionHref=(key:AdminSection)=>key==="overview"?base:base+"/"+(context.scope==="tenant"&&key==="users"?"utilisateurs":key);
 const current=sections.find(s=>s.key === section)!;
 const tableLabel=section === "overview" ? context.scope === "platform" ? "Organisations & licences utilisateurs" : "Licences utilisateurs & utilisation" : current.label;
 const contextLabel=context.scope === "platform" ? "Administration plateforme" : `Administration · ${context.tenantName}`;
 const entries=section === "analytics" ? [] : [...(context.scope === "platform" && !["plans","organizations"].includes(section) ? [["organization","Organisation","organization"] as [string,string,ColumnFilter["kind"]]] : []),...(fields[section === "overview" ? "seats" : section] ?? [])];
 const presentation=(key:string,row:AdminRow)=>key === "benefits" ? row.effective_to ? "Version historique — bénéfices conservés" : Array.isArray(row.benefits) ? row.benefits.map(String).join(" · ") : "Non renseigné" : row.quote_only && key.startsWith("price_") ? "Sur devis" : adminDisplay(key,row[key]) ?? "Non renseigné";
 const columns=entries.map(([key,label,kind])=>({key,label,cellClassName:key === "modules" || key === "module_keys" ? "min-w-[160px]" : undefined,value:(row:AdminRow)=>scalar(kind === "date" || kind === "number" ? row[key] : presentation(key,row)),filter:kind ? {kind} : undefined,render:(row:AdminRow)=>key === "modules" || key === "module_keys" ? <P6Domains domains={Array.isArray(row[key]) ? row[key] as string[] : String(row[key] ?? "").split(/,\s*/).filter(Boolean)}/> : key === "status" && canonicalStatus(row[key]) ? <P6StatusBadge status={canonicalStatus(row[key])}/> : <span>{presentation(key,row)}</span>}));
 const productOptions="productOptions" in model ? model.productOptions : null;
 const actionHelp=section === "users" ? "Voir les identités, modifier le nom affiché, les modules, le rôle et les accès projet ciblés, créer une demande de confidentialité, suspendre ou réactiver une appartenance. Un motif est obligatoire ; le dernier Owner, l’acteur courant et l’autorité Founder sont protégés." : section === "identities" ? "Comparer puis rattacher manuellement une ressource à un compte vérifié du même tenant. L’e-mail doit correspondre exactement ; aucun rapprochement automatique par nom." : section === "invitations" ? "Préparer puis annuler une invitation. Sans service d’envoi configuré, elle reste Prête à envoyer et aucun faux état Envoyé n’est produit." : section === "subscriptions" ? "Consulter le plan actuel. En administration plateforme, changer le plan interne ou son cycle après confirmation : les limites sont contrôlées, l’historique et l’audit sont conservés. Aucun paiement n’est déclenché." : section === "sessions" ? "Consulter les sessions et leur niveau d’authentification. Révocation non exposée : aucun contrat de révocation audité n’est installé. Les sessions ne se modifient ni ne s’archivent." : section === "audit" ? "Consulter, rechercher, trier et exporter les événements autorisés. L’audit est immutable : aucune modification, suppression ou action d’archivage." : section === "privacy" ? "Consulter et annuler les demandes soumises. La création s’effectue depuis Utilisateurs & accès. Aucun effacement ni traitement automatique n’est déclenché." : section === "alerts" ? "Examiner les comptes désactivés et les comptes privilégiés sans MFA vérifié. Une alerte exprime un point d’attention, pas un événement d’audit." : section === "security" ? "Consulter les états Auth/appartenance, autorités, facteurs MFA vérifiés et dernière activité. Les sessions sont détaillées dans Sessions ; les points nécessitant une action sont dans Alertes." : "Rechercher, trier, filtrer depuis les en-têtes, exporter le périmètre affiché et consulter les détails. Les actions sans contrat serveur réel restent absentes.";
 const help={why:`Administrer ${context.scope === "platform" ? "P6ONE SaaS globalement" : context.tenantName} sans mélanger les périmètres.`,contains:`${current.label} · ${context.scope === "platform" ? "données autorisées de la plateforme" : "données de cette organisation uniquement"}. Les limites du lot chargé sont explicites.`,audience:context.scope === "platform" ? "Platform Founder / Superadmin uniquement." : "Founder dans le contexte de cette organisation, Tenant Owner et Tenant Admin autorisés. Manager et Member n’ont pas accès à cet espace.",actions:actionHelp,relations:"Utilisateurs & accès → appartenance et rôle ; Abonnements → capacités et licences ; Sécurité → posture ; Sessions → accès authentifiés ; Audit → trace immutable ; Confidentialité → demandes. Membership ≠ grant ; plan ≠ rôle."};
 return <div className="golden-page space-y-4" data-admin-scope={context.scope} data-admin-tenant={context.activeTenantId ?? undefined}>
  <P6PageHeader title={section === "overview" && context.scope === "platform" ? "Control Plane" : current.label} context={contextLabel} description={`${context.actorPlatformRole ? "Autorité Platform Superadmin" : context.authoritySource === "tenant_owner" ? "Tenant Owner" : "Tenant Admin"} · ${context.scope === "platform" ? "Vue plateforme" : context.tenantName}`} help={{...help,page:`admin-${section}`}}/>
  <nav aria-label="Navigation administration" className="flex flex-wrap gap-2">{sections.map(s=><Link key={s.key} href={sectionHref(s.key)} aria-current={s.key === section ? "page" : undefined} className={`rounded-lg border px-3 py-2 text-xs focus-visible:outline-2 focus-visible:outline-indigo-500 ${s.key === section ? "border-indigo-400 bg-indigo-50 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200" : "border-slate-300 dark:border-slate-600"}`}>{s.key === "overview" && context.scope === "platform" ? "Control Plane" : s.label}</Link>)}</nav>
  {"metrics" in model && model.metrics && <><section aria-label="Indicateurs administratifs" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{("organizations" in model.metrics ? [{label:"Organisations",value:model.metrics.organizations,icon:Building2,tone:"info" as const},{label:"Memberships actifs",value:model.metrics.activeMembers,icon:Users,tone:"success" as const},{label:"Abonnements actifs",value:model.metrics.subscriptions,icon:Activity,tone:"info" as const},{label:"Grants enregistrés",value:model.metrics.grants,icon:ShieldCheck,tone:"neutral" as const}] : [{label:"Membres actifs",value:model.metrics.activeMembers,icon:Users,tone:"success" as const},{label:"Licences utilisées",value:model.metrics.seatsUsed,icon:Activity,tone:"info" as const},{label:"Invitations en attente",value:model.metrics.pendingInvitations,icon:Users,tone:"warning" as const},{label:"Alertes sécurité",value:model.metrics.securityAlerts,icon:ShieldCheck,tone:"neutral" as const}]).map(k=><P6KpiCard key={k.label} {...k} value={k.value ?? "Non disponible"} description="Source canonique · périmètre actif"/>)}</section>{section !== "overview" && <P6EmptyState title={section === "security" ? "Posture de sécurité — sources partielles" : section === "alerts" ? "Alertes — source à consolider" : "Sources canoniques"} description="Sessions administrables, alertes critiques et activité consolidée nécessitent un read-model sécurisé spécifique. Aucun zéro ou KPI inventé ne remplace une source absente."/>}</>}
  {model.unavailable ? <P6EmptyState title="Source non disponible" description={model.unavailable}/> : columns.length ? <>
   {isSubscription&&<><CurrentSubscription rows={model.rows} licenses={model.licenseRows} guarantees={model.priceGuarantees}/><P6Button aria-expanded={compareOpen} onClick={()=>updateWorkspace({admin_compare:compareOpen?'':'1'})}>{compareOpen?copy.closeComparison:copy.compare}</P6Button></>}
   {isSubscription&&workspace.admin_subscription&&!selectedSubscription&&<P6CoverageNotice title={copy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{copy.back}</P6Button>}>{copy.unavailableDescription}</P6CoverageNotice>}
   {isUsers&&userValues.length>0&&!selectedUser&&<P6CoverageNotice title={userCopy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{userCopy.back}</P6Button>}>{userCopy.description}</P6CoverageNotice>}
   {(section==='plans'||(section==='subscriptions'&&compareOpen))&&(model.commercial&&model.commercialState!=='UNAVAILABLE'?<CommercialCatalogue catalogue={model.commercial} state={model.commercialState}/>:<P6EmptyState title="Catalogue commercial non disponible" description="La source commerciale ne peut pas être consultée. Les tarifs souscrits restent inchangés."/>)}
   {(section==='plans'||section==='subscriptions')&&model.commercialState==='LIVE'&&<>
    <P6DataTable label="Éligibilités Education" rows={model.commercialEligibilities} exportConfig={{fileName:'p6one-education'}} emptyTitle="Aucune éligibilité Education enregistrée" emptyDescription="Une remise Education dépend d’une vérification datée. Aucun justificatif n’est conservé automatiquement, aucun tarif étudiant n’est activé par défaut." columns={[
     {key:'organization_id',label:'Organisation',value:r=>String(r.organization??context.tenantName??'Organisation non disponible'),filter:{kind:'text'}},
     {key:'status',label:'Statut',value:r=>({PENDING:'En cours',VERIFIED:'Vérifié',REJECTED:'Refusé',EXPIRED:'Expiré',REVOKED:'Révoqué'} as Record<string,string>)[String(r.status)]??'Non vérifié',filter:{kind:'status'}},
     {key:'valid_until',label:'Valide jusqu’au',value:r=>String(r.valid_until??''),filter:{kind:'date'},render:r=><span>{formatP6Date(r.valid_until?String(r.valid_until):null)}</span>},
    ]}/>
    {context.scope==='platform'&&<P6DataTable label="Remises Education — catalogue versionné" rows={model.commercialDiscounts} exportConfig={{fileName:'p6one-remises'}} columns={[
     {key:'offer',label:'Offre',value:()=> 'Solo — tarif Education'},
     {key:'version',label:'Version',value:r=>Number(r.version),filter:{kind:'number'}},
     {key:'status',label:'État',value:r=>r.status==='DRAFT'?'Simulation configurable — non active':r.status==='ACTIVE'?'Active':'Archivée',filter:{kind:'text'}},
     {key:'price',label:'Montant',value:r=>priceLabel(Number(r.price_cents)/100,r.billing_cycle==='annual'?'annual':'monthly')},
    ]}/>}
   </>}
   {section === "plans" && <p className="text-sm">Prix annuels : 12 mois pour le prix de 10. Les anciennes versions restent conservées.</p>}
   {section === "invitations" && productOptions && <AdminInvitationCreateAction context={context} options={productOptions}/>}
   <P6DataTable contextKey={`admin-${section}`} label={tableLabel} rows={model.rows} columns={columns} exportConfig={{fileName:`p6one-admin-${section}`}} onSelect={setDetail} actions={row=>section === "users" && productOptions ? <AdminUserProductActions context={context} row={row} options={productOptions} onView={()=>setDetail(row)}/> : section === "identities"&&productOptions ? <AdminIdentityActions context={context} row={row} options={productOptions} onView={()=>setDetail(row)}/> : section === "invitations" ? <AdminInvitationRowActions context={context} row={row} onView={()=>setDetail(row)}/> : section === "privacy" ? <AdminPrivacyRowActions context={context} row={row} onView={()=>setDetail(row)}/> : section === "subscriptions" && "planChoices" in model ? <AdminSubscriptionActions context={context} row={row} choices={model.planChoices} onView={()=>setDetail(row)}/> : <P6ActionMenu label={String(row.full_name ?? row.name ?? "ligne")} onView={()=>setDetail(row)}/>}/>
   {(model.limited||model.page>0) && <nav aria-label={pagination.label} className="flex flex-wrap items-center justify-between gap-2 text-xs">
     <p>{pagination.page(model.total,model.page+1)}</p>
     {model.page>0 && <Link href={adminServerPageHref(sectionHref(section),search,model.page-1)}>{pagination.previous}</Link>}
     {(model.page+1)*model.pageSize<model.total && <Link href={adminServerPageHref(sectionHref(section),search,model.page+1)}>{pagination.next}</Link>}
   </nav>}
  </> : section === "help" ? <P6EmptyState title="Aide administration" description={help.actions}/> : null}
  {section === "analytics" && <P6EmptyState title="MRR / ARR / churn : non disponible" description="Source de facturation non connectée. Les indicateurs administratifs ci-dessus reposent sur les données canoniques du périmètre actif."/>}
  {detail && <P6Drawer title={isSubscription?copy.details:isUsers?userCopy.details:"Détail"} onClose={()=>setDetail(null)}><p className="mb-4 text-sm font-bold">{contextLabel}</p>{invitationExplanation&&<div className="mb-4"><P6CoverageNotice title={invitationExplanation.title} tone={invitationExplanation.tone}>{invitationExplanation.description}</P6CoverageNotice></div>}<dl className="space-y-3">{entries.map(([key,label])=><div key={key}><dt className="text-xs font-semibold">{label}</dt><dd className="break-words text-sm text-slate-600 dark:text-slate-300">{key==='module_keys'?<P6Domains domains={Array.isArray(detail[key])?detail[key] as string[]:String(detail[key]??'').split(/,\s*/).filter(Boolean)}/>:presentation(key,detail)}</dd></div>)}</dl>{(isSubscription||isUsers)&&<P6Button className="mt-4" onClick={()=>setDetail(null)}>{isSubscription?copy.back:userCopy.back}</P6Button>}</P6Drawer>}
 </div>;
}
