// Small, dependency-free player shared by the Compute Lab experiments.
// Call show() with a new immutable set of steps whenever an input changes.
const styles = `
.intro{padding:21px 0 17px}
.intro h1{font-size:clamp(25px,3.5vw,37px)}
.cl-lesson{margin-bottom:22px;font-variant-numeric:tabular-nums;min-width:0}
.cl-cases,.cl-controls,.cl-top,.cl-heading,.cl-meter,.cl-tools{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
.cl-cases>strong{font-size:14px;margin-right:6px}
.cl-cases button,.cl-controls button{padding:7px 12px}
.cl-intro{margin:10px 0 14px;color:#365863;font-size:15px;line-height:1.65}
.cl-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:16px}
.cl-stage,.cl-notes{min-width:0;border-radius:18px;padding:20px;display:flex;flex-direction:column;gap:13px}
.cl-stage{background:radial-gradient(ellipse at top right,#204c57,transparent 70%),#102f39;color:#f6ffff}
.cl-heading,.cl-controls,.cl-top{justify-content:space-between}
.cl-top{gap:4px}
.cl-top strong{font-size:15px;color:#86f3d2}
.cl-top span{color:#c7dfe2;font-size:12px;white-space:nowrap}
.cl-visual{display:grid;align-content:center;min-width:0;min-height:185px;flex:1;overflow-wrap:anywhere}
.cl-visual>*{min-width:0}
.cl-meter{width:100%;gap:4px;flex-wrap:nowrap}
.cl-meter div{height:4px;border-radius:5px;overflow:hidden;background:#ffffff25;flex:1}
.cl-meter i{display:block;height:100%;background:#64e9bf;transform-origin:0;transform:scaleX(0)}
.cl-controls button{font-size:13px;color:white;background:#ffffff08;border-color:#ffffff44}
.cl-controls button:enabled:hover{background:#ffffff28}
.cl-tools{gap:6px}
.cl-controls [data-do=play],.cl-controls [data-do=play]:enabled:hover{color:#123c3c;background:#a5f4db;min-width:78px}
.cl-controls button:focus-visible{outline-color:#a5f4db}
.cl-notes{border:1px solid var(--line);background:#fff;gap:11px;justify-content:space-between}
.cl-heading h2{font-size:18px}
.cl-heading small{font-size:12px}
.cl-steps{display:grid;gap:3px;margin:0;padding:0;list-style:none}
.cl-steps button{display:flex;align-items:center;gap:11px;font-size:14px;text-align:left;border-color:transparent;width:100%;padding:7px 10px;color:#4d6670;background:transparent}
.cl-steps button:hover{background:#f3f7f8;color:#00664f}
.cl-steps button span{font-size:12px;display:grid;place-items:center;flex-shrink:0;width:23px;height:23px;background:#edf3f5;border-radius:50%;font-weight:650}
.cl-steps button[aria-current=step]{color:#005f4c;background:#e7f8f2}
.cl-steps button[aria-current=step] span{color:white;background:#007760}
.cl-steps button.past span{color:#006752;background:#d6eee8}
.cl-explain{font-size:15px;background:#f1f6f7;padding:12px 14px;border-radius:12px;line-height:1.7;overflow-wrap:anywhere;min-height:98px}
.cl-below{font-size:15px;border-top:1px solid var(--line);margin-top:20px;padding-top:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px}
.cl-below a{font-size:13px;font-weight:500}
@media(max-width:1000px){.cl-grid{grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:13px}.cl-notes,.cl-stage{padding:16px}.cl-controls button{padding:7px 9px}.cl-steps button{padding:6px 7px}.cl-controls .cl-tools{gap:4px}}
@media(max-width:800px){.cl-grid{grid-template-columns:minmax(0,1fr);gap:10px}.cl-notes{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}.cl-notes .cl-explain{grid-row:2;min-height:0}.cl-steps{display:flex;flex-wrap:wrap;gap:4px}.cl-steps li{flex:1 1 140px}.cl-steps button{padding:5px;gap:6px;font-size:13px}.cl-steps button span{width:19px;height:19px}.cl-visual{min-height:185px}}
@media(max-width:520px){.cl-intro{font-size:14px;margin:8px 0 11px}.cl-cases{gap:5px}.cl-cases>strong{font-size:13px}.cl-cases button{padding:6px 9px;font-size:13px}.cl-stage,.cl-notes{padding:13px;border-radius:14px}.cl-top strong,.cl-explain{font-size:14px}.cl-controls button{font-size:12px;padding:7px 8px}.cl-controls [data-do=play]{min-width:66px}.cl-heading h2{font-size:16px}.cl-explain{padding:9px 11px}.cl-top span{font-size:11px}.cl-below a{font-size:12px}.cl-below{font-size:14px}.cl-lesson{margin-bottom:12px}}
@media(max-width:385px){.cl-controls button{padding:7px 6px}.cl-controls{gap:4px}.cl-steps li{flex-basis:123px}}
`;

