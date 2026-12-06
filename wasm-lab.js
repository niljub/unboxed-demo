"use strict";
const $ = id => document.getElementById(id);
const controls = ["target", "amount", "note", "mismatch", "run", "inspect", "reset"];
let lastState;
let worker, busy = false, started = false, paired = false, failed = false, nextId = 0;
const pending = new Map();
const currency = new Intl.NumberFormat("en-US", {style:"currency", currency:"USD"});

function request(action, args = {}) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(id);
      failed = true;
      worker.terminate();
      reject(Error("The browser worker timed out. Reload to try again."));
    }, 14000);
    pending.set(id, {resolve, reject, timeout});
    worker.postMessage({id, action, ...args});
  });
}
function el(tag, value, css) {
  const e = document.createElement(tag);
  if (value !== undefined) e.textContent = value;
  if (css) e.className = css;
  return e;
}
function card(label, data, source) {
  const section = el("section", undefined, "lab-card");
  section.dataset.state = label;
  section.append(el("h3", label));
  if (!data) {
    section.append(el("p", "Not restored yet.", "fine"));
    return section;
  }
  const exact = data.fingerprint === source.fingerprint;
  const tag = el("span", label === "Checkpoint" ? "READ ONLY" : exact ? "MATCHES SOURCE" : "CHANGED", "tag");
  if (!exact) tag.classList.add("lab-changed");
  section.append(tag, el("p", `${data.count} orders · ${currency.format(data.cents / 100)}`, "lab-total"),
    el("p", `${data.orders.length} attachments · ${data.bytes.toLocaleString("en-US")} DB bytes`, "fine lab-technical"));
  const hash = el("code", data.fingerprint.slice(0, 16), "lab-hash");
  hash.title = data.fingerprint;
  section.append(hash);
  return section;
}
function evidence(text, warning = false) {
  const row = el("li", text, warning ? "lab-rejected" : undefined);
  $("evidence").prepend(row);
  if ($("evidence").childElementCount > 6) $("evidence").lastElementChild.remove();
}
function render(result) {
  const {source, forks} = result.state;
  const cards = [["Checkpoint",source],["Fork A",forks.A],["Fork B",forks.B]];
  const previous = lastState;
  $("lab-cards").replaceChildren(...cards.map(([name, data], index) => {
    const view = card(name, data, source);
    if (!data || !previous || index === 0) return view;
    const before = previous.forks[index === 1 ? "A" : "B"];
    const thisFork = name.replace("Fork ", "");
    if (result.rejected && result.event.startsWith(`Fork ${thisFork}:`))
      view.dataset.motion = "rollback";
    else if (!before) view.dataset.motion = "restore";
    else if (before.fingerprint !== data.fingerprint)
      view.dataset.motion = data.fingerprint === source.fingerprint ? "restore" : "write";
    return view;
  }));
  lastState = result.state;
  const clean = ["A","B"].filter(k => forks[k]?.fingerprint === source.fingerprint);
  const changed = ["A","B"].filter(k => forks[k] && !clean.includes(k));
  $("verification").textContent = !paired ? "Checkpoint verified. Restore both forks to compare." :
    !changed.length ? "Both forks match the checkpoint." :
    changed.length === 2 ? "Both forks have their own changes. The checkpoint remains unchanged." :
    `Only Fork ${changed[0]} changed. Fork ${clean[0]} and the checkpoint still match.`;
  $("attachment").hidden = !result.attachment;
  $("attachment").textContent = result.attachment ? JSON.stringify(result.attachment, null, 2) : "";
  evidence(result.event, result.rejected);
  if (result.rejected) {
    $("verification").textContent = result.event;
    $("run-evidence").open = true;
  }
}
function enable() {
  $("create").disabled = failed || !started || busy || paired;
  for (const id of controls) $(id).disabled = failed || !paired || busy;
}
async function run(action) {
  if (busy || failed) return;
  busy = true;
  const target = $("target").value;
  enable();
  try {
    let result;
    if (action === "pair") {
      const first = await request("fork", {target:"A"});
      evidence(first.event);
      result = await request("fork", {target:"B"});
      paired = true;
      $("create").hidden = true;
      $("pair-ready").hidden = false;
    } else {
      result = await request(action, {
        target, cents:Math.round(Number($("amount").value) * 100),
        note:$("note").value, mismatch:$("mismatch").checked
      });
    }
    started = true;
    $("engine").textContent = `SQLite ${result.version} · WebAssembly running locally`;
    render(result);
  } catch(e) {
    if (!started || failed) {
      failed = true;
      $("engine").textContent = "Could not start or communicate with SQLite. Reload this page over HTTPS to retry.";
    }
    evidence(e.message, true);
    $("verification").textContent = e.message;
  } finally { busy = false; enable(); }
}
try {
  worker = new Worker("./wasm-worker.js");
  worker.onmessage = ({data}) => {
    const op = pending.get(data.id);
    if (!op) return;
    clearTimeout(op.timeout);
    pending.delete(data.id);
    if (data.error) op.reject(Error(data.error)); else op.resolve(data);
  };
  worker.onerror = event => {
    event.preventDefault();
    failed = true;
    $("engine").textContent = "The SQLite worker failed to load. Reload to retry.";
    for (const op of pending.values()) { clearTimeout(op.timeout); op.reject(Error("SQLite worker unavailable.")); }
    pending.clear();
    enable();
  };
  $("create").addEventListener("click", () => run("pair"));
  $("replay").addEventListener("invalid", () => { $("replay-options").open = true; }, true);
  $("replay").addEventListener("submit", e => { e.preventDefault(); run("replay"); });
  $("inspect").addEventListener("click", () => run("inspect"));
  $("reset").addEventListener("click", () => run("reset"));
  run("boot");
} catch (e) {
  $("engine").textContent = "This browser could not start a worker.";
}
