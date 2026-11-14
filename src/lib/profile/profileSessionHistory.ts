import type { ProfileSession } from './profileContract';

export const profileSessionQueryDefaults={profile_session:''};
export const profileSessionSelectionPattern=/^[a-f\d]{64}$/;

export function readProfileSession(rows:readonly ProfileSession[],selection:readonly string[]) {
 if(selection.length!==1||!profileSessionSelectionPattern.test(selection[0]))return null;
 return rows.find(row=>row.id===selection[0])??null;
}
