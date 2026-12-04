import assert from "node:assert/strict";
import test from "node:test";
import {datedCompanyId,datedMembershipEnd,parseDatedInvitationMode} from "../../scripts/admin-adm04-dated-recipe.mjs";

test("the dated recipe preserves legacy modes and binds mutations to the synthetic company and exact invitation",()=>{
 assert.equal(parseDatedInvitationMode(["--execute"]),null);
 assert.equal(parseDatedInvitationMode(["--verify-partial-before"]),null);
 assert.deepEqual(parseDatedInvitationMode(["--verify-company-dated-preflight"]),{phase:"before",invitation:undefined});
 assert.throws(()=>parseDatedInvitationMode(["--execute-company-dated"]));
 assert.throws(()=>parseDatedInvitationMode(["--execute-company-dated","d3600000-0000-4000-8003-000000000000"]));
 assert.deepEqual(parseDatedInvitationMode(["--execute-company-dated",datedCompanyId]),{phase:"execute",invitation:undefined});
 assert.throws(()=>parseDatedInvitationMode(["--revoke-company-dated",datedCompanyId]));
 assert.throws(()=>parseDatedInvitationMode(["--revoke-company-dated",datedCompanyId,"random"]));
 const invitation="12345678-1000-4000-8000-123456789abc";
 assert.deepEqual(parseDatedInvitationMode(["--revoke-company-dated",datedCompanyId,invitation]),{phase:"revoke",invitation});
});

test("the expiry uses fresh server time with margin below twenty minutes",()=>{
 const now=Date.parse("2026-12-04T10:48:47.000Z");
 assert.equal(datedMembershipEnd(new Date(now).toUTCString(),now),"2026-12-04T11:07:00.000Z");
 assert.ok(Date.parse(datedMembershipEnd(new Date(now).toUTCString(),now))-now<20*60_000);
 assert.throws(()=>datedMembershipEnd("invalid",now));
 assert.throws(()=>datedMembershipEnd(new Date(now-60_001).toUTCString(),now));
});
