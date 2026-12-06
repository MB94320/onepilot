"use client";

import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {P6Button,P6CoverageNotice,P6Modal} from "@/components/p6/P6Primitives";
import {P6ReasonField} from "@/components/p6/P6ReasonField";
import {goldenInputClassName} from "@/components/golden/GoldenPage";
import {domainLabel} from "@/lib/p6-ui/domainLabels";
import {validAuditReason} from "@/lib/p6-ui/reason";
import {formatP6DateTime} from "@/lib/p6-ui/formatters";
import {delegatedWbsPath} from "@/lib/projects/planningWorkspaceNavigation";
import {delegatedStaffingRelativePath} from "@/lib/business/navigation";
import {thirdPartyConsultationHref,thirdPartyDelegationObject} from "@/lib/business/thirdPartyConsultation";
import {isProjectObjectScope,projectObjectConsultationHref,projectObjectDelegationId} from "@/lib/projects/projectObjectConsultation";
import {
 adminAccessDelegationRule,adminBusinessObjectDelegationOffers,adminDelegationObjectId,adminDelegationExpiry,adminManagerTeamValidation,adminTenantDelegationOffers,adminProjectDelegationOffers,canReactivateDelegation,canShortenDelegation,isShorterDelegationExpiry,isAdminBusinessObjectDelegationOption,isAdminBusinessObjectDelegationScope,isAdminTenantDelegationOption,isAdminTenantDelegationScope,isAdminProjectDelegationOption,isAdminProjectDelegationScope,isAdminPublishedOrderDelegationOption,FINANCE_EXPENSES_DELEGATION_SCOPE,FINANCE_CASH_DELEGATION_SCOPE,FINANCE_OPERATING_STATEMENT_DELEGATION_SCOPE,FINANCE_MARGINS_DELEGATION_SCOPE,FINANCE_VISA_DELEGATION_SCOPE,FINANCE_OVERVIEW_DELEGATION_SCOPE,MANAGER_TEAM_VALIDATION_SCOPE,PILOTAGE_ACCESS_SHARING_SCOPE,PUBLISHED_ORDER_DELEGATION_SCOPE,publishedOrderDelegationObject,sameDelegationOption,validAdminAccessDelegationPayload,
 type AdminAccessDelegationAction,type AdminAccessDelegationOption,type AdminAccessDelegationRule,type AdminProjectDelegationOffer,
} from "@/lib/admin/adminAccessDelegation";

type Input={action:AdminAccessDelegationAction;targetId:string;tenantId:string;reason:string;payload:Record<string,unknown>};
type Project={id:string;organization_id:string;name:string};

