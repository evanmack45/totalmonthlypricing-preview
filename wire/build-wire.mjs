// The Price Hike Wire (promoted 11/30/2026): writes the site root (receipt + tape), /netflix/, /spotify/, /disney-plus/, /follow/, /<service>/follow/, /follow/copied/, feeds, .ics, stamps.
// Live rules: indexable, canonical = itself, in the sitemap, Cloudflare Web Analytics beacon (the only tracker). /wire-preview/ keeps noindex redirect stubs (see legacyWire).
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildPlans, compute, money, dayFmt, monFmt, slug, c, FIRST_YEAR } from '../src/wire/model.js';
import { receiptHTML, WORD } from '../src/wire/receipt.js';

const SITE = 'https://totalmonthlypricing.com/';
const PRE = '';
export const OLD = 'wire-preview/';
const BEACON = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "aa90a8e64a1e450c81d51544ab7d80f1"}'></script>`; // same snippet and token as the T1 home (3042aac); Evan 11/28 12:27 PM CT
const OG = 'og-wire.png';
export const WIRE_SERVICES = ['Netflix', 'Spotify', 'Disney+'];
export const DEFAULT_IDS = ['netflix-std', 'spotify', 'disney-premium', 'yt-premium', 'apple-tv', 'peacock-prem'];
const INK = { hiked: '#b2300b', same: '#4a4650', cut: '#1f6b3a' };
// How to cancel: steps restated from each company's own help page, read 11/28/2026.
const CANCEL = {
  Netflix: { url: 'https://help.netflix.com/en/node/407', title: 'Netflix Help Center, How to cancel Netflix', steps: ['Open the Manage your membership page. Sign in if asked.', 'Tap or click Cancel.', 'Tap or click Finish Cancellation.'], note: 'Netflix says signing out or deleting the app does not cancel the account.' },
  Spotify: { url: 'https://support.spotify.com/us/article/cancel-premium/', title: 'Spotify Support, How to cancel Premium plans', steps: ['Open Manage your plan on your account page.', 'Select Cancel subscription.'], note: 'Spotify says Premium stays until your next billing date, then the account turns free. If a phone or internet company bills you, cancel with them.' },
  'Disney+': { url: 'https://help.disneyplus.com/article/disneyplus-cancel', title: 'Disney+ Help Center, How to cancel Disney+', steps: ['Log in at DisneyPlus.com in a computer or phone browser.', 'Select your Profile, then Account.', 'Select your Disney+ subscription under Subscription.', 'Select Cancel Subscription.'], note: 'Disney+ says you keep access to the end of the current term. If another company bills you, cancel with them.' },
};
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const host = (u) => new URL(u).hostname.replace(/^www\./, '');
const fnv = (s) => { let h = 0x811c9dc5; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h; };
const wbLabel = (u) => { const m = /web\.archive\.org\/web\/(\d{4})(\d{2})(\d{2})/.exec(u); return m ? `Wayback ${+m[3]} ${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][+m[2] - 1]} ${m[1]}` : null; };
const linkLabel = (u) => wbLabel(u) || host(u);
const firstSrc = (r) => r.sources.primary[0] && !/web\.archive\.org/.test(r.sources.primary[0]) ? r.sources.primary[0] : r.sources.news[0] || r.sources.primary[0] || r.wayback[0];
// One lede for every service page, from the newest ledger row. An announced date is never written as the day the price changed.
export const ledeFor = (r) => {
  const d = dayFmt(r.effective_date), amt = `${money(c(r.old_price))} to ${money(c(r.new_price))}`;
  const head = r.date_kind === 'announced' ? `${r.plan}, announced ${d}, ${amt}.` : r.date_kind === 'reported' ? `${r.plan}, reported ${d}, ${amt}.` : r.date_kind === 'effective_existing' ? `${r.plan}, ${amt} for existing subscribers from ${d}.` : `${r.plan}, ${amt} for new subscribers from ${d}.`;
  return `${r.lede_short ? '' : 'The latest change: '}${r.lede_short ? head[0].toUpperCase() + head.slice(1) : head}${r.existing_line ? ' ' + r.existing_line : ''}`;
};
const kindLabel = { effective_new: 'new subscribers from', effective_existing: 'existing subscribers from', announced: 'announced', reported: 'reported' };

