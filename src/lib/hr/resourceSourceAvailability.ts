export type ResourceSourceFailure = {source: string; error: unknown};
type FailureKind = 'schema' | 'permission' | 'session' | 'technical';
export function resourceSourceFailureKind(error: unknown): FailureKind {
 const cause=error instanceof Error&&error.cause?error.cause:error;
 const code=typeof cause==='object'&&cause!==null&&'code' in cause?String(cause.code):'';
 if(['42703','42P01','42883','PGRST200','PGRST202','PGRST204','PGRST205'].includes(code))return 'schema';
 if(code==='42501')return 'permission';
 if(['PGRST301','PGRST302','PGRST303'].includes(code))return 'session';
 return 'technical';
}
const guidance:Record<FailureKind,string>={
 schema:'Structure de données incompatible ou non disponible. L’administrateur du banc doit vérifier la version du schéma.',
 permission:'Lecture refusée. Le responsable des habilitations doit vérifier le périmètre autorisé.',
 session:'La session ne peut pas être vérifiée. Réessayez via le parcours de connexion normal.',
 technical:'Lecture incomplète ou service indisponible. Réessayez ; si le problème persiste, contactez l’administrateur du banc.',
};
/** Only fixed source labels and qualified causes reach the UI. Raw database
 * messages, row values, hints and credentials are deliberately not exposed.
 * A failure still prevents calculation; this helper grants no access. */
export function resourceSourceUnavailable(failures:readonly ResourceSourceFailure[]):Error|null{
 const failed=failures.filter(item=>Boolean(item.error));
 if(!failed.length)return null;
 const groups=new Map<FailureKind,Set<string>>();
 for(const item of failed){const category=resourceSourceFailureKind(item.error);const sources=groups.get(category)??new Set<string>();sources.add(item.source);groups.set(category,sources);}
 return new Error([...groups].map(([category,sources])=>`${[...sources].join(', ')} : ${guidance[category]}`).join(' ')+' Aucun total n’est calculé à partir de ces sources incomplètes.');
}
