"use strict";
importScripts("./vendor/sql-wasm.js");
const enc = new TextEncoder();
const digest = async data => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", data)), b => b.toString(16).padStart(2, "0")).join("");
const esc = JSON.stringify;
let SQL, baseline;
const forks = new Map();
const recipe = Object.freeze({ app: "orders-api", version: "1.0.0", run: "replay-order", attachmentFormat: "json-v1", currency: "USD" });

function query(db, sql) {
  const stmt = db.prepare(sql);
  try {
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    return rows;
  } finally { stmt.free(); }
}
function copyFiles(files) {
  return new Map(Array.from(files, ([name, bytes]) => [name, bytes.slice()]));
}
function open(bytes) {
  const db = new SQL.Database(bytes?.slice());
  db.run("PRAGMA foreign_keys=ON");
  return db;
}
async function append(state, cents, note, mismatch) {
  const db = state.db;
  const id = query(db, "SELECT COALESCE(MAX(id), 0)+1 AS id FROM orders")[0].id;
  const path = `order-${id}.json`;
  const content = enc.encode(esc({ order: id, amount_cents: cents, note }));
  const sha = await digest(content);
  db.run("BEGIN");
  try {
    db.run("INSERT INTO orders (id, amount_cents, attachment, sha256) VALUES (?, ?, ?, ?)", [id, cents, path, sha]);
    state.files.set(path, mismatch ? enc.encode("wrong attachment payload") : content);
    if (await digest(state.files.get(path)) !== sha) throw Error("Attachment hash mismatch. Transaction rolled back.");
    db.run("COMMIT");
  } catch (e) {
    db.run("ROLLBACK");
    state.files.delete(path);
    throw e;
  }
}
async function describe(db, files) {
  const orders = query(db, "SELECT id, amount_cents, attachment, sha256 FROM orders ORDER BY id");
  const totals = query(db, "SELECT COUNT(*) AS count, COALESCE(SUM(amount_cents),0) AS cents FROM orders")[0];
  const attachmentHashes = [];
  if (orders.length !== files.size) throw Error("Order and attachment counts do not match.");
  for (const o of orders) {
    const bytes = files.get(o.attachment);
    if (!bytes || await digest(bytes) !== o.sha256) throw Error("Order/attachment integrity check failed.");
    attachmentHashes.push([o.attachment, o.sha256]);
  }
  const sqlite = query(db, "PRAGMA quick_check")[0]?.quick_check;
  if (sqlite !== "ok") throw Error("SQLite integrity check failed.");
  const dump = db.export();
  const sha = await digest(dump);
  return { ...totals, orders, sha, bytes: dump.length,
    fingerprint: await digest(enc.encode(esc([recipe, sha, attachmentHashes]))) };
}
async function capture() {
  const db = open();
  try {
    db.run(`CREATE TABLE orders (
      id INTEGER PRIMARY KEY,
      amount_cents INTEGER NOT NULL CHECK(amount_cents BETWEEN 1 AND 999999),
      attachment TEXT NOT NULL UNIQUE,
      sha256 TEXT NOT NULL CHECK(length(sha256)=64)
    )`);
    const files = new Map();
    for (const cents of [1900, 3400, 2750, 3950]) await append({db, files}, cents, "Synthetic fixture", false);
    const meta = await describe(db, files);
    baseline = {db: db.export(), files, meta};
    return query(db, "SELECT sqlite_version() AS version")[0].version;
  } finally { db.close(); }
}
function getFork(id) {
  if (!["A","B"].includes(id)) throw Error("Choose Fork A or Fork B.");
  if (!forks.has(id)) throw Error(`Create Fork ${id} first.`);
  return forks.get(id);
}
async function clone(id, reset) {
  if (!["A","B"].includes(id)) throw Error("Unknown fork.");
  if (reset) getFork(id);
  const old = forks.get(id);
  if (!reset && old) throw Error("Fork already exists.");
  const state = {db: open(baseline.db), files: copyFiles(baseline.files)};
  try {
    const meta = await describe(state.db, state.files);
    if (meta.fingerprint !== baseline.meta.fingerprint) throw Error("Restore did not match checkpoint.");
    forks.set(id, state);
  } catch (e) { state.db.close(); throw e; }
  old?.db.close();
}
async function snapshot() {
  const data = {};
  for (const [id, state] of forks) data[id] = await describe(state.db, state.files);
  return {source: baseline.meta, forks: data, recipe};
}
const ready = (async () => {
  SQL = await initSqlJs({locateFile: name => new URL(`./vendor/${name}`, self.location.href).href});
  return capture();
})();
let queue = Promise.resolve();
async function request({action, target, cents, note = "", mismatch}) {
  const version = await ready;
  let event, rejected = false;
  switch (action) {
    case "boot": event = "Captured verified checkpoint CP-001."; break;
    case "fork": await clone(target, false); event = `Restored Fork ${target} from checkpoint bytes.`; break;
    case "reset": await clone(target, true); event = `Reset Fork ${target} to the original checkpoint.`; break;
    case "replay":
      if (!Number.isSafeInteger(cents) || cents < 1 || cents > 999999 || typeof note !== "string" || note.length > 100)
        throw Error("Use an amount from $0.01 to $9,999.99 and a note of 100 characters or fewer.");
      try {
        await append(getFork(target), cents, note, mismatch === true);
        event = `Fork ${target}: order and verified attachment committed.`;
      } catch (e) {
        if (mismatch !== true || e.message !== "Attachment hash mismatch. Transaction rolled back.") throw e;
        event = `Fork ${target}: ${e.message}`;
        rejected = true;
      }
      break;
    case "inspect": {
      const row = query(getFork(target).db, "SELECT id, amount_cents, attachment FROM orders ORDER BY id DESC LIMIT 1")[0];
      const bytes = getFork(target).files.get(row.attachment);
      const attachment = JSON.parse(new TextDecoder().decode(bytes));
      return {event:`Fork ${target}: read latest order and attachment.`, version, state:await snapshot(), attachment};
    }
    default: throw Error("Unknown operation.");
  }
  return {version, event, rejected, state: await snapshot()};
}
self.onmessage = ({data}) => {
  queue = queue.then(async () => {
    try { self.postMessage({id: data.id, ...await request(data)}); }
    catch (e) { self.postMessage({id: data.id, error: e.message}); }
  });
};