export function stampSVG(tmpl, service, state) {
  let h = fnv(slug(service) + state); const rnd = () => ((h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0) % 10000) / 10000;
  let gaps = ''; for (let i = 0; i < 26; i++) gaps += `<circle cx="${(8 + rnd() * 104).toFixed(1)}" cy="${(8 + rnd() * 104).toFixed(1)}" r="${(0.6 + rnd() * 1.8).toFixed(1)}" fill="#000"/>`;
  const word = WORD[state], name = service.toUpperCase();
  return tmpl.trim().replaceAll('{{UID}}', `${slug(service)}-${state}`).replaceAll('{{LABEL}}', esc(`${word} stamp: ${service}`)).replace('{{GAPS}}', gaps)
    .replace('{{TILT}}', ((rnd() * 14) - 7).toFixed(1)).replaceAll('{{INK}}', INK[state]).replace('{{R2}}', (42 + rnd() * 2).toFixed(1))
    .replace('{{DASH}}', rnd() > 0.5 ? ' stroke-dasharray="3 2"' : '').replace('{{SIZE}}', word.length > 4 ? '21' : '24').replace('{{WORD}}', word).replace('{{SERVICE}}', esc(name.length > 16 ? name.slice(0, 16) : name));
}

const head = ({ title, desc, canonical, css = 'wire.css', extra = '' }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:url" content="${canonical}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE}${OG}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="The Price Hike Wire receipt: what the same subscriptions cost now versus 2022.">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${SITE}${OG}">
<link rel="canonical" href="${canonical}">
<meta name="theme-color" content="#1d1b22">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/fonts/departure.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${css}">
${extra}</head>`;

const followScript = `<script>
(function () {
  const status = document.getElementById('follow-status');
  const ping = () => { const f = document.createElement('iframe'); f.className = 'vh'; f.title = 'Copied'; f.src = '/follow/copied/'; document.body.appendChild(f); };
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const url = btn.getAttribute('data-copy');
      try { await navigator.clipboard.writeText(url); if (status) status.textContent = 'Copied.'; }
      catch { if (status) status.textContent = url; }
      ping();
    });
  });
  document.querySelectorAll('a[data-ping-copy]').forEach((a) => a.addEventListener('click', ping));
})();
</script>`;

function followHero(rows, { cap, ledgerHref, updated, mode }) {
  const n = rows.length;
  let list;
  if (mode === 'rows') {
    const rec = [...rows].sort((a, b) => b.effective_date.localeCompare(a.effective_date) || a.id.localeCompare(b.id));
    list = `<ol class="fh-list fh-rows">${rec.map((r) => `<li><span class="fh-row"><span class="fh-plan">${esc(r.plan)}</span> <span class="num">${money(c(r.old_price))} → ${money(c(r.new_price))}</span></span><a href="${esc(firstSrc(r))}" rel="noopener">${esc(dayFmt(r.effective_date))} · ${esc(linkLabel(firstSrc(r)))}</a></li>`).join('')}</ol>`;
  } else {
    const by = new Map();
    for (const r of rows) by.set(r.service, (by.get(r.service) || 0) + 1);
    const groups = [...by.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    list = `<ol class="fh-list fh-services">${groups.map(([s, k]) => `<li><span>${esc(s)}</span><span class="num">${k}</span></li>`).join('')}</ol>`;
  }
  return `<figure id="follow-hero" class="follow-hero"><div class="fh-head"><div class="fh-num">${n}</div><figcaption>${esc(cap)}</figcaption></div>${list}<a class="fh-src" href="${esc(ledgerHref)}">ledger.json, updated ${dayFmt(updated)}</a></figure>`;
}

const followItem = (inner) => `<li>${inner}</li>`;
function followHTML({ title, desc, canonical, css, backHref, backLabel, h1, lede, items, also = '', hero = '' }) {
  return `${head({ title, desc, canonical, css })}
