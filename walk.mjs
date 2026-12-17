import { teach } from "./teach.mjs";
import { paths } from "./simulation.mjs";

const css=`
.mpw-head,.mpw-foot{display:flex;flex-wrap:wrap;gap:4px 10px;justify-content:space-between;font-size:13px;color:#c8dfe4}
.mpw-head b{font-size:15px;color:#fff}
.mpw-routes{display:grid;gap:8px;margin:12px 0}
.mpw-road{display:grid;align-items:center;grid-template-columns:55px minmax(0,1fr) 58px 51px;gap:10px;padding:13px;border:1px solid #ffffff18;border-radius:10px;font-size:13px;color:#c3d9de}
.mpw-road.mpw-used{border-color:var(--mpw);background:#ffffff0c;color:#fff}
.mpw-road.mpw-used strong{color:var(--mpw)}
.mpw-path{position:relative;height:2px;background:repeating-linear-gradient(to right,#8da9ae 0 5px,transparent 5px 8px)}
.mpw-used .mpw-path{background:var(--mpw)}
.mpw-path:before,.mpw-path:after,.mpw-path i,.mpw-path b{content:"";position:absolute;top:50%;transform:translate(-50%,-50%);width:6px;height:6px;background:#d1e8ea;border-radius:50%}
.mpw-path:before{left:0}.mpw-path:after{left:100%}
.mpw-path i{width:13px;height:13px;background:var(--mpw);z-index:1;border:2px solid #fff;box-shadow:0 0 0 4px #ffffff15}
.mpw-path b{width:10px;height:10px;left:50%;background:#fabc83;border-radius:2px}
.mpw-road em{font-style:normal;text-align:right}
.mpw-road em.mpw-miss{color:#ffbf8e}
.mpw-history{display:flex;gap:3px;margin-bottom:9px}
.mpw-history i{height:13px;flex:1;border-radius:2px;opacity:.18}
.mpw-history i.now{outline:1px solid #fff;outline-offset:1px}
@media(max-width:440px){.mpw-road{grid-template-columns:42px minmax(0,1fr) 46px 42px;gap:6px;padding:11px 7px;font-size:12px}.mpw-foot{font-size:12px}}
`;
const names={ethernet:"有線",wifi:"Wi-Fi",relay:"中繼"};
const colors={ethernet:"#6be8c2",wifi:"#9dc3ff",relay:"#f9b87c"};
const normal={latency:68,wins:2,miss:2,enabled:true};
const presets=[
  ["default","有線突然變慢",normal,"有線原本只要 2 ms，後來要 68 ms。Wi-Fi 穩定在 19 ms。先看系統為什麼等兩輪才切換，再看兩條直連都斷掉時的選擇。"],
  ["instant","一次失聯就切",{...normal,miss:1},"同一段網路，改成只要一次沒回覆就換路。觀察第 11 輪是否還會把工作送到失聯的 Wi-Fi。"],
  ["direct","不准中繼",{...normal,enabled:false},"關掉經第三台機器轉送的備援路徑。若有線與 Wi-Fi 都斷線，還有哪條路能送工作？"],
  ["wait","連續四次才算斷線",{...normal,miss:4},"多等幾次，能避免因偶發漏包而換路。遇到真正斷線時，這段等待會讓多少次工作沒有回覆？"]
];
function info(row,n,config,trace) {
  const channel=names[row.active];
  const total=trace.filter(x=>x.ok).length;
  const reason={
    warmup:"每條路都要至少兩筆成功探測才可入選，先不派工。",
    selected:"已有合格路徑，選擇分數最低的"+channel+"。評分會把最近的延遲與漏包都算進去。",
    stable:"目前沒有其他合格路徑能領先超過 5 分，保留"+channel+"。",
    pending:"有另一條路的分數領先超過 5 分。要連贏 "+config.wins+" 輪才切換，先留在"+channel+"。",
    hold:"剛剛才換過路，暫時保留"+channel+"，避免一直切來切去。",
    switch:"新路徑已連續領先 "+config.wins+" 輪，改走"+channel+"。"+(n===12&&config.miss>2?"即使還沒達到失聯門檻，分數也能觸發切換。":""),
    failover:"原路徑達到失聯門檻，立即改走"+channel+"。"+(row.active==="relay"?"中繼會多繞一台機器，仍能把工作送到。":""),
    unavailable:"目前沒有符合條件的路，暫停派工，繼續探測。"
  }[row.reason];
  return reason+(row.active&&!row.ok?"這次工作沒收到回覆。":"")+
    (n===20?"全程 24 輪，有 "+total+" 輪收到工作回覆。":"");
}
function picture(row,n,trace,enabled) {
  const total=trace.slice(0,n).filter(x=>x.ok).length;
  return `<div><div class="mpw-head"><b>第 ${n} 輪 · ${row.active?"走"+names[row.active]:"暫不派工"}</b>
    <span>${row.active?(row.ok?"工作已回覆":"工作無回覆"):"只探測"} · 至今成功 ${total} / ${n}</span></div>
    <div class="mpw-routes">${paths.map(id=>{
      const active=id===row.active,reading=row.readings[id],off=id==="relay"&&!enabled;
      return `<div class="mpw-road ${active?"mpw-used":""}" style="--mpw:${colors[id]}">
        <strong>${names[id]}</strong><div class="mpw-path">${id==="relay"&&enabled?"<b></b>":""}<i></i></div>
        <em class="${reading===null&&!off?"mpw-miss":""}">${off?"停用":reading===null?"無回覆":reading+" ms"}</em>
        <em>${off?"—":active?"派工":row.paths[id].eligible?"備選":"觀察"}</em></div>`;
    }).join("")}</div>
    <div class="mpw-history" aria-hidden="true">${trace.map((x,j)=>`<i style="background:${j<n?(colors[x.active]??"#819ba2"):"#819ba2"}" class="${j===n-1?"now":""}"></i>`).join("")}</div>
    <div class="mpw-foot"><span>每格一輪 · 顏色表示選路</span><span>灰色未送出 · 白框是本輪</span></div></div>`;
}

export function createWalk(apply) {
  const player=teach({title:"直連與中繼　·　24 輪回放",css});
  return (trace,config,inspect,showRound)=>{
    const chosen=presets.find(([, ,s])=>Object.keys(s).every(k=>s[k]===config[k]));
    const keyRounds=inspect?[...new Set([Math.max(1,inspect-2),Math.max(1,inspect-1),inspect])]:
      [3,7,config.miss===1?11:12,17,20];
    const namesByRound={3:"先走最穩的路",7:"兩條路比速度",11:"直連不再回覆",12:"檢查備援路徑",17:"所有路徑中斷",20:"連線恢復"};
    const cases=presets.map(([id,label,s])=>({id,label,select:()=>apply(s)}));
    if(!chosen||inspect)cases.push({id:"custom",label:inspect?"檢視第 "+inspect+" 輪":"手動調整",select:()=>player.show(data)});
    const data={
      active:inspect?"custom":chosen?.[0]??"custom",cases,
      intro:inspect?"從左到右送出探測，再等回覆。白框標出目前回放的輪次，最後停在下方選的第 "+inspect+" 輪。":
        chosen?.[3]??"沿用下方設定。圓點示意探測往返，依實際選路規則挑出每一輪的派工路徑。",
      steps:keyRounds.map(n=>{
        const row=trace[n-1];
        let dots,history;
        return {
          title:"第 "+n+" 輪 · "+(inspect?(row.active?"選擇"+names[row.active]:"暫停派工"):namesByRound[n]),
          text:info(row,n,config,trace),duration:3600,
          html:picture(row,n,trace,config.enabled),
          tick(root,p){
            if(!dots||!root.contains(dots[0])){
              if(!inspect)showRound(n);
              dots=root.querySelectorAll(".mpw-path i");
              history=root.querySelectorAll(".mpw-history i");
            }
            dots.forEach((dot,i)=>{
              const value=row.readings[paths[i]], off=!config.enabled&&i===2;
              const t=Math.min(1,p*(value===null?1.75:1/(.32+.005*value)));
              dot.style.left=(value===null?t*.8:1-Math.abs(1-2*t))*100+"%";
              dot.style.opacity=off?0:value===null?Math.min(1,4*(1-t)):1;
            });
            history.forEach((cell,i)=>cell.style.opacity=i<n&&i<Math.ceil(n*p*2)?1:0.18);
          }
        };
      })
    };
    player.show(data);
  };
}
