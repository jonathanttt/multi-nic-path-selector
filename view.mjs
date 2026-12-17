import { simulate, paths } from "./simulation.mjs";
import { createWalk } from "./walk.mjs";
const lab = document.querySelector("#lab");
const names = { ethernet: "Ethernet", wifi: "Wi-Fi", relay: "Relay", none: "暫停" };
const colors = {
  ethernet: "var(--accent)",
  wifi: "var(--blue)",
  relay: "var(--orange)",
  none: "#617480",
};
const why = {
  warmup: "等待初始樣本",
  selected: "選擇合格路徑中分數最低的一條",
  stable: "維持現有路徑",
  pending: "候選已領先，等待連續勝出",
  hold: "剛完成切換，暫緩再次換路",
  switch: "候選已達換路門檻",
  failover: "原路徑失效，立即改走可用路徑",
  unavailable: "無合格路徑，暫停送出",
};
lab.innerHTML = `
<style>
.mp-graph {display:grid;gap:12px}
.mp-strip {display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:3px}
.mp-strip span{display:block;background:var(--soft);min-height:31px;border-radius:4px}
.mp-strip .mp-picked{outline:2px solid var(--ink);outline-offset:1px}
.mp-lane{display:flex;gap:8px;align-items:baseline}
.mp-lane span{font-size:13px;color:var(--muted)}
.mp-lane strong{font-size:14px}
.mp-axis{display:flex;justify-content:space-between;color:var(--muted);font-size:12px}
.mp-phases {display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px}
.mp-phases button{font-size:13px;padding:9px 0}
.mp-num{font-weight:680;color:var(--ink)}
.mp-line{font-size:13px;display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.mp-swatch{width:9px;height:9px;border-radius:3px;display:inline-block}
@media(max-width:520px){.mp-strip{gap:2px}.mp-strip span{min-height:24px}.mp-phases button{font-size:12px}.mp-lane{flex-wrap:wrap;gap:3px 7px}}
</style>
<div class="workspace">
 <div class="stack">
  <div class="panel stack">
    <div class="row">
      <div><div class="eyebrow" id="mp-detail">24 輪回放　/　目前路徑</div><div id="route" class="metric" aria-live="polite"></div></div>
      <div><div class="muted">全程收到回覆</div><h2 id="confirmed"></h2></div>
    </div>
    <div id="graph" class="mp-graph"></div>
    <div class="mp-axis"><span>第 1 輪</span><span>6</span><span>12</span><span>18</span><span>24 輪</span></div>
    <label>檢視第 <output id="current"></output> 輪
      <input id="round" type="range" min="1" max="24" value="12">
    </label>
    <div class="mp-phases">${[
      [3, "正常"],
      [7, "變慢"],
      [12, "斷線"],
      [17, "全斷"],
      [20, "恢復"],
    ]
      .map(([r, name]) => '<button data-round="' + r + '">' + name + "</button>")
      .join("")}</div>
    <div class="tip" id="event" aria-live="polite"></div>
  </div>
 </div>
 <div class="panel stack">
  <h2>切換條件</h2>
  <label>變慢時的有線 RTT　<output id="latencyLabel"></output>
    <input id="latency" type="range" min="2" max="120" value="68">
  </label>
  <label>候選須連續勝出　<output id="winsLabel"></output>
    <input id="wins" type="range" min="1" max="5" value="2">
  </label>
  <label>失聯判定　<output id="missLabel"></output>
    <input id="miss" type="range" min="1" max="4" value="2">
  </label>
  <label><input type="checkbox" checked id="relay">允許使用中繼</label>
  <button id="immediate">一次逾時就切換</button>
  <button id="reset">還原預設條件</button>
  <div class="muted">第 6 輪有線變慢，第 11 輪兩條直連失去回覆，第 16 輪全部中斷，第 19 輪恢復。色塊表示選中的路徑，灰色表示未送出。</div>
  <div class="muted">以最近 6 輪的成功 RTT p95 加上未回覆比例 × 160 ms 評分。分數越低越好。瀏覽器只跑模擬，實際 UDP 測試請看 GitHub。</div>
 </div>
</div>`;
const el = (id) => document.getElementById(id);
const latency = el("latency"),
  wins = el("wins"),
  miss = el("miss"),
  round = el("round");
