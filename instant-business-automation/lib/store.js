// Data lives in the ShivAi tenant database (MongoDB, DATABASE_URL), in its own
// `bizauto_*` collections: one workspace per ShivAi tenant, keyed by tenant id.
// The app works on an in-memory copy loaded at start; save() writes back the
// records that changed. Without DATABASE_URL (local demo only) it keeps the
// old JSON file.
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { MongoClient } from "mongodb";

const MAPS = ["users", "sessions", "workspaces", "approvals", "content", "oauthStates"];
const empty = { users: {}, sessions: {}, workspaces: {}, approvals: {}, content: {}, oauthStates: {}, activity: [] };
const digest = (value) => crypto.createHash("sha1").update(JSON.stringify(value)).digest("base64");
const url = process.env.DATABASE_URL || process.env.MONGO_URI || "";

let db = structuredClone(empty);
let persist;

if (url) {
  const client = new MongoClient(url, { serverSelectionTimeoutMS: 20000 });
  await client.connect();
  const mongo = client.db(process.env.DATABASE_NAME || undefined);
  const prefix = process.env.STORE_PREFIX || "bizauto_";
  const known = {};
  for (const name of MAPS) {
    known[name] = new Map();
    for (const { _id, ...value } of await mongo.collection(prefix + name).find().toArray()) {
      db[name][_id] = value;
      known[name].set(_id, digest(value));
    }
  }
  persist = async () => {
    for (const name of MAPS) {
      const current = db[name], seen = known[name], writes = [];
      for (const [key, value] of Object.entries(current)) {
        const d = digest(value);
        if (seen.get(key) !== d) { writes.push({ replaceOne: { filter: { _id: key }, replacement: value, upsert: true } }); seen.set(key, d); }
      }
      for (const key of [...seen.keys()]) if (!(key in current)) { writes.push({ deleteOne: { filter: { _id: key } } }); seen.delete(key); }
      if (writes.length) await mongo.collection(prefix + name).bulkWrite(writes, { ordered: false });
    }
  };
  console.log(`Store: ShivAi tenant database (${prefix}* collections)`);
} else {
  const DATA_DIR = process.env.DATA_DIR || path.resolve("data");
  const FILE = path.join(DATA_DIR, "db.json");
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(FILE)) db = { ...db, ...JSON.parse(fs.readFileSync(FILE, "utf8")) };
  persist = async () => {
    const tmp = FILE + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
    fs.renameSync(tmp, FILE);
  };
  console.log("Store: local JSON file (set DATABASE_URL to use the ShivAi tenant database)");
}

let timer = null, chain = Promise.resolve();
/** Schedules a write of everything that changed; writes never overlap. */
export function save() {
  clearTimeout(timer);
  timer = setTimeout(() => { chain = chain.then(persist).catch((e) => console.error("Store write failed:", e.message)); }, 150);
}

export const id = (prefix) => `${prefix}_${crypto.randomBytes(9).toString("base64url")}`;
export const now = () => new Date().toISOString();
export default db;
export function getDb() { return db; }
