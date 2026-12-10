// Background worker (up to 15 minutes). Checks watches that are due.
// With ?id=... it checks only that watch, and only if it has never been checked,
// so calling it from outside can't run up API costs.
import { store, allWatches, isActive, runCheck, EVERY_MS } from "../lib/watch.mjs";

export default async (req) => {
  const s = store();
  const id = new URL(req.url).searchParams.get("id");

  if (id) {
    const w = await s.get(`w/${String(id).slice(0, 40)}`, { type: "json" });
    if (w && isActive(w) && !w.lastChecked) await runCheck(s, w);
    return;
  }

  const now = Date.now();
  const due = (await allWatches(s))
    .filter((w) => isActive(w) && (!w.lastChecked || now - w.lastChecked > EVERY_MS - 20 * 60000))
    .sort((a, b) => (a.lastChecked || 0) - (b.lastChecked || 0));

  for (const w of due) {
    await runCheck(s, w);
  }
};
