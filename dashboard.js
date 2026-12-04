"use strict";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const title=v=>String(v).replaceAll("_"," ").replaceAll("-"," ").replace(/^\w/,c=>c.toUpperCase());
const badge=v=>'<span class="badge '+esc(v.replaceAll("_","-"))+'">'+esc(title(v))+'</span>';
const users={developer:"Alex Chen",operator:"Morgan Weber",observer:"Casey Patel"};
const pages={overview:"Overview",runs:"Runs",templates:"Run templates",approvals:"Approvals",datasets:"Datasets",policies:"Policies",runners:"Runners",audit:"Audit trail"};
const templates=[
 {id:"quick-replay",name:"Quick replay",desc:"Reproduce the order-processing defect without approval.",dataset:"synthetic-orders",runner:"pilot-podman",cpu:1000,mem:256,timeout:30,approval:false,available:true,mode:["baseline","patched"]},
 {id:"incident-replay",name:"Incident replay",desc:"Ticketed defect reproduction with independent operator approval.",dataset:"synthetic-orders",runner:"pilot-podman",cpu:1000,mem:256,timeout:30,approval:true,available:true,mode:["baseline","patched"]},
 {id:"migration-rehearsal",name:"Database migration rehearsal",desc:"Validate schema changes against a disposable masked clone.",dataset:"masked-orders",runner:"database-pool",cpu:2000,mem:4096,timeout:1800,approval:true,available:false,mode:["up","down"]},
 {id:"batch-replay",name:"Batch replay",desc:"Replay a sanitized event sample without production writes.",dataset:"masked-events",runner:"database-pool",cpu:2000,mem:2048,timeout:900,approval:true,available:false,mode:["validate","replay"]}
];
templates.splice(2,0,{id:"postgres-branch",name:"Postgres branch",desc:"Test a trusted revision using a private, disposable PostgreSQL database.",dataset:"synthetic-orders",runner:"pilot-podman",cpu:1000,mem:384,timeout:60,approval:false,available:true,mode:["baseline","patched"]});
const PG="postgres-branch", RELEASE="release-rehearsal";
templates.splice(3,0,{id:RELEASE,name:"Release rehearsal",desc:"Compare existing and candidate app behavior after a migration using the same synthetic fixture.",dataset:"synthetic-orders",runner:"pilot-podman",cpu:1000,mem:384,timeout:100,approval:false,available:true,mode:["compare"]});
const revisionFor=mode=>mode==="baseline"?"demo-baseline":"demo-candidate";
const datasets=[
 {id:"synthetic-orders",name:"Synthetic order events",class:"synthetic",snapshot:"orders-fixture-v1",size:"4 fictional records",access:"readOnly",desc:"Deterministic null and duplicate order fixture baked into the pilot image.",available:true},
 {id:"masked-orders",name:"Orders database snapshot",class:"masked",snapshot:"orders-example-001",size:"32 GiB · illustrative",access:"disposableClone",desc:"Proposed masked PostgreSQL snapshot; no real data attached.",available:false},
 {id:"masked-events",name:"Sanitized event sample",class:"masked",snapshot:"events-example-001",size:"256 MiB · illustrative",access:"readOnly",desc:"Proposed scrubbed input events for batch processing.",available:false}
];
const policies=[
 {id:"engineer-allow",effect:"allow",desc:"Developers and operators may request synthetic pilot workloads.",spec:"effect: allow\nmatch:\n  groups: [developers, operators]\n  classifications: [synthetic]"},
 {id:"incident-approval",effect:"requireApproval",desc:"Incident replays require an independent operator.",spec:"effect: requireApproval\nmatch:\n  runs: [incident-replay]\napproverGroups: [operators]"},
 {id:"suspended-deny",effect:"deny",desc:"Explicit denial overrides every allow.",spec:"effect: deny\nmatch:\n  groups: [suspended]"},
 {id:"masked-approval",effect:"requireApproval",desc:"Future policy: masked data requires data-owner approval.",spec:"effect: requireApproval\nmatch:\n  classifications: [masked]\napproverGroups: [data-owners, operators]",future:true}
];
const runners=[
 {id:"pilot-podman",name:"Local Podman runner",status:"online",backend:"Rootless Podman",cpu:2000,mem:1024,timeout:120,class:"synthetic",available:true},
 {id:"database-pool",name:"Database isolation pool",status:"planned",backend:"Kubernetes / VM",cpu:4000,mem:8192,timeout:3600,class:"masked",available:false}
];
const stamp=()=>Date.now();
const formatTime=ts=>new Date(ts).toLocaleString(undefined,{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
const timeOnly=ts=>new Date(ts).toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit",second:"2-digit"});
const tBy=id=>templates.find(x=>x.id===id);
const dBy=id=>datasets.find(x=>x.id===id);
const active=r=>["queued","running","pending_approval"].includes(r.status);
let role="developer",page="overview",selected=null,tab="logs",query="",filter="all",seq=0,runs=[],timers=new Map(),toastTimer;
const visible=r=>role==="operator"||r.owner===role;
const ownRuns=()=>runs.filter(visible);
const canSubmit=()=>role!=="observer";
function event(r,actor,action,detail=""){r.audit.push({at:stamp(),actor,action,detail});}
function log(r,text){r.logs.push({at:stamp(),text});}
const comparison=()=>({contract:"orders-summary-v1",baseline:{total:65,rows:4,uniqueIds:false},candidate:{total:40,rows:3,uniqueIds:true},verdict:"Fix verified"});
function fixture(mode,template){if(template===RELEASE)return [
 "Two fresh PostgreSQL databases created from orders-fixture-v1 (simulated)",
 "Baseline GET /orders/summary: total 65 · 4 rows · unique IDs not enforced",
 "Candidate migration applied: historic duplicates removed; unique constraint added",
 "Candidate GET /orders/summary: total 40 · 3 rows · unique IDs enforced"
 ];if(template===PG)return [
  "Trusted revision: "+revisionFor(mode)+" (simulated)",
  "Synthetic fixture orders-fixture-v1 loaded: 4 rows",
  "New writable PostgreSQL branch ready · no exposed port",
  mode==="baseline"?"Computed total: 65; expected: 40":"Computed total: 40; expected: 40",
  mode==="baseline"?"INCIDENT REPRODUCED: regression total differs":"Regression passed against the disposable PostgreSQL branch"
 ];return mode==="baseline"?["Fixture orders-fixture-v1 loaded: 4 events","INCIDENT REPRODUCED: null amount cannot be aggregated"]:["Fixture orders-fixture-v1 loaded: 4 events","Null amount normalized to zero: A-101","Duplicate ignored: A-100","Computed total: 40; expected total: 40","Regression passed: null and duplicate handling"];}
function seed(){
 timers.forEach(clearInterval);timers.clear();seq=45;const n=stamp();runs=[];
 const records=[["UBX-045","incident-replay","developer","baseline","pending_approval",0.15],["UBX-044",PG,"developer","patched","succeeded",1.3],["UBX-043","incident-replay","developer","baseline","failed",2.4],["UBX-042","quick-replay","operator","patched","succeeded",3],["UBX-041","quick-replay","developer","patched","succeeded",25],["UBX-040","quick-replay","developer","baseline","failed",49],["UBX-039","quick-replay","operator","patched","succeeded",73],["UBX-038","quick-replay","developer","patched","succeeded",96],["UBX-037","quick-replay","developer","patched","cancelled",120]];
 for(const [id,template,owner,mode,status,age] of records){
  const created=n-age*3600000,required=tBy(template).approval;
  const r={id,template,owner,mode,ticket:required?"INC-1234":"",status,created,updated:created+3500,logs:[],audit:[],cleanup:status==="pending_approval"?"not_started":"cleaned",exit:status==="succeeded"?0:status==="failed"?1:null};
  r.audit.push({at:created,actor:users[owner],action:"requested",detail:template},{at:created+100,actor:"system",action:required?"pending_approval":"queued",detail:"Policy matched"});
  if(status!=="pending_approval"){if(required)r.audit.push({at:created+200,actor:users.operator,action:"approved",detail:"Independent approval"});r.audit.push({at:created+300,actor:"system",action:"running",detail:"pilot-podman"});r.logs=(status==="cancelled"?["Cancelled by requester"]:fixture(mode,template)).map((text,i)=>({at:created+400+i*400,text}));r.audit.push({at:created+3000,actor:"system",action:status,detail:""},{at:created+3500,actor:"system",action:"cleanup_cleaned",detail:"Container removed"});}
  runs.push(r);
 }
}
function notify(text){$("toast").textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").textContent="",3500);}
function button(text,action,value="",cls="ghost",disabled=false){return '<button class="'+cls+'" data-action="'+esc(action)+'" data-value="'+esc(value)+'"'+(disabled?" disabled":"")+'>'+esc(text)+'</button>';}
function head(name,desc,action=""){return '<div class="pagehead"><div><div class="eyebrow">UNBOXED / '+esc(name.toUpperCase())+'</div><h1>'+esc(name)+'</h1><p>'+esc(desc)+'</p></div><div class="actions">'+action+'</div></div>';}
function panel(name,desc,body,action=""){return '<section class="panel"><div class="panel-head"><div><h2>'+esc(name)+'</h2>'+(desc?'<p>'+esc(desc)+'</p>':"")+'</div>'+action+'</div>'+body+'</section>';}
function meta(items){return '<div class="meta">'+items.map(([k,v])=>'<div><small>'+esc(k)+'</small><strong>'+esc(v)+'</strong></div>').join("")+'</div>';}
function runTable(list){return '<div class="tablewrap"><table class="phone-cards run-table" role="table"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Run / template</th><th scope="col" role="columnheader">Status</th><th scope="col" role="columnheader">Requester</th><th scope="col" role="columnheader">Created</th><th scope="col" role="columnheader">Cleanup</th></tr></thead><tbody role="rowgroup">'+list.map(r=>'<tr role="row"><td role="cell">'+button(r.id,"detail",r.id,"link")+'<small>'+esc(tBy(r.template).name+" · "+r.mode)+'</small></td><td role="cell">'+badge(r.status)+'</td><td role="cell" data-label="Requester">'+esc(users[r.owner])+'</td><td role="cell" data-label="Created">'+esc(formatTime(r.created))+'</td><td role="cell" data-label="Cleanup">'+badge(r.cleanup)+'</td></tr>').join("")+'</tbody></table>'+(list.length?"":'<div class="empty">No runs match your view.</div>')+'</div>';}
function stat(label,value,foot,good=false){return '<div class="stat"><small>'+esc(label)+'</small><strong class="'+(good?"good":"")+'">'+esc(value)+'</strong><div class="foot">'+esc(foot)+'</div></div>';}
function eventsList(items){return '<div class="timeline">'+items.map(a=>'<div class="event"><i></i><div><p>'+esc(title(a.action))+' · '+esc(a.actor)+'</p><small>'+esc((a.run?a.run+" · ":"")+a.detail)+'</small></div><small>'+esc(timeOnly(a.at))+'</small></div>').join("")+(items.length?"":'<div class="empty">No visible events.</div>')+'</div>';}
function allEvents(list){return list.flatMap(r=>r.audit.map(a=>({...a,run:r.id}))).sort((a,b)=>b.at-a.at);}
function overview(){
 const rr=ownRuns(),finished=rr.filter(r=>["failed","succeeded"].includes(r.status)),ok=finished.filter(r=>r.status==="succeeded").length;
 const counts=["succeeded","failed","pending_approval","running","queued","cancelled"].map(s=>[s,rr.filter(r=>r.status===s).length]);
 const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return {label:d.toLocaleDateString(undefined,{weekday:"short"}),count:rr.filter(r=>new Date(r.created).toDateString()===d.toDateString()).length};});
 const max=Math.max(1,...days.map(d=>d.count));
 const metrics='<div class="stats">'+stat("Visible runs",rr.length,"All demo history")+stat("Success rate",finished.length?Math.round(ok/finished.length*100)+"%":"—","Completed executions",true)+stat("Awaiting approval",rr.filter(r=>r.status==="pending_approval").length,"Independent review")+stat("Running now",rr.filter(r=>r.status==="running").length,"Synthetic execution")+'</div>';
 const trend='<div class="panel-body"><div class="chart">'+days.map(d=>'<div><small>'+d.count+'</small><i style="height:'+Math.max(3,Math.round(d.count/max*95))+'px"></i><small>'+esc(d.label)+'</small></div>').join("")+'</div><p class="note">Run requests by day · visible demo history</p></div>';
 const outcomes='<div class="panel-body">'+counts.map(([s,c])=>'<div class="bar-row"><span>'+esc(title(s))+'</span><div class="track"><i style="width:'+Math.round(c/Math.max(1,rr.length)*100)+'%"></i></div><b>'+c+'</b></div>').join("")+'</div>';
 const runnerBody='<div class="panel-body">'+runners.map(r=>'<div class="runner-line"><div><b>'+esc(r.name)+'</b><br><small>'+esc(r.backend)+'</small></div>'+badge(r.status)+'</div>').join("")+'<p class="note">Illustrative inventory · no live telemetry.</p></div>';
 const latest=panel("Recent runs","Latest execution requests",runTable(rr.slice(0,5)),button("View all runs →","navigate","runs"));
 const pgIntro='<section class="pg-intro" aria-label="Release rehearsal quick start"><div><p class="eyebrow">START HERE / BROWSER SIMULATION</p><h2>Does the change work with existing data?</h2><p>Compare baseline and candidate in one run. See whether the migration and application check pass, without a shared staging database.</p></div><div class="actions">'+button("Try a release rehearsal","new",RELEASE,"primary",!canSubmit())+'<a href="./manifests.html" class="pg-link">See compact YAML</a></div></section>';
 return head("Overview","Run tests without sharing a database.",button("+ New run","new","","ghost",!canSubmit()))+pgIntro+'<div class="overview-surface"><div class="overview-metrics">'+metrics+'</div><div class="overview-latest">'+latest+'</div><div class="overview-charts split">'+panel("Execution activity","Last 7 days",trend)+panel("Run outcomes","Visible request distribution",outcomes)+'</div></div><div class="split">'+panel("Recent activity","Visible audit events",'<div class="panel-body">'+eventsList(allEvents(rr).slice(0,5))+'</div>')+panel("Runner health","Execution infrastructure",runnerBody,button("View runners","navigate","runners"))+'</div>';
}
function runsPage(){
 const rr=ownRuns().filter(r=>(filter==="all"||r.status===filter)&&[r.id,r.template,r.mode,users[r.owner],r.ticket].join(" ").toLowerCase().includes(query.toLowerCase()));
 const controls='<div class="filters"><label class="sr" for="search">Search runs</label><input id="search" placeholder="Search runs, tickets, users…" value="'+esc(query)+'"><label class="sr" for="status-filter">Status</label><select id="status-filter">'+["all","running","queued","pending_approval","succeeded","failed","cancelled"].map(s=>'<option value="'+s+'"'+(filter===s?" selected":"")+'>'+esc(title(s))+'</option>').join("")+'</select></div>';
 return head("Runs","Inspect execution history and trace every policy decision.",button("+ New run","new","","primary",!canSubmit()))+panel("Execution history",rr.length+" matching requests",runTable(rr),controls);
}
const pgCatalogYaml=`version: 1

runDefaults:
  image: localhost/unboxed-pilot@sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa
  dataset: synthetic-orders
  runner: pilot-podman
  parameters: {mode: [baseline, patched]}

runs:
  release-rehearsal:
    command: [/usr/local/bin/python, /app/release_rehearsal.py]
    parameters: {}
    resources: {cpuMillis: 1000, memoryMiB: 384, timeoutSeconds: 100}
  postgres-branch:
    command: [/usr/local/bin/python, /app/postgres_branch.py]
    resources: {cpuMillis: 1000, memoryMiB: 384, timeoutSeconds: 60}

datasets:
  synthetic-orders:
    classification: synthetic
    snapshotId: orders-fixture-v1
    access: readOnly

runners:
  pilot-podman:
    backend: podman
    classifications: [synthetic]
    limits: {cpuMillis: 2000, memoryMiB: 1024, timeoutSeconds: 120}

policies:
  engineer-allow:
    effect: allow
    match: {groups: [developers, operators], classifications: [synthetic]}
`;
function templateYaml(t){if(t.id===PG||t.id===RELEASE)return pgCatalogYaml;return "apiVersion: unboxed.io/v1alpha1\nkind: RunTemplate\nmetadata:\n  name: "+t.id+"\nspec:\n  image: localhost/unboxed-pilot@sha256:"+"a".repeat(64)+"\n  command: [\"/usr/local/bin/python\", \"/app/"+(t.id===PG?"postgres_branch.py":"replay.py")+"\"]\n  dataset: "+t.dataset+"\n  runner: "+t.runner+"\n  network: none\n  resources:\n    cpuMillis: "+t.cpu+"\n    memoryMiB: "+t.mem+"\n    timeoutSeconds: "+t.timeout+"\n  parameters:\n    mode: ["+t.mode.join(", ")+"]\n  ticketRequired: "+t.approval;}
function yaml(kind,id,spec){return "apiVersion: unboxed.io/v1alpha1\nkind: "+kind+"\nmetadata:\n  name: "+id+"\nspec:\n"+spec.split("\n").map(x=>"  "+x).join("\n");}
function resourceCard(label,name,desc,details,actions){return '<article class="resource"><div class="tag">'+label+'</div><h3>'+esc(name)+'</h3><p>'+esc(desc)+'</p>'+details+'<div class="actions">'+actions+'</div></article>';}
function templatePage(){return head("Run templates","Operator-owned execution definitions, versioned in Git.")+'<div class="notice">Release rehearsals and PostgreSQL branch tests use synthetic data and need no approval; the ticketed replay shows the optional approval path.</div><div class="cards">'+templates.map(t=>resourceCard(badge(t.available?"allowed":"planned"),t.name,t.desc,meta([["Template",t.id],["Dataset",t.dataset],["Runner",t.runner],["Approval",t.approval?"Required":"Not required"],["CPU / RAM",t.cpu/1000+" vCPU / "+t.mem+" MiB"],["Timeout",t.timeout+"s"]]),button("View YAML","yaml-template",t.id)+button("Request run","new",t.id,"primary",!t.available||!canSubmit()))).join("")+'</div>';}
function approvalPage(){const rr=ownRuns().filter(r=>r.status==="pending_approval");return head("Approvals","Independent reviews before a workload can be executed.")+'<div class="notice">'+(role==="operator"?"Review the exact plan before approving. Self-approval is not permitted.":"Switch to Morgan · Operator to review requests from Alex.")+'</div>'+panel("Pending requests",rr.length+" awaiting approval",'<div class="tablewrap"><table class="phone-cards approvals-table" role="table"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Run</th><th scope="col" role="columnheader">Requester</th><th scope="col" role="columnheader">Ticket</th><th scope="col" role="columnheader">Template</th><th scope="col" role="columnheader">Action</th></tr></thead><tbody role="rowgroup">'+rr.map(r=>'<tr role="row"><td role="cell">'+button(r.id,"detail",r.id,"link")+'</td><td role="cell" data-label="Requester">'+esc(users[r.owner])+'</td><td role="cell" data-label="Ticket">'+esc(r.ticket)+'</td><td role="cell" data-label="Template">'+esc(r.template)+'</td><td role="cell"><div class="actions">'+button("Review","detail",r.id)+button("Approve","approve",r.id,"primary",role!=="operator"||r.owner===role)+'</div></td></tr>').join("")+'</tbody></table>'+(rr.length?"":'<div class="empty">No pending requests visible.</div>')+'</div>');}
function datasetPage(){return head("Datasets","Controlled data sources and snapshot provenance.")+'<div class="cards">'+datasets.map(d=>resourceCard(badge(d.available?"allowed":"planned"),d.name,d.desc,meta([["Classification",d.class],["Snapshot",d.snapshot],["Size",d.size],["Access",d.access]]),button("View YAML","yaml-dataset",d.id))).join("")+'</div>';}
function policyPage(){return head("Policies","Default-deny access, explicit permissions and approval requirements.")+'<div class="notice">Explicit deny wins. An approval requirement never grants access by itself. The public demo is a simulation, not an authorization boundary.</div><div class="cards">'+policies.map(p=>resourceCard(badge(p.effect.replace("requireApproval","require-approval"))+(p.future?' <span class="tag">PLANNED</span>':""),p.id,p.desc,meta([["Source","Protected Git catalog"],["Decision",p.effect]]),button("View YAML","yaml-policy",p.id))).join("")+'</div>';}
function runnerPage(){return head("Runners","Execution pools, resource envelopes and isolation boundaries.")+'<div class="notice">This is illustrative runner inventory. No real host connection or utilization telemetry is available in the public demo.</div><div class="cards">'+runners.map(r=>resourceCard(badge(r.status),r.name,r.backend,meta([["Runner ID",r.id],["Network","none"],["CPU limit",r.cpu/1000+" vCPU"],["Memory limit",r.mem+" MiB"],["Timeout",r.timeout+"s"],["Classification",r.class]]),button("View YAML","yaml-runner",r.id))).join("")+'</div>';}
function auditPage(){const ev=allEvents(ownRuns());return head("Audit trail","Review the visible request, approval, execution and cleanup history.",button("Export JSON","export-audit"))+panel("Audit events",ev.length+" events · sample workspace",'<div class="tablewrap"><table><thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Run</th><th>Detail</th></tr></thead><tbody>'+ev.map(a=>'<tr><td>'+esc(formatTime(a.at))+'</td><td>'+esc(a.actor)+'</td><td>'+esc(title(a.action))+'</td><td>'+button(a.run,"detail",a.run,"link")+'</td><td>'+esc(a.detail)+'</td></tr>').join("")+'</tbody></table>'+(ev.length?"":'<div class="empty">No events visible.</div>')+'</div>');}
function plan(r){const t=tBy(r.template);return {decision:t.approval?(r.audit.some(a=>a.action==="approved")?"allowed after independent approval":"approval_required"):"allowed by synthetic policy",template:r.template,requester:users[r.owner],ticket:r.ticket||null,parameters:r.template===RELEASE?{}:{mode:r.mode},...(r.template===PG?{revision:revisionFor(r.mode),database:"disposable writable PostgreSQL clone",fixtureAge:"not applicable (bundled synthetic fixture)"}:{}),image:"localhost/unboxed-pilot@sha256:"+"a".repeat(64),dataset:t.dataset,snapshot:dBy(t.dataset).snapshot,runner:t.runner,network:"none",resources:{cpuMillis:t.cpu,memoryMiB:t.mem,timeoutSeconds:t.timeout},approvalRequired:t.approval,simulation:true};}
function detailPage(){
 const r=runs.find(x=>x.id===selected&&visible(x));if(!r)return head("Run detail","This run is not visible to your current role.",button("Back to runs","navigate","runs"));
 const t=tBy(r.template),pg=r.template===PG,release=r.template===RELEASE,finished=!active(r),owned=r.owner===role&&canSubmit();
 const next=release&&finished&&owned?button("Run again","rerun",r.id,"primary"):pg&&finished&&owned?(r.mode==="baseline"&&r.status==="failed"?button("Try the candidate","candidate",r.id,"primary"):button("Run again","rerun",r.id,"primary")):"";
 const controls=next+button("Export evidence","export-run",r.id)+button("Cancel","cancel",r.id,"danger",!active(r))+((pg||release)?"":button("Approve","approve",r.id,"primary",role!=="operator"||r.owner===role||r.status!=="pending_approval"));
 const top='<div class="back">'+button("← All runs","navigate","runs","link")+'</div>'+head(r.id+" · "+t.name,"Requested by "+users[r.owner]+" · "+formatTime(r.created),controls);
 let body="";
 if(tab==="logs")body='<pre id="log-output">'+esc(r.logs.map(l=>"["+timeOnly(l.at)+"] "+l.text).join("\n")||"No execution output yet.")+'</pre><p class="note">Simulated output · '+(r.status==="running"?"receiving events":"not streaming")+'</p>';
 if(tab==="plan")body='<pre>'+esc(JSON.stringify(plan(r),null,2))+'</pre><p class="note">Illustrative resolved plan; image digest is a placeholder.</p>';
 if(tab==="audit")body=eventsList(r.audit);
 if(tab==="manifest")body='<div class="code-path">'+(pg||release?'catalog.yaml':'pilot/catalog/runs/'+esc(t.id)+'.yaml')+'</div><pre>'+esc(templateYaml(t))+'</pre>';
 const summary='<div class="stats">'+stat("Status",title(r.status),"Policy-controlled run")+stat(pg?"Revision":"Mode",title(r.mode),pg?"Trusted demo alias":t.id)+stat("Exit code",r.exit??"—","Container result")+stat("Cleanup",title(r.cleanup),"Resource reconciliation")+'</div>';
 const envelope=panel("Execution envelope","Resolved run configuration",'<div class="panel-body">'+meta([["Requester",users[r.owner]],["Dataset",t.dataset],["Runner",t.runner],["Network","Disabled"],["CPU / RAM",t.cpu/1000+" vCPU / "+t.mem+" MiB"],["Ticket",r.ticket||"Not required"],...(pg?[["Branch","Writable, per run"],["Fixture","Synthetic; no prod snapshot"]]:[])])+'</div>');
 const evidence=panel("Run evidence","Logs, policy plan and audit history",'<div class="tabs">'+[["logs","Output logs"],["plan","Resolved plan"],["audit","Audit timeline"],["manifest","YAML"]].map(([id,name])=>'<button class="'+(tab===id?"active":"")+'" data-action="tab" data-value="'+id+'">'+name+'</button>').join("")+'</div><div class="panel-body">'+body+'</div>');
 const report=release&&r.status==="succeeded"?panel("Fix verified","Simulated result · expected total 40, 3 rows, unique order IDs enforced.",
   '<div class="panel-body rehearsal-results"><article><h3>Baseline · Failed check</h3><p>Total 65 · 4 rows</p><p>Unique IDs not enforced</p></article><article><h3>Candidate · Passed</h3><p>Total 40 · 3 rows</p><p>Migration applied · unique IDs enforced</p></article><p class="note">Two separate databases · cleanup: cleaned</p></div>'):"";
 return top+report+summary+'<div class="detail-body"><div class="detail-evidence">'+evidence+'</div><div class="detail-envelope">'+envelope+'</div></div>';
}
function render(){
 $("breadcrumb").textContent=page==="detail"?"Run detail":pages[page];$("approval-count").textContent=ownRuns().filter(r=>r.status==="pending_approval").length||"";
 document.querySelectorAll("[data-page]").forEach(b=>{const on=b.dataset.page===page||(page==="detail"&&b.dataset.page==="runs");b.classList.toggle("active",on);if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
 $("more-toggle").classList.toggle("active",["templates","datasets","policies","runners","audit"].includes(page));
 const view=$("view"),focus=document.activeElement,wasSearch=focus?.id==="search",position=wasSearch?focus.selectionStart:null;
 const log=$("log-output"),follow=log&&log.scrollHeight-log.scrollTop-log.clientHeight<50,scroll=log?.scrollTop;
 view.innerHTML=({overview,runs:runsPage,templates:templatePage,approvals:approvalPage,datasets:datasetPage,policies:policyPage,runners:runnerPage,audit:auditPage,detail:detailPage}[page]||overview)();
 if(wasSearch&&$("search")){$("search").focus();$("search").setSelectionRange(position,position);}
 if($("log-output"))$("log-output").scrollTop=follow?$("log-output").scrollHeight:scroll||0;
}
function go(p){setMore(false);page=p;selected=null;tab="logs";query="";filter="all";render();$("content").focus({preventScroll:true});window.scrollTo(0,0);}
function showModal(kicker,name,content){$("modal-kicker").textContent=kicker;$("modal-title").textContent=name;$("modal-body").innerHTML=content;if(!$("modal").open)$("modal").showModal();}
function showYaml(kind,id){let content,path;
 if(kind==="template"){const t=tBy(id);if(!t)return;content=templateYaml(t);path=(t.id===PG||t.id===RELEASE)?"catalog.yaml":(t.available?"pilot/catalog/runs/":"examples/runs/")+id+".yaml";}
 if(kind==="dataset"){const d=dBy(id);if(!d)return;content=yaml("Dataset",id,"classification: "+d.class+"\nsnapshotId: "+d.snapshot+"\naccess: "+d.access);path="datasets/"+id+".yaml";}
 if(kind==="policy"){const p=policies.find(x=>x.id===id);if(!p)return;content=yaml("Policy",id,p.spec);path="policies/"+id+".yaml";}
 if(kind==="runner"){const r=runners.find(x=>x.id===id);if(!r)return;content=yaml("Runner",id,"backend: "+(r.available?"podman":"kubernetes")+"\nnetwork: none\nclassifications: ["+r.class+"]\nlimits:\n  cpuMillis: "+r.cpu+"\n  memoryMiB: "+r.mem+"\n  timeoutSeconds: "+r.timeout);path="runners/"+id+".yaml";}
 showModal("CONFIGURATION AS CODE",id,'<p class="code-path">'+esc(path)+'</p><pre id="yaml-content">'+esc(content)+'</pre><p class="note">Example manifest · placeholder image digests and planned resources are not executable.</p><div class="actions" style="margin-top:15px">'+button("Download YAML","download-yaml",(id===PG||id===RELEASE)?"catalog":id)+'</div>');
}
function openNew(id,mode){if(!canSubmit())return;const t=tBy(id)||templates[0];if(!t.available)return;
 showModal("RUN REQUEST","Request a run",'<form class="form" id="new-form"><label for="new-template">Approved template</label><select id="new-template">'+templates.filter(t=>t.available).map(x=>'<option value="'+x.id+'"'+(x.id===t.id?" selected":"")+'>'+esc(x.name)+'</option>').join("")+'</select><label for="new-mode">Implementation</label><select id="new-mode"><option value="baseline">Baseline — reproduce defect</option><option value="patched">Patched — verify correction</option></select><label for="new-ticket">Incident or change ticket</label><input id="new-ticket" placeholder="INC-1234" maxlength="80" value="'+(t.approval?"INC-1234":"")+'"><div class="notice" id="new-rule"></div><div id="new-envelope"></div><div class="actions"><button type="button" class="ghost" data-action="close">Cancel</button><button class="primary" type="submit">Submit request</button></div></form>');
 if(mode)$("new-mode").value=mode;
 updateNew();
}
function updateNew(){
 const t=tBy($("new-template").value),pg=t.id===PG,release=t.id===RELEASE, ticket=$("new-ticket");
 ticket.required=t.approval;ticket.hidden=pg||release;
 document.querySelector('label[for="new-ticket"]').hidden=pg||release;
 document.querySelector('label[for="new-mode"]').textContent=pg?"Trusted revision":"Implementation";
 $("new-mode").hidden=release;
 document.querySelector('label[for="new-mode"]').hidden=release;
 $("new-rule").textContent=release?"Compare both revisions in one simulated run. No ticket or manual approval.":pg?"No ticket or manual approval. A fresh writable PostgreSQL branch is simulated and removed after this run.":t.approval?"Independent operator approval required. The requester cannot approve their own run.":"Synthetic policy allows this template without approval.";
 $("new-envelope").innerHTML=meta([["Dataset",pg?"Synthetic orders · 4 fictional rows":t.dataset],["Runner",t.runner],["Network","none"],["Limits",t.cpu/1000+" vCPU / "+t.mem+" MiB"],...(pg?[["Timeout",t.timeout+"s (local pilot)"],["Cleanup","Automatic"]]:[])]);
}
function startNext(){if(runs.some(r=>r.status==="running"))return;const next=[...runs].reverse().find(r=>r.status==="queued");if(next)execute(next);}
function execute(r){
 r.status="running";r.updated=stamp();r.cleanup="pending";event(r,"system","running","Rootless Podman simulation");log(r,"Policy verified; isolated execution started");
 const steps=fixture(r.mode,r.template);let i=0;
 timers.set(r.id,setInterval(()=>{if(r.status!=="running"){clearInterval(timers.get(r.id));timers.delete(r.id);return;}log(r,steps[i++]);r.updated=stamp();
 if(i===steps.length){clearInterval(timers.get(r.id));timers.delete(r.id);r.status=r.mode==="baseline"?"failed":"succeeded";r.exit=r.mode==="baseline"?1:0;r.cleanup="cleaned";event(r,"system",r.status,"Exit "+r.exit);event(r,"system","cleanup_cleaned",r.template===RELEASE?"Both databases and container removed":r.template===PG?"Database branch and container removed":"Container removed");log(r,"Exit code: "+r.exit+" · cleanup: cleaned");notify(r.id+" "+r.status);startNext();}render();},700));
}
function submit(e){e.preventDefault();if(!canSubmit())return;const t=tBy($("new-template").value),ticket=$("new-ticket").hidden?"":$("new-ticket").value.trim(),mode=t?.id===RELEASE?"compare":$("new-mode").value;if(!t||!t.available||!t.mode.includes(mode)||(t.approval&&!ticket))return;
 if(runs.length>=50){notify("Demo history full. Reset to continue.");return;}
 const r={id:"UBX-"+String(++seq).padStart(3,"0"),template:t.id,owner:role,mode,ticket,status:t.approval?"pending_approval":"queued",created:stamp(),updated:stamp(),logs:[],audit:[],cleanup:"not_started",exit:null};
 event(r,users[role],"requested",t.id);event(r,"system",r.status,"Policy evaluated");runs.unshift(r);$("modal").close();selected=r.id;page="detail";tab="logs";if(!t.approval)startNext();render();notify(r.id+" "+title(r.status));}
function approve(id){const r=runs.find(x=>x.id===id);if(!r||!visible(r)||role!=="operator"||r.owner===role||r.status!=="pending_approval")return;event(r,users[role],"approved","Independent approval");r.status="queued";event(r,"system","queued","Policy satisfied");startNext();render();notify(id+" approved");}
function cancel(id){const r=runs.find(x=>x.id===id);if(!r||!visible(r)||!active(r))return;const started=r.status==="running";clearInterval(timers.get(r.id));timers.delete(r.id);r.status="cancelled";r.cleanup=started?"cleaned":"not_started";event(r,users[role],"cancel_requested");event(r,"system","cancelled");if(started)event(r,"system","cleanup_cleaned","Container removed");startNext();render();notify(id+" cancelled");}
function download(name,data,mime){const u=URL.createObjectURL(new Blob([data],{type:mime}));const a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);}
function setMore(open, restoreFocus=false){
 const toggle=$("more-toggle");
 toggle.setAttribute("aria-expanded",String(open));
 $("more-nav").classList.toggle("open",open);
 if(open)$("more-nav").querySelector("button")?.focus({preventScroll:true});
 if(restoreFocus)toggle.focus({preventScroll:true});
}
$("more-toggle").onclick=()=>{const wasOpen=$("more-toggle").getAttribute("aria-expanded")==="true";setMore(!wasOpen,wasOpen);};
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("more-toggle").getAttribute("aria-expanded")==="true"){e.preventDefault();setMore(false,true);}});
document.addEventListener("click",e=>{if(!e.target.closest("#more-nav,#more-toggle")&&$("more-toggle").getAttribute("aria-expanded")==="true")setMore(false);
 const n=e.target.closest("[data-page]");if(n){go(n.dataset.page);return;}const b=e.target.closest("[data-action]");if(!b||b.disabled)return;const a=b.dataset.action,v=b.dataset.value;
 if(a==="navigate")go(v);else if(a==="detail"){selected=v;page="detail";tab="logs";render();window.scrollTo(0,0);}else if(a==="tab"){tab=v;render();}else if(a==="new")openNew(v);else if(a==="candidate"||a==="rerun"){const r=runs.find(x=>x.id===v&&x.owner===role);if(r&&r.template===RELEASE&&!active(r)&&a==="rerun")openNew(RELEASE);else if(r&&r.template===PG&&!active(r))openNew(PG,a==="candidate"?"patched":r.mode);}else if(a==="approve")approve(v);else if(a==="cancel")cancel(v);else if(a==="close")$("modal").close();else if(a.startsWith("yaml-"))showYaml(a.slice(5),v);else if(a==="download-yaml")download(v+".yaml",$("yaml-content").textContent,"text/yaml");else if(a==="export-audit")download("unboxed-demo-audit.json",JSON.stringify({simulation:true,events:allEvents(ownRuns())},null,2),"application/json");else if(a==="export-run"){const r=runs.find(x=>x.id===v&&visible(x));if(r)download(v+"-evidence.json",JSON.stringify({simulation:true,run:r,plan:plan(r),...(r.template===RELEASE&&r.status==="succeeded"?{report:comparison()}:{})},null,2),"application/json");}});
document.addEventListener("change",e=>{if(e.target.id==="status-filter"){filter=e.target.value;render();}if(e.target.id==="new-template")updateNew();});
document.addEventListener("input",e=>{if(e.target.id==="search"){query=e.target.value;render();}});
document.addEventListener("submit",e=>{if(e.target.id==="new-form")submit(e);});
$("role").onchange=()=>{role=$("role").value;if($("modal").open)$("modal").close();if(page==="detail"&&!runs.some(r=>r.id===selected&&visible(r)))go("runs");else render();notify("Viewing as "+users[role]);};
$("reset").onclick=()=>{if($("modal").open)$("modal").close();seed();role="developer";$("role").value=role;go("overview");notify("Demo reset");};
$("close").onclick=()=>$("modal").close();
seed();render();
if(location.hash==="#postgres")openNew(PG);

if(location.hash==="#rehearsal")openNew(RELEASE);