<body class="wire svc">
<header class="s-top"><a href="${esc(backHref)}" class="s-back">← ${esc(backLabel)}</a><span class="s-brand">THE PRICE HIKE WIRE</span></header>
<main class="s-main">
<h1>${esc(h1)}</h1>
<p class="lede">${esc(lede)}</p>
${hero}
<ul class="s-follow">${items.join('')}</ul>
<p class="follow-note" id="follow-status" role="status"></p>
${also}
<div class="kit-slot" role="note"><b>Reserved for email alerts</b><br>A Kit sign-up form may go here later. For now, follow by feed or calendar.</div>
</main>
${BEACON}
${followScript}
</body>
</html>
`;
}

function tapeHTML(rows, base) {
  const item = (r, dup) => `<li class="tp tp-${r.stamp.toLowerCase()}"><span class="tp-s">${esc(r.service.toUpperCase())}</span> <span class="tp-w">${r.stamp}</span> <span class="tp-p">${esc(r.plan)} ${money(c(r.old_price))}→${money(c(r.new_price))}</span> <span class="tp-d">${r.date_kind === 'announced' ? 'ann. ' : r.date_kind === 'reported' ? 'rep. ' : ''}${dayFmt(r.effective_date)}</span> <a class="tp-a" href="${esc(firstSrc(r))}" rel="noopener"${dup ? ' tabindex="-1"' : ''}>${esc(host(firstSrc(r)))}</a></li>`;
  return `<div class="tape-wrap" id="tape">
 <button type="button" class="tape-btn" id="tape-pause" aria-pressed="false" aria-controls="tape-track"><span class="tb-ic" aria-hidden="true">❚❚</span><span class="tb-t">Pause</span></button>
 <div class="tape" role="region" aria-label="Price changes, newest first" tabindex="0"><div class="tape-track" id="tape-track"><ul class="tape-list">${rows.map((r) => item(r, false)).join('')}</ul><ul class="tape-list tape-dup" aria-hidden="true">${rows.map((r) => item(r, true)).join('')}</ul></div></div>
 <button type="button" class="tape-btn" id="tape-list" aria-pressed="false" aria-controls="tape-track"><span class="tb-t">List</span></button>
</div>`;
}

function stepChart(svcRows, plans, ids, today) {
  const W = 640, H = 200, T = 8, B = 8, x0 = Date.parse(`${FIRST_YEAR}-01-01`), x1 = Date.parse(today);
  const series = ids.map((id) => plans[id]).filter(Boolean);
  const maxC = Math.max(...series.flatMap((p) => [p.startC, ...p.steps.map((s) => s.c)]), 100);
  const X = (d) => ((Date.parse(d) - x0) / (x1 - x0)) * W, Y = (v) => T + (1 - v / (maxC * 1.08)) * (H - T - B);
  const cols = ['#b2300b', '#1d1b22', '#6b6672', '#1f6b3a'];
  const paths = series.map((p, i) => { const from = p.from < `${FIRST_YEAR}-01-01` ? `${FIRST_YEAR}-01-01` : p.from; let d = `M${X(from).toFixed(1)},${Y(p.startC).toFixed(1)}`;
    for (const s of p.steps) d += ` H${X(s.date).toFixed(1)} V${Y(s.c).toFixed(1)}`; d += ` H${W}`;
    return `<path d="${d}" fill="none" stroke="${cols[i % 4]}" stroke-width="3" vector-effect="non-scaling-stroke"/>`; });
  const years = []; for (let y = FIRST_YEAR; `${y}-01-01` <= today; y++) years.push(y);
  const grid = years.map((y) => `<line x1="${X(`${y}-01-01`).toFixed(1)}" x2="${X(`${y}-01-01`).toFixed(1)}" y1="0" y2="${H}" class="g" vector-effect="non-scaling-stroke"/>`).join('');
  const axis = years.map((y) => { const s = Date.parse(`${y}-01-01`), e = Math.min(Date.parse(`${y + 1}-01-01`), x1); return `<span style="flex:${((e - s) / (x1 - x0)).toFixed(4)}">${y}</span>`; }).join('');
  const legend = series.map((p, i) => { const last = p.steps.length ? p.steps.at(-1).c : p.startC; return `<li><i style="background:${cols[i % 4]}"></i>${esc(p.plan)} ${money(p.startC)} → ${money(last)}${p.from > `${FIRST_YEAR}-01-01` ? `, records begin ${dayFmt(p.from)}` : ''}</li>`; }).join('');
  return `<svg class="step" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Step chart of ${esc(series.map((p) => p.plan).join(', '))} prices since ${FIRST_YEAR}. The legend and the list below give every value.">${grid}${paths.join('')}</svg><div class="axis" aria-hidden="true">${axis}</div><ul class="legend">${legend}</ul>`;
}

