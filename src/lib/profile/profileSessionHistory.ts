import type { ProfileSession } from './profileContract';

export const profileSessionQueryDefaults={profile_session:''};
export const profileSessionSelectionPattern=/^[a-f\d]{64}$/;

export function readProfileSession(rows:readonly ProfileSession[],selection:readonly string[]) {
 if(selection.length!==1||!profileSessionSelectionPattern.test(selection[0]))return null;
 const matches=rows.filter(row=>row.id===selection[0]);
 return matches.length===1?matches[0]:null;
}

export function profileSessionInspection(history:{state:string;rows:readonly ProfileSession[]},selection:readonly string[],refreshing:boolean) {
 const matched=history.state==='ready'?readProfileSession(history.rows,selection):null;
 return {
  selected:refreshing?null:matched,
  showDrawer:matched!==null,
  missing:history.state==='ready'&&!refreshing&&selection.length>0&&!matched,
 };
}
