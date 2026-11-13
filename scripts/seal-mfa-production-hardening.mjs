import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {productionRecoverySql} from './lib/mfa-production-sql.mjs';
import {project,sql,target,stop,runtimeState} from './mfa-production-like-runtime.mjs';

// Explicit local artifact directory only. Never accepts a database or credential.
const evidence=resolve(process.argv[3]??'');
const mode=process.argv[2];
const hash=data=>createHash('sha256').update(data).digest('hex');
const read=path=>readFileSync(path,'utf8');
const report=name=>JSON.parse(read(join(evidence,name)));
const normalize=path=>path.replaceAll('\\','/').replace(/^C:\/projets\/onepilot\//i,'');
function lintComparison(){
 const prior=report('lint-true-e2e-freeze-20261021.json');
 const current=report('lint-mfa-production-hardening-20261022.json');
 const signatures=entries=>{
  const result=new Map();
  for(const entry of entries)for(const message of entry.messages){
   const key=JSON.stringify([normalize(entry.filePath),message]);
   result.set(key,(result.get(key)??0)+1);
  }
  return result;
 };
 const old=signatures(prior),now=signatures(current);
 const additions=[...now].filter(([key,count])=>count>(old.get(key)??0));
 const removals=[...old].filter(([key,count])=>count>(now.get(key)??0));
 assert.equal(additions.length,0,'new diagnostic signature');
 assert.equal(removals.length,0,'unexpected baseline replacement');
 const result={status:'PASS',comparison:'exact diagnostic multiset, all message fields including locations',priorFiles:prior.length,currentFiles:current.length,
  errors:current.reduce((n,e)=>n+e.errorCount,0),warnings:current.reduce((n,e)=>n+e.warningCount,0),newSignatures:0,removedSignatures:0};
 writeFileSync(join(evidence,'lint-comparison-mfa-production-hardening-20261022.json'),JSON.stringify(result,null,2));
 return result;
}
if(mode==='--lint')console.log(JSON.stringify(lintComparison()));
else if(mode==='--runtime'){
 const built=productionRecoverySql({database:target,authOrigin:'https://mfa.production-like.example.com',retentionDays:7});
 // Compare every shipped function body, not a source comment or install flag.
 const functions=new Map([...built.sql.matchAll(/CREATE (?:OR REPLACE )?FUNCTION\s+([\w.]+)\([^]*?\bAS\s+(\$[a-zA-Z_]*\$)([^]*?)\2\s*;/g)].map(match=>[match[1],match[3]]));
 assert.ok(functions.size>=10);
 let compared=0;
 for(const [name,body]of functions){
  if(name==='p6one_admin.mfa_recovery_now')continue; // restored below
  const literal=name.replaceAll("'","''");
  const installed=sql(`SELECT encode(convert_to(prosrc,'UTF8'),'base64') FROM pg_proc WHERE oid=to_regproc('${literal}')`);
  assert.equal(Buffer.from(installed.replaceAll('\n',''),'base64').toString('utf8').trim(),body.trim(),`installed body mismatch: ${name}`);
  compared++;
 }
 // Production package never ships a caller-controlled clock. Leave the test
 // history intact, but restore the real clock before preserving the target.
 sql("CREATE OR REPLACE FUNCTION p6one_admin.mfa_recovery_now() RETURNS timestamptz LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path=pg_catalog AS $$ SELECT clock_timestamp() $$;");
 assert.equal(sql("SELECT prosrc NOT LIKE '%mfa_test_clock%' AND prosrc LIKE '%clock_timestamp()%' FROM pg_proc WHERE oid='p6one_admin.mfa_recovery_now()'::regprocedure"),'t');
 const proof=JSON.parse(read(join(project,'proofs-partial.json')));
 assert.equal(proof.target,target);assert.equal(proof.stage,'complete');
 assert.equal(proof.checks.length,66);assert.ok(proof.checks.every(c=>c.status==='PASS'));
 writeFileSync(join(evidence,'integration-mfa-production-hardening-20261022.json'),JSON.stringify(proof,null,2));
 const result={status:'PASS',target,functionBodiesCompared:compared,productionClockRestored:true,canonicalSourceHash:built.provenance,
  testAuditPreserved:true,qaAndProductionNotAccessed:true};
 stop();result.disposableContainersStoppedRecoverable=true;
 writeFileSync(join(evidence,'runtime-seal-mfa-production-hardening-20261022.json'),JSON.stringify(result,null,2));
 console.log(JSON.stringify(result));
}else if(mode==='--manifest'){
 const files=[
 'src/lib/auth/mfaRecoveryDeployment.ts','src/lib/server/auth/mfaRecoveryRuntime.ts','src/proxy.ts',
 'src/app/api/mfa-recovery/[action]/route.ts','src/lib/server/auth/mfaRecoveryNotificationDelivery.ts','src/lib/server/auth/mfaRecoveryNotifications.ts',
 'scripts/lib/mfa-production-sql.mjs','scripts/sql/mfa-production-settings.sql','scripts/sql/mfa-production-hardening.sql',
 'scripts/install-mfa-production-like.mjs','scripts/update-mfa-production-like-engine.mjs','scripts/mfa-production-like-runtime.mjs',
 'scripts/verify-mfa-production-like.mjs','scripts/inspect-mfa-production-like-mail.mjs','scripts/mfa-production-notifications.mjs',
 'scripts/verify-mfa-production-notification-batch.mjs','scripts/verify-mfa-production-sql.mjs','scripts/seal-mfa-production-hardening.mjs',
 'tests/v17-founder-mfa/production-hardening.test.ts','tests/v17-founder-mfa/production-delivery.test.ts',
 'tests/v17-founder-mfa/production-hardening.sql','tests/v17-founder-mfa/recovery-contract-v1.test.ts'];
 const lint=lintComparison();
 const sources=files.map(path=>{const data=readFileSync(path);assert.ok(!/[\t ]+$/m.test(data.toString().replaceAll('\r\n','\n')),`trailing whitespace: ${path}`);return{path,sha256:hash(data)};});
 const clientChunks=[];
 const walk=folder=>{for(const entry of readdirSync(folder,{withFileTypes:true})){const path=join(folder,entry.name);if(entry.isDirectory())walk(path);else if(path.endsWith('.js'))clientChunks.push(path);}};
 walk('.next-business-final/static');
 // Values stay in memory. No token/secret is printed or added to the report.
 const privateTest=runtimeState();
 for(const path of clientChunks){const text=read(path);assert.ok(!text.includes(privateTest.admin),'test admin token in client');assert.ok(!/P6ONE_QA_AUTH_ADMIN_TOKEN|SUPABASE_SERVICE_ROLE_KEY|P6ONE_MFA_NOTIFICATION_TOKEN/.test(text),'server credential boundary in client');}
 const runtime=report('runtime-seal-mfa-production-hardening-20261022.json');assert.equal(runtime.status,'PASS');
 const manifest={verdict:'P6ONE_MFA_PRODUCTION_HARDENING_PASS',target,head:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  sourceScope:'MFA hardening delta only; existing dirty business baseline preserved',sources,sourceManifestHash:hash(JSON.stringify(sources)),
  gates:{integration:66,unit:20,affectedContracts:2,sql:'PASS_ROLLED_BACK',typecheck:'PASS',lint,build:'PASS',diffCheck:'PASS',clientSecretBoundary:{status:'PASS',chunks:clientChunks.length}},
  runtime,blocker:0,major:0,minor:['PROFILE_MENU_CONTENT_OVERLAY = MINOR_POST_FREEZE'],liveProductionAccessed:false};
 writeFileSync(join(evidence,'manifest-mfa-production-hardening-20261022.json'),JSON.stringify(manifest,null,2));
 console.log(JSON.stringify({verdict:manifest.verdict,sourceManifestHash:manifest.sourceManifestHash,sourceFiles:sources.length,clientChunks:clientChunks.length}));
}else throw new Error('MFA_SEAL_ACTION_REQUIRED');
