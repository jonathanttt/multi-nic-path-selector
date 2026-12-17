import { lab } from "./loopback.mjs";
import { run } from "./run.mjs";

const phases = new Map([
  [1, ["All available", 2, 19, 39]],
  [6, ["Ethernet slows", 68, 19, 39]],
  [11, ["Both direct paths lose replies", null, null, 39]],
  [16, ["All replies lost", null, null, null]],
  [19, ["All paths recover", 2, 19, 39]],
]);

const network = await lab();
try {
  console.log("Loopback UDP lab with injected reply delays. Route names are simulated.");
  await run({ paths: network.paths, rounds: 24 }, (round) => {
    if (!phases.has(round)) return;
    const [name, ethernet, wifi, relay] = phases.get(round);
    Object.assign(network.delays, { ethernet, wifi, relay });
    console.log("--- " + name + " ---");
  });
  console.log("Work packets received at target (including dropped replies):");
  for (const [id, count] of Object.entries(network.received))
    console.log("  " + id + ": " + count);
} finally {
  network.close();
}
