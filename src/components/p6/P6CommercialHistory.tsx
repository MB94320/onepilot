import Link from 'next/link';
import {redirect} from 'next/navigation';
import {getUiContext} from '@/lib/server/auth/uiContext';
import {createClient} from '@/lib/supabase/server';
import {P6EmptyState,P6PageHeader} from './P6Primitives';
import {P6ModuleDenied} from './P6ModuleDenied';
import {P6BusinessWorkspace} from './P6BusinessWorkspace';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const labels:Record<string,string>={id:'Identifiant historique',organization_id:'Organisation propriétaire',offre_id:'Offre liée',commande_id:'Commande liée',num_offre:'Référence offre',numero_commande:'Référence commande',sujet:'Objet',titre_commande:'Objet',commentaire:'Commentaire',statut_offre:'Statut historique',statut:'Statut historique',created_at:'Création',date_commande:'Date de commande',date_livraison_prevue:'Livraison prévue',montant_total:'Montant total',designation:'Désignation',quantite:'Quantité',montant_unitaire:'Prix unitaire',num_lot:'Lot',client_id:'Client lié',projet_id:'Projet lié',fournisseur_id:'Fournisseur lié'};
function Archive({title,rows}:{title:string;rows:Record<string,unknown>[]}) {
 return <section className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"><h2 className="mb-3 text-sm font-semibold">{title}</h2>{rows.length?rows.map((row,index)=><details key={String(row.id??index)} open={rows.length===1} className="mb-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700"><summary className="cursor-pointer text-sm">Enregistrement {index+1}</summary><dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">{Object.entries(row).map(([key,value])=><div key={key} className="min-w-0"><dt className="text-xs text-slate-500 dark:text-slate-300">{labels[key]??key}</dt><dd className="whitespace-pre-wrap break-words">{value===null?'Non renseigné':typeof value==='object'?JSON.stringify(value,null,2):String(value)}</dd></div>)}</dl></details>):<p className="text-sm text-slate-500 dark:text-slate-300">Aucun enregistrement historique lié.</p>}</section>;
}
/** Exact tenant/id reads only. Never match legacy to canonical by title or amount. */
export async function P6CommercialHistory({orgId,id,kind}:{orgId:string;id:string;kind:'quote'|'order'}) {
 const ctx=await getUiContext(orgId);
 if(!ctx)redirect('/login');
 const tenant=ctx.tenants.find(t=>t.id===orgId||t.slug===orgId);
 if(!tenant||!ctx.allowedModules.includes('commerce'))return <P6ModuleDenied orgId={orgId}/>;
 const destination=kind==='order'?`/${encodeURIComponent(orgId)}/commandes`:`/${encodeURIComponent(orgId)}/commerce/workflow?section=documents&type=quote`;
 const action=<Link href={destination} className="inline-flex rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold focus-visible:outline-2 dark:border-slate-600">{kind==='quote'?'Retour aux offres':'Retour aux commandes'}</Link>;
 if(!uuid.test(id))return <P6EmptyState title="Référence invalide" description="Aucune donnée n’a été chargée." action={action}/>;
 const db=await createClient();
 const permission=await db.rpc('p6one_authorize',{p_organization_id:tenant.id,p_module_key:'commerce',p_permission_key:'READ'} as never);
 if(permission.error||permission.data!==true)return <P6ModuleDenied orgId={orgId}/>;
 const canonical=await db.from('commercial_documents').select('id').eq('organization_id',tenant.id).eq('document_type',kind).eq('id',id).maybeSingle();
 if(canonical.error)return <P6EmptyState title="Lecture indisponible" description="La source canonique n’a pas pu être vérifiée. Aucun repli vers une autre source n’est effectué." action={action}/>;
 if(canonical.data&&kind==='order')redirect(`${destination}?orderSheetId=${encodeURIComponent(canonical.data.id)}`);
 if(canonical.data)return <P6BusinessWorkspace orgId={orgId} module="commerce" document={{id,type:kind}}/>;
 // Historical economic details contain internal fields: use existing APPROVE
 // permission and authenticated RLS, never a privileged client or a UI bypass.
 const internal=await db.rpc('p6one_authorize',{p_organization_id:tenant.id,p_module_key:'commerce',p_permission_key:'APPROVE'} as never);
 if(internal.error||internal.data!==true)return <P6EmptyState title="Archive interne restreinte" description="La consultation des données économiques historiques exige une autorisation Commerce adaptée. Les données ne sont pas chargées." action={action}/>;
 const parent=kind==='quote'?'offres':'commandes';
 const record=await db.from(parent).select('*').eq('organization_id',tenant.id).eq('id',id).maybeSingle();
 if(record.error||!record.data)return <P6EmptyState title={record.error?'Archive indisponible':'Document introuvable'} description="Aucun document historique autorisé n’a pu être chargé dans cette organisation." action={action}/>;
 const childTables=kind==='quote'?[['offres_fiche_technique','Fiche technique historique'],['offres_gonogo','Revue historique']]:[['commande_lignes','Lignes historiques'],['commande_revues','Revues historiques']];
 const related=await Promise.all(childTables.map(async([table,title])=>{const result=await db.from(table).select('*').eq(kind==='quote'?'offre_id':'commande_id',id).order('created_at');return {title,data:result.data,error:result.error};}));
 return <div className="space-y-4"><P6PageHeader title={kind==='quote'?'Offre historique':'Commande historique'} description="Archive en lecture seule. Les nouvelles opérations utilisent exclusivement le workspace Commerce canonique." actions={action}/><p role="note" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">Aucune conversion implicite ni réaffectation de client. Les références, statuts et données historiques sont conservés sans modification.</p><Archive title="Document historique" rows={[record.data as Record<string,unknown>]}/>{related.map(result=>result.error?<P6EmptyState key={result.title} title={result.title} description="Lecture des enregistrements liés indisponible. Aucun résultat vide n’est simulé."/>:<Archive key={result.title} title={result.title} rows={(result.data??[]) as Record<string,unknown>[]}/>)}</div>;
}
