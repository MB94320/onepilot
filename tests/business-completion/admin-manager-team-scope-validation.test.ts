import assert from "node:assert/strict";
import test from "node:test";
import {
 adminManagerTeamValidation,isAdminBusinessObjectDelegationScope,isAdminProjectDelegationScope,
} from "../../src/lib/admin/adminAccessDelegation.ts";

test("the manager team check only accepts the current tenant and recipient",()=>{
 const response={organization_id:"tenant",user_id:"person",scope_key:"team",validated:true};
 assert.equal(adminManagerTeamValidation(response,"tenant","person"),true);
 assert.equal(adminManagerTeamValidation({...response,validated:false},"tenant","person"),false);
 assert.equal(adminManagerTeamValidation(response,"other","person"),null);
 assert.equal(adminManagerTeamValidation(response,"tenant","other"),null);
 assert.equal(adminManagerTeamValidation({...response,validated:"true"},"tenant","person"),null);
 assert.equal(adminManagerTeamValidation({...response,employee_ids:[]},"tenant","person"),null);
 assert.equal(isAdminBusinessObjectDelegationScope("team"),false);
 assert.equal(isAdminProjectDelegationScope("team"),false);
});
