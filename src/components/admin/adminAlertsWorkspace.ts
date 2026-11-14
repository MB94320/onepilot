import {formatP6Number} from '../../lib/p6-ui/formatters.ts';
import {adminSecuritySelection} from './adminSecurityWorkspace.ts';

export const adminAlertWorkspaceDefaults={admin_alert:''};
type AlertRow={id:string;organization_id?:string|null;status?:unknown;role?:unknown;mfa?:unknown};

export function adminAlertKind(row:AlertRow) {
 if (row.status==='suspended'||row.status==='revoked') return 'disabled';
 if (row.mfa===false&&typeof row.role==='string'&&/(^|, )(owner|admin|tenant_owner|tenant_admin|Platform Superadmin)(,|$)/.test(row.role)) return 'missingMfa';
 return null;
}

export function adminAlertSelection<Row extends AlertRow>(rows:readonly Row[],values:readonly string[],tenantId:string|null) {
 const selected=adminSecuritySelection(rows,values,tenantId);
 return selected&&adminAlertKind(selected)?selected:null;
}

export function adminAlertSecurityHref(path:string,row:AlertRow,page:number) {
 if(!adminAlertSelection([row],[row.id],row.organization_id??null))return null;
 const params=new URLSearchParams({admin_security_user:row.id});
 if(Number.isSafeInteger(page)&&page>0)params.set('page',String(page));
 return `${path}?${params}`;
}

const fr={
 title:'Alertes des comptes',account:'Compte',status:'État du compte',attention:'Point d’attention',priority:'Priorité',authority:'Autorité',mfa:'Facteur MFA vérifié',
 detail:'Détail de l’alerte',back:'Retour aux alertes',security:'Consulter la sécurité du compte',
 unavailable:'Alerte indisponible',unavailableDetail:'Ce point d’attention ne figure pas dans le lot autorisé actuellement chargé.',
 empty:'Aucune alerte dans ce lot de comptes',emptyDetail:'Les autres lots peuvent contenir des points d’attention.',
 sourceUnavailable:'Lecture des alertes indisponible',sourceDetail:'Actualisez la page pour relire les comptes du périmètre autorisé.',
 count:(alerts:string,single:boolean,accounts:string|null,page:string)=>`${alerts} ${single?'alerte':'alertes'} dans le lot ${page}${accounts===null?'':` · ${accounts} comptes dans la source`}`,
 scope:'Filtres et export limités aux alertes du lot chargé.',
 unknown:'Non renseigné',
 categories:{
  disabled:{attention:'Compte ou appartenance désactivé',priority:'À examiner',recommendation:'Vérifiez avec le responsable les accès attendus pour ce compte.'},
  missingMfa:{attention:'Compte privilégié sans facteur MFA vérifié',priority:'Sécurité renforcée recommandée',recommendation:'Vérifiez le facteur avec le titulaire et recommandez la configuration MFA.'},
 },
 recommendation:'Action recommandée',
 help:{
  objective:'Repérer les comptes qui demandent une vérification de sécurité.',
  audience:['Administrateurs habilités dans le périmètre actif.'],
  whenToUse:['Pour examiner un compte suspendu ou révoqué, ou un compte privilégié auquel il manque un facteur MFA vérifié.'],
  whyItMatters:'La revue des comptes aide à confirmer les accès attendus avec les responsables.',
  howToRead:['Le compteur correspond aux alertes du lot chargé. Le total source, lorsqu’il est affiché, compte les comptes consultés et non les alertes.'],
  howToAnalyze:['Filtrez les lignes du lot par priorité ou état. Paginer permet d’examiner les autres comptes, y compris lorsque le lot courant ne comporte aucune alerte.'],
  recommendedActions:['Ouvrez l’alerte, lisez la recommandation, puis consultez la fiche Sécurité du même compte.'],
  commonMistakes:['Le journal d’audit consigne les événements. Les alertes décrivent l’état des comptes observé à la lecture.'],
  practicalExample:'Un compte privilégié sans facteur vérifié invite à contrôler ses facteurs dans Sécurité, puis à faire le point avec le titulaire du compte.',
 },
};
const en:typeof fr={
 title:'Account alerts',account:'Account',status:'Account status',attention:'Issue to review',priority:'Priority',authority:'Authority',mfa:'Verified MFA factor',
 detail:'Alert details',back:'Back to alerts',security:'Review account security',
 unavailable:'Alert unavailable',unavailableDetail:'This issue is absent from the authorized page currently loaded.',
 empty:'No alerts on this page of accounts',emptyDetail:'Other pages may contain issues to review.',
 sourceUnavailable:'Alerts unavailable',sourceDetail:'Refresh the page to read the accounts in your authorized scope.',
 count:(alerts:string,single:boolean,accounts:string|null,page:string)=>`${alerts} ${single?'alert':'alerts'} on page ${page}${accounts===null?'':` · ${accounts} accounts in the source`}`,
 scope:'Filters and export apply to alerts on the loaded page.',
 unknown:'Not provided',
 categories:{
  disabled:{attention:'Account or membership disabled',priority:'Review required',recommendation:'Confirm the expected account access with the responsible person.'},
  missingMfa:{attention:'Privileged account without a verified MFA factor',priority:'Stronger security recommended',recommendation:'Review the factor with the account holder and recommend MFA setup.'},
 },
 recommendation:'Recommended action',
 help:{
  objective:'Find accounts that need a security review.',
  audience:['Authorized administrators in the active scope.'],
  whenToUse:['To review a suspended or revoked account, or a privileged account without a verified MFA factor.'],
  whyItMatters:'Account reviews help administrators confirm expected access with the people responsible.',
  howToRead:['The count covers alerts on the loaded page. When shown, the source total counts accounts.'],
  howToAnalyze:['Filter the loaded rows by priority or status. Continue to the next page to check other accounts, including when the current page has no alerts.'],
  recommendedActions:['Open the alert, read the recommendation and review the security details for the same account.'],
  commonMistakes:['The audit log records events. Alerts describe the state observed when the accounts were read.'],
  practicalExample:'When a privileged account has no verified factor, check its factors in Security and follow up with the account holder.',
 },
};

export const adminAlertCopy=(language:string)=>language==='EN'?en:fr;
export function adminAlertCount(language:string,alerts:number,accounts:number|null,page:number) {
 const number=(value:number)=>formatP6Number(value,{locale:language==='EN'?'en':'fr'});
 return adminAlertCopy(language).count(number(alerts),alerts===1,accounts===null?null:number(accounts),number(page));
}
