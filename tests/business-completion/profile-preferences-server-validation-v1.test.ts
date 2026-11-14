import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {parseSettingsPreferencesMutation,settingsPreferencesMutationVerified} from '../../src/lib/profile/settingsPreferences.ts';

const valid={
 kind:'preferences',language:'en-US',timezone:' UTC ',dateFormat:'MM/dd/yyyy',numberFormat:'en-US',
 notificationsApp:true,notificationsEmail:false,
} as const;

test('organization preferences normalize and validate the complete self-scoped payload',()=>{
 assert.deepEqual(parseSettingsPreferencesMutation(valid),{
  ...valid,timezone:'UTC',
 });
 assert.deepEqual(parseSettingsPreferencesMutation({...valid,language:undefined}),{
  kind:'preferences',timezone:'UTC',dateFormat:'MM/dd/yyyy',numberFormat:'en-US',
  notificationsApp:true,notificationsEmail:false,
 });
 for(const payload of [
  {...valid,timezone:'invalid'},
  {...valid,timezone:'x'.repeat(81)},
  {...valid,language:'es'},
  {...valid,dateFormat:'DD/MM/YYYY'},
  {...valid,notificationsEmail:'false'},
  Object.fromEntries(Object.entries(valid).filter(([key])=>key!=='timezone')),
 ]) assert.throws(()=>parseSettingsPreferencesMutation(payload),/VALIDATION_ERROR/);
 assert.throws(()=>parseSettingsPreferencesMutation({...valid,user_id:'foreign'}),/SELF_SCOPE_DENIED/);
});

test('legacy language is preserved only when omitted and every requested metadata value is confirmed',()=>{
 const mutation=parseSettingsPreferencesMutation({...valid,language:undefined});
 const metadata={
  language:'es',timezone:'UTC',date_format:'MM/dd/yyyy',number_format:'en-US',
  notifications_app:true,notifications_email:false,
 };
 assert.equal(settingsPreferencesMutationVerified(metadata,mutation),true);
 assert.equal(settingsPreferencesMutationVerified({...metadata,notifications_email:true},mutation),false);
 assert.equal(settingsPreferencesMutationVerified(null,mutation),false);
 assert.equal(settingsPreferencesMutationVerified({...metadata,language:'fr-FR'},parseSettingsPreferencesMutation(valid)),false);
});

test('the active Profile endpoint rejects invalid preferences and confirms the Auth response before success',()=>{
 const route=readFileSync('src/app/api/account/profile/route.ts','utf8');
 assert.match(route,/preferences = parseSettingsPreferencesMutation\(body\)/);
 assert.match(route,/settingsPreferencesMutationVerified\(data\.user\.user_metadata, preferences\)/);
 assert.match(route,/status: verified \? 200 : 409/);
 assert.doesNotMatch(route,/const timezone = text\(body\.timezone, 80\)/);
 assert.doesNotMatch(route,/return NextResponse\.json\(\{ updated: true, updatedAt: data\.user\.updated_at \}\)/);
});
