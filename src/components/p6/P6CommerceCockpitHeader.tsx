"use client";

import Link from 'next/link';
import {goldenSecondaryButtonClassName} from '@/components/golden/GoldenPage';
import {P6PageHeader} from './P6Primitives';
import {useP6SelectorLanguage} from './p6SelectorLanguage';
import PageHelp, {type PageHelpContent} from '@/components/ui/PageHelp';
import {getP6CommerceCockpitCopy} from '@/lib/p6-ui/commerceCockpitCopy';

const help: Record<'FR'|'EN', PageHelpContent> = {
  FR: {
    objective: 'Préparez les revues commerciales du tenant actif à partir des opportunités accessibles.',
    whyItMatters: 'Les chiffres suivent le périmètre filtré. Le pipeline décrit des estimations, pas des ventes réalisées.',
    audience: ['Utilisateurs autorisés à lire le module Commerce.'],
    whenToUse: ['Revue du pipeline, prévisions, analyse des décisions ou qualification des données.'],
    requiredInputs: ['Montant estimé, devise EUR, étape, probabilité et date cible. Pays et région explicites de l’organisation pour la carte.'],
    howToRead: ['Le pipeline brut additionne les montants renseignés des opportunités ouvertes. Le pondéré applique la probabilité à chaque montant.', 'Le taux de gain divise les décisions gagnées par les décisions gagnées et perdues. Sans décision, le taux est indisponible.', 'Une lecture partielle couvre uniquement les lignes reçues. La carte sépare les mesures partielles, absentes et les zéros mesurés.'],
    howToAnalyze: ['Filtrez par recherche, puis utilisez Synthèse, Graphiques ou Alertes. Dans la carte, choisissez l’indicateur puis un pays et une région.', 'Le tableau de la carte reprend le périmètre géographique. Copie, agrandissement et export sont disponibles selon les données et les droits.'],
    recommendedActions: ['Depuis les alertes, corrigez la date, le rattachement, le montant ou la probabilité dans le registre des opportunités si vous avez le droit de modification.'],
    otherModuleImpact: ['Les opportunités, devis, commandes et prévisions conservent leurs références dans Commerce. Les estimations ne remplacent pas le chiffrage validé.'],
    commonMistakes: ['Additionner des devises différentes, déduire une région à partir du pays, ou traiter une valeur inconnue comme une mesure à zéro.'],
    practicalExample: 'Une opportunité à 100 000 € avec 50 % de probabilité contribue 50 000 € au pipeline pondéré. Sans région enregistrée, elle ne colore aucune région.',
  },
  EN: {
    objective: 'Prepare sales reviews for the active tenant using accessible opportunities.',
    whyItMatters: 'Figures follow the current filters. Pipeline values are estimates and do not represent completed sales.',
    audience: ['Users with read access to Sales.'],
    whenToUse: ['Pipeline reviews, forecasting, decision analysis or data quality checks.'],
    requiredInputs: ['Estimated amount, EUR currency, stage, probability and target date. The map uses the organisation’s recorded country and region.'],
    howToRead: ['Gross pipeline adds recorded amounts for open opportunities. Weighted pipeline applies probability to each amount.', 'Win rate divides wins by the total of wins and losses. Without a decision, it is unavailable.', 'Partial coverage uses only the returned records. The map distinguishes partial or missing measurements from measured zeroes.'],
    howToAnalyze: ['Search first, then choose Summary, Charts or Alerts. On the map, select the indicator, then a country and region.', 'The map table reflects the geographic scope. Copy, expand and export are available subject to the data and your permissions.'],
    recommendedActions: ['Use the alerts to correct the date, organisation, amount or probability in the opportunity register if you have write access.'],
    otherModuleImpact: ['Opportunities, quotes, orders and forecasts retain their references in Sales. Estimates do not replace approved costing.'],
    commonMistakes: ['Adding different currencies, inferring a region from a country or treating an unknown value as a measured zero.'],
    practicalExample: 'An opportunity of €100,000 with a 50% probability adds €50,000 to weighted pipeline. Without a recorded region, it does not colour any region.',
  },
};

export function P6CommerceCockpitHeader({organisation, orgId}:{organisation:string;orgId:string}) {
  const language=useP6SelectorLanguage()==='EN'?'EN':'FR';
  const copy=getP6CommerceCockpitCopy(language);
  return <P6PageHeader title={copy.title} description={`${copy.description} ${organisation}.`} helpAction={<PageHelp title={copy.title} content={help[language]}/>}
    actions={<Link href={`/${encodeURIComponent(orgId)}/commerce/previsions`} className={goldenSecondaryButtonClassName}>{copy.openForecast}</Link>}/>;
}
