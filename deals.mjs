// The deals database. Used by build.mjs, and by hand:
//   node deals.mjs check          test deal-changes.json before pushing (no database needed)
//   node deals.mjs find zippys    search every deal by any word         (no database needed)
import fs from "node:fs";
import { pathToFileURL } from "node:url";

const SEED = "netlify/database/migrations/20261224000200_seed_deals.sql", CHANGES = "deal-changes.json";
const TEXT = ["category", "title", "price", "details", "location", "source_url"];
const OPTIONAL = ["affiliate_url", "promo_code"], DATES = ["ends_on", "confirmed_on"], FLAGS = ["featured", "local_fave", "flip"];
export const FIELDS = [...TEXT, ...OPTIONAL, ...DATES, ...FLAGS];

const plain = (s) => s.normalize("NFD").replace(/[\u0300-\u036f\u02bb\u2018\u2019']/g, "").toLowerCase();
export const slugify = (s) => plain(s).replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80).replace(/-$/, "");
export function pickSlug(d, used) {
  const base = slugify(d.title) || "deal";
  for (const s of [base, slugify(`${d.title} ${d.location}`), slugify(`${d.title} ${d.price}`)]) if (s && !used.has(s)) return s;
  let n = 2; while (used.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}
export const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Pacific/Honolulu" });

function clean(d, cats, where, partial) {
  const bad = (m) => { throw new Error(`${where}: ${m}`); };
  if (!d || typeof d !== "object" || Array.isArray(d)) bad("should be an object");
  for (const k of Object.keys(d)) if (!FIELDS.includes(k)) bad(`unknown field "${k}"`);
  const out = {};
  for (const k of TEXT) { if (partial && !(k in d)) continue; if (typeof d[k] !== "string" || !d[k].trim()) bad(`"${k}" is required`); out[k] = d[k].trim(); }
  for (const k of [...OPTIONAL, ...DATES]) { if (partial && !(k in d)) continue; if (d[k] != null && typeof d[k] !== "string") bad(`"${k}" must be text`); out[k] = d[k]?.trim() || null; }
  for (const k of FLAGS) { if (partial && !(k in d)) continue; if (d[k] != null && typeof d[k] !== "boolean") bad(`"${k}" must be true or false`); out[k] = d[k] ?? false; }
  for (const k of DATES) if (out[k] && !(/^\d{4}-\d{2}-\d{2}$/.test(out[k]) && new Date(out[k] + "T00:00:00Z").toJSON()?.startsWith(out[k]))) bad(`"${k}" must be a real date like 2027-01-31`);
  if (out.category && !cats.has(out.category)) bad(`category "${out.category}" is not one of: ${[...cats].join(", ")}`);
  if (out.source_url && !/^https?:\/\//.test(out.source_url)) bad(`"source_url" must start with https://`);
  if (out.affiliate_url && !/^https:\/\//.test(out.affiliate_url)) bad(`"affiliate_url" must start with https://`);
  return out;
}

// Works out what one batch does to the deals (a Map by slug). Returns the slugs that changed, plus notes.
export function applyBatch(deals, cats, batch) {
  const changed = new Set(), notes = [];
  for (const k of Object.keys(batch)) if (!["id", "add", "update", "remove"].includes(k)) throw new Error(`Batch ${batch.id}: unknown field "${k}"`);
  for (const slug of batch.remove || []) {
    const d = deals.get(slug); if (!d) throw new Error(`Batch ${batch.id}: no deal "${slug}" to remove`);
    d.removed = true; changed.add(slug);
  }
  for (const { slug, ...set } of batch.update || []) {
    const d = deals.get(slug); if (!d) throw new Error(`Batch ${batch.id}: no deal "${slug}" to update`);
    Object.assign(d, clean(set, cats, `Batch ${batch.id}, ${slug}`, true)); changed.add(slug);
  }
  for (const raw of batch.add || []) {
    const d = clean(raw, cats, `Batch ${batch.id}, "${raw?.title}"`), old = deals.get(slugify(d.title));
    if (old && !old.removed && (!old.ends_on || old.ends_on >= today()) && plain(old.location) === plain(d.location)) { notes.push(`Skipped, already on the board: ${d.title}`); continue; }
    // A deal that comes back keeps its old page address.
    const slug = old && (old.removed || (old.ends_on && old.ends_on < today())) ? old.slug : pickSlug(d, deals);
    deals.delete(slug); deals.set(slug, { ...d, slug, removed: false, added: true }); changed.add(slug);
  }
  return { changed, notes };
}

export function readBatches() {
  const list = JSON.parse(fs.readFileSync(CHANGES, "utf8")), ids = new Set();
  if (!Array.isArray(list)) throw new Error(`${CHANGES} must be a list of batches`);
  for (const b of list) { if (!b?.id || typeof b.id !== "string" || ids.has(b.id)) throw new Error(`${CHANGES}: every batch needs its own "id" (${b?.id})`); ids.add(b.id); }
  return list;
}

// The starting deals plus every batch so far, worked out from the files alone.
export function replay() {
  const sql = fs.readFileSync(SEED, "utf8"), part = (t) => JSON.parse(sql.split(`$${t}$`)[1]);
  const cats = new Set(part("cats").map((c) => c.name)), deals = new Map(part("deals").map((d) => [d.slug, { ...d, removed: false }]));
  const notes = readBatches().flatMap((b) => applyBatch(deals, cats, b).notes);
  return { deals, cats, notes };
}

// Puts new batches into Postgres, then returns every deal still on the board, newest first.
export async function syncAndLoad({ write }) {
  const { getDatabase } = await import("@netlify/database");
  const { pool } = getDatabase(), c = await pool.connect();
  const COLS = ["slug", ...FIELDS];
  try {
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(80896706)"); // one build at a time
    const load = async () => (await c.query(`SELECT ${COLS.map((k) => (DATES.includes(k) ? `${k}::text AS ${k}` : k)).join(", ")}, removed_at IS NOT NULL AS removed FROM deals ORDER BY id`)).rows;
    if (write) {
      const cats = new Set((await c.query("SELECT name FROM categories")).rows.map((r) => r.name));
      const done = new Set((await c.query("SELECT id FROM applied_changes")).rows.map((r) => r.id));
      const deals = new Map((await load()).map((d) => [d.slug, d]));
      for (const b of readBatches().filter((b) => !done.has(b.id))) {
        const { changed, notes } = applyBatch(deals, cats, b);
        for (const slug of changed) {
          const d = deals.get(slug), vals = COLS.map((k) => d[k]);
          if (d.added) await c.query("DELETE FROM deals WHERE slug = $1", [slug]);
          await c.query(d.added
            ? `INSERT INTO deals (${COLS.join(", ")}) VALUES (${COLS.map((_, i) => `$${i + 1}`).join(", ")})`
            : `UPDATE deals SET ${COLS.map((k, i) => `${k} = $${i + 1}`).join(", ")}, updated_at = now(), removed_at = CASE WHEN $${COLS.length + 1}::boolean THEN COALESCE(removed_at, now()) END WHERE slug = $1`,
          d.added ? vals : [...vals, d.removed]);
          delete d.added;
        }
        await c.query("INSERT INTO applied_changes (id) VALUES ($1)", [b.id]);
        console.log(`Applied ${b.id}: ${changed.size} deals changed.`); notes.forEach((n) => console.log(n));
      }
    }
    const rows = (await load()).filter((d) => !d.removed).reverse();
    await c.query("COMMIT");
    return rows;
  } catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; }
  finally { c.release(); await pool.end(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, ...words] = process.argv.slice(2);
  try {
    const { deals, notes } = replay(), live = [...deals.values()].filter((d) => !d.removed);
    if (cmd === "find") { const q = plain(words.join(" ")); for (const d of live) if (plain([d.slug, d.title, d.details, d.location].join(" ")).includes(q)) console.log(`${d.slug} | ${d.title} | ${d.price} | ${d.location} | ends ${d.ends_on || "ongoing"} | ${d.source_url}`); }
    else { notes.forEach((n) => console.log(n)); console.log(`deal-changes.json is good. ${live.length} deals on the board.`); }
  } catch (e) { console.error(e.message); process.exit(1); }
}
