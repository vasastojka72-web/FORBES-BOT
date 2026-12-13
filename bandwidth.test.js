import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const indexSource=fs.readFileSync(new URL("./index.js",import.meta.url),"utf8");
const storageSource=fs.readFileSync(new URL("./storage.js",import.meta.url),"utf8");

test("heavy queue payloads are stripped before persistence",()=>{
  assert.match(storageSource,/discordQueue\s*=.*\.map\(stripObj\)/);
  assert.doesNotMatch(storageSource,/\.map\(clean\)/);
});

test("Supabase writes are content-deduplicated",()=>{
  assert.match(storageSource,/snapshotSignature!==lastPersistedSnapshot/);
  assert.match(storageSource,/signature!==lastPersistedMembers/);
  assert.match(storageSource,/fullDbWritesSkipped\+\+/);
  assert.match(storageSource,/memberBatchWritesSkipped\+\+/);
});

test("idle Discord queue returns before persistence",()=>{
  const start=indexSource.indexOf("async function processDiscordQueue");
  const end=indexSource.indexOf("async function sendOrQueueDiscord",start);
  const body=indexSource.slice(start,end);
  assert.ok(start>=0&&end>start,"processDiscordQueue must exist");
  assert.ok(body.indexOf("if(!items.length)return")<body.indexOf("writeDb(db)"));
});

test("Discord failures have retry cap and backoff",()=>{
  assert.match(indexSource,/Number\(x\.attempts\|\|0\)<5/);
  assert.match(indexSource,/item\.status="dead"/);
  assert.match(indexSource,/Math\.min\(60\*60\*1000,Math\.pow\(2/);
});

test("manual queue retry resets automatic retry state",()=>{
  assert.match(indexSource,/item\.status="failed"; item\.attempts=0; item\.nextAttemptAt=""/);
});

test("live Discord profile wins over stale application identity",()=>{
  assert.match(indexSource,/authoritativeDiscord=input\.authoritativeDiscord===true\|\|input\.source==="discord"/);
  assert.match(indexSource,/if\(authoritativeDiscord&&discordUserId\)/);
  assert.match(indexSource,/nickname:existing\?\.gameNickname\?"":nickname/);
});

test("Discord nickname parser supports rank prefixes before the real name",()=>{
  assert.match(indexSource,/const beforeId=numericIndex>0\?parts\[numericIndex-1\]:""/);
  assert.match(indexSource,/if\(m&&parts\.length<=2\)/);
});
