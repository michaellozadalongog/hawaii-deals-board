// Runs on Netlify at every deploy. Reads the deals from the Postgres database and writes to dist/:
//   /deals/<deal-name>/  one page per deal      /deals/  list of every live deal
//   /sitemap.xml, /robots.txt, /404.html        index.html with the deals and counts filled in
//   /build-info.json  how many deals, and whether they came from the database
// Nothing to edit here when deals change (see deal-changes.json). If anything is wrong the build stops and the old site stays up.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { slugify, syncAndLoad, replay, today as hawaiiToday } from "./deals.mjs";

const SITE = "https://hawaiidealsboard.com", OUT = "dist";
const PRIVATE = new Set([OUT, "netlify", "node_modules", "build.mjs", "netlify.toml", "package.json", "package-lock.json", "README.txt", "deals.mjs", "deal-changes.json"]);
const src = fs.readFileSync("index.html", "utf8");

// Only the live site writes new batches to the database.
let rows, source = "database";
try {
  if (!process.env.NETLIFY_DB_URL) throw Object.assign(new Error("no database connection"), { code: "42P01" });
  rows = await syncAndLoad({ write: process.env.CONTEXT === "production" });
} catch (e) {
  // Before the first deploy creates the tables (42P01 = table missing), use the same deals from the files.
  if (e.code !== "42P01") throw e;
  source = "files";
  console.warn(`Database not ready (${e.message}). Building from the files instead.`);
  rows = [...replay().deals.values()].filter((d) => !d.removed).reverse();
}
if (rows.length < 50) throw new Error(`Only ${rows.length} deals found, so something is wrong. Keeping the old site.`);
// Short names, as the home page script uses them.
const D = rows.map((r) => ({
  c: r.category, t: r.title, p: r.price, d: r.details, w: r.location, end: r.ends_on || "", u: r.source_url, slug: r.slug,
  ...(r.affiliate_url && { aff: r.affiliate_url }), ...(r.promo_code && { code: r.promo_code }), ...(r.confirmed_on && { ok: r.confirmed_on }),
  ...(r.featured && { feat: 1 }), ...(r.local_fave && { fav: 1 }), ...(r.flip && { flip: 1 }),
}));
const from = src.indexOf("const AFF={"), to = src.indexOf("const CP=");
if (from < 0 || to < from || !src.includes("const D=[];")) throw new Error("index.html is missing its settings or the const D=[]; line");
const { C, CATS, GA_ID, affFor, link } = vm.runInNewContext(
  `${src.match(/const GA_ID="[^"]*";/)[0]}\n${src.slice(from, to)}\n;({C,CATS,GA_ID,affFor,link})`);

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = hawaiiToday();
const nice = (s) => new Date(s + "T12:00:00Z").toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
const clip = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "…");
const jsonld = (o) => JSON.stringify(o).replace(/</g, "\\u003c");
const https = (u) => /^https?:\/\//.test(u || "");
const isAmazon = (u) => /^https:\/\/([a-z0-9-]+\.)*(amazon\.com|amzn\.to|audible\.com)\//i.test(u);

for (const x of D) { x.gone = !!x.end && x.end < today; x.href = `/deals/${x.slug}/`; }
const live = D.filter((x) => !x.gone);

const css = `:root{color-scheme:light dark;--bg:light-dark(#fff7ec,#0d1b24);--ink:light-dark(#10232e,#f4ece2);--soft:light-dark(#4f5f68,#a9b6bd);--card:light-dark(#ffffff,#152733);--line:light-dark(#f0e2cf,#23394a);--link:light-dark(#0b6f76,#6fd3d8)}
*{box-sizing:border-box;min-width:0}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.55 Outfit,system-ui,sans-serif;overflow-wrap:anywhere}
h1,h2{font-family:"Bowlby One",Impact,sans-serif;font-weight:400;line-height:1.1;margin:0;text-wrap:balance}a{color:var(--link)}
:focus-visible{outline:3px solid #ffc23d;outline-offset:2px}
.top{background:linear-gradient(180deg,#ff5f6d,#ff8a4c 55%,#ffc23d);padding:20px max(4vw,16px) 56px}.top a{color:#10232e;font-weight:700;text-decoration:none;display:inline-flex;align-items:center;min-height:44px}
main{max-width:760px;margin:-40px auto 0;padding:0 16px 48px}
.box{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:clamp(20px,4vw,32px)}
.cat{margin:0 0 8px;font-weight:700;font-size:15px;color:var(--soft)}h1{font-size:clamp(27px,5.5vw,42px)}
.price{display:inline-block;margin:16px 0 0;background:#10232e;color:#ffc23d;font:400 clamp(21px,4.5vw,30px)/1.2 "Bowlby One",Impact,sans-serif;padding:10px 16px;border-radius:12px}
dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:6px 16px;margin:18px 0}dt{color:var(--soft)}dd{margin:0;font-weight:600}
.go{display:flex;align-items:center;justify-content:center;min-height:54px;border-radius:14px;background:#ffc23d;color:#10232e;font-weight:700;font-size:18px;text-decoration:none}
.fine{font-size:14px;color:var(--soft);margin:12px 0 0}.end{background:#b3261e;color:#fff;border-radius:12px;padding:12px 16px;margin:0 0 16px;font-weight:700}.end a{color:#fff}
h2{font-size:24px;margin:34px 0 12px}ul{list-style:none;margin:0;padding:0;display:grid;gap:10px}
li a{display:block;background:var(--card);border:1px solid var(--line);border-radius:14px;padding:12px 16px;text-decoration:none;color:var(--ink);font-weight:600}li span{display:block;font-weight:400;font-size:15px;color:var(--soft)}
footer{background:#10232e;color:#f4ece2;padding:28px max(4vw,16px);font-size:14px}footer a{color:#ffc23d}footer p{max-width:760px;margin:0 auto 8px}footer button{background:none;border:0;padding:0;font:inherit;color:#ffc23d;text-decoration:underline;cursor:pointer}
.ck{position:fixed;left:12px;right:12px;bottom:12px;max-width:560px;margin:0 auto;background:#10232e;color:#f4ece2;border:1px solid #3a5364;border-radius:16px;padding:14px 16px;font-size:14px}.ck p{margin:0 0 10px}.ck a{color:#ffc23d}.ck button{min-height:44px;padding:0 16px;margin-right:8px;border-radius:12px;border:2px solid #f4ece2;background:none;color:#f4ece2;font:700 14px Outfit,sans-serif;cursor:pointer}[hidden]{display:none!important}`;