const walk=createWalk(config=>{
  latency.value=config.latency;
  wins.value=config.wins;
  miss.value=config.miss;
  el("relay").checked=config.enabled;
  round.value=config.miss===1 ? 11 : 12;
  update();
});
function update(inspect=false) {
  const count = round.valueAsNumber;
  const enabled = el("relay").checked;
  const settings={miss:miss.valueAsNumber,wins:wins.valueAsNumber,latency:latency.valueAsNumber,enabled};
  const trace=simulate(settings);
  if(inspect)showRound(trace,count,enabled);
  walk(trace,settings,inspect?count:null,n=>showRound(trace,n,enabled));
}
function showRound(trace,count,enabled){
  round.value=count;
  el("mp-detail").textContent="檢視第 "+count+" 輪　/　目前路徑";
  const row = trace[count - 1],
    path = row.active ?? "none";
  const confirmed = trace.filter((r) => r.ok).length;
  const skipped = trace.filter((r) => r.active === null).length;
  el("route").textContent = names[path];
  el("route").style.color = colors[path];
  el("confirmed").textContent = confirmed + " / 24";
  el("current").textContent = count;
  el("latencyLabel").textContent = latency.value + " ms";
  el("winsLabel").textContent = wins.value + " 輪";
  el("missLabel").textContent = miss.value + " 輪";
  el("graph").innerHTML = [...paths, "none"]
    .map((id) => {
      const view = row.paths[id],
        raw = row.readings[id];
      const desc = view
        ? id === "relay" && !enabled
          ? "已停用"
          : (raw === null ? "無回覆" : raw + " ms") +
            " · " +
            (view.eligible ? "分數 " + view.score.toFixed(1) : "未達條件")
        : "全程未送出 " +
          skipped +
          " 次，已送出但無回覆 " +
          (24 - skipped - confirmed) +
          " 次";
      const squares = trace
        .map((sample, i) => {
          const used = (sample.active ?? "none") === id;
          return (
            '<span aria-hidden="true" class="' +
            (count === i + 1 ? "mp-picked" : "") +
            '" style="' +
            (used ? "background:" + colors[id] : "") +
            '"></span>'
          );
        })
        .join("");
      return (
        '<div><div class="mp-lane"><strong style="color:' +
        colors[id] +
        '">' +
        names[id] +
        "</strong><span>" +
        desc +
        '</span></div><div class="mp-strip">' +
        squares +
        "</div></div>"
      );
    })
    .join("");
  el("event").textContent =
    "第 " +
    count +
    " 輪 · " +
    why[row.reason] +
    "。" +
    (row.active
      ? row.ok
        ? "本輪工作收到回覆。"
        : "已送出工作，但沒有收到回覆。"
      : "本輪未送出工作。");
}
lab.addEventListener("input", e=>update(e.target===round));
for (const button of lab.querySelectorAll("[data-round]"))
  button.onclick = () => {
    round.value = button.dataset.round;
    update(true);
  };
el("immediate").onclick = () => {
  miss.value = 1;
  round.value = 11;
  update();
};
el("reset").onclick = () => {
  miss.value = wins.value = 2;
  round.value = 12;
  latency.value = 68;
  el("relay").checked = true;
  update();
};
update();
lab.insertAdjacentHTML("beforeend", `
  <section class="panel stack" style="margin-top:16px">
    <h2>把 UDP 量測送回實驗</h2>
    <p>在此專案執行 <code>node capture.mjs probes.json</code>，取得 24 輪本機回環資料。每輪保留三條路徑的 RTT，未回覆記為 null。瀏覽器模擬不會存取網卡。</p>
    <div class="row"><a href="https://jonathanttt.github.io/rtt-replay-lab/">01 · 匯入雙路回放 ↗</a>
    <a href="https://jonathanttt.github.io/compute-lab-integration/">整合實驗 ↗</a></div>
  </section>`);
