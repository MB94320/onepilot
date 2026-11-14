import { profileSessionSelectionPattern } from './profileSessionHistory.ts';

export const profileSections = ['personal','security','preferences','organizations','privacy'] as const;
export type ProfileSection = (typeof profileSections)[number];
export const profileSectionDefaults = {profile_section:''};
export const profileAliasQueryKeys=['profile_section','profile_session','profile_organization','profile_privacy_request'] as const;

export function readProfileSection(values: readonly string[]): ProfileSection {
  return values.length===1 ? profileSections.find(section=>section===values[0])??'personal' : 'personal';
}
export function profileAliasDestination(query:Record<string,string|string[]|undefined>) {
 const section=readProfileSection(typeof query.profile_section==='string'?[query.profile_section]:[]);
 if(section==='personal')return '/profile';
 const params=new URLSearchParams({profile_section:section});
 const detailKey=section==='security'?'profile_session':section==='organizations'?'profile_organization':section==='privacy'?'profile_privacy_request':null;
 if(detailKey){
  const value=query[detailKey];
  const pattern=detailKey==='profile_session'?profileSessionSelectionPattern:/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
  if(typeof value==='string'&&pattern.test(value))params.set(detailKey,value);
 }
 return `/profile?${params}`;
}
