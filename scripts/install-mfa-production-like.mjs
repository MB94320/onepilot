import { productionRecoverySql } from './lib/mfa-production-sql.mjs';
import { sql,target } from './mfa-production-like-runtime.mjs';
const present=sql("SELECT to_regclass('p6one_admin.mfa_recovery_requests') IS NOT NULL");
if(present==='t') {
  console.log('MFA_PRODUCTION_SQL_ALREADY_PRESENT_NOT_REPLAYED');
} else {
  const built=productionRecoverySql({database:target,authOrigin:'https://mfa.production-like.example.com',retentionDays:7});
  try { sql(built.sql); console.log(JSON.stringify({MFA_PRODUCTION_SQL_INSTALLED:true,canonicalSourceHash:built.provenance})); }
  catch { console.error('MFA_PRODUCTION_SQL_INSTALL_FAILED'); process.exitCode=1; }
}
