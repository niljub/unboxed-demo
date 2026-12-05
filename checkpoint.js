"use strict";
if (["#postgres","#rehearsal"].includes(location.hash)) {
  location.replace("./run-lab.html"+location.hash);
} else {
  const $ = id => document.getElementById(id);
  const original = Object.freeze([
    Object.freeze({id:"CP-021",label:"Latest · CP-021",api:"v1.4.2",orders:4,total:120,config:"rules v3",batch:30}),
    Object.freeze({id:"CP-020",label:"Previous · CP-020",api:"v1.4.1",orders:3,total:95,config:"rules v2",batch:25}),
  ]);
  let catalog=[...original], forks=[], events=[], evidence=null, jobsResult=null;
  function element(tag,text,cls) {
    const node=document.createElement(tag);
    if(text!==undefined)node.textContent=text;
    if(cls)node.className=cls;
    return node;
  }
  function entry(name,value) {
    const cell=element("div");
    cell.append(element("span",name),element("strong",value));
    return cell;
  }
  function action(name,handle) {
    const node=element("button",name,"button small outline");
    node.type="button";node.onclick=handle;return node;
  }
  function report(message) {
    events.unshift(message);events=events.slice(0,12);
    $("status").textContent=message;
  }
  function option(label,value) {
    const node=element("option",label);node.value=value;return node;
  }
  const baseline = () => catalog.find(c=>c.id===$("checkpoint").value) || catalog[0];
  const parentOf = fork => catalog.find(c=>c.id===fork.checkpoint);
  const view = state => ({orders:state.orders,total:state.total,config:state.config});
  const equal = (a,b) => a.orders===b.orders&&a.total===b.total&&a.config===b.config;
  const summary = v => v.orders+" orders · "+v.total+" credits";
  function create() {
    if(forks.length>=2)return;
    const c=baseline(), id=["Fork A","Fork B"].find(name=>!forks.some(f=>f.id===name));
    forks.push({id,checkpoint:c.id,...view(c),applied:false});
    report(id+" created from "+c.id+".");
    evidence=null;
    render(id);
    if(forks.length===2)$("target").focus();
  }
  function resetFork(fork) {
    const source=parentOf(fork);
    Object.assign(fork,view(source),{applied:false});
    evidence=null;jobsResult=null;report(fork.id+" reset to "+source.id+".");render(fork.id);
    $("target").focus();
  }
  function remove(fork) {
    forks=forks.filter(f=>f.id!==fork.id);
    evidence=null;jobsResult=null;report(fork.id+" was deleted.");render();$("fork").focus();
  }
  function render(preferred) {
    const cp=baseline(), selected=preferred||$("target").value;
    $("checkpoint-details").replaceChildren(entry("Application",cp.api),entry("PostgreSQL",cp.orders+" orders"),entry("Configuration",cp.config));
    $("fork").disabled=forks.length>=2;
    $("fork-count").textContent=forks.length+" / 2";
    $("target").replaceChildren(...(forks.length?forks.map(f=>option(f.id+" · "+f.checkpoint,f.id)):[option("Create a fork first","")]));
    if(forks.some(f=>f.id===selected))$("target").value=selected;
    $("target").disabled=!forks.length;$("run").disabled=!forks.length;
    $("job-note").textContent=$("job").value==="batch"?"Adds one fictional order through the simulated API. Replays are idempotent until reset.":"Reads the order totals and configuration without changing the fork.";
    if(!forks.length)$("forks").replaceChildren(element("div","No forks yet. Create a writable copy above.","fork-empty"));
    else $("forks").replaceChildren(...forks.map(f=>{
      const card=element("article",undefined,"fork-card");
      const top=element("div",undefined,"fork-top");
      top.append(element("h3",f.id),element("span",f.checkpoint,"tag"));
      const tools=element("div",undefined,"actions");
      tools.append(action("Reset "+f.id.toLowerCase(),()=>resetFork(f)),action("Delete "+f.id.toLowerCase(),()=>remove(f)));
      card.append(top,element("p",summary(f),"fine"),element("p",parentOf(f).api+" · "+f.config,"fine"),tools);return card;
    }));
    renderProgress();
    renderEvidence();
    $("events").replaceChildren(...(events.length?events:["No activity yet."]).map(x=>element("li",x)));
  }
  function renderProgress() {
    const pair = forks.length===2 && forks[0].checkpoint===forks[1].checkpoint;
    $("route-fork").dataset.state=pair?"ready":"";
    $("route-fork").querySelector("span").textContent=pair?"Both forks ready":forks.length===2?"Match checkpoints":"Make two forks";
    $("route-run").dataset.state=evidence?"ready":"";
    $("route-run").querySelector("span").textContent=evidence?"Replay completed":"Replay a job";
    $("route-verify").dataset.state=evidence?.verified?"verified":"";
    $("route-verify").querySelector("span").textContent=evidence?.verified?"Isolation verified":"Check isolation";
  }
  function evidenceCell(title,state,change,kind="") {
    const cell=entry(title,summary(state));
    if(kind)cell.dataset.outcome=kind;
    if(change)cell.append(element("small",change,"delta-label"));
    return cell;
  }
  function renderEvidence() {
    const cp=evidence?catalog.find(c=>c.id===evidence.checkpoint):baseline();
    const label=$("proof-label");
    label.className="tag"+(evidence?.verified?" is-verified":"");
    label.textContent=evidence?.verified?"VERIFIED IN DEMO":"WAITING";
    $("proof-note").textContent=evidence
      ? evidence.verified
        ? "The write changed "+evidence.target+" only. "+evidence.peer+" and "+cp.id+" stayed unchanged."
        : "One fork changed. Create two forks from the same checkpoint and replay on one to verify isolation."
      : "Create two forks from one checkpoint, then replay the batch on just one.";
    const rows = forks.map(f=>{
      if(f.id===evidence?.target) {
        const {orders,credits}=evidence.delta;
        return evidenceCell(f.id+" · "+f.checkpoint,f,"+"+orders+" order · +"+credits+" credits","changed");
      }
      if(evidence?.verified && f.id===evidence.peer) {
        return evidenceCell(f.id+" · "+f.checkpoint,f,"No change in this run","untouched");
      }
      return evidenceCell(f.id+" · "+f.checkpoint,f,"");
    });
    $("comparison").replaceChildren(evidenceCell(cp.id+" · baseline",cp,"Read-only","untouched"),...rows);
    $("job-result").hidden=!jobsResult;
    if(jobsResult)$("job-result").replaceChildren(element("h3",jobsResult.title),element("p",jobsResult.note,"fine"));
  }
  function renderCatalog(id) {
    $("checkpoint").replaceChildren(...catalog.map(c=>option(c.label,c.id)));
    $("checkpoint").value=id;
    $("capture").disabled=catalog.some(c=>c.id==="CP-022");
  }
  renderCatalog(catalog[0].id);
  $("capture").onclick=()=>{
    if($("capture").disabled)return;
    const sampled=Object.freeze({id:"CP-022",label:"Just captured · CP-022",api:"v1.5.0",orders:5,total:180,config:"rules v4",batch:25});
    catalog=[sampled,...catalog];renderCatalog(sampled.id);
    evidence=null;report(sampled.id+" published. Existing forks still use their original checkpoints.");
    render();$("checkpoint").focus();
  };
  $("checkpoint").onchange=()=>{evidence=null;render();};
  $("job").onchange=()=>render();
  $("fork").onclick=create;
  $("run-form").onsubmit=e=>{
    e.preventDefault();
    const target=forks.find(f=>f.id===$("target").value);if(!target)return;
    const cp=parentOf(target), peer=forks.find(f=>f.id!==target.id&&f.checkpoint===cp.id);
    if($("job").value==="inspect") {
      jobsResult={title:"Environment check completed",note:target.id+": "+summary(target)+" · "+target.config+"."};
    } else if(target.applied) {
      jobsResult={title:"Batch already applied",note:"No additional order was added. Reset "+target.id+" to replay it again."};
    } else {
      const start=view(target), saved=view(cp), other=peer&&view(peer);
      target.orders++;target.total+=cp.batch;target.applied=true;
      const verified=Boolean(peer&&equal(other,peer)&&equal(saved,cp)&&!equal(start,target));
      evidence={checkpoint:cp.id,target:target.id,peer:peer?.id,verified,delta:{orders:target.orders-start.orders,credits:target.total-start.total}};
      jobsResult={title:"Batch replay completed",note:target.id+": "+summary(start)+" → "+summary(target)+"."};
    }
    report(jobsResult.title+" on "+target.id+".");render(target.id);
  };
  $("reset-demo").onclick=()=>{
    forks=[];events=[];evidence=null;jobsResult=null;
    catalog=[...original];renderCatalog(catalog[0].id);$("job").value="batch";render();
    $("status").textContent="Demo reset.";
  };
  render();
}
