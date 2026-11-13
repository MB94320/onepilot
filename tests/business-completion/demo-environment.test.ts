import assert from "node:assert/strict";
import test from "node:test";
import {demoCookieOptions,hasLocalDemoContext} from "../../src/lib/ui/demoEnvironment.ts";

test("a dedicated local DEMO origin is explicitly matched before it is labelled",()=>{
  assert.equal(hasLocalDemoContext("localhost","http://127.0.0.1:56730","http://127.0.0.1:56730/"),true);
  assert.equal(hasLocalDemoContext("[::1]","http://[::1]:56730","http://[::1]:56730"),true);
  assert.equal(hasLocalDemoContext("localhost","http://127.0.0.1:56630","http://127.0.0.1:56730"),false);
  assert.equal(hasLocalDemoContext("localhost","http://127.0.0.1:56730"),false);
});

test("a remote frontend or backend cannot be labelled DEMO LOCAL",()=>{
  assert.equal(hasLocalDemoContext("p6one.example","http://127.0.0.1:56730","http://127.0.0.1:56730"),false);
  assert.equal(hasLocalDemoContext("localhost","https://founder.supabase.co","https://founder.supabase.co"),false);
  assert.equal(hasLocalDemoContext("localhost","http://127.0.0.1:56730","http://test@127.0.0.1:56730"),false);
  assert.equal(hasLocalDemoContext("localhost","http://127.0.0.1:56730","http://127.0.0.1:56730/rest/v1"),false);
});

test("only the matching dedicated DEMO backend uses its own session cookie",()=>{
  const demo="http://127.0.0.1:56730";
  assert.deepEqual(demoCookieOptions(demo,demo),{name:"p6one-demo360-v25-auth"});
  assert.equal(demoCookieOptions(demo),undefined);
  assert.equal(demoCookieOptions("http://127.0.0.1:56630",demo),undefined);
  assert.equal(demoCookieOptions("https://founder.supabase.co",demo),undefined);
});
