import test from "node:test";
import assert from "node:assert/strict";
import { Selector } from "./selector.mjs";

test("warmup, zero RTT, omitted path, loss penalty and all-loss window", () => {
  const s = new Selector(["ethernet", "wifi"]);
  assert.equal(s.step(0, { ethernet: 0 }).reason, "warmup");
  const next = s.step(1, { ethernet: 0 });
  assert.equal(next.active, "ethernet");
  assert.deepEqual(next.paths.wifi, { eligible: false, p95: null, loss: 1, score: null });
  const missed = s.step(2, {});
  const { score, ...metrics } = missed.paths.ethernet;
  assert.deepEqual(metrics, { eligible: true, p95: 0, loss: 1 / 3 });
  assert.ok(Math.abs(score - 160 / 3) < 1e-10);
  assert.equal(s.step(3, {}).active, null);
});

test("nearest-rank p95 excludes timeouts, drops old samples, and is not the maximum at n=20", () => {
  const s = new Selector(["a"], { windowSize: 21 });
  for (let i = 1; i <= 20; i++) s.step(i, { a: i });
  const { p95, loss, score } = s.step(21, { a: null }).paths.a;
  assert.equal(p95, 19);
  assert.equal(loss, 1 / 21);
  assert.equal(score, 19 + 160 / 21);
  assert.equal(s.step(22, { a: 100 }).paths.a.p95, 20);
});

test("strict margin, challenger identity, consecutive wins and complete hold rounds", () => {
  const s = new Selector(["a", "b", "c"], { minSamples: 1, windowSize: 1 });
  let t = 0;
  const run = (a, b, c, active, reason) => {
    const r = s.step(t++, { a, b, c });
    assert.deepEqual([r.active, r.reason], [active, reason]);
  };
  run(10, 10, 10, "a", "selected");
  run(10, 6, 10, "a", "stable");
  run(10, 4, 10, "a", "pending");
  run(10, 5, 10, "a", "stable");
  run(10, 4, 10, "a", "pending");
  run(10, 4, 1, "a", "pending");
  run(10, 4, 1, "c", "switch");
  run(1, 10, 10, "c", "hold");
  run(1, 10, 10, "c", "hold");
  run(1, 10, 10, "c", "pending");
  run(1, 10, 10, "a", "switch");
});

test("failure overrides hold even if the backup has only just recovered", () => {
  const s = new Selector(["a", "b"], { minSamples: 1, failAfter: 1, recoverAfter: 2 });
  s.step(0, { a: 1, b: 12 });
  assert.equal(s.step(1, { b: 12 }).reason, "failover");
  assert.equal(s.step(2, { a: 1, b: 12 }).paths.a.eligible, false);
  const back = s.step(3, { a: 1 });
  assert.equal(back.reason, "failover");
  assert.equal(back.active, "a");
  assert.equal(back.paths.a.loss, 0.25);
});

test("fail closed with no good observations, restart recovery after another miss", () => {
  const s = new Selector(["a"], { minSamples: 1, failAfter: 4, windowSize: 2 });
  s.step(0, { a: 1 });
  s.step(1, {});
  assert.equal(s.step(2, {}).active, null);
  assert.equal(s.step(3, { a: 1 }).active, null);
  s.step(4, {});
  assert.equal(s.step(5, { a: 1 }).active, null);
  assert.equal(s.step(6, { a: 1 }).active, "a");
});

test("a stale gap clears old scores and eligibility, even at the exact threshold", () => {
  const s = new Selector(["a", "b"]);
  s.step(0, { a: 100, b: 5 });
  s.step(1, { a: 100, b: 5 });
  const gap = s.step(2001, { a: 1, b: 5 });
  assert.equal(gap.reason, "stale");
  assert.equal(gap.active, null);
  assert.equal(gap.paths.a.p95, 1);
  assert.equal(s.step(2002, { a: 1, b: 5 }).active, "a");
});

test("continued timeouts cannot keep a stale success alive", () => {
  const s = new Selector(["a"], { minSamples: 1, failAfter: 5, staleMs: 10 });
  s.step(0, { a: 2 });
  s.step(5, {});
  assert.equal(s.step(10, {}).active, null);
});

test("invalid input cannot create phantom observations or advance the clock", () => {
  assert.throws(() => new Selector(["a", "a"]), TypeError);
  assert.throws(() => new Selector(["a"], { wins: 0 }), RangeError);
  const s = new Selector(["a", "b"]);
  assert.throws(() => s.step(1, { a: 1, b: NaN }), RangeError);
  assert.equal(s.step(1, { a: 2 }).active, null);
  assert.throws(() => s.step(1, { a: 1 }), RangeError);
  assert.throws(() => s.step(0, { a: 1 }), RangeError);
});
