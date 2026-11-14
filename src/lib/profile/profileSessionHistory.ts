import type { ProfileSession } from './profileContract';
import {readWorkspaceColumnFilters} from '../p6-ui/workspaceQuery.ts';

export const profileSessionQueryDefaults={profile_session:''};
export const profileSessionSelectionPattern=/^[a-f\d]{64}$/;
export const profileSessionTableKey='profile-sessions';
const sessionFilterValueAliases={
 current: {Actuelle:'current',Current:'current','Autre session':'other','Other session':'other'},
 aal: {'Non disponible':'unknown',Unavailable:'unknown'},
} satisfies Record<string,Record<string,string>>;

/** Preserve the dated filters and display choices in links saved before the session facets used stable values. */
export function migrateProfileSessionFilters(serialized:string) {
 const filters=readWorkspaceColumnFilters(serialized,['created_at','updated_at','aal','current']);
 let changed=false;
 for(const [key,labels] of Object.entries(sessionFilterValueAliases)){
  const filter=filters[key];
  if(!filter)continue;
  const stableValue=(value:string)=>{
   if(!Object.hasOwn(labels,value))return value;
   changed=true;
   return (labels as Record<string,string>)[value];
  };
  if(filter.text)filter.text=stableValue(filter.text);
  if(filter.values)filter.values=[...new Set(filter.values.map(stableValue))];
 }
 return changed?JSON.stringify(filters):null;
}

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
