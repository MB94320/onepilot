import {productionRecoverySql} from './lib/mfa-production-sql.mjs';
import {sql,target} from './mfa-production-like-runtime.mjs';
const source=productionRecoverySql({database:target,authOrigin:'https://mfa.production-like.example.com',retentionDays:7}).sql;
const begin=source.indexOf('CREATE FUNCTION p6one_admin.mfa_recovery_engine(');
const end=source.indexOf('END $$;',begin)+'END $$;'.length;
if(begin<0||end<begin)throw new Error('MFA_ENGINE_PORT_MISSING');
sql('BEGIN;'+source.slice(begin,end).replace('CREATE FUNCTION','CREATE OR REPLACE FUNCTION')+'COMMIT;');
console.log('MFA_DISPOSABLE_ENGINE_UPDATED_NO_TABLE_RESET');