// Same cookie choice (hdb-ck) and same event names as the home page.
const script = (x) => `<script>
(()=>{const G=${jsonld(GA_ID)},X=${x ? jsonld({ deal_name: x.t, deal_category: x.c, deal_sponsored: x.feat ? "yes" : "no" }) : "null"},E=${jsonld(x?.end || "")},$=i=>document.getElementById(i);
const n=new Date(),t=[n.getFullYear(),String(n.getMonth()+1).padStart(2,"0"),String(n.getDate()).padStart(2,"0")].join("-");
if(E&&E<t&&$("ended"))$("ended").hidden=false;
let on=false;const g=function(){if(on)dataLayer.push(arguments)};
const load=()=>{if(on||!/^G-[A-Z0-9]+$/.test(G))return;on=true;window.dataLayer=[];g("js",new Date());g("config",G,{anonymize_ip:true});
const s=document.createElement("script");s.async=true;s.src="https://www.googletagmanager.com/gtag/js?id="+G;document.head.appendChild(s);if(X)g("event","deal_impression",X)};
let c=null;try{c=localStorage.getItem("hdb-ck")}catch(e){}
const set=v=>{try{localStorage.setItem("hdb-ck",v)}catch(e){}$("ck").hidden=true;if(v==="yes")load()};
if(c==="yes")load();else if(c!=="no"&&G)$("ck").hidden=false;
$("ckYes").onclick=()=>set("yes");$("ckNo").onclick=()=>set("no");$("ckReset").onclick=()=>{$("ck").hidden=false};
if($("go"))$("go").addEventListener("click",()=>g("event","deal_click",Object.assign({link_url:$("go").href},X)))})();
</script>`;

const page = ({ title, desc, url, body, x, noindex, ld }) => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${noindex ? `<meta name="robots" content="noindex,follow">` : `<link rel="canonical" href="${SITE}${url}">`}
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
${url ? `<meta property="og:url" content="${SITE}${url}">` : ""}<meta property="og:image" content="${SITE}/og.png"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#ff6a4d"><link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Bowlby+One&family=Outfit:wght@400;600;700&display=swap" rel="stylesheet">
<style>${css}</style>${ld ? `<script type="application/ld+json">${jsonld(ld)}</script>` : ""}</head>
<body><header class="top"><a href="/">← Hawaiʻi Deals Board</a></header>
<main>${body}</main>
<footer><p><a href="/">Home</a> · <a href="/deals/">All deals</a> · <a href="/#drop">Weekly deals drop</a> · <a href="/#biz">List your deal free</a></p>
<p>Operated by West Oahu Digital, Kapolei, Hawaiʻi. Not affiliated with any business listed unless marked Sponsored. Deals change fast, so always check the source first.</p>
<p><a href="/privacy.html">Privacy</a> · <a href="/terms.html">Terms</a> · <button type="button" id="ckReset">Cookie settings</button></p></footer>
<div class="ck" id="ck" role="dialog" aria-label="Cookie choice" hidden><p>We'd like to use Google Analytics cookies to count visits and deal views. No ads tracking. <a href="/privacy.html#cookies">Learn more</a></p><button type="button" id="ckNo">Decline</button><button type="button" id="ckYes">Accept</button></div>
${script(x)}</body></html>`;

const item = (x) => `<li><a href="${x.href}">${esc(x.t)}<span>${esc(x.p)} · ${esc(x.w)}</span></a></li>`;

function dealPage(x) {
  const aff = affFor(x), out = https(link(x)) ? link(x) : "";
  const more = live.filter((y) => y !== x && y.c === x.c).sort((a, b) => (b.w === x.w) - (a.w === x.w)).slice(0, 6);
  const body = `<article class="box">
