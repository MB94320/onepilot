import {adminUserSelection} from '../../lib/admin/adminUsersWorkspace.ts';
import {formatP6DateTime} from '../../lib/p6-ui/formatters.ts';

export const adminPrivacyWorkspaceDefaults={admin_privacy:''};
type RequestRow={id:string;organization_id?:string|null};

export function adminPrivacySelection<Row extends RequestRow>(rows:readonly Row[],values:readonly string[],tenantId:string|null){
 const selected=adminUserSelection(rows,values);
 if(!selected||rows.filter(row=>row.id===selected.id).length!==1)return null;
 return tenantId===null||selected.organization_id===tenantId?selected:null;
}

export function adminPrivacyPaginationSearch(search:Pick<URLSearchParams,'toString'>){
 const params=new URLSearchParams(search.toString());
 params.delete('admin_privacy');
 return params;
}

const fr={
 request:'Type de demande',status:'Statut',created:'Créée le (UTC)',reference:'Référence de la demande',
 details:'Détail de la demande de confidentialité',back:'Revenir au registre',unknown:'Non renseigné',
 empty:'Aucune demande enregistrée dans ce périmètre',unavailable:'Demande indisponible',
 unavailableDetail:'Cette demande ne figure pas dans le lot chargé du périmètre actuel.',
 sourceUnavailable:'Registre de confidentialité indisponible',sourceDetail:'La lecture des demandes n’a pas pu être confirmée. Actualisez la page pour réessayer.',
 scope:'La recherche, les filtres et les exports portent sur le lot chargé.',
 cancel:'Annuler la demande',cancelDetail:'L’annulation est enregistrée dans l’audit. Le traitement des données reste soumis à une décision humaine.',
 conflict:'La demande n’est plus au statut Déposée. Actualisez le registre avant de réessayer.',
 denied:'Cette annulation n’est pas autorisée dans le périmètre actuel.',
 failed:'L’annulation n’a pas pu être confirmée. Actualisez le registre avant de réessayer.',
 types:{export:'Export des données',rectification:'Rectification',erasure:'Effacement',anonymization:'Anonymisation'},
 statuses:{submitted:'Déposée',in_review:'En revue',approved:'Approuvée',rejected:'Refusée',completed:'Terminée',cancelled:'Annulée'},
 help:{why:'Suivre le traitement des demandes de confidentialité.',contains:'Type, statut, date de dépôt et référence des demandes dans le lot autorisé.',audience:'Administrateurs habilités dans le périmètre actif.',actions:'Recherchez une demande et ouvrez sa fiche. Pour une demande déposée, l’annulation exige un motif et une confirmation. Revenez au registre pour conserver le lot et les filtres.',relations:'Les demandes sont créées depuis Utilisateurs & accès. Les annulations confirmées sont inscrites dans l’audit.'},
};
const en:typeof fr={
 request:'Request type',status:'Status',created:'Created (UTC)',reference:'Request reference',
 details:'Privacy request details',back:'Back to the register',unknown:'Not provided',
 empty:'No requests recorded in this scope',unavailable:'Request unavailable',
 unavailableDetail:'This request is absent from the loaded page in the current scope.',
 sourceUnavailable:'Privacy register unavailable',sourceDetail:'The requests could not be loaded. Refresh the page to try again.',
 scope:'Search, filters and exports apply to the loaded page.',
 cancel:'Cancel the request',cancelDetail:'Cancellation is recorded in the audit log. Data processing requires a human decision.',
 conflict:'This request is no longer submitted. Refresh the register before trying again.',
 denied:'You do not have permission to cancel this request in the current scope.',
 failed:'Cancellation could not be confirmed. Refresh the register before trying again.',
 types:{export:'Data export',rectification:'Rectification',erasure:'Erasure',anonymization:'Anonymization'},
 statuses:{submitted:'Submitted',in_review:'Under review',approved:'Approved',rejected:'Rejected',completed:'Completed',cancelled:'Cancelled'},
 help:{why:'Track the processing of privacy requests.',contains:'Request types, statuses, submission dates and references in the authorized page.',audience:'Authorized administrators in the active scope.',actions:'Search for a request and open its details. Cancelling a submitted request requires a reason and confirmation. Return to the register to retain the page and filters.',relations:'Requests are created in Users and access. Confirmed cancellations appear in the audit log.'},
};

export const adminPrivacyCopy=(language:string)=>language==='EN'?en:fr;

export function adminPrivacyValue(key:string,value:unknown,language:string){
 const copy=adminPrivacyCopy(language);
 if(typeof value!=='string'||!value)return copy.unknown;
 const labels:Record<string,string>|null=key==='request_type'?copy.types:key==='status'?copy.statuses:null;
 if(labels)return Object.hasOwn(labels,value)?labels[value]:copy.unknown;
 if(key==='created_at')return formatP6DateTime(value,{locale:language==='EN'?'en':'fr',timeZone:'UTC',fallback:copy.unknown});
 if(key==='organization'&&value==='Non disponible')return copy.unknown;
 return value;
}

export function adminPrivacyCommandError(code:unknown,language:string){
 const copy=adminPrivacyCopy(language);
 if(code==='CONFLICT')return copy.conflict;
 if(code==='ROLE_DENIED'||code==='TENANT_DENIED'||code==='GRANT_DENIED')return copy.denied;
 return copy.failed;
}
