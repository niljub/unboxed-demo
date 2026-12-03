"use strict";
const $=id=>document.getElementById(id);
const catalog={
  regression:{name:"Service regression",image:"registry.example/ci/regression:1",branch:"main",optional:true,steps:["Using approved execution template","Resolving synthetic source revision","Preparing offline, read-only workspace","Running regression suite: 14 checks","All 14 checks passed · exit 0"]},
  validation:{name:"Data validation",image:"registry.example/ci/validation:1",branch:"stable",optional:false,steps:["Using locked template revision","Preparing synthetic input snapshot","Checking example data schema","Validating 30 fictional records","All 30 records accepted · exit 0"]}
};
const notes={developer:"Developers launch approved templates and can inspect or cancel only their own runs.",operator:"Operators can inspect every run, launch or cancel work, and review the audit trail.",viewer:"Viewers can inspect run metadata. They cannot launch or cancel jobs, read logs, or see audit events."};
let role,selected,runs,events,sequence;
const timers=new Map();
const el=(tag,text,className)=>{const item=document.createElement(tag);if(text!==undefined)item.textContent=text;if(className)item.className=className;return item;};
const done=run=>!["queued","running"].includes(run.state);
const canRead=run=>role==="operator"||(role==="developer"&&run.owner==="developer");
const visible=run=>role!=="developer"||run.owner==="developer";
const feedback=msg=>{$("feedback").textContent=msg;};
function addLog(run,line){run.logs.push("[T+"+String(run.logs.length).padStart(2,"0")+"s] "+line);}
function addEvent(run,actor,action){events.unshift({actor,action,id:run.id});}
function badge(node,run){node.textContent=run.state;node.dataset.status=run.state;}
function updateTemplate(){
  const item=catalog[$("template").value];
  $("branch-field").hidden=!item.optional;
  $("branch").value="";
  $("branch").placeholder=item.branch;
  $("template-note").textContent=item.optional?"The operator allows a first-repository branch override. Image and command stay fixed.":"Locked template. The configured branch and execution settings cannot be overridden.";
}
function render(){
  $("role-note").textContent=notes[role];
  $("launch").hidden=role==="viewer";
  $("audit").hidden=role!=="operator";
  const list=runs.filter(visible);
  if(!list.some(run=>run.id===selected))selected=list[0]?.id||"";
  const lastFocus=document.activeElement?.dataset.runId;
  $("run-count").textContent=list.length+" visible";
  $("runs").replaceChildren(...list.map(run=>{
    const row=el("li"), button=el("button",undefined,"run"), label=el("span"), stat=el("span",undefined,"badge");
    button.type="button";button.dataset.runId=run.id;button.setAttribute("aria-pressed",String(run.id===selected));
    label.append(el("span",catalog[run.template].name,"run-title"),el("span",run.id+" · "+run.branch,"run-sub"));
    badge(stat,run);button.append(label,stat);
    button.addEventListener("click",()=>{selected=run.id;feedback("");render();});
    row.append(button);return row;
  }));
  if(!list.length)$("runs").append(el("li","No runs for this role yet.","muted"));
  else if(lastFocus)Array.from($("runs").querySelectorAll("button")).find(x=>x.dataset.runId===lastFocus)?.focus({preventScroll:true});
  const run=list.find(item=>item.id===selected);
  $("detail").hidden=!run;$("empty").hidden=!!run;$("state").hidden=!run;
  $("detail-title").textContent=run?catalog[run.template].name:"Run detail";
  if(run){
    badge($("state"),run);
    const labels=[["Run ID",run.id],["Owner",run.owner],["Branch",run.branch],["Image",catalog[run.template].image],["Exit code",run.state==="succeeded"?"0":"—"]];
    $("metadata").replaceChildren(...labels.flatMap(([label,value])=>[el("dt",label),el("dd",value)]));
    const read=canRead(run);
    $("cancel").hidden=!read||done(run);
    $("logs-pane").hidden=!read;
    $("logs-locked").hidden=read;
    $("stream").textContent=done(run)?"Simulation complete":"Streaming fixture output…";
    const pre=$("logs");
    const follow=pre.scrollHeight-pre.scrollTop-pre.clientHeight<45;
    pre.textContent=read?run.logs.join("\n"):"";
    if(follow)pre.scrollTop=pre.scrollHeight;
  }else $("logs").textContent="";
  $("audit-events").replaceChildren(...(role==="operator"?events.map(event=>{
    const tr=el("tr");tr.append(el("td",event.actor),el("td",event.action),el("td",event.id));return tr;
  }):[]));
}
function reset(){
  timers.forEach(clearInterval);timers.clear();
  role="developer";$("role").value=role;$("template").value="regression";
  runs=[
    {id:"demo-002",owner:"developer",template:"regression",branch:"main",state:"succeeded",logs:["[T+00s] Synthetic workspace ready","[T+01s] All 14 checks passed · exit 0"]},
    {id:"demo-001",owner:"operator",template:"validation",branch:"stable",state:"succeeded",logs:["[T+00s] Loaded fictional records","[T+01s] All 30 records accepted · exit 0"]}
  ];
  events=runs.flatMap(run=>[{actor:"system",action:"succeeded",id:run.id},{actor:run.owner,action:"queued",id:run.id}]);
  sequence=2;selected=runs[0].id;feedback("");updateTemplate();render();
}
function launch(event){
  event.preventDefault();
  if(role==="viewer")return;
  const template=$("template").value,spec=catalog[template];
  if(!spec)return;
  const branch=spec.optional?$("branch").value.trim()||spec.branch:spec.branch;
  if(!/^[A-Za-z0-9][A-Za-z0-9._/-]{0,127}$/.test(branch)||branch.includes("..")||branch.split("/").some(part=>!part||part.startsWith(".")||part.endsWith(".")||part.endsWith(".lock"))){
    feedback("Choose a valid branch name, for example feature/catalog.");$("branch").focus();return;
  }
  if(runs.length>=25){feedback("Demo history is full. Reset to run another simulation.");return;}
  const run={id:"demo-"+String(++sequence).padStart(3,"0"),owner:role,template,branch,state:"queued",logs:[]};
  addLog(run,"Run accepted · "+branch);addEvent(run,role,"queued");
  runs.unshift(run);selected=run.id;feedback("Queued "+run.id+".");
  let step=-1;
  timers.set(run.id,setInterval(()=>{
    if(step===-1){run.state="running";addEvent(run,"system","running");}
    else if(step<spec.steps.length)addLog(run,spec.steps[step]);
    if(step===spec.steps.length-1){
      run.state="succeeded";addEvent(run,"system","succeeded");clearInterval(timers.get(run.id));timers.delete(run.id);
      if(selected===run.id)feedback(run.id+" finished successfully.");
    }
    step++;render();
  },650));
  render();
}
$("request").addEventListener("submit",launch);
$("template").addEventListener("change",()=>{feedback("");updateTemplate();});
$("role").addEventListener("change",()=>{role=$("role").value;feedback("");render();});
$("cancel").addEventListener("click",()=>{
  const run=runs.find(item=>item.id===selected);
  if(!run||!canRead(run)||done(run))return;
  clearInterval(timers.get(run.id));timers.delete(run.id);
  run.state="cancelled";addLog(run,"Run cancelled · simulation stopped");addEvent(run,role,"cancelled");feedback(run.id+" cancelled.");render();
});
$("reset").addEventListener("click",()=>{reset();feedback("Playground reset.");});
reset();
