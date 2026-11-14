import { formatP6DateTime } from '../p6-ui/formatters.ts';

export const adminSessionsWorkspaceDefaults={admin_session:''};
const sessionKeyPattern=/^[a-f0-9]{64}$/;

export function adminSessionSelection<T extends {id:string}>(rows:readonly T[],values:readonly string[]) {
 if(values.length!==1||!sessionKeyPattern.test(values[0]))return null;
 const matches=rows.filter(row=>row.id===values[0]);
 return matches.length===1?matches[0]:null;
}

const fr={
 account:'Compte',assurance:'Niveau d’authentification',created:'Connexion',activity:'Dernière activité',unknown:'Non renseigné',
 aal1:'AAL1 · Niveau standard',aal2:'AAL2 · MFA vérifiée',identityUnknown:'Compte autorisé · nom indisponible dans ce lot',
 details:'Détail de la session',back:'Retour aux sessions',empty:'Aucune session dans ce lot',
 unavailable:'Session indisponible',unavailableDetail:'Cette session ne figure pas dans le lot autorisé actuellement chargé.',
 sourceUnavailable:'Registre des sessions indisponible',sourceDetail:'Actualisez la lecture ou contactez votre administrateur.',
 help:{why:'Consulter les sessions autorisées.',contains:'Compte, niveau d’authentification et heures UTC de connexion et de dernière activité.',audience:'Administrateurs autorisés pour ce périmètre.',actions:'Ouvrez une ligne pour consulter la session. Fermez sa fiche pour retrouver le même lot et ses filtres.',relations:'Le journal d’audit trace la consultation du registre.'},
};
const en:typeof fr={
 account:'Account',assurance:'Assurance level',created:'Sign-in',activity:'Last activity',unknown:'Not provided',
 aal1:'AAL1 · Standard assurance',aal2:'AAL2 · MFA verified',identityUnknown:'Authorized account · name unavailable in this page',
 details:'Session details',back:'Back to sessions',empty:'No sessions in this server page',
 unavailable:'Session unavailable',unavailableDetail:'This session is not in the currently loaded authorized results.',
 sourceUnavailable:'Session register unavailable',sourceDetail:'Refresh the data or contact your administrator.',
 help:{why:'Review authorized sessions.',contains:'Account, assurance level, sign-in time and last activity in UTC.',audience:'Administrators authorized for this scope.',actions:'Open a row to review the session. Close its details to return to the same page and filters.',relations:'The audit log records access to the session register.'},
};
export const adminSessionsCopy={FR:fr,EN:en};

export function adminSessionValue(key:string,value:unknown,language:keyof typeof adminSessionsCopy) {
 const copy=adminSessionsCopy[language];
 const text=typeof value==='string'?value.trim():'';
 if(key==='account_name')return text||copy.identityUnknown;
 if(key==='aal'){
  const level=text.toLowerCase();
  return level==='aal1'||level==='aal2'?copy[level]:copy.unknown;
 }
 if(key==='created_at'||key==='updated_at')return formatP6DateTime(text,{locale:language==='EN'?'en':'fr',fallback:copy.unknown});
 return text||copy.unknown;
}
