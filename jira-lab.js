"use strict";
const $=id=>document.getElementById(id);
const modes=["baseline","fix","release"];
const labels={baseline:"Baseline",fix:"Private UAT",release:"Release UAT"};
const results=new Map();
let busy=false, ready=false, canRelease=false, selected;
let timer;
function node(tag,text){const el=document.createElement(tag);el.textContent=text;return el}
function controls(){
  for(const mode of modes) $(mode).disabled=!ready||busy||(mode==="release"&&!canRelease);
  $("reset").disabled=!ready||busy||!selected;
}
function cards(){
  $("checks").replaceChildren(...modes.map(mode=>{
    const col=node("div","");
    col.dataset.mode=mode;
    if(mode===selected) col.dataset.selected=results.get(mode).reset?"reset":results.get(mode).ok?"passed":"failed";
    col.append(node("b",labels[mode]),
      node("span",results.has(mode)?`${results.get(mode).issues.length} ticket(s)`:"Not run"));
    return col;
  }));
}
function list(title,rows){
  const box=node("div","");const ul=node("ul","");
  box.append(node("h3",title),ul);
  for(const row of rows.length?rows:["Nothing in this environment yet."]) ul.append(node("li",row));
  return box;
}
function render(result){
  canRelease=result.canRelease;
  $("engine").textContent=`${result.checkpoint.id} · In-browser SQLite · Synthetic data`;
  if(!result.mode){cards();return}
  selected=result.mode;results.set(selected,result);cards();
  $("outcome").dataset.state=result.reset?"reset":result.ok?"passed":"failed";
  $("outcome").textContent=result.reset?"Reset: restored the same checkpoint and kept the selected builds.":
    result.mode==="baseline"?`FAIL · Retrying the same batch produced ${result.issues.length} tickets instead of 1.`:
    result.mode==="fix"?"PASS · Same batch, 1 ticket and 2 findings. Release UAT is ready.":
    "PASS · The exact private-UAT fix and the new detail view pass together.";
  $("evidence-context").textContent=`${labels[selected]} · ${result.versionspec.processor} · ${result.versionspec.frontend}`;
  $("results").replaceChildren(
    list("Jira-style tickets",result.issues.map(r=>`${r.key} · ${r.summary}`)),
    list("Finding details",result.details.map(r=>`${r.asset} · ${r.bundle}${r.team?" · Owner: "+r.team:""}`)),
    list("Checks", result.reset?["Restored from the sealed checkpoint."]:
       [result.issues.length===1?"Retry is idempotent":"Duplicate ticket detected",
       `${result.details.length} findings in the detail view`,
       ...Object.entries(result.otherCounts).map(([m,n])=>`${labels[m]} unchanged: ${n} ticket(s)`)]));
  $("pins").textContent=`Checkpoint  ${result.checkpoint.id} · ${result.checkpoint.fingerprint}\nPreprocessor ${result.builds.processor}\nDetail view  ${result.builds.frontend}`;
}
function fail(message) {
  clearTimeout(timer);
  busy=false;ready=false;controls();
  $("outcome").textContent=message;
  $("outcome").dataset.state="failed";
}
try{
  const worker=new Worker("./jira-worker.js");
  let id=0;
  const act=(action,mode)=>{
    if(busy)return;
    busy=true;controls();
    worker.postMessage({id:++id,action,mode});
    timer=setTimeout(()=>{worker.terminate();fail("The browser database did not respond. Reload to try again.")},15000);
  };
  worker.onmessage=({data})=>{
    if(data.id!==id)return;
    clearTimeout(timer);busy=false;
    if(data.error) {fail(data.error);return}
    ready=true;render(data);controls();
  };
  worker.onerror=event=>{event.preventDefault();fail("Could not start the browser database. Reload to try again.")};
  for(const mode of modes) $(mode).onclick=()=>act("run",mode);
  $("reset").onclick=()=>act("reset",selected);
  act("boot");
}catch{fail("This browser could not start the demo worker.")}