const ledgerItem = (r) => `<li class="lg"><div class="lg-top"><span class="lg-d">${dayFmt(r.effective_date)}</span><span class="lg-w lg-${r.stamp.toLowerCase()}">${r.stamp}</span></div>
<div class="lg-p"><b>${esc(r.plan)}</b> ${money(c(r.old_price))} → ${money(c(r.new_price))}</div>
<div class="lg-k">${esc(kindLabel[r.date_kind])} ${dayFmt(r.effective_date)}${r.announced_date && r.announced_date !== r.effective_date ? `; announced ${dayFmt(r.announced_date)}` : ''}${r.t1_tracked ? '' : '; plan not on the receipt'}</div>
<div class="lg-s">${[...new Set([...r.sources.primary, ...r.sources.news, ...r.wayback])].map((u) => `<a href="${esc(u)}" rel="noopener">${esc(linkLabel(u))}</a>`).join(' ')}</div>
${r.note ? `<p class="lg-n">${esc(r.note)}</p>` : ''}</li>`;

function atom({ id, title, self, alt, rows, updated }) {
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
<id>${id}</id>
<title>${esc(title)}</title>
<subtitle>Verified US list-price changes. Each entry links its sources.</subtitle>
<link rel="self" type="application/atom+xml" href="${self}"/>
<link rel="alternate" type="text/html" href="${alt}"/>
<updated>${updated}T00:00:00Z</updated>
<author><name>Total Monthly Pricing</name><uri>${SITE}</uri></author>
${rows.map((r) => `<entry>
<id>tag:totalmonthlypricing.com,2026:wire/${r.id}</id>
<title>${esc(`${r.service} ${r.plan}: ${money(c(r.old_price))} to ${money(c(r.new_price))} (${r.stamp})`)}</title>
<updated>${r.effective_date}T12:00:00Z</updated>
<published>${r.effective_date}T12:00:00Z</published>
<link rel="alternate" type="text/html" href="${esc(firstSrc(r))}"/>
<category term="${r.stamp}"/>
<content type="html">${esc(`<p>${r.service} ${r.plan}, US, per month: ${money(c(r.old_price))} to ${money(c(r.new_price))}, ${kindLabel[r.date_kind]} ${dayFmt(r.effective_date)}.</p>${r.note ? `<p>${r.note}</p>` : ''}<p>Sources: ${[...r.sources.primary, ...r.sources.news, ...r.wayback].map((u) => `<a href="${u}">${host(u)}</a>`).join(', ')}</p>`)}</content>
</entry>`).join('\n')}
</feed>
`;
}

function ics(rows, name, stampDate) {
  const fold = (line) => { const out = []; let s = line; while (Buffer.byteLength(s) > 74) { let n = 74; while (Buffer.byteLength(s.slice(0, n)) > 74) n--; out.push(s.slice(0, n)); s = ' ' + s.slice(n); } out.push(s); return out.join('\r\n'); };
  const tx = (s) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const next = (d) => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10).replace(/-/g, ''); };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Total Monthly Pricing//Price Hike Wire//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${tx(name)}`];
  for (const r of rows) lines.push('BEGIN:VEVENT', `UID:${r.id}@totalmonthlypricing.com`, `DTSTAMP:${stampDate.replace(/-/g, '')}T000000Z`, `DTSTART;VALUE=DATE:${r.effective_date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${next(r.effective_date)}`,
    `SUMMARY:${tx(`${r.service} ${r.plan} ${money(c(r.old_price))} to ${money(c(r.new_price))}`)}`, `DESCRIPTION:${tx(`${r.stamp}. US list price per month. ${kindLabel[r.date_kind]} ${dayFmt(r.effective_date)}${r.announced_date ? `; announced ${dayFmt(r.announced_date)}` : ''}. Source: ${firstSrc(r)}`)}`, `URL:${firstSrc(r)}`, 'TRANSP:TRANSPARENT', 'END:VEVENT');
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

