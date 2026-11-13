import {sql} from './resources-hr-runtime.mjs';
// Exercise the actual installed CHECK without firing business triggers or
// persisting rows. The assertion matrix is independent from its SQL definition.
const result=sql(`BEGIN;
CREATE TEMP TABLE rh_level_contract(canonical_skill_id uuid,required_level numeric) ON COMMIT DROP;
DO $$DECLARE definition text;BEGIN
 SELECT pg_get_constraintdef(oid) INTO STRICT definition FROM pg_constraint
 WHERE conrelid='public.project_staffing_need_skills'::regclass AND conname='project_staffing_need_skills_required_level_check';
 EXECUTE 'ALTER TABLE rh_level_contract ADD CONSTRAINT installed_contract '||definition;
END$$;
INSERT INTO rh_level_contract VALUES('00000000-0000-0000-0000-000000000001',0),('00000000-0000-0000-0000-000000000001',4),(NULL,1),(NULL,5);
DO $$BEGIN
 BEGIN INSERT INTO rh_level_contract VALUES('00000000-0000-0000-0000-000000000001',5); RAISE EXCEPTION 'N5_ACCEPTED'; EXCEPTION WHEN check_violation THEN NULL;END;
 BEGIN INSERT INTO rh_level_contract VALUES(NULL,0); RAISE EXCEPTION 'LEGACY_N0_ACCEPTED'; EXCEPTION WHEN check_violation THEN NULL;END;
END$$;
SELECT 'RH_NEED_INSTALLED_LEVEL_CONTRACT_6_PASS';ROLLBACK;`);
if(!result.includes('RH_NEED_INSTALLED_LEVEL_CONTRACT_6_PASS'))throw Error('RH_NEED_LEVEL_CONTRACT_NOT_PROVEN');
console.log(JSON.stringify({status:'PASS',checks:6,target:'p6one_resources_hr_20261022',businessMutations:0,source:'actual installed CHECK'}));
