export const profileSections = ['personal','security','preferences','organizations','privacy'] as const;
export type ProfileSection = (typeof profileSections)[number];
export const profileSectionDefaults = {profile_section:''};

export function readProfileSection(values: readonly string[]): ProfileSection {
  return values.length===1 ? profileSections.find(section=>section===values[0])??'personal' : 'personal';
}
