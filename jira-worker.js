"use strict";
importScripts("./vendor/sql-wasm.js");
const enc = new TextEncoder();
const hash = async data => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)), b => b.toString(16).padStart(2,"0")).join("");
const fixture = Object.freeze({
  assets: Object.freeze({ "demo-api-01": "Payments", "demo-api-02": "Payments" }),
  batch: Object.freeze([
    Object.freeze({ event: "sample-001", finding: "DEMO-17", asset: "demo-api-01" }),
    Object.freeze({ event: "sample-002", finding: "DEMO-17", asset: "demo-api-02" })
  ])
});
const recipes = Object.freeze({
  baseline: Object.freeze({processor:"Preprocessor · baseline",frontend:"Details · v1",dedupe:false,owner:false}),
  fix: Object.freeze({processor:"Preprocessor · retry fix",frontend:"Details · v1",dedupe:true,owner:false}),
  release: Object.freeze({processor:"Preprocessor · retry fix",frontend:"Details · v2",dedupe:true,owner:true})
});
const query = (db, sql) => {
  const block = db.exec(sql)[0];
  return block ? block.values.map(row=>Object.fromEntries(block.columns.map((key,i)=>[key,row[i]]))) : [];
};
let SQL, checkpoint, seed, versions;
const environments = new Map();
let passed = false;
function pair() { return {prep:new SQL.Database(seed.prep.slice()), jira:new SQL.Database(seed.jira.slice())}; }
function close(current) { current?.prep.close(); current?.jira.close(); }
const ready = (async () => {
  SQL = await initSqlJs({locateFile:name=>new URL("./vendor/"+name,self.location.href).href});
  const prep = new SQL.Database(), jira = new SQL.Database();
  try {
    prep.run("CREATE TABLE findings(id TEXT PRIMARY KEY, asset TEXT NOT NULL, bundle TEXT NOT NULL, owner TEXT NOT NULL)");
    jira.run("CREATE TABLE issues(id INTEGER PRIMARY KEY, routing_key TEXT NOT NULL UNIQUE, bundle TEXT NOT NULL, summary TEXT NOT NULL)");
    seed = {prep:prep.export(),jira:jira.export()};
    checkpoint = {id:"CP-001", fingerprint:await hash(enc.encode(JSON.stringify({
      prep:await hash(seed.prep),jira:await hash(seed.jira),fixture
    })))};
    // Digests are of embedded fixture variants, not claims about container or Git builds.
    const build = Object.fromEntries(await Promise.all(
      [["procBase",false],["procFix",true]].map(async ([name,dedupe])=>
        [name,await hash(enc.encode(JSON.stringify([ingest.toString(),dedupe])))])));
    const ui1=await hash(enc.encode(JSON.stringify([project.toString(),false])));
    const ui2=await hash(enc.encode(JSON.stringify([project.toString(),true])));
    versions={baseline:[build.procBase,ui1],fix:[build.procFix,ui1],release:[build.procFix,ui2]};
  } finally { prep.close(); jira.close(); }
})();
function ingest(env, dedupe) {
  // Process one synthetic scanner batch. Two findings group into one ticket.
  for (const row of fixture.batch) {
    const owner=fixture.assets[row.asset];
    const bundle=`${owner} / ${row.finding}`;
    env.prep.run("INSERT OR REPLACE INTO findings VALUES (?,?,?,?)",[row.event,row.asset,bundle,owner]);
  }
  for(const item of query(env.prep,"SELECT DISTINCT bundle FROM findings ORDER BY bundle")) {
    const routing=dedupe ? item.bundle : item.bundle + ":" +
      query(env.jira,"SELECT COALESCE(MAX(id),0)+1 AS next FROM issues")[0].next;
    env.jira.run("INSERT OR IGNORE INTO issues(routing_key,bundle,summary) VALUES (?,?,?)",
      [routing,item.bundle,"Review "+item.bundle]);
  }
}
function project(rows, owner) {
  return rows.map(({asset,bundle,owner:team})=>({asset,bundle,...(owner?{team}:{})}));
}
function reset(mode) {
  const next=pair(), prev=environments.get(mode);
  environments.set(mode,next); close(prev);
}
function report(mode) {
  const env = environments.get(mode);
  const versionspec = recipes[mode];
  const issues = query(env.jira,"SELECT id,bundle,summary FROM issues ORDER BY id")
    .map(row=>({...row,key:"DEMO-"+row.id}));
  const details = project(query(env.prep,"SELECT asset,bundle,owner FROM findings ORDER BY asset"),versionspec.owner);
  const processor=versions[mode][0],frontend=versions[mode][1];
  return {issues,details,builds:{processor,frontend}, versionspec};
}
async function request(action,mode) {
  await ready;
  if (action==="boot") return {checkpoint,canRelease:false};
  if (!Object.hasOwn(recipes,mode)) throw Error("Unknown UAT build.");
  if(mode==="release"&&!passed) throw Error("Pass the retry check in private UAT first.");
  // A new run always starts from the same sealed checkpoint.
  if(action==="reset") {
    reset(mode);
    return {checkpoint,mode,canRelease:passed,...report(mode),reset:true};
  }
  if(action!=="run") throw Error("Unknown UAT action.");
  reset(mode);
  for (let attempt=0;attempt<2;attempt++) ingest(environments.get(mode),recipes[mode].dedupe);
  const result=report(mode), ok=result.issues.length===1 && result.details.length===2 &&
    result.details.every(row=>row.bundle===result.issues[0]?.bundle) &&
    (mode!=="release" || result.details.every(row=>row.team==="Payments"));
  if(mode==="fix") passed=ok;
  return {checkpoint,mode,ok,canRelease:passed,...result,
    otherCounts:Object.fromEntries([...environments].filter(([key])=>key!==mode)
      .map(([key,state])=>[key,query(state.jira,"SELECT COUNT(*) AS n FROM issues")[0].n]))};
}
let queue=Promise.resolve();
self.onmessage=({data})=>{
  queue=queue.then(async()=>{
    try {self.postMessage({id:data.id,...await request(data.action,data.mode)});}
    catch(e){self.postMessage({id:data.id,error:e.message});}
  });
};
