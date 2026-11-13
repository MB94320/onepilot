import type { CanonicalSeatUsage } from '@/lib/subscription/canonicalSeatUsage';
import type { CanonicalSubscription } from '@/lib/subscription/canonicalSubscription';

export const accountSeatKeys = ['seatsLimit','seatsUsed','seatsReserved','seatsAvailable'] as const;
type SeatMeasures = Pick<CanonicalSubscription, (typeof accountSeatKeys)[number]>;
const empty:SeatMeasures={seatsLimit:null,seatsUsed:null,seatsReserved:null,seatsAvailable:null};

export function accountSeatUsagePresentation(input:{
  subscription?:SeatMeasures; usage?:CanonicalSeatUsage;
  contextLoading:boolean; contextFailed:boolean; usageLoading:boolean; usageFailed:boolean;
}) {
  const verified = !input.usageFailed && input.usage?.state==='available' ? input.usage : undefined;
  const source = input.contextFailed ? empty : verified ?? input.subscription ?? empty;
  const measures = accountSeatKeys.map(key=>({key,value:source[key]!==null&&Number.isSafeInteger(source[key])&&source[key]>=0?source[key]:null}));
  if(measures.every(item=>item.value!==null))return {state:'ready' as const,measures};
  if(input.contextLoading||input.usageLoading)return {state:'loading' as const,measures};
  if(!input.contextFailed&&!input.usageFailed&&input.usage?.state==='forbidden')return {state:'forbidden' as const,measures};
  if(!input.contextFailed&&!input.usageFailed&&input.usage?.state==='missing')return {state:'missing' as const,measures};
  return {state:'unavailable' as const,measures};
}

const fr={
  accountTitle:'Abonnement et accès', accountDescription:'Consultez votre contrat, l’utilisation des sièges et vos accès autorisés.',
  selector:'Vue abonnement', views:{subscription:'Abonnement',access:'Accès',usage:'Utilisation',analytics:'Analyses d’usage'},
  title:'Utilisation des sièges', subtitle:'Capacité technique et utilisation dans votre organisation.',
  technical:'Ces mesures concernent les sièges techniques. Les conditions commerciales figurent dans votre contrat.',
  unavailableValue:'Indisponible', back:'Voir mon abonnement', admin:'Administration des abonnements', retry:'Actualiser les mesures',
  states:{
    loading:{title:'Lecture des mesures',detail:'Les mesures confirmées restent visibles pendant le chargement du complément.'},
    forbidden:{title:'Décompte détaillé réservé',detail:'Un administrateur de l’organisation peut consulter les mesures de capacité manquantes.'},
    missing:{title:'Capacité non renseignée',detail:'Le registre canonique ne contient aucune ligne de capacité pour cette organisation et son offre.'},
    unavailable:{title:'Mesures indisponibles',detail:'Certaines mesures n’ont pas pu être confirmées. Actualisez la lecture ou contactez votre administrateur.'},
  },
  measures:{
    seatsLimit:{label:'Limite technique',description:'Nombre maximal de sièges selon la capacité configurée.'},
    seatsUsed:{label:'Sièges utilisés',description:'Sièges occupés par les utilisateurs actifs.'},
    seatsReserved:{label:'Invitations réservées',description:'Sièges réservés par les invitations éligibles en cours.'},
    seatsAvailable:{label:'Sièges disponibles',description:'Places restantes d’après le registre canonique.'},
  },
  help:{objective:'Consulter la capacité et l’utilisation des sièges.',audience:['Membres de l’organisation et administrateurs.'],
    whenToUse:['Vérifier la capacité avant de préparer des invitations.'],requiredInputs:['Organisation sélectionnée et source de capacité autorisée.'],
    whyItMatters:'La limite technique et les licences achetées décrivent deux conditions différentes.',
    howToRead:['La limite vient de la capacité configurée. Les sièges utilisés et réservés proviennent du décompte canonique. Un zéro représente une mesure confirmée.'],
    recommendedActions:['Actualisez une mesure indisponible, ouvrez votre contrat ou consultez l’administration si vous disposez des droits.'],
    commonMistakes:['Une mesure indisponible ne peut pas servir de valeur pour calculer les places restantes.'],
    practicalExample:'Si le registre indique 0 invitation réservée, aucun siège n’est compté pour une invitation au moment de la lecture.'},
};
const en:typeof fr={
  accountTitle:'Subscription and access', accountDescription:'Review your contract, seat usage and authorized access.',
  selector:'Subscription view', views:{subscription:'Subscription',access:'Access',usage:'Usage',analytics:'Usage analytics'},
  title:'Seat usage', subtitle:'Technical capacity and usage in your organization.',
  technical:'These figures cover technical seat capacity. Your contract contains the commercial terms.',
  unavailableValue:'Unavailable', back:'View my subscription', admin:'Subscription administration', retry:'Refresh measures',
  states:{
    loading:{title:'Loading measures',detail:'Confirmed figures stay visible while the remaining measures load.'},
    forbidden:{title:'Detailed counts are restricted',detail:'An organization administrator can review the remaining capacity figures.'},
    missing:{title:'Capacity not recorded',detail:'The canonical register contains no capacity record for this organization and plan.'},
    unavailable:{title:'Measures unavailable',detail:'Some figures could not be confirmed. Refresh the data or contact your administrator.'},
  },
  measures:{
    seatsLimit:{label:'Technical limit',description:'Maximum seats under the configured capacity.'},
    seatsUsed:{label:'Seats in use',description:'Seats occupied by active users.'},
    seatsReserved:{label:'Seats reserved',description:'Seats held for eligible outstanding invitations.'},
    seatsAvailable:{label:'Available seats',description:'Remaining seats according to the canonical register.'},
  },
  help:{objective:'Review seat capacity and usage.',audience:['Organization members and administrators.'],
    whenToUse:['Check capacity before preparing invitations.'],requiredInputs:['A selected organization and access to the capacity source.'],
    whyItMatters:'Technical capacity and purchased licences describe different terms.',
    howToRead:['The limit comes from configured capacity. Used and reserved seats come from the canonical counts. Zero is a confirmed measure.'],
    recommendedActions:['Refresh unavailable measures, open your contract or view administration if you have access.'],
    commonMistakes:['Unavailable measures cannot be used to calculate remaining capacity.'],
    practicalExample:'If the register reports 0 reserved seats, no invitation is holding a seat at the time of the read.'},
};
export const getAccountSeatUsageCopy=(language:string)=>language==='EN'?en:fr;
