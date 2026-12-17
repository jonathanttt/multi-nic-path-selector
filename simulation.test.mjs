import {test} from "node:test";
import assert from "node:assert/strict";
import {simulate} from "./simulation.mjs";

test("the five illustrated rounds follow real selector decisions",()=>{
  const trace=simulate();
  assert.deepEqual([3,7,12,17,20].map(n=>trace[n-1].active),["ethernet","wifi","relay",null,"ethernet"]);
  assert.equal(trace[5].reason,"pending");
  assert.equal(trace[10].ok,false);
  assert.equal(trace.filter(x=>x.ok).length,18);
});
test("one lost probe, a disabled relay and a slow failover produce distinct results",()=>{
  const fast=simulate({miss:1}), cautious=simulate({miss:4});
  assert.equal(fast[10].active,"relay");
  assert.equal(fast.filter(x=>x.ok).length,19);
  // The score-based switch can happen before the four-miss cutoff.
  assert.equal(cautious[11].active,"relay");
  assert.equal(cautious[11].reason,"switch");
  assert.equal(cautious[16].active,"relay");
  assert.equal(cautious[16].ok,false);
  assert.equal(simulate({enabled:false})[11].active,null);
  assert.equal(simulate({latency:2})[6].active,"ethernet");
});