export function teach({title,css=""}) {
  const section=document.createElement("section");
  section.className="cl-lesson";
  section.setAttribute("aria-label","逐步教學");
  section.innerHTML=`<style>${styles}\n${css}</style>
    <div class="cl-cases" role="group" aria-label="選擇情境"><strong>選情境</strong></div>
    <p class="cl-intro"></p>
    <div class="cl-grid">
      <div class="cl-stage">
        <div class="cl-top"><strong></strong><span></span></div>
        <div class="cl-visual"></div>
        <div class="cl-meter" aria-hidden="true"></div>
        <div class="cl-controls">
          <div class="cl-tools"><button type="button" data-do="play"></button><button type="button" data-do="replay">↻ 重播</button></div>
          <div class="cl-tools"><button type="button" data-do="prev">上一步</button><button type="button" data-do="next">下一步</button><button type="button" data-do="end">看結果</button></div>
        </div>
      </div>
      <section class="cl-notes">
        <div class="cl-heading"><h2>跟著看</h2><small>點任一步可停下來看</small></div>
        <ol class="cl-steps"></ol>
        <p class="cl-explain" role="status"></p>
      </section>
    </div>
    <h2 class="cl-below">動手實驗　·　調整下方條件再看動畫<a href="../rtt-replay-lab/">回到 01 路徑延遲 ↗</a></h2>`;
  const lab=document.getElementById("lab");
  lab.prepend(section);
  const q=s=>section.querySelector(s);
  const visual=q(".cl-visual"), cases=q(".cl-cases"), list=q(".cl-steps"), meter=q(".cl-meter");
  const controls=Object.fromEntries(Array.from(section.querySelectorAll("[data-do]"),b=>[b.dataset.do,b]));
  const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
  q(".cl-top strong").textContent=title;
  let steps=[], at=0, elapsed=0, duration=0, running=false, frame, previous;
  function buttons(){
    const done=at===steps.length-1 && elapsed>=duration;
    controls.play.textContent=running?"Ⅱ 暫停":done?"▶ 再播":"▶ 繼續";
    controls.prev.disabled=at===0;
    controls.next.disabled=at===steps.length-1;
    controls.end.disabled=done;
    controls.replay.hidden=done;
  }
  function draw(){
    const fraction=Math.min(1,elapsed/duration);
    meter.children[at].firstElementChild.style.transform="scaleX("+fraction+")";
    steps[at].tick?.(visual,fraction);
  }
  function enter(index,complete=false){
    at=index;
    const step=steps[at];
    duration=step.duration??3400;
    elapsed=complete?duration:0;
    visual.innerHTML=step.html;
    q(".cl-top span").textContent="模擬　"+(index+1)+" / "+steps.length;
    q(".cl-explain").textContent=step.text;
    for(let n=0;n<steps.length;n++){
      const b=list.children[n].firstElementChild;
      b.classList.toggle("past",n<index);
      if(n===index)b.setAttribute("aria-current","step");
      else b.removeAttribute("aria-current");
      meter.children[n].firstElementChild.style.transform="scaleX("+(n<at?1:0)+")";
    }
    draw();
    buttons();
  }
  function halt(){
    running=false;
    cancelAnimationFrame(frame);
    buttons();
  }
  function advance(now){
    if(!section.isConnected){ halt();return; }
    if(previous!=null)elapsed=Math.min(duration,elapsed+Math.min(100,now-previous));
    previous=now;
    draw();
    if(elapsed>=duration){
      if(at===steps.length-1){halt();return;}
      enter(at+1);
    }
    frame=requestAnimationFrame(advance);
  }
  function resume(){
    if(running)return;
    if(elapsed>=duration)enter((at+1)%steps.length);
    running=true;
    previous=null;
    buttons();
    frame=requestAnimationFrame(advance);
  }
  function seek(index){
    halt();
    enter(index,true);
  }
  controls.play.onclick=()=>running?halt():resume();
  controls.prev.onclick=()=>seek(Math.max(0,at-1));
  controls.next.onclick=()=>seek(Math.min(steps.length-1,at+1));
  controls.end.onclick=()=>seek(steps.length-1);
  controls.replay.onclick=()=>{halt();enter(0);resume()};
  return {
    show({cases:choices,active,intro,steps:items}){
      halt();
      steps=items;
      const focused=cases.contains(document.activeElement)?document.activeElement.dataset.case:null;
      cases.replaceChildren(cases.firstElementChild);
      for(const item of choices){
        const b=document.createElement("button");
        b.type="button";
        b.dataset.case=item.id;
        b.textContent=item.label;
        b.setAttribute("aria-pressed",String(active===item.id));
        b.onclick=()=>item.select();
        cases.append(b);
        if(focused===String(item.id))b.focus({preventScroll:true});
      }
      q(".cl-intro").textContent=intro;
      list.replaceChildren();
      meter.replaceChildren();
      for(const [index,item] of steps.entries()){
        const li=document.createElement("li"),b=document.createElement("button");
        b.type="button";
        b.innerHTML="<span>"+(index+1)+"</span>";
        b.append(item.title);
        b.onclick=()=>seek(index);
        li.append(b);list.append(li);
        const seg=document.createElement("div");
        seg.append(document.createElement("i"));meter.append(seg);
      }
      if(motion.matches)seek(steps.length-1);
      else {enter(0);resume();}
    }
  };
}
