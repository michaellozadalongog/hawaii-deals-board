// Price Watch API at /api/watch
//   POST {item, target, island, owner}  -> create a watch (max 3 active per shopper)
//   GET  ?id=...                         -> one watch
//   GET  ?owner=...                      -> a shopper's watches
//   DELETE ?id=...&owner=...             -> stop a watch
import { store, json, clip, allWatches, isActive, view, MAX_PER_OWNER, MAX_ACTIVE, DAYS } from "../lib/watch.mjs";

export const config = { path: "/api/watch" };

const ALLOWED = /(^|\.)hawaiidealsboard\.com$|\.netlify\.app$|^localhost$/;
const ISLANDS = ["Oʻahu", "Maui", "Hawaiʻi Island", "Kauaʻi", "Molokaʻi", "Lānaʻi"];

async function hash(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`hdb:${s}`));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
}

export default async (req) => {
  const url = new URL(req.url);
  const s = store();

  if (req.method === "GET") {
    const id = clip(url.searchParams.get("id"), 40);
    if (id) {
      const w = await s.get(`w/${id}`, { type: "json" });
      return w ? json(view(w)) : json({ error: "not_found" }, 404);
    }
    const owner = clip(url.searchParams.get("owner"), 60);
    if (!owner) return json({ error: "missing" }, 400);
    const oh = await hash(owner);
    const mine = (await allWatches(s)).filter((w) => w.ownerHash === oh).sort((a, b) => b.created - a.created).slice(0, 10);
    return json({ watches: mine.map(view) });
  }

  const origin = req.headers.get("origin");
  if (origin) {
    let host = "";
    try { host = new URL(origin).hostname; } catch {}
    if (!ALLOWED.test(host)) return json({ error: "origin" }, 403);
  }

  if (req.method === "DELETE") {
    const id = clip(url.searchParams.get("id"), 40);
    const owner = clip(url.searchParams.get("owner"), 60);
    const w = await s.get(`w/${id}`, { type: "json" });
    if (!w || w.ownerHash !== (await hash(owner))) return json({ error: "not_found" }, 404);
    w.status = "stopped";
    await s.setJSON(`w/${id}`, w);
    return json(view(w));
  }

  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: "Price Watch isn't switched on yet." }, 503);

  let body;
  try { body = await req.json(); } catch { return json({ error: "bad request" }, 400); }
  const item = clip(body.item, 140);
  const target = Math.round(Number(String(body.target).replace(/[^0-9.]/g, "")) * 100) / 100;
  const island = ISLANDS.includes(body.island) ? body.island : "Oʻahu";
  const owner = clip(body.owner, 60);
  if (item.length < 3) return json({ error: "Tell us what item to watch." }, 400);
  if (!(target > 0 && target < 100000)) return json({ error: "Enter the price you want to pay." }, 400);
  if (owner.length < 10) return json({ error: "bad request" }, 400);

  const ownerHash = await hash(owner);
  const ipHash = await hash(req.headers.get("x-nf-client-connection-ip") || "unknown");
  const active = (await allWatches(s)).filter(isActive);
  if (active.filter((w) => w.ownerHash === ownerHash || w.ipHash === ipHash).length >= MAX_PER_OWNER)
    return json({ error: `You can watch up to ${MAX_PER_OWNER} items at a time. Stop one to add another.` }, 429);
  if (active.length >= MAX_ACTIVE)
    return json({ error: "Price Watch is full right now. Try again in a few days." }, 429);

  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  const now = Date.now();
  const w = { id, item, target, island, ownerHash, ipHash, created: now, expires: now + DAYS * 86400000, status: "watching", history: [], offers: [] };
  await s.setJSON(`w/${id}`, w);

  // Kick off the first check right away in the background.
  const base = process.env.URL || url.origin;
  fetch(`${base}/.netlify/functions/watch-check-background?id=${id}`, { method: "POST" }).catch(() => {});
  await new Promise((r) => setTimeout(r, 300));

  return json(view(w), 201);
};
