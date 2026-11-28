// Receipt markup, shared by the build (first paint) and wire.js (every change). Browser-safe.
import { money, dayFmt, monFmt } from './model.js';
export const WORD = { hiked: 'HIKED', same: 'SAME', cut: 'CUT' };
const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export function receiptHTML(R, stampFile) {
  const max = Math.max(...R.byMonth.map((x) => x.c), 1), w = 300, hgt = 64, bw = w / Math.max(R.byMonth.length, 1);
  const thenY = hgt - (R.thenC / max) * hgt;
  const bars = R.byMonth.map((x, i) => { const bh = (x.c / max) * hgt; return `<rect x="${(i * bw + 0.4).toFixed(2)}" y="${(hgt - bh).toFixed(2)}" width="${Math.max(bw - 0.8, 0.6).toFixed(2)}" height="${bh.toFixed(2)}"${x.extra > 0 ? ' class="up"' : ''}/>`; }).join('');
  const last = R.months.at(-1) || R.join;
  const extraNeg = R.extraC < 0;
  return `<div class="r-head"><div class="r-title">THE PRICE HIKE WIRE<br><span id="r-joined">SINCE JAN ${R.year}</span></div>${R.stamp ? `<img class="r-stamp" id="r-stamp" src="${stampFile}" alt="${WORD[R.stamp.state]} stamp: ${esc(R.stamp.service)}" width="104" height="104">` : '<span class="r-stamp" id="r-stamp"></span>'}</div>
<div class="r-cols" aria-hidden="true"><span>PLAN</span><span>JAN ${R.year}</span><span>NOW</span></div>
<ul class="r-lines" id="r-lines">${R.lines.map((l) => `<li><span class="rl-n">${esc(l.name)}</span><span class="rl-t"><span class="vh">${R.year}: </span>${money(l.thenC)}</span><span class="rl-w"><span class="vh">now: </span>${money(l.nowC)}</span>${l.begins ? `<span class="rl-b">records begin ${dayFmt(l.begins)}</span>` : ''}</li>`).join('')}</ul>
<div class="r-sum"><span>A MONTH</span><span id="r-then">${money(R.thenC)}</span><span id="r-now">${money(R.nowC)}</span></div>
<div class="r-due"><div class="r-lbl" id="r-lbl">${extraNeg ? 'PAID LESS SINCE YOU JOINED' : 'EXTRA PAID SINCE YOU JOINED'}, AT LIST PRICES</div><div class="r-big" id="r-big">${extraNeg ? '−' + money(-R.extraC) : '+' + money(R.extraC)}</div>
<div class="r-share" id="r-share">${esc(R.share)}</div>
<details class="r-how"><summary>How we count</summary><p>List prices, from the date each change hit new subscribers. Existing subscribers often paid later.</p></details></div>
<div class="r-chart"><svg id="r-bars" viewBox="0 0 ${w} ${hgt}" preserveAspectRatio="none" role="img" aria-label="Monthly tab from ${monFmt(R.join)} to ${monFmt(last)}: ${money(R.byMonth[0]?.c || 0)} first month, ${money(R.byMonth.at(-1)?.c || 0)} last month">${bars}<line x1="0" x2="${w}" y1="${thenY.toFixed(2)}" y2="${thenY.toFixed(2)}" class="base"/></svg>
<div class="r-cap" id="r-cap">Your tab, month by month, ${monFmt(R.join)} to ${monFmt(last)}, at list prices</div></div>
<details class="r-months"><summary id="r-msum">Every month (${R.byMonth.length})</summary><ol id="r-mlist">${R.byMonth.map((x) => `<li><span>${monFmt(x.m)}</span><span>${money(x.c)}</span></li>`).join('')}</ol></details>`;
}

