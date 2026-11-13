import {test} from 'node:test';import assert from 'node:assert/strict';
import {resolvePostalProvider,suggestPostalAddress,type PostalSuggestionProvider} from '../../src/lib/geo/addressProvider.ts';
test('country explicitly resolves provider; unsupported countries remain manual without request',async()=>{
 let calls=0;const provider:PostalSuggestionProvider={countryCode:'FR',search:async postal=>{calls++;return [{city:'Paris',region:'Île-de-France',countryCode:'FR',label:'Paris',postalCode:postal},{city:'Other',region:'',countryCode:'US',label:'Other',postalCode:postal}];}};
 assert.equal(resolvePostalProvider('',[provider]),null);assert.equal(resolvePostalProvider('US',[provider]),null);
 assert.deepEqual(await suggestPostalAddress('US','10001',[provider]),[]);assert.equal(calls,0);
 const matches=await suggestPostalAddress(' fr ',' 75001 ',[provider]);assert.equal(matches.length,1);assert.equal(matches[0].postalCode,'75001');assert.equal(calls,1);
});
test('provider failure retains manual fallback, never invents a suggestion',async()=>{
 const provider:PostalSuggestionProvider={countryCode:'FR',search:async()=>{throw Error('provider unavailable');}};
 assert.deepEqual(await suggestPostalAddress('FR','75001',[provider]),[]);
});
