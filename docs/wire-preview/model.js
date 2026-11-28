// The Wire's arithmetic. Shared by build-wire.mjs (first paint) and wire.js (browser). No dependencies.
// A plan's price is known only from its first sourced record ("records begin"); before that it is null, never guessed.
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const FIRST_YEAR = 2022;
export const c = (n) => Math.round(n * 100);
export const money = (cents) => { const a = Math.abs(Math.round(cents)); return `${cents < 0 ? '-' : ''}$${Math.floor(a / 100).toLocaleString('en-US')}.${String(a % 100).padStart(2, '0')}`; };
export const dayFmt = (d) => { const [y, m, day] = d.split('-').map(Number); return `${day} ${MON[m - 1]} ${y}`; };
export const monFmt = (d) => { const [y, m] = d.split('-').map(Number); return `${MON[m - 1]} ${y}`; };
export const ymd = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

// plans: id -> { id, service, plan, nowC, from, startC, steps:[{date, c}] }
export function buildPlans(ledger, prices) {
  const out = {};
  for (const it of prices.items) {
    if (it.per !== 'month') continue;
    const base = (ledger.baselines || []).find((b) => b.t1_id === it.id);
    const rows = ledger.rows.filter((r) => r.t1_id === it.id).sort((a, b) => a.effective_date.localeCompare(b.effective_date));
    let from, startC, steps;
    if (base) { from = base.covers_from || base.as_of; startC = c(base.price); steps = rows.filter((r) => r.effective_date > base.as_of).map((r) => ({ date: r.effective_date, c: c(r.new_price) })); }
    else if (rows.length) { from = rows[0].effective_date; startC = c(rows[0].new_price); steps = rows.slice(1).map((r) => ({ date: r.effective_date, c: c(r.new_price) })); }
    else { from = it.checked; startC = c(it.price); steps = []; }
    out[it.id] = { id: it.id, service: it.service, plan: it.plan, nowC: c(it.price), from, startC, steps, group: it.group };
  }
  return out;
}
export const priceOn = (p, date) => { if (date < p.from) return null; let v = p.startC; for (const s of p.steps) if (s.date <= date) v = s.c; return v; };

export function compute(plans, ids, year, today) {
  const join = `${year}-01-01`, picked = ids.map((id) => plans[id]).filter(Boolean);
  const months = [];
  for (let y = year, m = 1; `${y}-${String(m).padStart(2, '0')}-01` <= today; m === 12 ? (y++, (m = 1)) : m++) months.push(`${y}-${String(m).padStart(2, '0')}-01`);
  const lines = picked.map((p) => { const start = p.from > join ? p.from : join; const thenC = priceOn(p, start), nowC = priceOn(p, today);
    return { id: p.id, name: `${p.service} ${p.plan}`, service: p.service, thenC, nowC, begins: p.from > join ? p.from : null }; });
  const byMonth = months.map((m) => { let t = 0, extra = 0, n = 0; picked.forEach((p, i) => { const v = priceOn(p, m); if (v !== null) { t += v; extra += v - lines[i].thenC; n++; } }); return { m, c: t, extra, n }; });
  const thenC = lines.reduce((s, l) => s + l.thenC, 0), nowC = lines.reduce((s, l) => s + l.nowC, 0);
  const extraC = byMonth.reduce((s, x) => s + x.extra, 0), diff = nowC - thenC, n = lines.length;
  const apps = `${n} app${n === 1 ? '' : 's'}`;
  const share = !n ? '' : diff === 0 ? `Same ${apps} cost me the same a month as in ${year}.` : `Same ${apps} cost me ${money(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} a month than in ${year}.`;
  let top = null; for (const l of lines) { const d = l.nowC - l.thenC; if (!top || Math.abs(d) > Math.abs(top.d) || (d > 0 && top.d <= 0)) top = { ...l, d }; }
  const stamp = !top ? null : { state: top.d > 0 ? 'hiked' : top.d < 0 ? 'cut' : 'same', service: top.service };
  return { year, join, months, byMonth, lines, thenC, nowC, extraC, diff, share, stamp };
}

// #r=2022:netflix-std,spotify  <->  { year, ids }
export const encode = (year, ids) => `#r=${year}:${ids.join(',')}`;
export function decode(hash, plans, thisYear) {
  const m = /^#r=(\d{4}):([a-z0-9,-]*)$/.exec(hash || ''); if (!m) return null;
  const year = Math.min(Math.max(+m[1], FIRST_YEAR), thisYear);
  const ids = [...new Set(m[2].split(',').filter((id) => plans[id]))];
  return { year, ids };
}
export const slug = (service) => service.toLowerCase().replace(/\+/g, '-plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
