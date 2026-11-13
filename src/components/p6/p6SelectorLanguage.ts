'use client';

import { useSyncExternalStore } from 'react';
import { getStoredLanguage, LANGUAGE_CHANGE_EVENT, LANGUAGE_STORAGE_KEY, type LanguageCode } from '@/config/translations';

const french = (): LanguageCode => 'FR';

function readLanguage(): LanguageCode {
  try {
    return getStoredLanguage();
  } catch {
    return french();
  }
}

function subscribeLanguage(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === LANGUAGE_STORAGE_KEY || event.key === null) listener();
  };
  window.addEventListener(LANGUAGE_CHANGE_EVENT, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(LANGUAGE_CHANGE_EVENT, listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useP6SelectorLanguage() {
  return useSyncExternalStore(subscribeLanguage, readLanguage, french);
}

const englishLabels = new Map([
  ['Vue', 'View'],
  ['Section du workflow', 'Workflow section'],
  ['Tableau', 'Table'],
  ['Cartes', 'Cards'],
  ['Graphiques', 'Charts'],
  ['Analyses', 'Analytics'],
  ['Alertes', 'Alerts'],
  ['Registre', 'Register'],
  ['Synthèse', 'Summary'],
  ['Résumé', 'Summary'],
  ['Historique', 'History'],
  ['Revue', 'Review'],
  ['Détails', 'Details'],
]);

/** Localize canonical selector vocabulary. Domain-specific labels belong to the caller. */
export function p6SelectorLabel(label: string, language: LanguageCode) {
  return language === 'EN' ? englishLabels.get(label) ?? label : label;
}
