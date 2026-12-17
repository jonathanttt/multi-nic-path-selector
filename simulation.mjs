import { Selector } from "./selector.mjs";

export const paths = ["ethernet", "wifi", "relay"];

// Both the guided replay and the detailed inspector read these same decisions.
export function simulate({ latency=68, wins=2, miss=2, enabled=true }={}) {
  const selector = new Selector(paths,{ failAfter:miss, wins });
  return Array.from({length:24}, (_,i) => {
    const r=i+1;
    const direct=r<11 || r>=19;
    const readings={
      ethernet: direct ? (r>=6 && r<11 ? latency : 2) : null,
      wifi: direct ? 19 : null,
      relay: enabled && (r<16 || r>=19) ? 39 : null,
    };
    const decision=selector.step(r*250,readings);
    return {...decision, readings, ok: decision.active!==null && readings[decision.active]!==null};
  });
}
