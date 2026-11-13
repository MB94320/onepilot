/** Decide whether the local, atomic fixture transaction can run or was already committed. */
export function demoSeedState(probes, expectedProbeCount) {
 if (!Number.isInteger(expectedProbeCount) || expectedProbeCount < 1 || !Array.isArray(probes) || probes.length !== expectedProbeCount ||
     probes.some(({expected,occupied,matched}) => !Number.isInteger(expected) || expected < 1 || !Number.isInteger(occupied) || !Number.isInteger(matched) || occupied < 0 || matched < 0 || matched > occupied)) {
   throw Error('DEMO_SEED_STATE_INVALID');
 }
 if (probes.every(({occupied}) => occupied === 0)) return 'empty';
 if (probes.every(({expected,occupied,matched}) => occupied === expected && matched === expected)) return 'committed';
 throw Error('DEMO_SEED_CONFLICT');
}

/** Exact synthetic bank observed and approved for this fixture.
 * Any change to the reference population requires a new bank preflight.
 */
export function assertDemoBankOrganizations(organizations) {
 const expected=new Map([['qa-rh-a',172],['qa-rh-b',2]]);
 const allowed=new Set([...expected.keys(),'demo360-a','demo360-b']);
 if(!Array.isArray(organizations)||organizations.some(row=>!row||!allowed.has(row.slug))||
    new Set(organizations.map(row=>row.slug)).size!==organizations.length)throw Error('DEMO_BANK_NOT_SYNTHETIC_ALLOWLIST');
 for(const [slug,resources] of expected){
  if(organizations.find(row=>row.slug===slug)?.resources!==resources)throw Error('DEMO_EXISTING_RH_FIXTURES_CHANGED');
 }
}

export function demoSeedReceipt({accountCount,seed,recordedReady}) {
 if(!Number.isInteger(accountCount)||accountCount<0||accountCount>3||
    (accountCount===3 ? seed!=='empty'&&seed!=='committed' : seed!==null))throw Error('DEMO_SEED_STATE_INVALID');
 if(recordedReady&&seed!=='committed')throw Error('DEMO_SEED_RECEIPT_MISMATCH');
 const rowsReady=seed==='committed';
 return {
  status:rowsReady?'LOCAL_SYNTHETIC_FIXTURE_READY_NOT_BROWSER_PASS':accountCount===3?'SCHEMA_READY_SEED_PENDING_NOT_DEMO_READY':'SCHEMA_READY_AUTH_PENDING_NOT_DEMO_READY',
  newAccounts:accountCount,newTenants:rowsReady?2:0,rowsReady,
 };
}
