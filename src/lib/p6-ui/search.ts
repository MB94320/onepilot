/** Accent-insensitive matching shared by long canonical lists. */
export const normalizeSearch=(text:string)=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('fr').trim();
