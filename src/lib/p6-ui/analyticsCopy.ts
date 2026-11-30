type Language = 'FR' | 'EN';

const fr = {
  missing: 'Non renseigné', period: 'Période / libellé', from: 'Début de période', to: 'Fin de période',
  forecastComparable: 'Périmètre prévisionnel comparable', noData: 'Aucune donnée',
  noChartData: 'Aucune donnée graphique n’est disponible dans ce périmètre.',
  radarUnavailable: 'Radar non calculable', radarDetails: 'Certaines mesures manquent. Les valeurs enregistrées restent lisibles ci-dessous.',
  measuresUnavailable: 'Mesures non disponibles', measuresDetails: 'Les mesures de ces séries sont manquantes. Les périodes restent détaillées ci-dessous.',
  distributionUnavailable: 'Répartition non calculable : valeurs manquantes ou invalides.',
  noPositiveValues: 'Aucune quantité positive enregistrée dans ce périmètre.',
  showData: 'Afficher les données', hideData: 'Masquer les données',
  exact: 'Valeurs exactes', distribution: 'Répartition · valeurs exactes', total: 'Total',
  noCopyData: 'Aucune donnée à copier dans ce périmètre.',
  copyDenied: 'Copie non autorisée pour ce périmètre.',
  copyUnavailable: 'Copie indisponible pour ce périmètre ou ces permissions.',
  copy: 'Copier', collapse: 'Réduire', expand: 'Agrandir',
  preparing: 'Préparation…', encoding: 'Encodage PNG…', copying: 'Copie vers le presse-papiers…',
  copyBusy: 'Copie en cours.', imageCopied: 'Image copiée', dataCopied: 'Données copiées',
  pngDownloaded: 'Presse-papiers bloqué · PNG téléchargé', fullscreenError: 'Plein écran refusé · panneau agrandi',
  copyError: 'Copie impossible',
  export: 'Exporter', exportResults: 'Exporter les résultats', data: 'Données',
  exportBusy: 'Export en cours.', exportEmpty: 'Aucune ligne à exporter dans le périmètre affiché.',
  exportUnavailable: 'Export indisponible dans ce contexte.', exportDenied: 'Export non autorisé pour ce périmètre.',
  exportError: 'L’export demandé n’a pas abouti. Réessayez.',
  exportSignIn: 'Connexion requise.', exportAuthorityUnavailable: 'Vérification des droits indisponible. Réessayez.',
  exportBusiness: 'Export métier', scope: 'Périmètre', filteredData: 'Données filtrées de la page', rows: 'Lignes',
  csvReady: 'CSV prêt', downloadCsv: 'Télécharger le CSV',
  xlsxDetails: 'Fichier XLSX structuré avec colonnes, filtres et largeurs adaptées.',
  csvDetails: 'Fichier UTF-8 séparé par des points-virgules. Les textes à risque reçoivent un préfixe tabulation pour la lecture dans Excel.',
} as const;

const en: Record<keyof typeof fr, string> = {
  missing: 'Not provided', period: 'Period / label', from: 'Period start', to: 'Period end',
  forecastComparable: 'Comparable forecast scope', noData: 'No data',
  noChartData: 'No chart data is available for this scope.',
  radarUnavailable: 'Radar unavailable', radarDetails: 'Some measurements are missing. Recorded values are listed below.',
  measuresUnavailable: 'Measurements unavailable', measuresDetails: 'Measurements for these series are missing. The periods are listed below.',
  distributionUnavailable: 'Distribution unavailable: missing or invalid values.',
  noPositiveValues: 'No positive quantities recorded in this scope.',
  showData: 'Show data', hideData: 'Hide data',
  exact: 'Exact values', distribution: 'Distribution · exact values', total: 'Total',
  noCopyData: 'There is no data to copy in this scope.',
  copyDenied: 'Copying is not allowed for this scope.',
  copyUnavailable: 'Copying is unavailable for this scope or your permissions.',
  copy: 'Copy', collapse: 'Collapse', expand: 'Expand',
  preparing: 'Preparing…', encoding: 'Encoding PNG…', copying: 'Copying to clipboard…',
  copyBusy: 'Copy in progress.', imageCopied: 'Image copied', dataCopied: 'Data copied',
  pngDownloaded: 'Clipboard blocked · PNG downloaded', fullscreenError: 'Fullscreen denied · panel expanded',
  copyError: 'Copy failed',
  export: 'Export', exportResults: 'Export results', data: 'Data',
  exportBusy: 'Export in progress.', exportEmpty: 'There are no rows to export in this scope.',
  exportUnavailable: 'Export is unavailable in this context.', exportDenied: 'Export is not allowed for this scope.',
  exportError: 'The export failed. Try again.',
  exportSignIn: 'Sign-in required.', exportAuthorityUnavailable: 'Could not verify permissions. Try again.',
  exportBusiness: 'Business export', scope: 'Scope', filteredData: 'Filtered page data', rows: 'Rows',
  csvReady: 'CSV ready', downloadCsv: 'Download CSV',
  xlsxDetails: 'Structured XLSX file with columns, filters and adjusted widths.',
  csvDetails: 'Semicolon-delimited UTF-8 file. Potentially unsafe text is prefixed with a tab for use in Excel.',
};

export function getP6AnalyticsCopy(language: string): Readonly<Record<keyof typeof fr, string>> {
  return language === 'EN' ? en : fr;
}

export function p6ExportRows(count: number, language: Language, sentence = false) {
  const singular = count === 1;
  const formatted = new Intl.NumberFormat(language === 'EN' ? 'en-GB' : 'fr-FR').format(count);
  if (language === 'EN') return formatted + (singular ? ' row' : ' rows') + (sentence ? ' will be exported.' : '');
  return formatted + (singular ? ' ligne' : ' lignes') + (sentence ? (singular ? ' sera exportée.' : ' seront exportées.') : '');
}

/** Translate known guard outcomes; never present raw technical error details in an export menu. */
export function p6ExportFailure(cause: unknown, language: string) {
  const copy = getP6AnalyticsCopy(language);
  const message = cause instanceof Error ? cause.message : '';
  if (message === fr.exportDenied) return copy.exportDenied;
  if (message === fr.exportSignIn) return copy.exportSignIn;
  if (message === fr.exportAuthorityUnavailable) return copy.exportAuthorityUnavailable;
  return copy.exportError;
}
