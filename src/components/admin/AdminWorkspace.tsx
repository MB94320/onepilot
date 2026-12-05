"use client";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import { useState } from "react";
import { Activity, Building2, ShieldCheck, Users } from "lucide-react";
import { P6DataTable } from "@/components/p6/P6DataTable";
import { P6Button, P6ActionMenu, P6CoverageNotice, P6Drawer, P6EmptyState, P6KpiCard, P6KpiGrid, P6PageHeader, P6PageShell, P6PropertyGrid, P6SemanticBadge, P6StatusBadge } from "@/components/p6/P6Primitives";
import { useWorkspaceQuery } from "@/components/p6/useWorkspaceQuery";
import { useP6SelectorLanguage } from "@/components/p6/p6SelectorLanguage";
import { P6Domains } from "@/components/p6/P6Domains";
import { adminSections, type AdminContext, type AdminSection } from "@/lib/admin/adminContext";
import {adminAuditSelection,adminAuditWorkspaceDefaults,adminInvitationSelection,adminInvitationsWorkspaceDefaults,adminServerPageHref,adminUserDetailFilters,adminUserSelection,adminUsersWorkspaceDefaults} from "@/lib/admin/adminUsersWorkspace";
import {adminAuditDisplay,adminAuditWorkspaceCopy} from "@/lib/admin/adminAuditWorkspaceCopy";
import {adminSessionSelection,adminSessionsCopy,adminSessionsWorkspaceDefaults,adminSessionValue} from "@/lib/admin/adminSessionsWorkspace";
import {adminUsersCopy,adminUserValue} from "@/lib/admin/adminUsersCopy";
import {AdminUserDetails} from "./AdminUserDetails";
import {AdminOrganizationContract} from "./AdminOrganizationContract";
import {organizationLicenceContext,organizationLicenceContextKey} from "@/lib/admin/adminOrganizationContract";
import {AdminOrganizationAdministration} from "./AdminOrganizationAdministration";
import {AdminOrganizationDesignation} from "./AdminOrganizationDesignation";
import {AdminInvitationClaimPanel} from "./AdminInvitationClaimPanel";
import {AdminInvitationTimeline} from "./AdminInvitationTimeline";
import {adminPrivacyCopy,adminPrivacyPaginationSearch,adminPrivacySelection,adminPrivacyValue,adminPrivacyWorkspaceDefaults} from './adminPrivacyWorkspace';
import {adminOrganizationPaginationSearch,adminOrganizationSelection,adminOrganizationsCopy,adminOrganizationType,adminOrganizationValue,adminOrganizationsWorkspaceDefaults} from './adminOrganizationsWorkspace';
import {adminAlertSourceParameter,adminSecurityCopy,adminSecurityFacet,adminSecurityPaginationSearch,adminSecuritySelection,adminSecurityValue,adminSecurityWorkspaceDefaults} from './adminSecurityWorkspace';
import {adminIdentityAccountHref,adminIdentityCopy,adminIdentityValue,adminIdentityWorkspaceDefaults,selectAdminIdentity} from './adminIdentityWorkspace';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {adminAlertCopy,adminAlertCount,adminAlertKind,adminAlertReturnHref,adminAlertSecurityHref,adminAlertSelection,adminAlertWorkspaceDefaults} from './adminAlertsWorkspace';
import PageHelp from '@/components/ui/PageHelp';
import type { AdminRow, readAdminSection } from "@/lib/server/admin/readModel";
import type { ColumnFilter } from "@/lib/p6-ui/columnFilters";
import { AdminSubscriptionActions } from "./AdminSubscriptionActions";
import AdminSaasControlPlane from "./AdminSaasControlPlane";
import {manualDemoLicenceEnvironment} from "@/lib/subscription/manualDemoLicence";
import { AdminIdentityActions, AdminInvitationCreateAction, AdminInvitationRowActions, AdminPrivacyRowActions, AdminUserProductActions } from "./AdminProductActions";
import { adminDisplay } from "@/lib/admin/adminPresentation";
import { CurrentSubscription } from "./CurrentSubscription";
import { formatP6Date, formatP6Number } from "@/lib/p6-ui/formatters";
import { priceLabel } from "@/lib/subscription/foundation";
import { AdminPlatformFeatureCatalogue } from "./AdminPlatformFeatureCatalogue";
import { AdminPlatformOrganizationLookup } from "./AdminPlatformOrganizationLookup";
import type { PlatformOrganizationLookup } from "@/lib/admin/platformOrganizationLookup";
import { CommercialCatalogue } from './CommercialCatalogue';
import {canOfferAdminInvitationAction} from '@/lib/admin/adminInvitationCommandReceipt';
import {adminInvitationExplanation} from '@/lib/admin/adminInvitationGovernance';
import {adminInvitationCopy,adminMetricsCopy,adminSeatRegistryCopy,adminSectionLabelsEn,invitationDelivery,invitationValueLabel} from '@/lib/admin/adminInvitationWorkspaceCopy';
import {domainLabel} from '@/lib/p6-ui/domainLabels';
import {adminRequestedSubscriptionComparison,adminSubscriptionComparison,adminSubscriptionComparisonCopy,adminSubscriptionPaginationSearch,adminSubscriptionSelection,adminSubscriptionStatus,adminSubscriptionValue,adminSubscriptionWorkspaceDefaults} from '@/lib/admin/subscriptionComparison';
import { AdminPlatformSectionSelector, adminPlatformHelp, adminPlatformOverviewLabel } from "./AdminPlatformNavigation";

type ReadModel=Awaited<ReturnType<typeof readAdminSection>>;
const fields:Partial<Record<AdminSection,Array<[string,string,ColumnFilter["kind"]?]>>>={
 plans:[["plan_name","Plan","plan"],["version","Version","number"],["price_monthly","Mensuel","number"],["price_annual","Annuel","number"],["recommended","Recommandé","status"],["benefits","Bénéfices métier","text"],["included_seats","Limite technique","number"],["trial_days","Essai (jours)","number"],["effective_to","Fin de version","date"]],
 settings:[["name","Organisation","text"],["slug","Identifiant","text"]],
};
const scalar=(value:unknown)=>typeof value === "number" || typeof value === "string" ? value : typeof value === "boolean" ? value ? "Activé" : "Non activé" : value == null ? null : JSON.stringify(value);
const canonicalStatus=(value:unknown)=>({active:"ACTIVE",pending:"PENDING",suspended:"SUSPENDED",revoked:"REVOKED",archived:"ARCHIVED",invited:"INVITED"} as const)[String(value).toLowerCase() as "active"];