export function buildWire({ here, out, prices }) {
  const ledger = JSON.parse(readFileSync(join(here, 'data/ledger.json'), 'utf8'));
  const tmpl = readFileSync(join(here, 'src/wire/stamp.svg.tmpl'), 'utf8');
  const today = new Date(Date.now() - 6 * 3600e3).toISOString().slice(0, 10); // build day, CT
  const dir = join(out, PRE);
  mkdirSync(join(dir, 'stamps'), { recursive: true });
  // Stamps: one template, every service x HIKED/SAME/CUT.
  const services = [...new Set([...prices.items.map((i) => i.service), ...ledger.rows.map((r) => r.service)])];
  for (const s of services) for (const st of ['hiked', 'same', 'cut']) writeFileSync(join(dir, 'stamps', `${slug(s)}-${st}.svg`), stampSVG(tmpl, s, st) + '\n');
  const rows = [...ledger.rows].sort((a, b) => b.effective_date.localeCompare(a.effective_date) || a.id.localeCompare(b.id));
  const plans = buildPlans(ledger, prices);
  const R = compute(plans, DEFAULT_IDS, FIRST_YEAR, today);
  const thisYear = +today.slice(0, 4);
  const groups = [];
  for (const p of Object.values(plans)) { let g = groups.find((x) => x.name === p.group); if (!g) groups.push((g = { name: p.group, items: [] })); g.items.push(p); }
  const pickList = groups.map((g) => `<fieldset><legend>${esc(g.name)}</legend>${g.items.map((p) => `<label class="pk"><input type="checkbox" value="${p.id}"${DEFAULT_IDS.includes(p.id) ? ' checked' : ''}><span class="pk-n">${esc(p.service)} ${esc(p.plan)}</span><span class="pk-p">${money(p.nowC)}</span><span class="pk-r">${p.from <= `${FIRST_YEAR}-01-01` ? `records from Jan ${FIRST_YEAR}` : `records begin ${dayFmt(p.from)}`}</span></label>`).join('')}</fieldset>`).join('');
  const modelData = { plans, firstYear: FIRST_YEAR, defaults: DEFAULT_IDS, built: today };
  // "Newest hikes": the newest HIKED row of each of the three most recently hiked services, receipt plans first.
  const newest = []; for (const r of rows.filter((x) => x.stamp === 'HIKED' && x.t1_tracked)) { if (newest.some((x) => x.service === r.service)) continue; newest.push(r); if (newest.length === 3) break; }
  const newHikes = newest.map((r) => { const same = rows.filter((x) => x.service === r.service && x.stamp === 'HIKED' && x.t1_tracked && x.effective_date === r.effective_date).sort((a, b) => (b.new_price - b.old_price) - (a.new_price - a.old_price))[0]; return same; });
  const newPanel = `<section class="w-new" aria-labelledby="h-new" id="newest"><h2 id="h-new">Newest hikes</h2><ul class="nw-list">${newHikes.map((r) => `<li class="nw"><span class="nw-s">${esc(r.service)} ${esc(r.plan)}</span><span class="nw-p num">${money(c(r.old_price))} → ${money(c(r.new_price))}</span><span class="nw-d">${r.date_kind === 'announced' ? 'announced ' : ''}${dayFmt(r.effective_date)}</span><a class="nw-a" href="${esc(firstSrc(r))}" rel="noopener">${esc(linkLabel(firstSrc(r)))}</a></li>`).join('')}</ul></section>`;
  const home = `${head({ extra: `<script>if(/^#(p=|prices)/.test(location.hash))location.replace('calculator/'+location.search+location.hash)</script>\n`, title: 'The Price Hike Wire: your apps, priced since you joined', desc: 'A receipt of what the same subscriptions cost now versus the year you joined, from a dated, sourced ledger of US price changes.', canonical: SITE })}
<body class="wire">
<a class="skip" href="#receipt">Skip to the receipt</a>
${tapeHTML(rows)}
<main class="w-main">
<div class="w-intro"><h1>Your apps got pricier. Here's the receipt.</h1>
<p class="lede">Same plans, priced since you joined, with a date and a source on each change.</p></div>
<div class="w-ctrl">
 <label class="sel"><span class="vh">Year you joined</span><select id="join">${Array.from({ length: thisYear - FIRST_YEAR + 1 }, (_, i) => FIRST_YEAR + i).map((y) => `<option value="${y}"${y === FIRST_YEAR ? ' selected' : ''}>Joined ${y}</option>`).join('')}</select></label>
 <button type="button" class="b-ghost" id="apps-btn" aria-haspopup="dialog">Apps <span id="apps-n">(${DEFAULT_IDS.length})</span></button>
 <button type="button" class="b-ink" id="share-btn" aria-haspopup="dialog">Share</button>
</div>
<article class="receipt" id="receipt" aria-label="Receipt" aria-live="polite">${receiptHTML(R, `stamps/${slug(R.stamp.service)}-${R.stamp.state}.svg`)}</article>
<nav class="w-svc" aria-label="Price history by service"><span class="w-svc-l">Price history by service</span> ${WIRE_SERVICES.map((s) => `<a href="${slug(s)}/">${esc(s)}</a>`).join(' ')}</nav>
${newPanel}
<footer class="w-foot"><p>US list prices for new subscribers, month by month from the 1st. Existing subscribers often paid later. A plan with no record for a month is left out, never guessed. Your picks stay in this page and its link.</p>
<p>Ledger updated ${dayFmt(ledger.updated)}.</p>
<p><a href="ledger.json">ledger.json</a> · <a href="follow/">Follow changes</a> · <a href="feed.xml">All changes (Atom)</a> · <a href="announced.ics">Announced dates (.ics)</a></p>
<p><a href="calculator/">Subscription calculator</a> · <a href="streaming-price-history/">Streaming price history</a> · <a href="data/">Price data (CC BY 4.0)</a></p></footer>
</main>
<dialog id="pick" aria-labelledby="pick-h"><form method="dialog" class="dlg"><h2 id="pick-h">Your apps</h2><div class="pk-list">${pickList}</div><div class="dlg-acts"><button type="button" class="b-ghost" id="pick-clear">Clear</button><button class="b-ink" value="done">Done</button></div></form></dialog>
<dialog id="share" aria-labelledby="share-h"><div class="dlg"><h2 id="share-h">Share your receipt</h2><img id="share-img" alt="Your receipt as an image" width="540" height="675"><p class="share-url"><span class="vh">Link: </span><span id="share-url"></span></p><div class="dlg-acts"><button type="button" class="b-ghost" id="share-copy">Copy link</button><a class="b-ghost" id="share-dl" download="price-hike-receipt.png" href="#">Download image</a><button type="button" class="b-ink" id="share-native" hidden>Share…</button><button type="button" class="b-ghost" id="share-close">Close</button></div><p class="share-note" id="share-note" role="status"></p></div></dialog>
<script id="wire-data" type="application/json">${JSON.stringify(modelData).replace(/</g, '\\u003c')}</script>
<script type="module" src="wire.js"></script>
${BEACON}
</body>
</html>
`;
  writeFileSync(join(dir, 'index.html'), home);
  copyFileSync(join(here, 'src/wire/wire.css'), join(dir, 'wire.css'));
  copyFileSync(join(here, 'src/wire/wire.js'), join(dir, 'wire.js'));
  copyFileSync(join(here, 'src/wire/model.js'), join(dir, 'model.js'));
  copyFileSync(join(here, 'src/wire/receipt.js'), join(dir, 'receipt.js'));
  copyFileSync(join(here, 'data/ledger.json'), join(dir, 'ledger.json'));
  const updated = ledger.updated;
  writeFileSync(join(dir, 'feed.xml'), atom({ id: 'tag:totalmonthlypricing.com,2026:wire', title: 'The Price Hike Wire: all changes', self: `${SITE}${PRE}feed.xml`, alt: `${SITE}${PRE}`, rows, updated }));
  writeFileSync(join(dir, 'announced.ics'), ics(rows, 'Price Hike Wire: announced price dates', updated));
  for (const s of WIRE_SERVICES) {
    const sl = slug(s), sr = rows.filter((r) => r.service === s), cx = CANCEL[s];
    const now = prices.items.filter((i) => i.service === s);
    const ids = now.filter((i) => i.per === 'month' && (ledger.rows.some((r) => r.t1_id === i.id))).map((i) => i.id);
    const last = sr[0], st = last.stamp.toLowerCase();
    mkdirSync(join(dir, sl), { recursive: true });
    const page = `${head({ title: `${s} price history, US`, desc: `Every verified US ${s} price change since ${FIRST_YEAR}, with dates and sources, how to cancel, and feeds.`, canonical: `${SITE}${sl}/`, css: '../wire.css' })}
<body class="wire svc">
<header class="s-top"><a href="../" class="s-back">← The receipt</a><span class="s-brand">THE PRICE HIKE WIRE</span></header>
<main class="s-main">
<div class="s-head"><div><h1>${esc(s)} price history</h1><p class="lede">${esc(ledeFor(last))}</p></div><img class="s-stamp" src="../stamps/${sl}-${st}.svg" alt="${WORD[st]} stamp: ${esc(s)}" width="120" height="120"></div>
<section aria-labelledby="h-now"><h2 id="h-now">Today, per month</h2><ul class="s-now">${now.map((i) => `<li><span>${esc(i.plan)}</span><span class="num">${money(c(i.price))}${i.per === 'year' ? '/yr' : ''}</span><a href="${esc(i.source)}" rel="noopener">${esc(host(i.source))}</a><span class="ck">checked ${dayFmt(i.checked)}</span></li>`).join('')}</ul></section>
<section aria-labelledby="h-hist"><h2 id="h-hist">Every change since ${FIRST_YEAR}</h2>
<figure class="s-chart">${stepChart(sr, plans, ids, today)}<figcaption>Receipt plans only. A line starts where its records begin.</figcaption></figure>
<ol class="ledger">${sr.map(ledgerItem).join('')}</ol></section>
<section aria-labelledby="h-cancel" id="cancel"><h2 id="h-cancel">How to cancel</h2><ol class="s-steps">${cx.steps.map((t) => `<li>${esc(t)}</li>`).join('')}</ol><p class="s-note">${esc(cx.note)} Steps from <a href="${cx.url}" rel="noopener">${esc(cx.title)}</a>, read 28 Nov 2026.</p></section>
<p class="s-note">Ledger updated ${dayFmt(ledger.updated)}.</p>
<section aria-labelledby="h-follow" id="follow"><h2 id="h-follow">Follow ${esc(s)} prices</h2>
<ul class="s-follow"><li><a href="follow/">Follow ${esc(s)} on a page</a></li><li><a href="feed.xml">${esc(s)} feed (Atom)</a></li><li><a href="../feed.xml">All changes (Atom)</a></li><li><a href="announced.ics">${esc(s)} dates (.ics)</a></li><li><a href="../announced.ics">All dates (.ics)</a></li></ul>
<div class="kit-slot" role="note"><b>Reserved for email alerts</b><br>A Kit sign-up form may go here later. For now, follow by feed or calendar.</div></section>
</main>
${BEACON}
</body>
</html>
`;
    writeFileSync(join(dir, sl, 'index.html'), page);
    writeFileSync(join(dir, sl, 'feed.xml'), atom({ id: `tag:totalmonthlypricing.com,2026:wire/${sl}`, title: `The Price Hike Wire: ${s}`, self: `${SITE}${PRE}${sl}/feed.xml`, alt: `${SITE}${PRE}${sl}/`, rows: sr, updated }));
    writeFileSync(join(dir, sl, 'announced.ics'), ics(sr, `Price Hike Wire: ${s}`, updated));
  }

  const followLede = 'Use the Atom feed or the calendar of announced dates. Email alerts may come later.';
  const followCap = 'Dated US list-price changes in the ledger.';
  const alsoServices = `<ul class="s-follow">${WIRE_SERVICES.map((s) => followItem(`<a href="../${slug(s)}/follow/">Follow ${esc(s)}</a>`)).join('')}</ul>`;
  mkdirSync(join(dir, 'follow'), { recursive: true });
  writeFileSync(join(dir, 'follow', 'index.html'), followHTML({
    title: 'Follow the Price Hike Wire',
    desc: 'Atom feeds and a calendar of announced US price dates for the Price Hike Wire. Email alerts may come later.',
    canonical: `${SITE}follow/`,
    css: '../wire.css',
    backHref: '../',
    backLabel: 'The receipt',
    h1: 'Follow price changes',
    lede: followLede,
    hero: followHero(rows, { cap: followCap, ledgerHref: '../ledger.json', updated, mode: 'services' }),
    items: [
      followItem(`<a href="../feed.xml">All changes (Atom)</a>`),
      followItem(`<a href="../announced.ics" data-ping-copy>All dates (.ics)</a>`),
      followItem(`<button type="button" data-copy="${SITE}feed.xml">Copy feed URL</button>`),
    ],
    also: alsoServices,
  }));
  for (const s of WIRE_SERVICES) {
    const sl = slug(s), sr = rows.filter((r) => r.service === s);
    mkdirSync(join(dir, sl, 'follow'), { recursive: true });
    writeFileSync(join(dir, sl, 'follow', 'index.html'), followHTML({
      title: `Follow ${s} prices`,
      desc: `Atom feeds and a calendar of announced US ${s} price dates. Email alerts may come later.`,
      canonical: `${SITE}${sl}/follow/`,
      css: '../../wire.css',
      backHref: '../',
      backLabel: s,
      h1: `Follow ${s} prices`,
      lede: followLede,
      hero: followHero(sr, { cap: followCap, ledgerHref: '../../ledger.json', updated, mode: 'rows' }),
      items: [
        followItem(`<a href="../feed.xml">${esc(s)} feed (Atom)</a>`),
        followItem(`<a href="../../feed.xml">All changes (Atom)</a>`),
        followItem(`<a href="../announced.ics" data-ping-copy>${esc(s)} dates (.ics)</a>`),
        followItem(`<a href="../../announced.ics" data-ping-copy>All dates (.ics)</a>`),
        followItem(`<button type="button" data-copy="${SITE}${sl}/feed.xml">Copy ${esc(s)} feed URL</button>`),
      ],
    }));
  }
  mkdirSync(join(dir, 'follow', 'copied'), { recursive: true });
  writeFileSync(join(dir, 'follow', 'copied', 'index.html'), `${head({ title: 'Copied', desc: 'The feed or calendar link was copied, or the calendar file was saved.', canonical: `${SITE}follow/copied/`, css: '../../wire.css', extra: '<meta name="robots" content="noindex">\n' })}
<body class="wire svc">
<header class="s-top"><a href="/follow/" class="s-back">← Follow changes</a><span class="s-brand">THE PRICE HIKE WIRE</span></header>
<main class="s-main">
<h1>Copied</h1>
<p class="lede">If you just copied a feed or saved a calendar, it is on your clipboard or in your downloads.</p>
${followHero(rows, { cap: followCap, ledgerHref: '../../ledger.json', updated, mode: 'services' })}
<ul class="s-follow"><li><a href="/follow/">Back to follow</a></li></ul>
</main>
${BEACON}
</body>
</html>
`);

  return { rows: rows.length, R, today };
}

// Redirect stub: noindex, canonical = the target, meta refresh (drops the hash) plus a script that keeps the query and the #r=... hash first. No beacon.
export const stubHTML = (target, rel) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<link rel="canonical" href="${target}">
<title>Moved: The Price Hike Wire</title>
<script>location.replace('${rel}' + location.search + location.hash)</script>
<meta http-equiv="refresh" content="0; url=${rel}">
</head>
<body>
<p>This page moved to <a href="${rel}">${target.replace('https://', '')}</a>.</p>
</body>
</html>
`;

// /wire-preview/: the four preview pages become noindex redirect stubs. Data files that were published there (ledger.json, feeds, .ics,
// stamps) keep answering at their old URLs as copies of the live files, so no URL that was live breaks. Stubs stay out of the sitemap.
export function legacyWire({ out }) {
  const dir = join(out, OLD);
  mkdirSync(join(dir, 'stamps'), { recursive: true });
  const map = { '': ['', '../'], netflix: ['netflix/', '../../netflix/'], spotify: ['spotify/', '../../spotify/'], 'disney-plus': ['disney-plus/', '../../disney-plus/'] };
  for (const [sl, [path, rel]] of Object.entries(map)) {
    mkdirSync(join(dir, sl), { recursive: true });
    writeFileSync(join(dir, sl, 'index.html'), stubHTML(SITE + path, rel));
    if (sl) for (const f of ['feed.xml', 'announced.ics']) copyFileSync(join(out, sl, f), join(dir, sl, f));
  }
  for (const f of ['feed.xml', 'announced.ics', 'ledger.json']) copyFileSync(join(out, f), join(dir, f));
  for (const f of readdirSync(join(out, 'stamps'))) copyFileSync(join(out, 'stamps', f), join(dir, 'stamps', f));
  return Object.entries(map).map(([sl, [path]]) => [`/${OLD}${sl ? sl + '/' : ''}`, `/${path}`]);
}
