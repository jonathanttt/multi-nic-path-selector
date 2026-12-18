# Multi-NIC Path Selector

**Compute Lab 04 / 09** · [Open demo](https://jonathanttt.github.io/multi-nic-path-selector/) · [All labs](https://github.com/jonathanttt/compute-lab-integration#lab-directory) · [← 03 Stage reservations](https://github.com/jonathanttt/stage-gang-lab) · [05 Worker placement →](https://github.com/jonathanttt/network-aware-placement)

When is a second interface worth switching to?

### Guided replay

Follow five checkpoints from the same 24-round selector trace as the inspector. Compare an immediate timeout response with a four-miss cutoff. A score-based switch may occur before the failure threshold. The dots illustrate replies and misses at a slowed pace.

Choose a scenario above the animation. Pause, jump to a numbered step, or replay the sequence. Detailed controls remain below. With reduced motion enabled, the lesson opens on its result and plays only on request.

## Export probes for the other labs

Run `node capture.mjs probes.json` to measure 24 loopback rounds with the demo's delay and dropout schedule. Open [RTT Replay Lab](https://jonathanttt.github.io/rtt-replay-lab/) or [Compute Lab Integration](https://jonathanttt.github.io/compute-lab-integration/) and select the resulting JSON file. The browser simulation alone cannot send UDP probes.

For your own authorized private LAN endpoints use `node capture.mjs probes.json --lan local.json` with the LAN configuration below. Choose 18–200 rounds (24 by default). Use unique IDs `ethernet`, `wifi` and optionally `relay`. A single direct path works for the integrated lab. The two-path replay requires replies from both direct paths. Choose a fresh output path each time. The final write uses exclusive creation and refuses to overwrite an existing file.

The `compute-lab.probes.v1` document stores only source class (`loopback` or `lan`) and rows of Ethernet, Wi-Fi and relay probe RTTs in milliseconds. A null marks an unconfigured path or an unconfirmed probe within the 160 ms budget. No host IDs, IP addresses, ports, wall-clock times or application payloads are copied. Treat timings as private if they might reveal network behavior. Keep the file and LAN configuration outside version control.

**[Open the interactive demo ↗](https://jonathanttt.github.io/multi-nic-path-selector/)** · Explore 24 rounds without installing anything. The browser uses a synthetic trace. The Node.js demo sends real UDP datagrams on loopback and injects delays and missing replies.

## Try it

```sh
node --test
node demo.mjs
```

Node.js 22, no packages. The optional Windows integration test needs PowerShell 7. The loopback demo uses IPv4 addresses 127.0.0.1 through 127.0.0.4. Each candidate keeps a connected socket for probes and work. A tiny work echo verifies the selected socket. The relay forwards through a second UDP hop to the same receiver.

| Round | Injected condition | Typical decision |
|---|---|---|
| 1–5 | Ethernet 2 ms, Wi-Fi 19 ms, relay 39 ms | Warm up, choose Ethernet |
| 6–10 | Ethernet slows to 68 ms | Switch to Wi-Fi after two wins |
| 11–15 | Both direct replies disappear | Fail over to relay |
| 16–18 | All replies disappear | Stop dispatch after the failure threshold |
| 19–24 | All paths recover | Require two fresh successes |

With default settings the browser confirms 18 of 24 simulated work items. Four were never sent and two had no reply. The local demo also reports receiver counts. A missed response can hide work that reached the destination, so retrying non-idempotent work needs more than a timeout. OS scheduling can change local timing.

## Policy

Every round probes all paths in parallel. The selector adds the nearest-rank p95 of recent valid RTTs to the missing fraction times 160 ms. A six-sample window makes p95 the maximum, useful for illustrating a spike but too small for a reliable tail estimate. A miss could be a delayed response or socket error. It does not identify packet loss.

* Two consecutive successes qualify a path. Ties at startup follow configuration order.
* A challenger must beat the active score by **more than 5 ms** twice in a row. A switch blocks discretionary changes for two rounds.
* Two consecutive misses invalidate the active path even during the hold. With no eligible route the selector returns null. A gap of two seconds resets the history.
* Each exchange uses a fresh 128-bit nonce, connected peer, monotonic clock and exact echo match. Late replies from previous exchanges cannot satisfy the next one.

## Optional two-PC experiment

Only use endpoints you control on a trusted private test LAN. The echo service has no authentication. It binds one explicit address, accepts only small lab frames and stops with Ctrl+C. Keep it off the public internet. No routing or firewall configuration is changed by the software.

1. Run `node peer.mjs 192.168.1.50 41000` on the receiver, replacing the example IP with its LAN address. With no arguments the server only listens on loopback.
2. Create `local.json` on the sending PC. Replace the two source addresses with its Ethernet and Wi-Fi IPv4 addresses. Both must be able to reach the receiver.

```json
{
  "rounds": 24,
  "paths": [
    {"id":"ethernet","source":"192.168.1.10","peer":"192.168.1.50","port":41000},
    {"id":"wifi","source":"192.168.1.11","peer":"192.168.1.50","port":41000}
  ]
}
```

3. Run `node run.mjs local.json`. Compare direct paths under load and after a dropout. The automatic relay in the demo stays on loopback. The LAN runner only uses configured endpoints.
4. On Windows, optionally run `Get-NetIPAddress -AddressFamily IPv4` to identify the desired interface. Use its index in a separate check, for example `./windows-probe.ps1 -IfIndex 7 -SourceIp 192.168.1.10 -PeerIp 192.168.1.50 -Port 41000`. This sets IP_UNICAST_IF and verifies the readback for that probe only. To check the actual egress, correlate local ports and packet nonces with a NIC-level trace on the sender and receiver.

[Node UDP sockets](https://nodejs.org/api/dgram.html) bind a source address. Neither that binding nor the [Winsock interface option](https://learn.microsoft.com/en-us/windows/win32/winsock/ipproto-ip-socket-options) proves the physical egress or return path. The experiment switches the next datagram. It does not migrate a QUIC connection, preserve streams, detect shared bottlenecks or predict LLM throughput. See [QUIC path validation](https://www.rfc-editor.org/rfc/rfc9000.html#section-8.2) and [iroh multipath](https://www.iroh.computer/blog/iroh-on-QUIC-multipath) for those transport design questions.
