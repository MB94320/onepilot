import assert from "node:assert/strict";
import test from "node:test";
import {profileOrganizationLabel} from "../../src/components/profile/profileOrganizationCopy.ts";
import {visibleTenants} from "../../src/lib/p6-ui/contracts.ts";
import {profileMembershipStatus} from "../../src/lib/profile/profileContract.ts";

test("a time-limited membership ceases to be active at the exact UTC boundary without altering another membership",()=>{
 const expires="2026-12-04T11:00:00Z";
 const end=Date.parse(expires);
 const temporary={organization_id:"temporary",status:"active",ends_at:expires};
 const independent={organization_id:"independent",status:"active",ends_at:null};
 const companies=[{id:"temporary",name:"Alpha",slug:"alpha"},{id:"independent",name:"Bravo",slug:"bravo"}];
 assert.equal(profileMembershipStatus(temporary,end-1),"active");
 assert.equal(profileMembershipStatus(temporary,end),"expired");
 assert.equal(profileMembershipStatus(independent,end),"active");
 assert.equal(profileMembershipStatus({...temporary,ends_at:"invalid"},end),"pending");
 assert.equal(profileMembershipStatus({...temporary,revoked_at:expires},end),"revoked");
 assert.deepEqual(visibleTenants(companies,[temporary,independent],false,end),[companies[1]]);
 assert.equal(profileOrganizationLabel("statuses","expired","FR"),"Expiré");
 assert.equal(profileOrganizationLabel("statuses","expired","EN"),"Expired");
});
