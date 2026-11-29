import { documentCatalogueStatus, documentCategoryLabel, documentPhaseLabel, documentStatusLabel, qualityDocumentGaps, type QualityDocument } from "./documentReferences.ts";
import type { P6Locale } from "../p6-ui/formatters.ts";

export type QualityDocumentScope = { status: string; category: string; owner: string; q: string };

const gapLabels: Record<string,string> = {
  "Responsable non renseigné": "Owner not provided",
  "Version non renseignée": "Version not provided",
  "Publication sans fichier référencé": "Publication without a referenced file",
  "Référence directe obligatoire absente du catalogue": "Mandatory direct reference missing from the catalogue",
  "Statut non référencé": "Unregistered status",
  "Statut non renseigné": "Status not provided",
};

export function qualityDocumentReviewLabels(row:QualityDocument,locale:P6Locale){
  const labels=qualityDocumentGaps(row);
  return locale==='en'?labels.map(label=>gapLabels[label]??documentStatusLabel(row.status,locale)):labels;
}

export function scopedQualityDocuments(rows: readonly QualityDocument[], scope: QualityDocumentScope, locale: P6Locale) {
  const query = scope.q.trim().toLocaleLowerCase(locale);
  return rows.filter(row => (!scope.status || row.status === scope.status) &&
    (!scope.category || row.category === scope.category) && (!scope.owner || row.owner === scope.owner) &&
    (!query || [row.code, row.title, row.owner, row.description, row.version, documentCategoryLabel(row.category, locale),
      documentPhaseLabel(row.phase, locale), documentCatalogueStatus(row.status,row.fileReferenced,locale), ...qualityDocumentReviewLabels(row,locale)]
      .some(value => value?.toLocaleLowerCase(locale).includes(query))));
}
