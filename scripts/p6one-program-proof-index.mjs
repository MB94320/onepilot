import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve,dirname} from 'node:path';

// Materialized programme index. Detailed domain registries remain authoritative;
// never manufacture a new verdict by inspecting code presence or a filename.
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const root=resolve(repo,'docs/p6one-v18');
const hash=value=>createHash('sha256').update(value).digest('hex');
const registry=JSON.parse(readFileSync(resolve(root,'P6ONE_RESOURCES_HR_PROOF_REGISTRY_20261024.json'),'utf8'));
const columns=['PROOF_ID','OBJECT','SCOPE','STATUS','LAST_PROVEN_COMMIT/HASH','FILES_DEPENDENCY','TEST_REFERENCE','UI_REFERENCE','REPLAY_REQUIRED','REASON'];
const entries=registry.proofs.map(proof=>({
 PROOF_ID:proof.PROOF_ID,OBJECT:proof.OBJECT,SCOPE:proof.SCOPE,STATUS:proof.STATUS,
 'LAST_PROVEN_COMMIT/HASH':proof.LAST_PROVEN_COMMIT_HASH??proof.LAST_PROVEN_COMMIT??'',
 FILES_DEPENDENCY:proof.FILES_DEPENDENCY??[],TEST_REFERENCE:proof.TEST_E2E_REFERENCE??[],UI_REFERENCE:proof.UI_REFERENCE??[],REPLAY_REQUIRED:proof.REPLAY_REQUIRED??false,REASON:proof.REASON??'',
}));
for(const baseline of [
 {id:'P6ONE_HOME_ADMIN_COMMERCE_PROJECT_QUALITY_TRUE_E2E_FREEZE_PASS',file:'P6ONE_FUNCTIONAL_FREEZE_CANDIDATE_20261021.md',scope:'Freeze QA acquis ; aucun rejeu global autorisé sans delta.'},
 {id:'P6ONE_MFA_PRODUCTION_HARDENING_PASS',file:'P6ONE_MFA_PRODUCTION_HARDENING_20261022.md',scope:'Cible production-like acquise ; ne certifie pas la production réelle.'},
]){
 const contents=readFileSync(resolve(root,baseline.file),'utf8');
 if(!contents.includes(baseline.id))throw Error('P6ONE_BASELINE_REFERENCE_MISSING');
 entries.unshift({PROOF_ID:baseline.id,OBJECT:baseline.id,SCOPE:baseline.scope,STATUS:'PASS','LAST_PROVEN_COMMIT/HASH':{checkpoint_sha256:hash(contents)},FILES_DEPENDENCY:['docs/p6one-v18/'+baseline.file],TEST_REFERENCE:baseline.file,UI_REFERENCE:baseline.file,REPLAY_REQUIRED:false,REASON:'Acquis utilisateur et checkpoint final existant conservés ; empreinte du document, pas certification de tous les deltas courants.'});
}
const ids=new Set();
for(const row of entries){
 if(ids.has(row.PROOF_ID)||!['PASS','FAIL','PENDING','INVALIDATED','IN_PROGRESS','TECH_PASS','BROWSER_PASS','BUSINESS_PASS','GOLDEN_PASS','MODULE_PASS','BLOCKED','NOT_READY'].includes(row.STATUS))throw Error('P6ONE_PROOF_INDEX_INVALID');
 ids.add(row.PROOF_ID);
}
const cell=value=>'"'+String(typeof value==='object'?JSON.stringify(value):value??'').replaceAll('"','""')+'"';
const csv='\ufeff'+[columns,...entries.map(row=>columns.map(key=>row[key]))].map(row=>row.map(cell).join(',')).join('\r\n')+'\r\n';
const output=resolve(root,'P6ONE_PROOF_REGISTRY.csv'),temp=output+'.tmp';
writeFileSync(temp,csv,'utf8');renameSync(temp,output);
console.log(JSON.stringify({status:'INDEX_UPDATED',rows:entries.length,sha256:hash(csv),source:'P6ONE_RESOURCES_HR_PROOF_REGISTRY_20261024.json',freeze:registry.overall}));
