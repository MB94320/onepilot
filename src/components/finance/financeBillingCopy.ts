import type {PageHelpContent} from '@/components/ui/PageHelp';

type BillingCopy = {
  page: {title:string; subtitle:string; singular:string};
  forecast:string;
  variance:string;
  trend:string;
  loading:string;
  loadError:string;
  loadErrorDetail:string;
  retry:string;
  create:string;
  actions:{view:string; edit:string; archive:string; restore:string};
  metrics:{forecast:string; invoiced:string};
  collectionActions:Record<'issued'|'open'|'settled'|'reconcile'|'closed',string>;
  projectSource:{open:string; unavailableTitle:string; unavailableDescription:string};
  alertsTitle:string;
  alertsDescription:string;
  help:PageHelpContent;
};

const billingCopy: Record<'fr'|'en', BillingCopy> = {
  fr: {
    page:{title:'Facturation',subtitle:'Prévisions, factures, écarts et règlements par projet et par mois.',singular:'facture'},
    forecast:'Facturation prévue',variance:'Écart facturé / prévu',trend:'Facturation prévue et émise',
    loading:'Chargement de la facturation…',loadError:'Facturation indisponible',
    loadErrorDetail:'Le chargement des périodes financières a échoué. Réessayez pour retrouver le registre.',
    retry:'Réessayer',create:'Nouvelle période de facturation',actions:{view:'Voir la facture',edit:'Modifier la facturation',archive:'Archiver la facture',restore:'Réactiver la facture'},
    metrics:{forecast:'Prévisions des périodes filtrées.',invoiced:'Montants émis dans le périmètre.'},
    collectionActions:{issued:'Consulter les encaissements',open:'Suivre dans Recouvrement',settled:'Consulter la facture encaissée',reconcile:'Rapprocher le surencaissement',closed:'Consulter la créance clôturée'},
    projectSource:{open:'Ouvrir le Projet 360',unavailableTitle:'Projet source indisponible',unavailableDescription:'La période reste consultable, mais son projet ne figure pas de façon unique dans le périmètre Projet autorisé.'},
    alertsTitle:'Alertes de facturation',alertsDescription:'Contrôlez les factures ouvertes et les échéances à partir des périodes filtrées.',
    help:{
      objective:'Comparer les prévisions aux factures émises et suivre les règlements par projet et par mois.',
      audience:['Équipes Finance et responsables habilités à consulter les périodes du projet.'],
      whenToUse:['Avant la revue mensuelle de facturation ou la préparation des relances.'],
      requiredInputs:['Une organisation active et des périodes financières accessibles.'],
      whyItMatters:'Les montants du registre, des graphiques et des alertes suivent le même périmètre.',
      howToRead:['Dépliez le périmètre pour choisir le projet, l’année ou le statut. Cartes et Tableau présentent les mêmes périodes.',
        'L’écart est le montant facturé moins le montant prévu. Il est indisponible si une des deux mesures manque.'],
      howToFill:['Avec le droit d’écriture, créez une période ou ouvrez-la pour modifier la référence, les dates et les montants. Le projet et le mois sont fixes en édition.'],
      howToAnalyze:['Les deux graphiques comparent les montants enregistrés par mois. Une série interrompue indique une mesure absente.'],
      recommendedActions:['Dans Alertes, ouvrez les périodes concernées, puis consultez la créance correspondante dans Recouvrement lorsqu’elle est accessible.'],
      commonMistakes:['Traiter un montant inconnu comme zéro.', 'Confondre la date d’émission avec l’échéance de règlement.'],
      practicalExample:'Ouvrez une période échue, vérifiez son solde et consultez la créance liée pour préparer la relance.',
    },
  },
  en: {
    page:{title:'Billing',subtitle:'Forecasts, invoices, variances and payments by project and month.',singular:'invoice'},
    forecast:'Forecast billing',variance:'Invoiced versus forecast',trend:'Forecast and issued billing',
    loading:'Loading billing…',loadError:'Billing unavailable',
    loadErrorDetail:'Financial periods could not be loaded. Try again to open the register.',
    retry:'Retry',create:'New billing period',actions:{view:'View invoice',edit:'Edit billing',archive:'Archive invoice',restore:'Restore invoice'},
    metrics:{forecast:'Forecasts for the filtered periods.',invoiced:'Amounts issued within the selected scope.'},
    collectionActions:{issued:'Review collections',open:'Track in Collections',settled:'Review collected invoice',reconcile:'Reconcile overcollection',closed:'Review closed receivable'},
    projectSource:{open:'Open Project 360',unavailableTitle:'Source project unavailable',unavailableDescription:'The period remains readable, but its project is not uniquely present in the authorized Project scope.'},
    alertsTitle:'Billing alerts',alertsDescription:'Review open invoices and due dates from the filtered periods.',
    help:{
      objective:'Compare forecasts with issued invoices and track payments by project and month.',
      audience:['Finance teams and managers authorized to read the project’s financial periods.'],
      whenToUse:['Before reviewing monthly billing or preparing payment reminders.'],
      requiredInputs:['An active organization and accessible financial periods.'],
      whyItMatters:'The register, charts and alerts use the same filtered scope.',
      howToRead:['Expand the scope to select a project, year or status. Cards and Table show the same periods.',
        'Variance is the invoiced amount minus the forecast. It is unavailable if either amount is missing.'],
      howToFill:['With write permission, create a period or open it to edit the reference, dates and amounts. The project and month are fixed when editing.'],
      howToAnalyze:['The two charts compare recorded amounts by month. Gaps in a series indicate missing measurements.'],
      recommendedActions:['In Alerts, open the affected periods, then open the corresponding receivable in Collections when available.'],
      commonMistakes:['Treating an unknown amount as zero.', 'Confusing the invoice date with the payment due date.'],
      practicalExample:'Open an overdue period, check its balance and review the linked receivable before sending a reminder.',
    },
  },
};

export function getFinanceBillingCopy(locale: 'fr'|'en') {
  return billingCopy[locale];
}
