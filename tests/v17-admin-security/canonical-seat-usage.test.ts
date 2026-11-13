import assert from 'node:assert/strict';import test from 'node:test';import type {SupabaseClient} from '@supabase/supabase-js';
import {fetchCanonicalSeatUsage} from '../../src/lib/subscription/canonicalSeatUsage.ts';
const row={organization_id:'org',plan_code:'business-360',seats_limit:50,seats_used:5,seats_reserved:0,seats_available:45};
function mock(options:{authority?:unknown;authorityError?:boolean;rows?:unknown[];sourceError?:boolean}={}) {
 const calls:string[]=[];const filters:unknown[]=[];
 const builder={select:(fields:string)=>{calls.push(fields);return builder;},eq:(key:string,value:string)=>{filters.push([key,value]);return builder;},limit:async()=>({data:options.rows??[row],error:options.sourceError?{message:'denied'}:null})};
 const client={rpc:async(name:string)=>{calls.push(name);return {data:options.authority===undefined?true:options.authority,error:options.authorityError?{}:null};},from:(name:string)=>{calls.push(name);return builder;}} as unknown as SupabaseClient;
 return {client,calls,filters};
}
test('authorized normal client reads the canonical view scoped before execution',async()=>{const m=mock();assert.deepEqual(await fetchCanonicalSeatUsage(m.client,'org','business-360'),{state:'available',seatsLimit:50,seatsUsed:5,seatsReserved:0,seatsAvailable:45});assert.deepEqual(m.filters,[['organization_id','org']]);});
test('Reader and failed authority do not query a partial RLS membership total',async()=>{for(const options of [{authority:false},{authorityError:true}]){const m=mock(options);assert.notEqual((await fetchCanonicalSeatUsage(m.client,'org','business-360')).state,'available');assert.equal(m.calls.includes('canonical_tenant_seats'),false);}});
test('missing, denied and malformed counts are not manufactured zeros',async()=>{for(const options of [{rows:[]},{sourceError:true},{rows:[{...row,seats_used:null}]},{rows:[{...row,seats_reserved:-1}]}])assert.notEqual((await fetchCanonicalSeatUsage(mock(options).client,'org','business-360')).state,'available');});
test('cross-tenant, different plan or ambiguous subscriptions fail closed',async()=>{for(const rows of [[{...row,organization_id:'other'}],[{...row,plan_code:'pro'}],[row,row]])await assert.rejects(fetchCanonicalSeatUsage(mock({rows}).client,'org','business-360'),/MISMATCH/);});
test('explicit zero stays zero and bigint strings are normalized exactly',async()=>{assert.deepEqual(await fetchCanonicalSeatUsage(mock({rows:[{...row,seats_limit:'50',seats_used:'0',seats_reserved:'0',seats_available:'50'}]}).client,'org','business-360'),{state:'available',seatsLimit:50,seatsUsed:0,seatsReserved:0,seatsAvailable:50});});