const fr={
 title:"Gérer les délégations",recipient:"Compte",operation:"Action",create:"Attribuer",extend:"Prolonger",shorten:"Raccourcir",revoke:"Révoquer",
 suspend:"Suspendre",reactivate:"Réactiver",suspendedAt:"Suspendue depuis",originalEnd:"Échéance d’origine",
 module:"Module",permission:"Permission",scope:"Périmètre",project:"Projet",planning:"Planification WBS du projet",planningRead:"Lecture des tâches et dépendances du WBS pour ce projet.",rule:"Délégation",start:"Début (facultatif)",end:"Échéance",
 duration:"Durée",temporary:"Temporaire",permanent:"Permanente",recordedEnd:"Échéance sélectionnée",
 noEnd:"Sans échéance",select:"Sélectionner",current:"Échéance actuelle",unavailable:"Les délégations autorisées ne sont pas disponibles.",
 retry:"Relire les délégations",retryHint:"La relecture ne relance aucune opération.",localDates:"Les dates saisies utilisent le fuseau horaire de votre navigateur.",
 loading:"Lecture des délégations…",noOptions:"Aucune attribution disponible pour ce compte.",
 empty:"Aucune délégation gérée pour ce compte.",delegations:"Délégations gérées",wbsLink:"Lien WBS du bénéficiaire",
 introduction:"Les choix proviennent du catalogue délégable. Les droits effectifs sont vérifiés par le serveur pour chaque action.",
 error:"La délégation n’a pas pu être confirmée. Actualisez le registre avant toute nouvelle tentative.",
 projectApproval:"Approbations prévues par les workflows sur ce projet. Le droit de lecture du bénéficiaire et sa session renforcée restent requis.",
 governance:"Comptes rendus du projet",governanceWrite:"Créer, modifier et réviser les comptes rendus du projet.",
 governanceApprove:"Valider les comptes rendus du projet. Le droit de lecture du bénéficiaire et sa session renforcée restent requis.",
 absenceScope:"Impact des absences du projet",absenceRead:"Signal collectif publié pour ce projet, avec lecture Projet et session renforcée.",
 staffingScope:"Staffing du projet",staffingRead:"Lecture de la charge et du besoin non couvert du projet. Lecture Projet et session renforcée requises.",staffingLink:"Lien Staffing du bénéficiaire",
 financeExpensesScope:"Notes de frais",financeExpensesScopeLimit:"Brouillon du bénéficiaire uniquement. La validation et les justificatifs suivent leur circuit dédié.",
 financeOverviewScope:"Vue financière",financeOverviewRead:"Lecture de la Vue financière dans le périmètre de projets autorisé au bénéficiaire.",
 pilotageScope:"Accès et partage",pilotageRead:"Lecture des seules règles du bénéficiaire dans cette organisation.",checkingPilotage:"Vérification du périmètre et de l’échéance…",
 pilotageUnavailable:"Impossible de vérifier l’offre pour ce compte.",pilotageDenied:"Cette consultation ne peut pas être attribuée à ce compte.",
 orderScope:"Commande publiée",orderLink:"Lien de consultation du bénéficiaire",orderField:"Lien de consultation ou identifiant de la commande publiée",
 orderRead:"Seules les lignes de vente publiées sont consultables. Le compte bénéficiaire doit avoir une session renforcée.",
 checkingOrder:"Vérification de la commande et de l’échéance…",orderUnavailable:"Impossible de vérifier l’offre pour cette commande.",
 orderDenied:"La lecture de cette commande ne peut pas être attribuée à ce compte.",
 clientScope:"Client",supplierScope:"Fournisseur",partyField:"Lien de la fiche ou identifiant du tiers",
 partyRead:"La consultation affiche uniquement la raison sociale pour ce rôle. Le bénéficiaire doit être connecté avec MFA.",
 checkingParty:"Vérification du tiers et de l’échéance…",partyUnavailable:"Impossible de vérifier l’offre pour ce tiers.",
 partyDenied:"La lecture de ce tiers ne peut pas être attribuée à ce compte.",
 portfolioScope:"Portefeuille",lotScope:"Lot",projectObjectField:"Lien de consultation ou identifiant du portefeuille ou du lot",
 projectObjectRead:"La consultation affiche uniquement le code, le nom et le statut. Le bénéficiaire doit être connecté avec MFA.",
 checkingProjectObject:"Vérification de l’objet et de l’échéance…",projectObjectUnavailable:"Impossible de vérifier l’offre pour cet objet.",
 projectObjectDenied:"La lecture de cet objet ne peut pas être attribuée à ce compte.",
 documentScope:"Version GED publiée",documentField:"Identifiant de la version GED",
 billingEvidenceScope:"Preuve GED de livraison en attente",
 billingEvidenceApproval:"Cette règle permet de consulter et d’approuver le fichier exact dans la revue du BL. Les droits GED et le périmètre du BL restent nécessaires.",
 billingReviewScope:"Revue d’un BL émis", billingReviewField:"Identifiant du BL émis",
 billingReviewRead:"La règle vise ce seul BL. Le réviseur conserve ses droits GED et ses restrictions sur les projets.",
 teamCheck:"Vérifier le périmètre Équipe",teamChecking:"Vérification du périmètre Équipe…",
 teamValid:"Équipe du bénéficiaire confirmée.",teamUnverified:"Aucun périmètre Équipe confirmé pour ce compte.",
 documentRead:"Ce droit couvre une seule version du fichier. Le bénéficiaire doit déjà disposer de la lecture GED et d’une session MFA.",
 checkingProject:"Vérification des droits sur ce projet…",projectUnavailable:"Le catalogue de ce projet est indisponible.",
 projectDenied:"Cette permission ne peut pas être attribuée sur le projet sélectionné.",finishBy:"Échéance maximale",
 validation:"Vérifiez la période et le périmètre saisis.",denied:"Votre session ou votre périmètre ne permettent pas cette action.",
};
const en:typeof fr={
 title:"Manage delegations",recipient:"Account",operation:"Action",create:"Grant",extend:"Extend",shorten:"Shorten",revoke:"Revoke",
 suspend:"Suspend",reactivate:"Reactivate",suspendedAt:"Suspended since",originalEnd:"Original expiry",
 module:"Module",permission:"Permission",scope:"Scope",project:"Project",planning:"Project WBS planning",planningRead:"Read WBS tasks and dependencies for this project.",rule:"Delegation",start:"Start (optional)",end:"Expiry",
 duration:"Duration",temporary:"Temporary",permanent:"Permanent",recordedEnd:"Selected expiry",
 noEnd:"No expiry",select:"Select",current:"Current expiry",unavailable:"Authorized delegations are unavailable.",
 retry:"Reload delegations",retryHint:"Reloading does not retry any operation.",localDates:"Entered dates use your browser time zone.",
 loading:"Loading delegations…",noOptions:"No assignment is available for this account.",
 empty:"No managed delegations for this account.",delegations:"Managed delegations",wbsLink:"Recipient WBS link",
 introduction:"Choices come from the delegable catalogue. The server verifies effective permissions on every action.",
 error:"The delegation could not be verified. Refresh the register before trying again.",
 projectApproval:"Approvals supported by this project's workflows. The recipient still needs read access and a verified MFA session.",
 governance:"Project records",governanceWrite:"Create, edit and revise reports for this project.",
 governanceApprove:"Validate the project records. The recipient still needs project read access and a verified MFA session.",
 absenceScope:"Project absence impact",absenceRead:"View the published collective signal for this project. Requires project read access and a verified MFA session.",
 staffingScope:"Project staffing",staffingRead:"View project workload and unfilled demand. Requires project read access and a verified MFA session.",staffingLink:"Recipient staffing link",
 financeExpensesScope:"Expenses",financeExpensesScopeLimit:"Only the personal draft. Approval and receipts use their dedicated workflow.",
 financeOverviewScope:"Financial overview",financeOverviewRead:"Read the financial overview for the recipient’s authorized projects.",
 pilotageScope:"Access and sharing",pilotageRead:"Read only this recipient’s rules within this organization.",checkingPilotage:"Checking scope and expiry…",
 pilotageUnavailable:"The offer for this account could not be verified.",pilotageDenied:"This read-only access cannot be granted to this account.",
 orderScope:"Published order",orderLink:"Recipient consultation link",orderField:"Consultation link or published order ID",
 orderRead:"Only published sales lines are available. The recipient needs a verified MFA session.",
 checkingOrder:"Checking the order and expiry…",orderUnavailable:"The offer for this order could not be verified.",
 orderDenied:"Read access for this order cannot be granted to this account.",
 clientScope:"Customer",supplierScope:"Supplier",partyField:"Third-party link or ID",
 partyRead:"Consultation only shows the legal name for this role. The recipient needs a verified MFA session.",
 checkingParty:"Checking the third party and expiry…",partyUnavailable:"The offer for this third party could not be verified.",
 partyDenied:"Read access for this third party cannot be granted to this account.",
 portfolioScope:"Portfolio",lotScope:"Work package",projectObjectField:"Consultation link or portfolio or work package ID",
 projectObjectRead:"Consultation only shows the code, name and status. The recipient needs a verified MFA session.",
 checkingProjectObject:"Checking the object and expiry…",projectObjectUnavailable:"The offer for this object could not be verified.",
 projectObjectDenied:"Read access for this object cannot be granted to this account.",
 documentScope:"Published document version",documentField:"Document version ID",
 billingEvidenceScope:"Pending delivery evidence version",
 billingEvidenceApproval:"This rule allows the recipient to open and approve the exact file in the delivery note review. Document permissions and delivery note access are still required.",
 billingReviewScope:"Review an issued delivery note", billingReviewField:"Issued delivery note ID",
 billingReviewRead:"This rule applies to this delivery note only. Document review permissions and project restrictions still apply.",
 teamCheck:"Verify team scope",teamChecking:"Checking team scope…",
 teamValid:"The recipient’s team scope is confirmed.",teamUnverified:"No team scope could be confirmed for this account.",
 documentRead:"This grants access to one file version. The recipient must already have document read access and a verified MFA session.",
 checkingProject:"Checking access to this project…",projectUnavailable:"The catalogue for this project is unavailable.",
 projectDenied:"This permission cannot be granted for the selected project.",finishBy:"Latest expiry",
 validation:"Check the selected validity window and scope.",denied:"Your session or scope does not allow this action.",
};
export const adminAccessDelegationCopy={FR:fr,EN:en};
const delegationRegisterTimeoutMs=12_000;
type RegisterRead={key:string;kind:"unavailable"}|{key:string;kind:"ready";rows:AdminAccessDelegationRule[];shorten:boolean;suspend:boolean};
const optionKey=(item:AdminAccessDelegationOption)=>[item.module_key,item.permission_key,item.scope_key].join("|");
function instant(value:string){
 if(!value)return null;
 const parsed=new Date(value);
 return Number.isFinite(parsed.getTime())?parsed.toISOString():null;
}