<p class="end" id="ended"${x.gone ? "" : " hidden"}>This deal has ended. <a href="/deals/">See live deals</a></p>
<p class="cat">${esc(x.c)}${x.feat ? " · Sponsored" : ""}${x.fav ? " · ★ Local fave" : ""}${x.flip ? " · ⇄ Flip-worthy" : ""}</p>
<h1>${esc(x.t)}</h1><div class="price">${esc(x.p)}</div>
<p>${esc(x.d)}</p>
<dl><dt>Where</dt><dd>${esc(x.w)}</dd><dt>When</dt><dd>${x.end ? `${x.gone ? "Ended" : "Through"} ${nice(x.end)}` : "Ongoing"}</dd>${x.code ? `<dt>Code</dt><dd>${esc(x.code)}</dd>` : ""}${x.ok ? `<dt>Checked</dt><dd>Confirmed with shop ${nice(x.ok)}</dd>` : ""}</dl>
${out ? `<a class="go" id="go" href="${esc(out)}" target="_blank" rel="noopener${aff ? " sponsored" : ""}">See deal</a>` : ""}
<p class="fine">${aff ? "Partner link: we may earn a commission at no extra cost to you. " : ""}${isAmazon(aff) ? "As an Amazon Associate, we earn from qualifying purchases. " : ""}Prices, dates and rules can change, so check with the business first.</p>
</article>${more.length ? `<h2>More ${esc(x.c)} deals</h2><ul>${more.map(item).join("")}</ul>` : ""}`;
  return page({
    title: `${x.t}: ${x.p} | Hawaiʻi Deals Board`, desc: clip(`${x.p}. ${x.d}`, 155), url: x.href, body, x, noindex: x.gone,
    ld: { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Home", "/"], ["All deals", "/deals/"], [x.t, x.href]].map(([name, u], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + u })) },
  });
}

const write = (f, s) => { const p = path.join(OUT, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
fs.rmSync(OUT, { recursive: true, force: true });
for (const f of fs.readdirSync(".")) if (!PRIVATE.has(f) && !f.startsWith(".")) fs.cpSync(f, path.join(OUT, f), { recursive: true });

for (const x of D) write(`deals/${x.slug}/index.html`, dealPage(x));
const cats = CATS.filter((c) => live.some((x) => x.c === c));
write("deals/index.html", page({
  title: "All Hawaiʻi deals | Hawaiʻi Deals Board", url: "/deals/",
  desc: `${live.length} live deals across Hawaiʻi: food, groceries, travel, fun, fashion and more.`,
  body: `<div class="box"><h1>All Hawaiʻi deals</h1><p>${live.length} live deals, sorted by category.</p></div>${cats.map((c) => `<h2>${esc(c)}</h2><ul>${live.filter((x) => x.c === c).map(item).join("")}</ul>`).join("")}`,
}));
write("404.html", page({ title: "Page not found | Hawaiʻi Deals Board", desc: "That page or deal is no longer here.", noindex: true,
  body: `<div class="box"><h1>That deal is gone</h1><p>The page moved or the deal came off the board.</p><a class="go" href="/deals/">See all live deals</a></div>` }));
write("robots.txt", `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`);
write("sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${["/", "/deals/", "/watch.html", ...live.map((x) => x.href)].map((u) => `<url><loc>${SITE}${u}</loc></url>`).join("\n")}\n</urlset>\n`);

// Home page: real deals and counts in the HTML. The page's own script redraws them when it loads.
const days = (x) => (Date.parse(x.end) - Date.parse(today)) / 864e5;
const counts = { nLive: live.length, nSoon: live.filter((x) => x.end && days(x) <= 7).length, nCode: live.filter((x) => x.code).length, nCats: cats.length, nGone: D.length - live.length };
let home = src;
const swap = (a, b) => { if (!(a instanceof RegExp ? a.test(home) : home.includes(a))) { console.warn("Home page: could not find", String(a)); return; } home = home.replace(a, () => b); };
for (const [id, n] of Object.entries(counts)) home = home.replace(new RegExp(`(id="${id}"[^>]*>)[^<]*`), (_, a) => a + n);
swap(`id="grid" aria-live="polite"></div>`, `id="grid" aria-live="polite">${live.slice(0, 24).map((x) => `<article class="card" style="--c:${C[x.c] || C.All}"><div class="ct"><span>${esc(x.c)}</span></div><span class="price">${esc(x.p)}</span><div class="cb"><h3><a class="dl" href="${x.href}">${esc(x.t)}</a></h3><p>${esc(x.d)}</p></div></article>`).join("")}</div>`);
swap("const D=[];", `const D=[\n${D.map(({ gone, href, slug, ...x }) => jsonld(x)).join(",\n")}\n];`);
swap("</head>", `<link rel="canonical" href="${SITE}/">\n<script>window.HDB_PAGES=${jsonld(D.map((x) => x.href))}</script>\n</head>`);
write("index.html", home);
write("build-info.json", JSON.stringify({ source, live: live.length, expired: D.length - live.length, built: new Date().toISOString() }));
console.log(`Built ${live.length} live and ${D.length - live.length} expired deal pages from the ${source}.`);
