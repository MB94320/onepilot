import type {P6Locale} from './formatters';

/** UI text only; emitted values remain ISO calendar dates, never locale strings in DB. */
export function parseP6DateInput(value: string, locale: P6Locale = 'fr'): string | null {
  if (!value.trim()) return '';
  const match=value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  const ordered=value.trim().match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
  const iso=locale==='fr'&&match?`${match[3]}-${match[2]}-${match[1]}`:locale!=='fr'&&ordered?`${ordered[1]}-${ordered[2]}-${ordered[3]}`:null;
  if (!iso) return null;
  const date=new Date(`${iso}T00:00:00Z`);
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===iso ? iso : null;
}

/** Draft text belongs to its canonical value, locale and explicit reset cycle.
 * An invalid draft is retained only while the user is still editing that context. */
export type P6DateInputDraft={text:string;sourceValue:string;locale:P6Locale;resetKey:string|number};
export function dateInputDraftText(draft:P6DateInputDraft|null,value:string,locale:P6Locale='fr',resetKey:string|number=0):string|null{
 return draft&&draft.sourceValue===value&&draft.locale===locale&&draft.resetKey===resetKey?draft.text:null;
}