export function AdminAccessDelegationDialog({tenantId,tenantReference,recipientId,recipient,options,projects,canCreate,canValidateManagerTeam,language,onClose,onSubmit}:{
 tenantId:string;tenantReference:string;recipientId:string;recipient:string;options:readonly AdminAccessDelegationOption[];
 projects:readonly Project[];canCreate:boolean;canValidateManagerTeam:boolean;language:"FR"|"EN";onClose:()=>void;onSubmit:(input:Input)=>Promise<void>;
}){
 const copy=adminAccessDelegationCopy[language];
 const locale=language==="EN"?"en":"fr";
 const [openedAt]=useState(()=>Date.now());
 const [readAttempt,retryRead]=useState(0);
 const [register,setRegister]=useState<RegisterRead|null>(null);
 const registerKey=JSON.stringify([tenantId,tenantReference,recipientId,readAttempt]);
 const currentRegister=register?.key===registerKey?register:null;
 const rows=currentRegister?.kind==="ready"?currentRegister.rows:null;
 const [teamRequest,setTeamRequest]=useState<{key:string}|null>(null);
 const [teamResult,setTeamResult]=useState<{key:string;validated:boolean}|null>(null);
 const teamStatus=teamResult?.key===registerKey?teamResult:null;
 const checkingTeam=teamRequest?.key===registerKey&&!teamStatus;
 useEffect(()=>{
  if(!canValidateManagerTeam||teamRequest?.key!==registerKey)return;
  const controller=new AbortController();
  const query=new URLSearchParams({recipient:recipientId,scope:MANAGER_TEAM_VALIDATION_SCOPE});
  const url="/api/organizations/"+encodeURIComponent(tenantReference)+"/admin/delegations?"+query;
  async function checkTeam(){
   try{
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(delegationRegisterTimeoutMs)]);
    const response=await fetch(url,{cache:"no-store",signal});
    const validated=response.ok?adminManagerTeamValidation(await response.json(),tenantId,recipientId):null;
    if(!controller.signal.aborted)setTeamResult({key:registerKey,validated:validated===true});
   }catch{
    if(!controller.signal.aborted)setTeamResult({key:registerKey,validated:false});
   }
  }
  void checkTeam();
  return ()=>controller.abort();
 },[canValidateManagerTeam,recipientId,registerKey,teamRequest,tenantId,tenantReference]);
 const [operation,setOperation]=useState<"create"|"extend"|"shorten"|"suspend"|"reactivate"|"revoke">("create");
 const [moduleKey,setModuleKey]=useState("");
 const [optionSelection,setOptionSelection]=useState("");
 const [projectId,setProjectId]=useState("");
 const [objectInput,setObjectInput]=useState("");
 const [grantId,setGrantId]=useState("");
 const [projectOffers,setProjectOffers]=useState<{key:string;offers:AdminProjectDelegationOffer[]|null}|null>(null);
 const [startsAt,setStartsAt]=useState("");
 const [endsAt,setEndsAt]=useState("");
 const [duration,setDuration]=useState<""|"temporary"|"permanent">("");
 const [reason,setReason]=useState("");
 const [saving,setSaving]=useState(false);
 const submitted=useRef(false);
 const [error,setError]=useState("");
 useEffect(()=>{
  const controller=new AbortController();
  const url="/api/organizations/"+encodeURIComponent(tenantReference)+"/admin/delegations?recipient="+encodeURIComponent(recipientId);
  async function load(){
   try{
    const deadline=AbortSignal.timeout(delegationRegisterTimeoutMs);
    const signal=AbortSignal.any([controller.signal,deadline]);
    const response=await fetch(url,{signal,cache:"no-store"});
    if(!response.ok)throw Error();
    const payload=await response.json() as {organization_id?:string;user_id?:string;rules?:unknown[];can_shorten?:unknown;can_suspend?:unknown};
    if(payload.organization_id!==tenantId||payload.user_id!==recipientId||!Array.isArray(payload.rules))throw Error();
    const loaded=payload.rules.map(value=>adminAccessDelegationRule(value,tenantId));
    if(loaded.some(rule=>rule===null||rule.user_id!==recipientId||rule.revoked_at!==null))throw Error();
    signal.throwIfAborted();
    setRegister({key:registerKey,kind:"ready",rows:loaded.filter(rule=>rule!==null),
     shorten:payload.can_shorten===true,suspend:payload.can_suspend===true});
   }catch{
    if(!controller.signal.aborted)setRegister({key:registerKey,kind:"unavailable"});
   }
  }
  void load();
  return ()=>controller.abort();
 },[recipientId,tenantId,tenantReference,registerKey]);

 const eligibleProjects=projects.filter(project=>project.organization_id===tenantId);
 const selectableOptions=canCreate?options.filter(option=>isAdminTenantDelegationOption(option)||isAdminBusinessObjectDelegationOption(option)||
  (eligibleProjects.length>0&&isAdminProjectDelegationOption(option))):[];
 const moduleKeys=[...new Set(selectableOptions.map(option=>option.module_key))];
 const moduleOptions=selectableOptions.filter(option=>option.module_key===moduleKey);
 const selected=moduleOptions.find(option=>optionKey(option)===optionSelection);
 const tenantScope=isAdminTenantDelegationScope(selected?.scope_key)?selected.scope_key:null;
 const publishedOrder=selected!==undefined&&isAdminPublishedOrderDelegationOption(selected);
 const objectScope=selected&&isAdminBusinessObjectDelegationScope(selected.scope_key)&&isAdminBusinessObjectDelegationOption(selected)
  ? selected.scope_key : null;
 const projectScope=isAdminProjectDelegationScope(selected?.scope_key)?selected.scope_key:null;
 const projectObject=isProjectObjectScope(objectScope);
 const documentObject=objectScope==="document";
 const billingVisa=selected?.scope_key===FINANCE_VISA_DELEGATION_SCOPE;
 const billingReview=documentObject&&selected?.module_key==="finance";
 const billingEvidence=documentObject&&selected?.module_key==="documents"&&selected.permission_key==="APPROVE";
 const exactVersion=objectInput.trim();
 const objectId=(documentObject||billingVisa)?(adminDelegationObjectId(exactVersion)?exactVersion.toLowerCase():"")
  :publishedOrder?publishedOrderDelegationObject(objectInput,tenantReference)
  : (projectObject?projectObjectDelegationId(objectInput,tenantReference,objectScope)
      :thirdPartyDelegationObject(objectInput,tenantReference,objectScope))??"";
 const scopeId=tenantScope?tenantId:objectScope?objectId:projectId;
 const offerScope=tenantScope??objectScope??projectScope;
 const projectKey=operation==="create"&&offerScope&&scopeId
  ?JSON.stringify([tenantId,recipientId,scopeId,offerScope]):null;
 const checkedProject=projectOffers?.key===projectKey?projectOffers:null;
 const permittedOffer=selected&&checkedProject?.offers?.find(option=>sameDelegationOption(option,selected));
 useEffect(()=>{
  if(!projectKey||!offerScope)return;
  const scope=offerScope;
  const controller=new AbortController();
  const query=new URLSearchParams({recipient:recipientId,scope});
  if(isAdminBusinessObjectDelegationScope(scope))query.set("object",scopeId);
  else if(!isAdminTenantDelegationScope(scope))query.set("project",scopeId);
  const url="/api/organizations/"+encodeURIComponent(tenantReference)+"/admin/delegations?"+query;
  async function loadProject(){
   try{
    const response=await fetch(url,{signal:controller.signal,cache:"no-store"});
    const data=response.ok?await response.json():null;
    const offers=response.ok?(isAdminTenantDelegationScope(scope)
     ?adminTenantDelegationOffers(data,tenantId,recipientId,scope):isAdminBusinessObjectDelegationScope(scope)
      ?adminBusinessObjectDelegationOffers(data,tenantId,recipientId,scopeId,scope):adminProjectDelegationOffers(data,tenantId,recipientId,scopeId,scope))
     :response.status===403?[]:null;
    if(!controller.signal.aborted&&projectKey)setProjectOffers({key:projectKey,offers});
   }catch{
    if(!controller.signal.aborted&&projectKey)setProjectOffers({key:projectKey,offers:null});
   }
  }
  void loadProject();
  return ()=>controller.abort();
 },[projectKey,scopeId,offerScope,recipientId,tenantId,tenantReference]);
 const extendable=rows?.filter(rule=>!rule.suspension&&(isAdminProjectDelegationOption(rule)||isAdminBusinessObjectDelegationOption(rule))&&rule.ends_at!==null&&Date.parse(rule.ends_at)>openedAt&&options.some(option=>sameDelegationOption(option,rule)))??[];
 const activeRules=rows?.filter(rule=>canShortenDelegation(rule,openedAt))??[];
 const shortenable=currentRegister?.kind==="ready"&&currentRegister.shorten?activeRules:[];
 const canSuspend=currentRegister?.kind==="ready"&&currentRegister.suspend;
 const suspendable=canSuspend?activeRules:[];
 const reactivatable=canSuspend?rows?.filter(rule=>canReactivateDelegation(rule,openedAt))??[]:[];
 const rulesByOperation={create:[],extend:extendable,shorten:shortenable,suspend:suspendable,reactivate:reactivatable,revoke:rows??[]};
 const availableRules=rulesByOperation[operation];
 const selectedRule=availableRules.find(rule=>rule.id===grantId);
 const start=instant(startsAt);
 const maxEnd=permittedOffer?.max_ends_at??null;
 const needsExpiry=maxEnd!==null||duration==="temporary";
 const creationEnd=adminDelegationExpiry(duration,endsAt,maxEnd,openedAt);
 const changingExpiry=operation==="extend"||operation==="shorten";
 const end=changingExpiry?instant(endsAt):creationEnd;
 const projectAllowsCreation=Boolean(projectKey&&permittedOffer&&creationEnd!==undefined);
 const action:AdminAccessDelegationAction=`${operation}_access_delegation`;
 const patch:Record<string,unknown>=operation==="create"
  ?{...selected,scope_id:scopeId,starts_at:start,ends_at:end}:changingExpiry?{ends_at:end}:{};
 const validExpiry=selectedRule&&end&&(operation==="shorten"
  ?isShorterDelegationExpiry(selectedRule,end,openedAt):Date.parse(end)>Date.parse(selectedRule.ends_at??""));
 const valid=rows!==null&&!saving&&validAuditReason(reason)&&reason.trim().length>=8&&validAdminAccessDelegationPayload(action,patch)&&
  (operation==="create"?Boolean(projectAllowsCreation&&selected&&(tenantScope||objectScope||eligibleProjects.some(project=>project.id===projectId))&&(!startsAt||(start&&Date.parse(start)>=openedAt)))
   :Boolean(selectedRule&&(!changingExpiry||validExpiry)));
 const date=(value:string)=>formatP6DateTime(value,{locale,timeZone:"UTC"});
 const scopeTitle=(scope:string)=>({
  [PILOTAGE_ACCESS_SHARING_SCOPE]:copy.pilotageScope,[FINANCE_OVERVIEW_DELEGATION_SCOPE]:copy.financeOverviewScope,
  [FINANCE_EXPENSES_DELEGATION_SCOPE]:copy.financeExpensesScope,
  [FINANCE_CASH_DELEGATION_SCOPE]:locale==="en"?"Treasury":"Trésorerie",
  [FINANCE_OPERATING_STATEMENT_DELEGATION_SCOPE]:locale==="en"?"Operating statements — EBITDA":"Extraits d’exploitation — EBITDA",
  [FINANCE_VISA_DELEGATION_SCOPE]:locale==="en"?"Issued billing document visa":"Visa de document de facturation émis",[FINANCE_MARGINS_DELEGATION_SCOPE]:locale==="en"?"Project budget":"Budget du projet","projects.planning":copy.planning,"projects.governance":copy.governance,
  "resources.staffing":copy.staffingScope,"resources.absences":copy.absenceScope,[PUBLISHED_ORDER_DELEGATION_SCOPE]:copy.orderScope,
  client:copy.clientScope,supplier:copy.supplierScope,portfolio:copy.portfolioScope,lot:copy.lotScope,document:copy.documentScope,project:copy.project,
 } as Record<string,string>)[scope]??scope;
 const optionScopeTitle=(option:AdminAccessDelegationOption)=>{
  if(option.scope_key!=="document")return scopeTitle(option.scope_key);
  if(option.module_key==="finance")return copy.billingReviewScope;
  return option.permission_key==="APPROVE"?copy.billingEvidenceScope:copy.documentScope;
 };
 const ruleTitle=(rule:AdminAccessDelegationRule)=>[
  domainLabel(rule.module_key,locale),rule.permission_key,optionScopeTitle(rule),
  isAdminTenantDelegationOption(rule)?tenantReference:eligibleProjects.find(project=>project.id===rule.scope_id)?.name??rule.scope_id,
 ].join(" · ");

 async function submit(){
  if(!valid||submitted.current)return;
  submitted.current=true;setSaving(true);setError("");
  try{
   await onSubmit({action,targetId:operation==="create"?recipientId:grantId,tenantId,reason,payload:patch});
  }catch(cause){
   const code=cause&&typeof cause==="object"&&"code" in cause?cause.code:null;
   setError(code==="VALIDATION_ERROR"?copy.validation:code==="ROLE_DENIED"||code==="MFA_REQUIRED"?copy.denied:copy.error);
  }finally{submitted.current=false;setSaving(false);}
 }

 return <P6Modal title={copy.title} open onClose={onClose} loading={saving} destructive={operation==="revoke"} onConfirm={valid?submit:undefined}>
  <p className="text-sm font-semibold">{copy.recipient} · {recipient}</p>
  <p className="text-sm">{copy.introduction}</p>
  {currentRegister?.kind==="unavailable"?<P6CoverageNotice title={copy.unavailable} tone="warning"
   action={<P6Button type="button" onClick={()=>retryRead(attempt=>attempt+1)}>{copy.retry}</P6Button>}>{copy.retryHint}</P6CoverageNotice>:rows===null
   ?<p role="status" className="text-sm">{copy.loading}</p>:<>
   <section aria-label={copy.delegations} className="space-y-1">
    <h3 className="text-sm font-semibold">{copy.delegations}</h3>
    {rows.length===0?<p className="text-xs">{copy.empty}</p>:<ul className="space-y-1 break-words text-xs">
     {rows.map(rule=>{
      const active=!rule.suspension&&Date.parse(rule.starts_at)<=openedAt&&(rule.ends_at===null||Date.parse(rule.ends_at)>openedAt);
      const href=active&&isAdminProjectDelegationOption(rule)&&rule.scope_key==="projects.planning"
       ?delegatedWbsPath(tenantReference,rule.scope_id):null;
      const staffing=active&&tenantReference&&rule.scope_key==="resources.staffing"&&isAdminProjectDelegationOption(rule)&&rule.revoked_at===null
       ?delegatedStaffingRelativePath(rule.scope_id):null;
      const businessObject=active&&rule.scope_key!==FINANCE_VISA_DELEGATION_SCOPE&&isAdminBusinessObjectDelegationOption(rule)
       ?isAdminPublishedOrderDelegationOption(rule)
        ?`/${encodeURIComponent(tenantReference)}/commandes-consultation/${encodeURIComponent(rule.scope_id)}`
        :isProjectObjectScope(rule.scope_key)?projectObjectConsultationHref(tenantReference,rule.scope_key,rule.scope_id)
        :thirdPartyConsultationHref(tenantReference,rule.scope_key,rule.scope_id):null;
      return <li key={rule.id}>{ruleTitle(rule)} · {rule.suspension
       ?<>{copy.suspendedAt} {date(rule.suspension.suspended_at)} · {copy.originalEnd} {rule.suspension.original_ends_at?date(rule.suspension.original_ends_at):copy.noEnd}</>
       :<>{date(rule.starts_at)} — {rule.ends_at?date(rule.ends_at):copy.noEnd}</>}
       {href&&<> · <Link href={href} prefetch={false} className="font-semibold underline">{copy.wbsLink}</Link></>}
       {staffing&&<> · <Link href={`/${encodeURIComponent(tenantReference)}${staffing}`} prefetch={false} className="font-semibold underline">{copy.staffingLink}</Link></>}
       {businessObject&&<> · <Link href={businessObject} prefetch={false} className="font-semibold underline">{copy.orderLink}</Link></>}
      </li>;
     })}
    </ul>}
   </section>
   {canValidateManagerTeam&&<div className="space-y-1">
    <P6Button type="button" disabled={saving||checkingTeam} onClick={()=>{setTeamResult(null);setTeamRequest({key:registerKey});}}>
     {copy.teamCheck}
    </P6Button>
    {(checkingTeam||teamStatus)&&<p role="status" className="text-xs">
     {checkingTeam?copy.teamChecking:teamStatus?.validated?copy.teamValid:copy.teamUnverified}
    </p>}
   </div>}
   {Boolean(selectableOptions.length||rows.length)&&<label className="grid gap-1 text-sm">
    {copy.operation}<select value={operation} disabled={saving} className={goldenInputClassName}
     onChange={event=>{const value=event.target.value;if(value==="create"||value==="extend"||value==="shorten"||value==="suspend"||value==="reactivate"||value==="revoke"){setOperation(value);setGrantId("");setEndsAt("");setDuration("");setError("");}}}>
     <option value="create" disabled={!selectableOptions.length}>{copy.create}</option>
     {extendable.length>0&&<option value="extend">{copy.extend}</option>}
     {shortenable.length>0&&<option value="shorten">{copy.shorten}</option>}
     {suspendable.length>0&&<option value="suspend">{copy.suspend}</option>}
     {reactivatable.length>0&&<option value="reactivate">{copy.reactivate}</option>}
     {rows.length>0&&<option value="revoke">{copy.revoke}</option>}
    </select>
   </label>}
   {operation==="create"&&(selectableOptions.length>0?<div className="grid gap-3 sm:grid-cols-2">
    <label className="grid gap-1 text-sm">{copy.module}<select className={goldenInputClassName} value={moduleKey} disabled={saving}
     onChange={event=>{setModuleKey(event.target.value);setOptionSelection("");setProjectId("");setObjectInput("");}}>
     <option value="">{copy.select}</option>
     {moduleKeys.map(key=><option key={key} value={key}>{domainLabel(key,locale)}</option>)}
    </select></label>
    <label className="grid gap-1 text-sm">{copy.permission} / {copy.scope}
     <select className={goldenInputClassName} value={optionSelection} disabled={!moduleKey||saving}
      onChange={event=>{setOptionSelection(event.target.value);setProjectId("");setObjectInput("");}}>
      <option value="">{copy.select}</option>
      {moduleOptions.map(option=><option key={optionKey(option)} value={optionKey(option)}>{option.permission_key} · {optionScopeTitle(option)}</option>)}
     </select>
    </label>
    {selected?.scope_key==="projects.planning"&&<p className="text-xs sm:col-span-2">{copy.planningRead}</p>}
    {selected?.scope_key==="resources.staffing"&&<p className="text-xs sm:col-span-2">{copy.staffingRead}</p>}
    {selected?.scope_key==="resources.absences"&&<p className="text-xs sm:col-span-2">{copy.absenceRead}</p>}
    {selected?.scope_key==="projects.governance"&&<p className="text-xs sm:col-span-2">
     {selected.permission_key==="APPROVE"?copy.governanceApprove:copy.governanceWrite}
    </p>}
    {selected?.scope_key==="project"&&selected.permission_key==="APPROVE"&&<p className="text-xs sm:col-span-2">{copy.projectApproval}</p>}
    {tenantScope?<p className="text-xs sm:col-span-2">{tenantScope===FINANCE_EXPENSES_DELEGATION_SCOPE?(selected?.permission_key==="VALIDATE"
      ?(locale==="en"?"The Finance decision requires an independent reviewer.":"La décision Finance exige un réviseur indépendant.")
      :copy.financeExpensesScopeLimit):
      tenantScope===FINANCE_CASH_DELEGATION_SCOPE?(locale==="en"?"Treasury may record an already approved reimbursement.":"La Trésorerie peut constater un remboursement déjà approuvé."):
      tenantScope===FINANCE_OVERVIEW_DELEGATION_SCOPE?copy.financeOverviewRead:
      tenantScope===FINANCE_OPERATING_STATEMENT_DELEGATION_SCOPE?(locale==="en"?"The grant covers operating statements for this organisation. Review remains independent.":"Le droit porte sur les extraits d’exploitation de cette organisation. La revue reste indépendante."):copy.pilotageRead}</p>:objectScope?<label className="grid gap-1 text-sm sm:col-span-2">
     {publishedOrder?copy.orderField:projectObject?copy.projectObjectField:billingVisa?(locale==="en"?"Issued billing document ID":"Identifiant du document de facturation émis"):documentObject?(billingReview?copy.billingReviewField:copy.documentField):copy.partyField}<input className={goldenInputClassName} value={objectInput} disabled={saving} onChange={event=>setObjectInput(event.target.value)}/>
     <span className="text-xs">{publishedOrder?copy.orderRead:projectObject?copy.projectObjectRead:billingVisa?(locale==="en"?"Only the independent visa on this issued version is delegated.":"Seul le visa indépendant sur cette version émise est délégué."):documentObject?(billingReview?copy.billingReviewRead:billingEvidence?copy.billingEvidenceApproval:copy.documentRead):copy.partyRead}</span>
    </label>:<label className="grid gap-1 text-sm sm:col-span-2">{copy.project}
     <select className={goldenInputClassName} value={projectId} disabled={!selected||saving} onChange={event=>setProjectId(event.target.value)}>
      <option value="">{copy.select}</option>
      {eligibleProjects.map(project=><option key={project.id} value={project.id}>{project.name}</option>)}
     </select>
    </label>}
    {projectKey&&(checkedProject===null
     ?<p role="status" className="text-xs sm:col-span-2">{tenantScope?copy.checkingPilotage:publishedOrder?copy.checkingOrder:projectObject||documentObject?copy.checkingProjectObject:objectScope?copy.checkingParty:copy.checkingProject}</p>
     :checkedProject.offers===null?<p role="alert" className="text-xs sm:col-span-2">{tenantScope?copy.pilotageUnavailable:publishedOrder?copy.orderUnavailable:projectObject||documentObject?copy.projectObjectUnavailable:objectScope?copy.partyUnavailable:copy.projectUnavailable}</p>
     :!permittedOffer?<p role="status" className="text-xs sm:col-span-2">{tenantScope?copy.pilotageDenied:publishedOrder?copy.orderDenied:projectObject||documentObject?copy.projectObjectDenied:objectScope?copy.partyDenied:copy.projectDenied}</p>:null)}
    <label className="grid gap-1 text-sm">{copy.start}<input className={goldenInputClassName} type="datetime-local" value={startsAt} disabled={saving} onChange={event=>setStartsAt(event.target.value)}/></label>
    {permittedOffer&&maxEnd===null&&<label className="grid gap-1 text-sm">{copy.duration}
     <select className={goldenInputClassName} value={duration} disabled={saving} onChange={event=>{
      const value=event.currentTarget.value;
      setDuration(value==="temporary"||value==="permanent"?value:"");
      if(value!=="temporary")setEndsAt("");
     }}>
      <option value="">{copy.select}</option>
      <option value="temporary">{copy.temporary}</option>
      <option value="permanent">{copy.permanent}</option>
     </select>
    </label>}
    {permittedOffer&&needsExpiry&&<label className="grid gap-1 text-sm">{copy.end}
     <input className={goldenInputClassName} type="datetime-local" value={endsAt} disabled={saving} required
      onChange={event=>setEndsAt(event.currentTarget.value)}/>
    </label>}
    {maxEnd&&<p className="text-xs sm:col-span-2">{copy.finishBy} · {date(maxEnd)} UTC</p>}
   </div>:<p className="text-sm">{copy.noOptions}</p>)}
   {operation!=="create"&&<label className="grid gap-1 text-sm">{copy.rule}
    <select className={goldenInputClassName} value={grantId} disabled={saving} onChange={event=>setGrantId(event.target.value)}>
     <option value="">{copy.select}</option>{availableRules.map(rule=><option key={rule.id} value={rule.id}>{ruleTitle(rule)}</option>)}
    </select>
   </label>}
   {changingExpiry&&<label className="grid gap-1 text-sm">{copy.end}
    {selectedRule&&<span className="text-xs">{copy.current} · {selectedRule.ends_at?date(selectedRule.ends_at):copy.noEnd}</span>}
    <input className={goldenInputClassName} type="datetime-local" value={endsAt} disabled={!selectedRule||saving} onChange={event=>setEndsAt(event.target.value)}/>
   </label>}
   {(changingExpiry||(operation==="create"&&selectableOptions.length>0))&&<p className="text-xs">{copy.localDates}</p>}
   {Boolean(selectableOptions.length||rows.length)&&<P6ReasonField value={reason} onChange={setReason} disabled={saving}/>}
   {end&&operation!=="revoke"&&<p role="status" className="text-xs">{copy.recordedEnd} · {date(end)} UTC</p>}
   {error&&<p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
  </>}
 </P6Modal>;
}
