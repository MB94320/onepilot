import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseProfilePreferences,normalizePreferences} from '../../src/lib/profile/preferences.ts';
import {profileSections} from '../../src/lib/profile/profileWorkspaceSection.ts';
const source=(path:string)=>readFileSync(path,'utf8');
const prefs={kind:'profile_preferences',language:'es',theme:'system',dateFormat:'yyyy-MM-dd',timezone:'Asia/Tokyo'};
test('canonical preferences accept three languages, themes, date formats and IANA zones',()=>{
 for(const language of ['fr','en','es'])for(const theme of ['light','dark','system'])for(const dateFormat of ['dd/MM/yyyy','MM/dd/yyyy','yyyy-MM-dd'])assert.equal(parseProfilePreferences({...prefs,language,theme,dateFormat}).language,language);
 assert.equal(parseProfilePreferences({...prefs,timezone:'America/New_York'}).timezone,'America/New_York');
 assert.equal(normalizePreferences({language:'en-US',theme:'dark',timezone:'Europe/London',date_format:'MM/dd/yyyy'}).language,'en');
});
test('preferences reject cross-user keys, unknown enums, malformed types and timezone',()=>{
 for(const key of ['user_id','id','organization_id','role','app_metadata'])assert.throws(()=>parseProfilePreferences({...prefs,[key]:'foreign'}));
 for(const delta of [{language:'de'},{language:['fr']},{theme:'white'},{dateFormat:'today'},{timezone:'Invalid/Zone'}])assert.throws(()=>parseProfilePreferences({...prefs,...delta}));
});
test('Profile groups capabilities in five wrapping tabs and has explicit edit/cancel',()=>{
 const ui=source('src/components/profile/ProfileWorkspace.tsx');
 assert.equal(profileSections.length,5);assert.ok(ui.includes('profileSections.map'));assert.ok(ui.includes('ariaLabel={copy.sections} wrap'));assert.ok(ui.includes('onClick={editPersonal}'));assert.match(ui,/function resetPersonalDraft\(\)\{setPersonalDraft\(null\);\}/);assert.ok(ui.includes('profile_preferences'));
});
test('Profile personal data and preferences share guarded Golden form actions',()=>{
 const ui=source('src/components/profile/ProfileWorkspace.tsx');
 const forms=ui.match(/<P6BusinessForm\b[\s\S]*?<\/P6BusinessForm>/g)??[];
 assert.equal(forms.length,2);
 assert.match(forms[0],/valid=\{personalValid\}/);
 assert.match(ui,/personalDisabled=model\.canSave\?\(personalStale\?personalCopy\.sourceChanged:undefined\):personalCopy\.saveUnavailable/);
 assert.match(ui,/const personalValid=!personalDisabled&&Boolean\(form\.displayName\.trim\(\)\)/);
 assert.match(forms[0],/onCancel=\{resetPersonalDraft\}/);
 assert.match(forms[0],/onSave=\{save\}/);
 assert.match(forms[1],/valid=\{preferenceValid\}/);
 assert.match(forms[1],/onCancel=\{resetPreferenceDraft\}/);
 assert.match(ui,/function resetPreferenceDraft\(\)\{setPreferenceDraft\(null\);setPreferenceFeedback\(null\);\}/);
 assert.match(forms[1],/onSave=\{savePreferences\}/);
 assert.match(forms[0],/disabledReason=\{personalDisabled\}/);
 assert.match(forms[1],/\bdisabledReason=\{model\.canSave\?/);
 for(const form of forms){
  assert.doesNotMatch(form,/>Annuler<\/P6Button>/);
 }
 const shared=source('src/components/p6/P6BusinessForm.tsx');
 assert.match(shared,/useP6CanonicalDirtyGuard\(formDirty,busy\)/);
 assert.match(shared,/<P6FormFooter\b[\s\S]*canDiscard\(\)\.then\(allowed=>\{if\(allowed\)onCancel\(\)/);
});
test('generic overflow is two values plus exhaustive list only, keyboard and focus restoration',()=>{
 const ui=source('src/components/p6/P6OverflowList.tsx');assert.ok(ui.includes('unique.slice(0,2)'));assert.ok(ui.includes('unique.length-2'));assert.ok(ui.includes('unique.map'));assert.ok(ui.includes('aria-haspopup="dialog"'));assert.ok(ui.includes('?.focus()'));assert.ok(!ui.includes('onSelect'));
 const modules=source('src/components/p6/P6Domains.tsx');assert.ok(modules.includes('copy.authorizedModules'));assert.ok(modules.includes('P6OverflowList'));
});
test('avatar reuses own Storage route and table reuses complete Golden toolbar',()=>{
 const avatar=source('src/components/profile/ProfileAvatarEditor.tsx');assert.ok(avatar.includes('/api/account/avatar'));assert.match(avatar,/getProfileSecurityCopy\(useP6SelectorLanguage\(\)\)\.avatar/);assert.match(avatar,/copy\.replace/);assert.match(avatar,/copy\.remove/);
 const route=source('src/app/api/account/avatar/route.ts');assert.ok(route.includes('account-avatars'));assert.ok(route.includes('ownPath(user.id'));
 const table=source('src/components/p6/P6DataTable.tsx');assert.ok(table.includes('P6TableToolbar'));assert.ok(table.includes('DataExportMenu'));assert.ok(table.includes('ProjectVisualActions'));assert.match(table,/formatGoldenResultCount\(visible\.length, visible\.length === rows\.length \? undefined : rows\.length, locale\)/);
});
test('SQL preferences save has SELF identity, whitelist, preserved metadata and immutable audit',()=>{
 const sql=source('docs/p6one-v18/candidates/P6ONE_V18_LOT4_PROFILE_CANDIDATE.sql');assert.ok(sql.includes('actor uuid:=auth.uid()'));assert.ok(sql.includes("profile.preferences_updated"));assert.ok(sql.includes('pg_catalog.pg_timezone_names'));assert.ok(sql.includes("('fr','en','es')"));assert.ok(sql.includes("('light','dark','system')"));assert.ok(sql.includes("raw_user_meta_data=COALESCE(meta,'{}'::jsonb)||"));
});
