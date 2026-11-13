import {readFileSync} from 'node:fs';
import {sql} from './mfa-production-like-runtime.mjs';
sql(readFileSync(new URL('../tests/v17-founder-mfa/production-hardening.sql',import.meta.url),'utf8'));
console.log('MFA_PRODUCTION_SQL_TESTS=PASS_ROLLED_BACK');
