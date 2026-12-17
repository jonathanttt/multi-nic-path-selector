import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { bind, checkPeer, echo, localIP, openPath, validPacket } from "./transport.mjs";
import { lab } from "./loopback.mjs";

const host = "127.0.0.1";
const keep = (t, resource) => {
  t.after(() => resource.close());
  return resource;
};
const okRTT = (value) => assert.ok(Number.isFinite(value) && value >= 0);

test("only literal loopback and private IPv4 peers with nonprivileged ports", () => {
  for (const ip of [
    host,
    "127.0.0.4",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.0.1",
    "192.168.3.4",
  ]) {
    assert.equal(localIP(ip), true);
    checkPeer(ip, 1024);
    checkPeer(ip, 65535);
  }
  for (const ip of [
    "0.0.0.0",
    "localhost",
    "::1",
    "::ffff:127.0.0.1",
    "127.1",
    "10.0.0.256",
    "172.15.0.1",
    "172.32.0.1",
    "169.254.0.1",
    "192.0.2.1",
  ]) {
    assert.equal(localIP(ip), false);
    assert.throws(() => checkPeer(ip, 5000));
  }
  for (const port of [0, 1023, 65536, 1234.5, "4321"])
    assert.throws(() => checkPeer(host, port));
});

test("receiver identifies the two direct sources and the actual relay hop", async (t) => {
  const demo = keep(t, await lab());
  const paths = new Map();
  for (const spec of demo.paths) {
    const path = keep(t, await openPath(spec));
    paths.set(spec.id, path);
    assert.equal(path.address.address, spec.source);
    okRTT(await path.exchange("probe", 1500));
  }
  const expected = { ethernet: 0, wifi: 0, relay: 0 };
  assert.deepEqual(demo.received, expected);
  for (const id of ["relay", "ethernet", "wifi", "relay"]) {
    okRTT(await paths.get(id).exchange("work", 1500));
    expected[id]++;
    assert.deepEqual(demo.received, expected);
  }
});

test(
  "malformed frames are neither counted nor reflected by the echo server",
  { timeout: 4000 },
  async (t) => {
    const server = keep(t, await echo(host));
    const client = keep(t, await bind(host));
    const good = Buffer.from("MNP1:" + "a".repeat(32) + ":work");
    const highBit = Buffer.from(good);
    highBit[0] |= 128;
    const response = once(client, "message", { signal: AbortSignal.timeout(2000) });
    for (const bad of [
      Buffer.alloc(0),
      highBit,
      good.subarray(1),
      Buffer.concat([good, Buffer.from("!")]),
      Buffer.from("MNP1:" + "a".repeat(32) + ":send"),
    ]) {
      assert.equal(validPacket(bad), false);
      client.send(bad, server.address.port, host);
    }
    assert.equal(validPacket(good), true);
    client.send(good, server.address.port, host);
    assert.deepEqual((await response)[0], good);
    assert.deepEqual(server.counts, { probe: 0, work: 1 });
  },
);

test("an old nonce or incorrect response cannot satisfy the next exchange", async (t) => {
  const server = keep(t, await bind(host));
  const path = keep(
    t,
    await openPath({ source: host, peer: host, port: server.address().port }),
  );
  const incoming = () => once(server, "message", { signal: AbortSignal.timeout(2000) });
  const first = incoming();
  const expired = path.exchange("probe", 100);
  assert.throws(() => path.exchange("work", 1000), /busy/);
  const [old] = await first;
  assert.equal(await expired, null);

  // Inject the delayed echo only once we know the next request has been sent.
  const next = incoming();
  const outstanding = path.exchange("probe", 250);
  const [fresh, remote] = await next;
  assert.notDeepEqual(old, fresh);
  assert.equal(remote.port, path.address.port);
  server.send(old, remote.port, host);
  server.send(fresh.subarray(1), remote.port, host);
  assert.equal(await outstanding, null);

  const last = incoming();
  const recovery = path.exchange("work", 1500);
  const [work, source] = await last;
  assert.equal(source.port, remote.port);
  server.send(work, source.port, host);
  okRTT(await recovery);
  assert.throws(() => path.exchange("invalid", 100));
  assert.throws(() => path.exchange("probe", 0));
  const inFlight = path.exchange("work", 1000);
  path.close();
  assert.equal(await inFlight, null);
  assert.throws(() => path.exchange("probe", 100), /Closed/);
});

test(
  "Windows probe checks the loopback interface against Node echo",
  {
    skip: process.platform !== "win32" || spawnSync("where.exe", ["pwsh.exe"]).status !== 0,
    timeout: 15000,
  },
  async (t) => {
    const server = keep(t, await echo(host));
    const script = fileURLToPath(new URL("./windows-probe.ps1", import.meta.url));
    const { stdout } = await promisify(execFile)(
      "pwsh",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "$idx = [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() | " +
          "Where-Object NetworkInterfaceType -eq Loopback | Select-Object -First 1; " +
          "& $env:PROBE_SCRIPT -SourceIp 127.0.0.1 -PeerIp 127.0.0.1 " +
          "-IfIndex ($idx.GetIPProperties().GetIPv4Properties().Index) -Port " +
          server.address.port +
          " -TimeoutMs 2000",
      ],
      { timeout: 12000, env: { ...process.env, PROBE_SCRIPT: script } },
    );
    const result = JSON.parse(stdout);
    assert.ok(result.ifIndex > 0);
    okRTT(result.rttMs);
    assert.equal(result.egressVerified, false);
    assert.deepEqual(server.counts, { probe: 1, work: 0 });
  },
);