const paginationCopy={
 FR:{label:"Pagination serveur",previous:"Précédent",next:"Suivant",page:(total:number,lot:number)=>`${formatP6Number(total,{locale:'fr'})} lignes source · lot serveur ${formatP6Number(lot,{locale:'fr'})}.`,scope:'Filtres et export limités au lot chargé.'},
 EN:{label:"Server pagination",previous:"Previous",next:"Next",page:(total:number,lot:number)=>`${formatP6Number(total,{locale:'en'})} source rows · server page ${formatP6Number(lot,{locale:'en'})}.`,scope:'Filters and export apply to the current page.'},
} as const;
const invitationStatusTones={pending:'warning',sent:'info',accepted:'success',expired:'neutral',revoked:'danger',failed:'danger'} as const;
const invitationDeliveryTones={READY_TO_SEND:'warning',SENT:'success',CANCELLED:'danger',UNAVAILABLE:'neutral'} as const;
const moduleKeys=(value:unknown):string[]=>Array.isArray(value)?value.filter((key):key is string=>typeof key==='string'):String(value??'').split(/,\s*/).filter(Boolean);

export function AdminWorkspace({context,section,model,organizationLookup,organizationDetail}: {context:AdminContext;section:AdminSection;model:ReadModel;organizationLookup?:PlatformOrganizationLookup;organizationDetail?:{row:AdminRow|null;unavailable:boolean}}) {
 const [localDetail,setLocalDetail]=useState<AdminRow|null>(null);
 const [,updateWorkspace]=useWorkspaceQuery(adminSubscriptionWorkspaceDefaults);
 const [,updateUsersWorkspace]=useWorkspaceQuery(adminUsersWorkspaceDefaults);
 const [,updateInvitationsWorkspace]=useWorkspaceQuery(adminInvitationsWorkspaceDefaults);
 const [,updateAuditWorkspace]=useWorkspaceQuery(adminAuditWorkspaceDefaults);
 const [,updateSessionsWorkspace]=useWorkspaceQuery(adminSessionsWorkspaceDefaults);
 const [,updatePrivacyWorkspace]=useWorkspaceQuery(adminPrivacyWorkspaceDefaults);
 const [,updateOrganizationsWorkspace]=useWorkspaceQuery(adminOrganizationsWorkspaceDefaults);
 const [,updateSecurityWorkspace]=useWorkspaceQuery(adminSecurityWorkspaceDefaults);
 const [,updateIdentityWorkspace]=useWorkspaceQuery(adminIdentityWorkspaceDefaults);
 const [,updateAlertWorkspace]=useWorkspaceQuery(adminAlertWorkspaceDefaults);
 const search=useSearchParams();
 const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
 const copy=adminSubscriptionComparisonCopy[language];
 const userCopy=adminUsersCopy[language];
 const invitationCopy=adminInvitationCopy[language];
 const auditCopy=adminAuditWorkspaceCopy[language];
 const sessionCopy=adminSessionsCopy[language];
 const privacyCopy=adminPrivacyCopy(language);
 const organizationCopy=adminOrganizationsCopy(language);
 const securityCopy=adminSecurityCopy(language);
 const identityCopy=adminIdentityCopy(language);
 const alertsCopy=adminAlertCopy(language);
 const locale=language==='EN'?'en':'fr';
 const pagination=paginationCopy[language];
 const metricsLabels=adminMetricsCopy[language];
 const seatCopy=adminSeatRegistryCopy[language];
 const isSeatRegister=section==="overview"||section==="seats";
 if(model.scope !== context.scope || model.activeTenantId !== context.activeTenantId)throw new Error("TENANT_DENIED");
 const isSubscription=section==='subscriptions';
 const demoLicenceOperations=isSubscription&&context.scope==="platform"&&context.authoritySource==="platform_superadmin"&&
   manualDemoLicenceEnvironment(process.env.NEXT_PUBLIC_SUPABASE_URL);
 const isUsers=section==='users';
 const isInvitation=section==='invitations';
 const isAudit=section==='audit';
 const isSessions=section==='sessions';
 const isPrivacy=section==='privacy';
 const isOrganizations=section==='organizations'&&context.scope==='platform';
 const isSecurity=section==='security';
 const isIdentity=section==='identities';
 const isAlert=section==='alerts';
 const userValues=isUsers?search.getAll('admin_user'):[];
 const selectedUser=isUsers?adminUserSelection(model.rows,userValues):null;
 const invitationValues=isInvitation?search.getAll('admin_invitation'):[];
 const selectedInvitation=isInvitation?adminInvitationSelection(model.rows,invitationValues):null;
 const auditValues=isAudit?search.getAll('admin_audit'):[];
 const selectedAudit=isAudit&&!model.unavailable?adminAuditSelection(model.rows,auditValues):null;
 const sessionValues=isSessions?search.getAll('admin_session'):[];
 const selectedSession=isSessions&&!model.unavailable?adminSessionSelection(model.rows,sessionValues):null;
 const privacyValues=isPrivacy?search.getAll('admin_privacy'):[];
 const selectedPrivacy=isPrivacy&&!model.unavailable?adminPrivacySelection(model.rows,privacyValues,context.activeTenantId):null;
 const privacyPaginationSearch=adminPrivacyPaginationSearch(search);
 const organizationValues=isOrganizations?search.getAll('admin_organization'):[];
 const exactOrganization=organizationDetail?.row?adminOrganizationSelection([organizationDetail.row],organizationValues):null;
 const selectedOrganization=isOrganizations&&!model.unavailable?adminOrganizationSelection(model.rows,organizationValues)??exactOrganization:null;
 const securityValues=isSecurity?search.getAll('admin_security_user'):[];
 const selectedSecurity=isSecurity&&!model.unavailable?adminSecuritySelection(model.rows,securityValues,context.activeTenantId):null;
 const identityValues=isIdentity?search.getAll('admin_identity'):[];
 const selectedIdentity=isIdentity&&!model.unavailable?selectAdminIdentity(model.rows,identityValues,context):null;
 const identityPaginationSearch=new URLSearchParams(search.toString());
 identityPaginationSearch.delete('admin_identity');
 const alertPaginationSearch=new URLSearchParams(search.toString());
 alertPaginationSearch.delete('admin_alert');
 const alertValues=isAlert?search.getAll('admin_alert'):[];
 const selectedAlert=isAlert&&!model.unavailable?adminAlertSelection(model.rows,alertValues,context.activeTenantId):null;
 const paginationSearch=isSubscription?adminSubscriptionPaginationSearch(search):isAlert?alertPaginationSearch:isIdentity?identityPaginationSearch:isSecurity?adminSecurityPaginationSearch(search):isOrganizations?adminOrganizationPaginationSearch(search):isPrivacy?privacyPaginationSearch:search;
 const compareValues=search.getAll('admin_compare');
 const compareOpen=isSubscription&&compareValues.length===1&&compareValues[0]==='1';
 const subscriptionValues=isSubscription?search.getAll('admin_subscription'):[];
 const planValues=compareOpen?search.getAll('admin_plan'):[];
 const selectedSubscription=isSubscription&&!model.unavailable?adminSubscriptionSelection(model.rows,subscriptionValues):null;
 const selectedSubscriptionComparison=adminSubscriptionComparison(selectedSubscription,model.commercial,model.commercialState);
 const exactComparison=planValues.length>0&&subscriptionValues.length>0;
 const requestedComparison=compareOpen?adminRequestedSubscriptionComparison(planValues,model.commercial,model.commercialState,exactComparison?selectedSubscriptionComparison:null):{state:'none' as const,planId:null};
 const detail=isSubscription?(exactComparison?null:selectedSubscription):isUsers?selectedUser:isInvitation?selectedInvitation:isAudit?selectedAudit:isSessions?selectedSession:isPrivacy?selectedPrivacy:isOrganizations||isSecurity||isIdentity||isAlert?null:localDetail;
 const invitationExplanation=section==='invitations'&&detail?adminInvitationExplanation(context.authoritySource,{
  status:detail.status,intended_role:detail.intended_role,revoked_at:detail.revoked_at,delivery_state:detail.delivery_state,
 },language):null;
 const setDetail=(row:AdminRow|null)=>{
  if(isSubscription)updateWorkspace({admin_subscription:row?.id??"",...(exactComparison?{admin_compare:'',admin_plan:''}:{})});
  else if(isUsers)updateUsersWorkspace({admin_user:row?.id??"",...adminUserDetailFilters});
  else if(isInvitation)updateInvitationsWorkspace({admin_invitation:row?.id??""});
  else if(isAudit)updateAuditWorkspace({admin_audit:row?.id??""});
  else if(isSessions)updateSessionsWorkspace({admin_session:row?.id??""});
  else if(isPrivacy)updatePrivacyWorkspace({admin_privacy:row?.id??""});
  else if(isOrganizations)updateOrganizationsWorkspace({admin_organization:row?.id??""});
  else if(isSecurity)updateSecurityWorkspace({admin_security_user:row?.id??"",[adminAlertSourceParameter]:''});
  else if(isIdentity)updateIdentityWorkspace({admin_identity:row?.id??""});
  else if(isAlert)updateAlertWorkspace({admin_alert:row?.id??""});
  else setLocalDetail(row);
 };
 const base=context.scope === "platform" ? "/platform/admin" : `/${encodeURIComponent(context.tenantReference!)}/admin`;
 const sections=adminSections(context.scope);
 const sectionHref=(key:AdminSection)=>key==="overview"?base:base+"/"+(context.scope==="tenant"&&key==="security"?"securite":context.scope==="tenant"&&key==="subscriptions"?"abonnements":context.scope==="tenant"&&key==="users"?"utilisateurs":key);
 const alertSecurityHref=selectedAlert?adminAlertSecurityHref(sectionHref('security'),selectedAlert,model.page,search):null;
 const securityReturn=selectedSecurity?adminAlertReturnHref(sectionHref('alerts'),selectedSecurity,search,model.page,context.activeTenantId):null;
 const selectedAlertKind=selectedAlert?adminAlertKind(selectedAlert):null;
 const current=sections.find(s=>s.key === section)!;
 const localizedSectionLabel=(key:AdminSection,label:string)=>language==='EN'?adminSectionLabelsEn[key]:label;
 const tableLabel=section === "overview" ? seatCopy[context.scope] : localizedSectionLabel(section,current.label);
 const contextLabel=context.scope === "platform" ? invitationCopy.platform : `Administration · ${context.tenantName}`;
 const invitationFields:NonNullable<(typeof fields)[AdminSection]>=[
  ['email',invitationCopy.email,'text'],['intended_role',invitationCopy.role,'role'],['module_keys',invitationCopy.modules,'text'],
  ['status',invitationCopy.status,'status'],['delivery_state',invitationCopy.delivery,'status'],['created_at',invitationCopy.created,'date'],
 ];
 const auditFields:NonNullable<(typeof fields)[AdminSection]>=[
  ['occurred_at',auditCopy.date,'date'],['actor_name',auditCopy.actor,'text'],['authority_source',auditCopy.authority,'text'],
  ['action_key',auditCopy.action,'text'],['target_type',auditCopy.target,'text'],['result',auditCopy.result,'status'],['reason',auditCopy.reason,'text'],
 ];
 const userFields:NonNullable<(typeof fields)[AdminSection]>=[
  ['full_name',userCopy.name,'text'],['email',userCopy.email,'text'],['role',userCopy.role,'role'],['status',userCopy.status,'status'],
  ['modules',userCopy.modules,'text'],['last_activity',userCopy.activity,'date'],['mfa',userCopy.mfa,'status'],
 ];
 const sessionFields:NonNullable<(typeof fields)[AdminSection]>=[
  ['account_name',sessionCopy.account,'text'],['aal',sessionCopy.assurance,'status'],['created_at',`${sessionCopy.created} (UTC)`,'date'],['updated_at',`${sessionCopy.activity} (UTC)`,'date'],
 ];
 const privacyFields:NonNullable<(typeof fields)[AdminSection]>=[
  ['request_type',privacyCopy.request,'status'],['status',privacyCopy.status,'status'],['created_at',privacyCopy.created,'date'],
 ];
 const organizationFields:NonNullable<(typeof fields)[AdminSection]>=[
  ['name',organizationCopy.name,'text'],['type',organizationCopy.type,'status'],['created_at',organizationCopy.created,'date'],
 ];
 const securityFields:NonNullable<(typeof fields)[AdminSection]>=[
  ['full_name',securityCopy.account,'text'],['role',securityCopy.authority,'role'],['status',securityCopy.status,'status'],
  ['mfa',securityCopy.mfa,'status'],['last_activity',securityCopy.activity,'date'],
 ];
 const identityFields:NonNullable<(typeof fields)[AdminSection]>=[
  ['first_name',identityCopy.firstName,'text'],['last_name',identityCopy.lastName,'text'],['professional_email',identityCopy.email,'text'],
  ['employee_number',identityCopy.number,'text'],['employment_status',identityCopy.status,'status'],['user_id',identityCopy.linked,'status'],
 ];
 const alertFields:NonNullable<(typeof fields)[AdminSection]>=[
  ['full_name',alertsCopy.account,'text'],['attention',alertsCopy.attention,'text'],['priority',alertsCopy.priority,'status'],['status',alertsCopy.status,'status'],
 ];
 const subscriptionFields:NonNullable<(typeof fields)[AdminSection]>=[
  ["plan_name",copy.plan,"plan"],["plan_version",copy.version,"number"],["billing_cycle",copy.cycle,"status"],
  ["status",copy.state,"status"],["starts_at",copy.start,"date"],["ends_at",copy.end,"date"],
 ];
 const seatFields:NonNullable<(typeof fields)[AdminSection]>=[["plan_code",seatCopy.plan,"plan"],["seats_limit",seatCopy.limit,"number"],
  ["seats_reserved",seatCopy.reserved,"number"],["seats_used",seatCopy.used,"number"],["seats_available",seatCopy.available,"number"]];
 const entries=section === "analytics" ? [] : [...(context.scope === "platform" && !["plans","organizations"].includes(section) ? [["organization",invitationCopy.organization,"organization"] as [string,string,ColumnFilter["kind"]]] : []),...(isInvitation?invitationFields:isAudit?auditFields:isUsers?userFields:isSessions?sessionFields:isPrivacy?privacyFields:isOrganizations?organizationFields:isSecurity?securityFields:isIdentity?identityFields:isAlert?alertFields:isSeatRegister?seatFields:isSubscription?subscriptionFields:fields[section] ?? [])];
 const presentation=(key:string,row:AdminRow)=>key === "benefits" ? row.effective_to ? "Version historique — bénéfices conservés" : Array.isArray(row.benefits) ? row.benefits.map(String).join(" · ") : "Non renseigné" : row.quote_only && key.startsWith("price_") ? "Sur devis" : adminDisplay(key,row[key]) ?? "Non renseigné";
 const seatNumber=(value:unknown)=>{
  const number=typeof value==="number"||typeof value==="string"&&/^[0-9]+$/.test(value)?Number(value):NaN;
  return Number.isSafeInteger(number)&&number>=0?number:null;
 };
 const displayValue=(key:string,row:AdminRow)=>{
  if(isSeatRegister){
   if(key.startsWith("seats_"))return formatP6Number(seatNumber(row[key]),{locale,fallback:metricsLabels.unavailable});
   return adminDisplay(key,row[key])??metricsLabels.unavailable;
  }
  if(isSubscription)return adminSubscriptionValue(key,row[key],language);
  if(isAudit)return adminAuditDisplay(key,row[key],language);
  if(isSessions)return adminSessionValue(key,row[key],language);
  if(isPrivacy)return adminPrivacyValue(key,row[key],language);
  if(isOrganizations)return adminOrganizationValue(key,row[key],language);
  if(isSecurity)return adminSecurityValue(key,row[key],language);
  if(isIdentity)return adminIdentityValue(key,row[key],language);
  if(isAlert){
   if(key!=='attention'&&key!=='priority')return adminSecurityValue(key,row[key],language);
   const kind=adminAlertKind(row);
   return kind?alertsCopy.categories[kind][key]:alertsCopy.unknown;
  }
  if(isUsers)return key==='modules'?moduleKeys(row[key]).filter(key=>key!=='Non renseigné').map(module=>domainLabel(module,locale)).join(' · ')||userCopy.unknown:adminUserValue(key,row[key],language);
  if(!isInvitation)return presentation(key,row);
  if(key==='module_keys')return moduleKeys(row[key]).map(module=>domainLabel(module,locale)).join(' · ')||invitationCopy.noModules;
  if(key==='status')return invitationValueLabel('statusLabels',row[key],language);
  if(key==='delivery_state')return invitationCopy.deliveryLabels[invitationDelivery(row.status,row[key])];
  if(key==='intended_role')return invitationValueLabel('roleLabels',row[key],language);
  if(key==='created_at')return formatP6Date(String(row[key]??''),{locale,fallback:invitationCopy.unavailable});
  return typeof row[key]==='string'&&row[key]!==''?String(row[key]):invitationCopy.unavailable;
 };
 const filterValue=(key:string,row:AdminRow)=>{
  if(key==='delivery_state')return invitationDelivery(row.status,row.delivery_state);
  const labels:Record<string,string>=key==='status'?invitationCopy.statusLabels:invitationCopy.roleLabels;
  const value=String(row[key]??'');
  return Object.hasOwn(labels,value)?value:'unknown';
 };
 const columns=entries.map(([key,label,kind])=>{
  const invitationFacet=isInvitation&&['status','delivery_state','intended_role'].includes(key);
  const auditFacet=isAudit&&key==='result';
  const userFacet=isUsers&&['role','status','mfa'].includes(key);
  const sessionFacet=isSessions&&key==='aal';
  const privacyFacet=isPrivacy&&['request_type','status'].includes(key);
  const organizationFacet=isOrganizations&&key==='type';
  const securityFacet=isSecurity&&['role','status','mfa'].includes(key);
  const identityFacet=isIdentity&&['employment_status','user_id'].includes(key);
  const alertFacet=isAlert&&['priority','status'].includes(key);
  const subscriptionFacet=isSubscription&&['status','billing_cycle'].includes(key);
  const facet=subscriptionFacet||invitationFacet||auditFacet||userFacet||sessionFacet||privacyFacet||organizationFacet||securityFacet||identityFacet||alertFacet;
  const stableValue=(row:AdminRow)=>invitationFacet?filterValue(key,row):organizationFacet?adminOrganizationType(row[key]):securityFacet?adminSecurityFacet(key,row[key]):identityFacet&&key==='user_id'?(row.user_id===null?'unlinked':typeof row.user_id==='string'&&row.user_id?'linked':'unknown'):isAlert&&key==='priority'?(adminAlertKind(row)??'unknown'):String(row[key]??'unknown');
  const options=facet?[...new Map(model.rows.map(row=>[stableValue(row),{value:stableValue(row),label:String(displayValue(key,row))}])).values()]:undefined;
  return {key,label,cellClassName:key === "modules" || key === "module_keys" ? "min-w-[160px]" : undefined,
   value:(row:AdminRow)=>isSeatRegister&&kind==="number"?seatNumber(row[key]):scalar(facet?stableValue(row):kind==='date'||kind==='number'?row[key]:displayValue(key,row)),
   displayValue:isSubscription||isSeatRegister||isInvitation||isAudit||isUsers||isSessions||isPrivacy||isOrganizations||isSecurity||isIdentity||isAlert?(row:AdminRow)=>displayValue(key,row):undefined,
   filter:kind?{kind,options}:undefined,render:(row:AdminRow)=>{
  if (key === 'modules' && isUsers && (row[key] == null || row[key] === 'Non renseigné')) return userCopy.unknown;
  if(key==='modules'||key==='module_keys')return <P6Domains domains={moduleKeys(row[key]).filter(key=>key!=='Non renseigné')}/>;
  if(isSecurity&&key==='mfa')return <P6SemanticBadge label={adminSecurityValue(key,row[key],language)} semanticValue={adminSecurityFacet(key,row[key])} tone={row[key]===true?'success':row[key]===false?'warning':'neutral'}/>;
  if(isInvitation&&(key==='status'||key==='delivery_state')){
   const delivery=invitationDelivery(row.status,row.delivery_state);
   const status=String(row.status??'');
   const knownStatus=Object.hasOwn(invitationStatusTones,status);
   const tone=key==='delivery_state'?invitationDeliveryTones[delivery]:knownStatus?invitationStatusTones[status as keyof typeof invitationStatusTones]:'neutral';
   return <P6SemanticBadge label={String(displayValue(key,row))} semanticValue={key==='delivery_state'?delivery:knownStatus?status:'unknown'} tone={tone}/>;
  }
  if(isSubscription&&key==='status'){
   const status=adminSubscriptionStatus(row[key],language);
   return <P6SemanticBadge label={status.label} semanticValue={String(row[key]??'unknown')} tone={status.tone}/>;
  }
  return key==='status'&&canonicalStatus(row[key])?<P6StatusBadge status={canonicalStatus(row[key])}/>:<span>{displayValue(key,row)}</span>;
  }};
 });
 const productOptions="productOptions" in model ? model.productOptions : null;
 const canPrepareInvitation=canOfferAdminInvitationAction(context,"create_invitation")
  && (context.scope==="platform"||Boolean(productOptions?.modules.length));
 const linkedIdentityAccount=selectedIdentity?adminIdentityAccountHref(selectedIdentity,productOptions?.accounts??[],context):null;
 const isEnglish=language==="EN";
 const help={
  why:isEnglish?"Review the administrative information for the current scope.":"Consultez les informations administratives du périmètre actif.",
  contains:isEnglish?"The register shows the data available to your session. Check any coverage notice before using these figures.":"Le registre affiche les données disponibles pour votre session. Consultez les avis de couverture avant d’utiliser ces chiffres.",
  audience:context.scope==="platform"
   ?(isEnglish?"Authorized platform superadministrators.":"Superadministrateurs plateforme autorisés.")
   :(isEnglish?"Administrators authorized in this organization.":"Administrateurs habilités dans cette organisation."),
  actions:isSubscription
   ?(isEnglish?"Open the current contract to see the plan version, cycle, dates and covered modules.":"Ouvrez le contrat en vigueur pour consulter la version du plan, son cycle, ses dates et les modules couverts.")
   :(isEnglish?"Choose a section, then filter its register or open a record for details.":"Choisissez une section, puis filtrez son registre ou ouvrez une fiche pour consulter ses détails."),
  relations:isEnglish?"Use Users & access for memberships and roles, Subscriptions for plan details, and Audit for administrative events.":"Utilisez Utilisateurs & accès pour les adhésions et rôles, Abonnements pour le contrat et Audit pour les événements administratifs.",
 };
 const headerHelp=isSeatRegister?{...seatCopy.help,audience:context.scope==="platform"?invitationCopy.platformAuthority:invitationCopy.organization+" · "+context.tenantName}:isInvitation?{...invitationCopy.help,audience:context.scope==='platform'?invitationCopy.help.platformAudience:invitationCopy.help.tenantAudience}:isAudit?auditCopy.help:isUsers?userCopy.help:isSessions?sessionCopy.help:isPrivacy?privacyCopy.help:isOrganizations?organizationCopy.help:isSecurity?securityCopy.help:isIdentity?identityCopy.help:help;
 const title=section==='overview'&&context.scope==='platform'?adminPlatformOverviewLabel(language):localizedSectionLabel(section,current.label);
 const description=`${context.authoritySource==='platform_superadmin'?invitationCopy.platformAuthority:context.authoritySource==='tenant_owner'?invitationCopy.tenantOwner:invitationCopy.tenantAdmin} · ${context.scope==='platform'?invitationCopy.platformView:context.tenantName}`;
 const platform = context.scope === "platform";
 const platformHelp = platform && !isAlert ? adminPlatformHelp(section, title, language, headerHelp) : null;
 const header = <P6PageHeader title={title} context={contextLabel} description={platform ? invitationCopy.platformView : description}
  help={{...headerHelp,page:`admin-${section}`}}
  helpAction={isAlert ? <PageHelp title={alertsCopy.title} content={alertsCopy.help}/>
   : platformHelp ? <PageHelp key={section} {...platformHelp} defaultOpen={section === "help"}/> : undefined}
  actions={platform && context.actorPlatformRole ? <P6SemanticBadge label={invitationCopy.platformAuthority}
   category="role" categoryValue={context.actorPlatformRole} semanticValue={context.actorPlatformRole}/> :
   !platform && context.tenantReference && (section==="overview"||section==="security") &&
   (context.authoritySource==="tenant_owner"||context.authoritySource==="tenant_admin") ?
   <Link className={goldenSecondaryButtonClassName} href={`/${encodeURIComponent(context.tenantReference)}/p6one-ai?ai_area=providers`}>
     {language==="EN"?"AI providers · BYOK":"Fournisseurs IA · BYOK"}
   </Link> : undefined}/>;
 const kpis = "metrics" in model && model.metrics && <P6KpiGrid>{("organizations" in model.metrics ? [
    {label:metricsLabels.organizations,value:model.metrics.organizations,icon:Building2,tone:"info" as const},
    {label:metricsLabels.memberships,value:model.metrics.activeMembers,icon:Users,tone:"success" as const},
    {label:metricsLabels.subscriptions,value:model.metrics.subscriptions,icon:Activity,tone:"info" as const},
    {label:metricsLabels.grants,value:model.metrics.grants,icon:ShieldCheck,tone:"neutral" as const},
  ] : [
    {label:metricsLabels.members,value:model.metrics.activeMembers,icon:Users,tone:"success" as const},
    {label:metricsLabels.usedSeats,value:model.metrics.seatsUsed,icon:Activity,tone:"info" as const},
    {label:metricsLabels.pendingInvitations,value:model.metrics.pendingInvitations,icon:Users,tone:"warning" as const},
    {label:metricsLabels.securityAlerts,value:model.metrics.securityAlerts,icon:ShieldCheck,tone:"neutral" as const},
  ]).map(k=><P6KpiCard key={k.label} {...k} value={k.value==null?metricsLabels.unavailable:formatP6Number(k.value,{locale})} description={metricsLabels.source}/>)}</P6KpiGrid>;
 const content = <>
  {isOrganizations&&organizationLookup&&<AdminPlatformOrganizationLookup lookup={organizationLookup} total={model.unavailable?null:model.total} language={language}/>}
  {isOrganizations&&"organizationRegistryPartial" in model&&model.organizationRegistryPartial&&
   <P6CoverageNotice title={language==="EN"?"Partial company registry":"Registre des entreprises partiel"} tone="warning">
    {language==="EN"?"The current source returns only the legacy authorized scope.":"La source actuelle restitue uniquement le périmètre historique autorisé."}
   </P6CoverageNotice>}
  {platform&&section==="plans"&&<AdminPlatformFeatureCatalogue features={model.platformFeatures} language={language}/>}
  {"metrics" in model && model.metrics && section !== "overview" && <P6CoverageNotice title={metricsLabels.coverageTitle} tone="info">{metricsLabels.coverageDescription}</P6CoverageNotice>}
  {model.unavailable ? <P6EmptyState title={isInvitation?invitationCopy.sourceUnavailable:isAudit?auditCopy.sourceUnavailable:isUsers?userCopy.sourceUnavailable:isSessions?sessionCopy.sourceUnavailable:isPrivacy?privacyCopy.sourceUnavailable:isOrganizations?organizationCopy.sourceUnavailable:isSecurity?securityCopy.sourceUnavailable:isIdentity?identityCopy.sourceUnavailable:isAlert?alertsCopy.sourceUnavailable:"Source non disponible"} description={isInvitation?invitationCopy.sourceError:isAudit?auditCopy.sourceDetail:isUsers?userCopy.sourceDescription:isSessions?sessionCopy.sourceDetail:isPrivacy?privacyCopy.sourceDetail:isOrganizations?organizationCopy.sourceDetail:isSecurity?securityCopy.sourceDetail:isIdentity?identityCopy.sourceError:isAlert?alertsCopy.sourceDetail:model.unavailable}/> : columns.length ? <>
   {isSubscription&&<><CurrentSubscription rows={model.rows} licenses={model.licenseRows} guarantees={model.priceGuarantees} canonicalEntitlements={context.scope==='tenant'?context.entitlements:null} canonicalPlanVersionId={context.scope==='tenant'?context.entitlementPlanVersionId:null} language={language}/><P6Button aria-expanded={compareOpen} onClick={()=>updateWorkspace({admin_compare:compareOpen?'':'1',admin_plan:''})}>{compareOpen?(exactComparison&&selectedSubscription?copy.returnToContract:copy.closeComparison):copy.compare}</P6Button></>}
   {isSubscription&&subscriptionValues.length>0&&!selectedSubscription&&<P6CoverageNotice title={copy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{copy.back}</P6Button>}>{copy.unavailableDescription}</P6CoverageNotice>}
   {isUsers&&userValues.length>0&&!selectedUser&&<P6CoverageNotice title={userCopy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{userCopy.back}</P6Button>}>{userCopy.description}</P6CoverageNotice>}
   {isInvitation&&invitationValues.length>0&&!selectedInvitation&&<P6CoverageNotice title={invitationCopy.missing} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{invitationCopy.back}</P6Button>}>{invitationCopy.missingDescription}</P6CoverageNotice>}
   {isAudit&&auditValues.length>0&&!selectedAudit&&<P6CoverageNotice title={auditCopy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{auditCopy.back}</P6Button>}>{auditCopy.unavailableDetail}</P6CoverageNotice>}
   {isSessions&&sessionValues.length>0&&!selectedSession&&<P6CoverageNotice title={sessionCopy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{sessionCopy.back}</P6Button>}>{sessionCopy.unavailableDetail}</P6CoverageNotice>}
   {isPrivacy&&privacyValues.length>0&&!selectedPrivacy&&<P6CoverageNotice title={privacyCopy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{privacyCopy.back}</P6Button>}>{privacyCopy.unavailableDetail}</P6CoverageNotice>}
   {isOrganizations&&organizationValues.length>0&&!selectedOrganization&&<P6CoverageNotice title={organizationCopy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{organizationCopy.back}</P6Button>}>{organizationDetail?.unavailable?organizationCopy.detailSourceUnavailable:organizationCopy.unavailableDetail}</P6CoverageNotice>}
   {isSecurity&&securityValues.length>0&&!selectedSecurity&&<P6CoverageNotice title={securityCopy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{securityCopy.back}</P6Button>}>{securityCopy.unavailableDetail}</P6CoverageNotice>}
   {isIdentity&&identityValues.length>0&&!selectedIdentity&&<P6CoverageNotice title={identityCopy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{identityCopy.back}</P6Button>}>{identityCopy.unavailableDetail}</P6CoverageNotice>}
   {isAlert&&alertValues.length>0&&!selectedAlert&&<P6CoverageNotice title={alertsCopy.unavailable} tone="warning"
     action={<P6Button onClick={()=>setDetail(null)}>{alertsCopy.back}</P6Button>}>{alertsCopy.unavailableDetail}</P6CoverageNotice>}
   {isSubscription&&compareOpen&&planValues.length>0&&requestedComparison.state!=='available'&&<P6CoverageNotice title={copy.planUnavailable} tone="warning">{copy.planUnavailableDescription}</P6CoverageNotice>}
   {(section==='plans'||(section==='subscriptions'&&compareOpen))&&(model.commercial&&model.commercialState!=='UNAVAILABLE'?<CommercialCatalogue catalogue={model.commercial} state={model.commercialState} selectedPlanId={requestedComparison.state==='available'?requestedComparison.planId:undefined} selectedPlanLabel={copy.selectedExact}/>:<P6EmptyState title="Catalogue commercial non disponible" description="La source commerciale ne peut pas être consultée. Les tarifs souscrits restent inchangés."/>)}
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
   {isInvitation && productOptions && canPrepareInvitation && <AdminInvitationCreateAction context={context} options={productOptions}/>}
   {isInvitation&&context.scope==="tenant"&&!canPrepareInvitation&&<p className="text-sm text-slate-600 dark:text-slate-300">{invitationCopy.commandUnavailable}</p>}
   {demoLicenceOperations&&<AdminSaasControlPlane key={JSON.stringify(search.getAll(organizationLicenceContextKey))} view="subscriptions" operationsOnly
    actorId={context.actorId} licenceContext={organizationLicenceContext(search.getAll(organizationLicenceContextKey))}/>}
   <P6DataTable<AdminRow> contextKey={`admin-${section}`} label={tableLabel} rows={model.rows} columns={columns} selectedId={(selectedInvitation??selectedAudit??selectedUser??selectedSession??selectedPrivacy??selectedOrganization??selectedSecurity??selectedIdentity??selectedAlert??selectedSubscription)?.id} emptyTitle={isSubscription?copy.empty:isInvitation?invitationCopy.noRows:isAudit?auditCopy.empty:isUsers?userCopy.noUsers:isSessions?sessionCopy.empty:isPrivacy?privacyCopy.empty:isOrganizations?organizationCopy.empty:isSecurity?securityCopy.empty:isIdentity?identityCopy.empty:isAlert?alertsCopy.empty:undefined} emptyDescription={isInvitation?invitationCopy.noRowsDescription:isAlert?alertsCopy.emptyDetail:undefined}
    canExport={!isInvitation} canCopy={!isInvitation||context.permissions.includes('READ')} copyMode={isInvitation?'data':'visual'} legend={isInvitation?invitationCopy.consultationScope:isPrivacy?privacyCopy.scope:undefined}
    selectablePageSize={!model.limited&&model.page===0}
    exportConfig={{fileName:`p6one-admin-${section}`,columns:isSubscription||isInvitation||isAudit||isUsers||isSessions||isPrivacy||isOrganizations||isSecurity||isIdentity||isAlert?entries.map(([key,label])=>({key,label,value:row=>displayValue(key,row)})):undefined}} onSelect={setDetail} actions={row=>section === "users" && productOptions ? <AdminUserProductActions context={context} row={row} options={productOptions} onView={()=>setDetail(row)}/> : section === "identities"&&productOptions&&context.membershipLifecycleActions===undefined ? <AdminIdentityActions context={context} row={row} options={productOptions} onView={()=>setDetail(row)}/> : isInvitation ? <AdminInvitationRowActions context={context} row={row} onView={()=>setDetail(row)}/> : section === "privacy"&&context.membershipLifecycleActions===undefined ? <AdminPrivacyRowActions context={context} row={row} onView={()=>setDetail(row)}/> : isSubscription && !demoLicenceOperations && "planChoices" in model && context.membershipLifecycleActions===undefined ? <AdminSubscriptionActions context={context} row={row} choices={model.planChoices} onView={()=>setDetail(row)}/> : <P6ActionMenu label={isAudit?String(displayValue('action_key',row)):isSessions?`${displayValue('account_name',row)} · ${displayValue('created_at',row)}`:isOrganizations?adminOrganizationValue("name",row.name,language):isSecurity||isAlert?adminSecurityValue("full_name",row.full_name,language):String(row.full_name ?? row.name ?? (isSeatRegister?seatCopy.row:"ligne"))} onView={()=>setDetail(row)}/>}/>
   {isAlert&&<p role="status" className="text-xs">{adminAlertCount(language,model.rows.length,model.limited?model.total:null,model.page+1)}. {alertsCopy.scope}</p>}
   {(model.limited||model.page>0) && <nav aria-label={pagination.label} className="flex flex-wrap items-center justify-between gap-2 text-xs">
     {!isAlert&&<p>{pagination.page(model.total,model.page+1)} {!isInvitation&&!isPrivacy&&pagination.scope}</p>}
     {model.page>0 && <Link href={adminServerPageHref(sectionHref(section),paginationSearch,model.page-1)}>{pagination.previous}</Link>}
     {(model.page+1)*model.pageSize<model.total && <Link href={adminServerPageHref(sectionHref(section),paginationSearch,model.page+1)}>{pagination.next}</Link>}
   </nav>}
  </> : section === "help" && !platform ? <P6EmptyState title={isEnglish?"Administration help":"Aide administration"} description={help.actions}/> : null}
  {section === "analytics" && <P6EmptyState title="MRR / ARR / churn : non disponible" description="Source de facturation non connectée. Les indicateurs administratifs ci-dessus reposent sur les données canoniques du périmètre actif."/>}
  {selectedOrganization&&<P6Drawer title={organizationCopy.details} subtitle={adminOrganizationValue('name',selectedOrganization.name,language)} onClose={()=>setDetail(null)}>
    <P6PropertyGrid columns={2} items={[
      {label:organizationCopy.type,value:displayValue('type',selectedOrganization)},
      {label:organizationCopy.created,value:displayValue('created_at',selectedOrganization)},
      {label:organizationCopy.slug,value:displayValue('slug',selectedOrganization)},
      {label:organizationCopy.reference,value:selectedOrganization.id},
    ]}/>
    {platform&&selectedOrganization.type==="company"&&
      <AdminOrganizationDesignation key={selectedOrganization.id} organization={selectedOrganization.id} language={language}/>}
    <AdminOrganizationContract key={selectedOrganization.id} organization={selectedOrganization.id} language={language} registerHref={sectionHref("subscriptions")}/>
    <AdminOrganizationAdministration key={selectedOrganization.id} organization={selectedOrganization.id} language={language}/>
    <P6Button className="mt-4" onClick={()=>setDetail(null)}>{organizationCopy.back}</P6Button>
  </P6Drawer>}
  {selectedSecurity&&<P6Drawer title={securityCopy.details} subtitle={adminSecurityValue('full_name',selectedSecurity.full_name,language)} onClose={()=>setDetail(null)}>
    <P6PropertyGrid columns={2} items={entries.filter(([key])=>key!=='full_name').map(([key,label])=>({label,value:adminSecurityValue(key,selectedSecurity[key],language)}))}/>
    <div className="mt-4 flex flex-wrap gap-2">
      {securityReturn&&<Link prefetch={false} className={goldenSecondaryButtonClassName} href={securityReturn.href}>{securityReturn.exact?securityCopy.backToAlert:securityCopy.backToAlerts}</Link>}
      <P6Button onClick={()=>setDetail(null)}>{securityCopy.back}</P6Button>
    </div>
  </P6Drawer>}
  {selectedIdentity&&<P6Drawer title={identityCopy.details} subtitle={[selectedIdentity.first_name,selectedIdentity.last_name].filter(Boolean).join(' ')||identityCopy.unknown}
    onClose={()=>setDetail(null)} footer={<P6Button onClick={()=>setDetail(null)}>{identityCopy.back}</P6Button>}>
    <P6PropertyGrid columns={2} items={[
      ...entries.map(([key,label])=>({label,value:adminIdentityValue(key,selectedIdentity[key],language)})),
      {label:identityCopy.reference,value:selectedIdentity.id},
    ]}/>
    {linkedIdentityAccount?<Link prefetch={false} className={goldenSecondaryButtonClassName} href={linkedIdentityAccount}>{identityCopy.account}</Link>
      :typeof selectedIdentity.user_id==='string'&&selectedIdentity.user_id&&<P6CoverageNotice title={identityCopy.linked}>{identityCopy.accountUnavailable}</P6CoverageNotice>}
  </P6Drawer>}
  {selectedAlert&&selectedAlertKind&&<P6Drawer title={alertsCopy.detail} subtitle={adminSecurityValue('full_name',selectedAlert.full_name,language)}
    onClose={()=>setDetail(null)} footer={<P6Button onClick={()=>setDetail(null)}>{alertsCopy.back}</P6Button>}>
    <div className="space-y-4"><P6PropertyGrid columns={2} items={[
      {label:alertsCopy.attention,value:alertsCopy.categories[selectedAlertKind].attention},
      {label:alertsCopy.priority,value:alertsCopy.categories[selectedAlertKind].priority},
      {label:alertsCopy.status,value:adminSecurityValue('status',selectedAlert.status,language)},
      {label:alertsCopy.authority,value:adminSecurityValue('role',selectedAlert.role,language)},
      {label:alertsCopy.mfa,value:adminSecurityValue('mfa',selectedAlert.mfa,language)},
    ]}/>
    <P6CoverageNotice title={alertsCopy.recommendation}
      action={alertSecurityHref?<Link prefetch={false} className={goldenSecondaryButtonClassName} href={alertSecurityHref}>{alertsCopy.security}</Link>:undefined}>
      {alertsCopy.categories[selectedAlertKind].recommendation}
    </P6CoverageNotice></div>
  </P6Drawer>}
  {!isOrganizations&&detail && <P6Drawer title={isSubscription?copy.details:isUsers?userCopy.details:isInvitation?invitationCopy.details:isAudit?auditCopy.details:isSessions?sessionCopy.details:isPrivacy?privacyCopy.details:isSeatRegister?seatCopy.details:"Détail"} onClose={()=>setDetail(null)}><p className="mb-4 text-sm font-bold">{contextLabel}</p>{invitationExplanation&&<div className="mb-4"><P6CoverageNotice title={invitationExplanation.title} tone={invitationExplanation.tone}>{invitationExplanation.description}</P6CoverageNotice></div>}<dl className="space-y-3">{(isAudit?[...entries,['id',auditCopy.eventId],['target_id',auditCopy.targetId],...(context.scope==="platform"&&detail.action_key==="admin.rename_organization"?[
    ['before_name',auditCopy.beforeName],['after_name',auditCopy.afterName],
  ]:[]),...(context.scope==="platform"&&detail.action_key==="admin.transfer_company_owner"?[
    ['before_owner',auditCopy.beforeOwner],['after_owner',auditCopy.afterOwner],
  ]:[]),...(context.scope==="platform"&&detail.before_role&&detail.after_role?[
    ['before_role',auditCopy.beforeRole],['after_role',auditCopy.afterRole],
  ]:[]),...(context.scope==="platform"&&typeof detail.draft_code==="string"?[
    ['draft_code',auditCopy.draftCode],
    ...(detail.before_status?[['before_name',auditCopy.beforeName],['before_description',auditCopy.beforeDescription],['before_status',auditCopy.beforeStatus]]:[]),
    ['after_name',auditCopy.afterName],['after_description',auditCopy.afterDescription],['after_status',auditCopy.afterStatus],
  ]:[]),...(context.scope==="platform"&&typeof detail.retention_category==="string"?[
    ['retention_category',auditCopy.retentionCategory],
    ...(detail.before_status?[['before_basis',auditCopy.beforeBasis],['before_months',auditCopy.beforeMonths],['before_status',auditCopy.beforeStatus]]:[]),
    ['after_basis',auditCopy.afterBasis],['after_months',auditCopy.afterMonths],['after_status',auditCopy.afterStatus],
  ]:[])]:isPrivacy?[...entries,['id',privacyCopy.reference]]:entries).map(([key,label])=><div key={key}><dt className="text-xs font-semibold">{label}</dt><dd className="break-words text-sm text-slate-600 dark:text-slate-300">{key==='module_keys'?<P6Domains domains={moduleKeys(detail[key])}/>:displayValue(key,detail)}</dd></div>)}</dl>{isSubscription&&selectedSubscriptionComparison.state==='available'&&selectedSubscriptionComparison.planId&&<P6Button className="mt-4" onClick={()=>updateWorkspace({admin_compare:'1',admin_plan:selectedSubscriptionComparison.planId??''})}>{copy.compareExact}</P6Button>}{isSubscription&&selectedSubscriptionComparison.state==='unavailable'&&<div className="mt-4"><P6CoverageNotice title={copy.planUnavailable} tone="warning">{copy.planUnavailableDescription}</P6CoverageNotice></div>}{isInvitation&&<AdminInvitationTimeline row={detail} language={language}/>}{isInvitation&&context.scope==="tenant"&&context.activeTenantId&&context.tenantReference&&detail.organization_id===context.activeTenantId&&typeof detail.id==="string"&&<AdminInvitationClaimPanel key={detail.id} organizationId={context.activeTenantId} tenantReference={context.tenantReference} invitationId={detail.id} language={language}/>}{isUsers&&<AdminUserDetails row={detail} context={context} options={productOptions} language={language}/>}{(isSubscription||isUsers||isInvitation||isAudit||isSessions||isPrivacy||isSeatRegister)&&<P6Button className="mt-4" onClick={()=>setDetail(null)}>{isSubscription?copy.back:isUsers?userCopy.back:isAudit?auditCopy.back:isSessions?sessionCopy.back:isPrivacy?privacyCopy.back:isSeatRegister?seatCopy.back:invitationCopy.back}</P6Button>}</P6Drawer>}
 </>;
 return <div className="golden-page space-y-4" data-admin-scope={context.scope} data-admin-tenant={context.activeTenantId ?? undefined}>
  <P6PageShell composition={{header, kpis, selector:<AdminPlatformSectionSelector section={section} scope={context.scope} language={language} hrefForSection={sectionHref}/>}}>{content}</P6PageShell>
 </div>;
}
