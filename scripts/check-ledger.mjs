// Usage: node scripts/check-ledger.mjs (build gate; copy of /workspace/gizmo/t1-wire/ledger/check.mjs) [--live]  — validates ledger.json. Fails on: missing/invalid date, no valid source
// (need >=1 primary OR >=2 news on distinct hosts), stamp not matching old/new, bad wayback URL, duplicate id,
// baselines+chain (every default-basket plan needs a baseline in Jan 2022 and an unbroken price chain to T1 today), T1 mismatch (latest row for a t1_id must equal prices.json price). --live also GETs every URL (200-399 passes; 401/403 = warn).
import { readFileSync } from 'fs';
const WANT_BASE = process.argv.includes('--baseline');
const L = JSON.parse(readFileSync(new URL('../data/ledger.json', import.meta.url)));
const T1 = JSON.parse(readFileSync(new URL('../data/prices.json', import.meta.url)));
const t1 = Object.fromEntries(T1.items.map((i) => [i.id, i]));
const errs = [], warns = [], ids = new Set();
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T12:00:00Z')) && new Date(s + 'T12:00:00Z').toISOString().slice(0, 10) === s;
const isUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:'; } catch { return false; } };
const host = (u) => new URL(u).hostname.replace(/^www\./, '');
const today = new Date().toISOString().slice(0, 10);
for (const r of L.rows) {
  const e = (m) => errs.push(`${r.id || '?'}: ${m}`);
  if (!r.id || ids.has(r.id)) e('missing or duplicate id'); ids.add(r.id);
  for (const k of ['service', 'plan']) if (!r[k]) e(`missing ${k}`);
  if (r.region !== 'US' || r.currency !== 'USD') e('region/currency must be US/USD');
  if (!(r.old_price > 0 && r.new_price > 0)) e('bad price');
  if (!isDate(r.effective_date)) e('missing/invalid effective_date'); else if (r.effective_date > today) warns.push(`${r.id}: future date`);
  if (r.announced_date && !isDate(r.announced_date)) e('invalid announced_date');
  if (!isDate(r.checked)) e('missing/invalid checked date');
  if (!['effective_new', 'effective_existing', 'announced', 'reported'].includes(r.date_kind)) e('bad date_kind');
  if (r.id && r.effective_date && !r.id.endsWith(r.effective_date)) e('id does not end with effective_date');
  const want = r.new_price > r.old_price ? 'HIKED' : r.new_price < r.old_price ? 'CUT' : 'SAME';
  if (r.stamp !== want) e(`stamp ${r.stamp} should be ${want}`);
  const P = (r.sources?.primary || []).filter(isUrl), N = (r.sources?.news || []).filter(isUrl);
  const bad = [...(r.sources?.primary || []), ...(r.sources?.news || [])].filter((u) => !isUrl(u));
  if (bad.length) e(`invalid source URL ${bad.join(' ')}`);
  if (!(P.length >= 1 || new Set(N.map(host)).size >= 2 || (r.wayback || []).length >= 2)) e('needs 1 primary, a Wayback before/after pair, or 2 news sources on different hosts');
  if (typeof r.t1_tracked !== 'boolean') e('t1_tracked must be true/false'); else if (r.t1_tracked !== !!r.t1_id) e('t1_tracked disagrees with t1_id');
  for (const w of r.wayback || []) if (!/^https:\/\/web\.archive\.org\/web\/\d{14}\//.test(w)) e(`bad wayback URL ${w}`);
  if (r.t1_id && !t1[r.t1_id]) e(`t1_id ${r.t1_id} not in prices.json`);
}
const latest = {};
for (const r of L.rows) if (r.t1_id && (!latest[r.t1_id] || r.effective_date > latest[r.t1_id].effective_date)) latest[r.t1_id] = r;
for (const [id, r] of Object.entries(latest)) if (t1[id] && Math.abs(t1[id].price - r.new_price) > 0.001) errs.push(`${r.id}: new_price ${r.new_price} != T1 prices.json ${t1[id].price}`);

// ---- baselines, chains, coverage ----
const BASKET = L.default_basket || [], BY = L.baseline_year, COVER_BY = `${BY}-01-31`;
const base = {}; const bids = new Set();
for (const b of L.baselines || []) {
  const e = (m) => errs.push(`${b.id || '?'}: ${m}`);
  if (!b.id || bids.has(b.id)) e('missing or duplicate baseline id'); bids.add(b.id);
  if (!isDate(b.as_of)) e('bad as_of'); if (!isDate(b.checked)) e('bad checked'); if (!(b.price > 0)) e('bad price');
  if (!b.t1_id || !t1[b.t1_id]) e('t1_id missing/not in prices.json'); else base[b.t1_id] = b;
  const wb = b.wayback || [];
  if (!wb.length) e('baseline needs a Wayback snapshot of the company page');
  for (const w of wb) { const m = /^https:\/\/web\.archive\.org\/web\/(\d{4})(\d{2})(\d{2})\d{6}\//.exec(w); if (!m) e('bad wayback URL ' + w); }
  const snap = wb[0] && /web\/(\d{4})(\d{2})(\d{2})/.exec(wb[0]);
  if (snap && `${snap[1]}-${snap[2]}-${snap[3]}` !== b.as_of && !(b.as_of < `${snap[1]}-${snap[2]}-${snap[3]}` && false)) e(`as_of ${b.as_of} must equal the first Wayback snapshot date`);
  for (const u of [...(b.sources?.primary || []), ...(b.sources?.news || [])]) if (!isUrl(u)) e('invalid source URL ' + u);
  if (b.covers_from && (!isDate(b.covers_from) || b.covers_from > b.as_of)) e('covers_from must be a date on or before as_of');
  if (b.as_of > COVER_BY) e(`as_of ${b.as_of} is after ${COVER_BY}: does not cover January ${BY}`);
  const chain = L.rows.filter((r) => r.t1_id === b.t1_id && r.effective_date > b.as_of).sort((x, y) => x.effective_date.localeCompare(y.effective_date));
  let cur = b.price;
  if (b.stamp === 'SAME') {
    const us = b.unchanged_snapshots || [];
    if (chain.length) e('SAME baseline has change rows after it');
    if (us.length < 3 || !us.some((u) => /web\/2026/.test(u))) e('SAME needs >=3 later snapshots, one from 2026');
    for (const u of us) if (!/^https:\/\/web\.archive\.org\/web\/\d{14}\//.test(u)) e('bad unchanged snapshot URL ' + u);
  }
  for (const r of chain) { if (Math.abs(r.old_price - cur) > 0.001) e(`chain break at ${r.id}: old ${r.old_price} but price was ${cur}`); cur = r.new_price; }
  if (t1[b.t1_id] && Math.abs(cur - t1[b.t1_id].price) > 0.001) e(`chain ends at ${cur}, T1 says ${t1[b.t1_id].price}`);
  b._chain = chain;
}
// every plan's rows must chain (old_price = the previous row's new_price), baseline or not
const byPlan = {};
for (const r of L.rows) (byPlan[r.t1_id || r.service + '|' + r.plan] ||= []).push(r);
for (const rs of Object.values(byPlan)) { rs.sort((x, y) => x.effective_date.localeCompare(y.effective_date)); for (let i = 1; i < rs.length; i++) if (Math.abs(rs[i].old_price - rs[i - 1].new_price) > 0.001) errs.push(`${rs[i].id}: old ${rs[i].old_price} != previous row ${rs[i - 1].id} new ${rs[i - 1].new_price}`); }
for (const id of BASKET) if (!base[id]) errs.push(`default basket plan ${id} has no ${BY} baseline`);
const priceOn = (id, date) => { const b = base[id]; let p = b.price; for (const r of b._chain) if (r.effective_date <= date) p = r.new_price; return p; };
const months = []; for (let y = BY, m = 1; `${y}-${String(m).padStart(2, '0')}-01` <= today; m === 12 ? (y++, (m = 1)) : m++) months.push(`${y}-${String(m).padStart(2, '0')}-01`);
let baseSum = 0, nowSum = 0, cum = 0;
if (BASKET.every((id) => base[id])) {
  for (const id of BASKET) { baseSum += base[id].price; nowSum += priceOn(id, today); }
  for (const mo of months) for (const id of BASKET) cum += priceOn(id, mo) - base[id].price;
  if (WANT_BASE) {
    console.log(`\nBASELINE ${BY} (price on 1 Jan ${BY}, list prices, US)`);
    for (const id of BASKET) { const b = base[id]; console.log(`${id.padEnd(15)} ${b.service} ${b.plan}`.padEnd(70) + ` $${b.price.toFixed(2)} -> $${priceOn(id, today).toFixed(2)}  (${b._chain.length} changes${b.stamp === 'SAME' ? ', SAME' : ''}; snapshot ${b.as_of})`); }
    console.log(`monthly basket ${BY}: $${baseSum.toFixed(2)} | today: $${nowSum.toFixed(2)} | more per month: $${(nowSum - baseSum).toFixed(2)} | extra paid Jan ${BY}-${months.at(-1).slice(0, 7)} (${months.length} months): $${cum.toFixed(2)}`);
    for (const id of BASKET) if ((base[id].covers_from || base[id].as_of) > `${BY}-01-01`) console.log(`${id}: records begin ${base[id].covers_from || base[id].as_of}`);
    console.log(`SHARE LINE: Same ${BASKET.length} apps cost me $${(nowSum - baseSum).toFixed(2)} more a month than in ${BY}.`);
  }
}
if (process.argv.includes('--live')) {
  const urls = [...new Set([...L.rows, ...(L.baselines || [])].flatMap((r) => [...(r.sources?.primary || []), ...(r.sources?.news || []), ...(r.wayback || []), ...(r.unchanged_snapshots || [])]))];
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
  const get = async (u) => { for (let i = 0; i < 4; i++) { try { const x = await fetch(u, { headers: { 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(60000) }); if (x.status === 429 || x.status >= 500) throw new Error('retry'); return [u, x.status]; } catch (err) { if (i === 3) return [u, 'ERR ' + (err.cause?.code || err.name)]; await new Promise((r) => setTimeout(r, 2500 * (i + 1))); } } };
  const wb = urls.filter((u) => u.includes('web.archive.org')), other = urls.filter((u) => !u.includes('web.archive.org'));
  const wbRes = (async () => { const o = []; for (const u of wb) { o.push(await get(u)); await new Promise((r) => setTimeout(r, 800)); } return o; })(); // Wayback rate-limits parallel fetches
  const res = [...(await Promise.all(other.map(get))), ...(await wbRes)];
  for (const [u, s] of res) { if (s === 401 || s === 403 || s === 429) warns.push(`live ${s} (bot-blocked, check by hand) ${u}`); else if (!(s >= 200 && s < 400)) errs.push(`live ${s} ${u}`); }
  console.log(`live: ${res.filter(([, s]) => s >= 200 && s < 400).length}/${urls.length} URLs 2xx/3xx`);
}
const ev = new Set(L.rows.map((r) => r.service + '|' + r.effective_date));
console.log(`baselines ${(L.baselines || []).length} | tracked-plan rows ${L.rows.filter((r) => r.t1_tracked).length} | untracked-plan rows ${L.rows.filter((r) => !r.t1_tracked).length}`);
console.log(`rows ${L.rows.length} | events ${ev.size} | services ${new Set(L.rows.map((r) => r.service)).size} | HIKED ${L.rows.filter((r) => r.stamp === 'HIKED').length} CUT ${L.rows.filter((r) => r.stamp === 'CUT').length} SAME ${L.rows.filter((r) => r.stamp === 'SAME').length}`);
warns.forEach((w) => console.log('WARN ' + w)); errs.forEach((x) => console.log('ERR  ' + x));
console.log(errs.length ? `FAIL (${errs.length})` : 'PASS'); process.exit(errs.length ? 1 : 0);
