// The Price Hike Wire, browser side. Inputs stay in this page and its #r= link; nothing is stored or sent.
import { compute, money, monFmt, dayFmt, encode, decode, ymd, slug } from './model.js';
import { receiptHTML, WORD } from './receipt.js';
const D = JSON.parse(document.getElementById('wire-data').textContent);
const plans = D.plans, today = ymd(new Date()) < D.built ? D.built : ymd(new Date()), thisYear = +today.slice(0, 4);
const $ = (id) => document.getElementById(id);
const st = { year: D.firstYear, ids: [...D.defaults] };
let R = null;
const stampFile = (s) => (s ? `stamps/${slug(s.service)}-${s.state}.svg` : '');

function render(push) {
  R = compute(plans, st.ids, st.year, today);
  const box = $('receipt');
  box.innerHTML = st.ids.length ? receiptHTML(R, stampFile(R.stamp)) : `<div class="r-head"><div class="r-title">THE PRICE HIKE WIRE<br>SINCE JAN ${st.year}</div></div><p class="r-empty">No apps on the receipt. Tap Apps to add one.</p>`;
  $('apps-n').textContent = `(${st.ids.length})`;
  $('join').value = String(st.year);
  $('share-btn').disabled = !st.ids.length;
  if (push) history.replaceState(null, '', encode(st.year, st.ids));
}
function fromHash() { const h = decode(location.hash, plans, thisYear); if (h) { st.year = h.year; st.ids = h.ids; } return !!h; }

$('join').addEventListener('change', (e) => { st.year = +e.target.value; render(true); });
const pick = $('pick');
$('apps-btn').addEventListener('click', () => { for (const cb of pick.querySelectorAll('input[type=checkbox]')) cb.checked = st.ids.includes(cb.value); pick.showModal(); });
pick.addEventListener('change', (e) => { if (e.target.type !== 'checkbox') return; const id = e.target.value; st.ids = e.target.checked ? [...st.ids.filter((x) => x !== id), id] : st.ids.filter((x) => x !== id); render(true); });
$('pick-clear').addEventListener('click', () => { for (const cb of pick.querySelectorAll('input[type=checkbox]')) cb.checked = false; st.ids = []; render(true); });
window.addEventListener('hashchange', () => { if (fromHash()) render(false); });

// Tape: pause button, list view. Reduced motion is handled in CSS (no movement, scrolls by hand).
const tape = $('tape');
$('tape-pause').addEventListener('click', (e) => { const on = tape.classList.toggle('paused'); const b = e.currentTarget; b.setAttribute('aria-pressed', String(on)); b.querySelector('.tb-t').textContent = on ? 'Play' : 'Pause'; b.querySelector('.tb-ic').textContent = on ? '▶' : '❚❚'; });
$('tape-list').addEventListener('click', (e) => { const on = tape.classList.toggle('as-list'); e.currentTarget.setAttribute('aria-pressed', String(on)); e.currentTarget.querySelector('.tb-t').textContent = on ? 'Tape' : 'List'; });

// Share image, drawn here from the same numbers as the receipt.
let fontP = null;
const font = () => (fontP ||= (async () => { try { const f = new FontFace('Departure Mono', 'url(/fonts/departure.woff2)'); await f.load(); document.fonts.add(f); } catch {} })());
const loadImg = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
export async function drawReceipt(r = R) {
  await font();
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
  const M = (s) => `${s}px "Departure Mono", ui-monospace, Menlo, monospace`;
  x.fillStyle = '#e9e1d1'; x.fillRect(0, 0, W, H);
  const px = 90, pw = W - 180; x.fillStyle = '#fffdf6'; x.fillRect(px, 60, pw, H - 120);
  x.fillStyle = '#1d1b22'; x.textBaseline = 'alphabetic';
  x.font = M(40); x.fillText('THE PRICE HIKE WIRE', px + 50, 150); x.font = M(30); x.fillStyle = '#57555f'; x.fillText(`SINCE JAN ${r.year}`, px + 50, 196);
  const sImg = await loadImg(stampFile(r.stamp)); if (sImg) x.drawImage(sImg, px + pw - 215, 66, 172, 172);
  const dash = (y) => { x.strokeStyle = '#9a958c'; x.setLineDash([8, 8]); x.lineWidth = 2; x.beginPath(); x.moveTo(px + 50, y); x.lineTo(px + pw - 50, y); x.stroke(); x.setLineDash([]); };
  dash(250);
  const show = r.lines.length > 9 ? r.lines.slice(0, 8) : r.lines; let y = 300;
  x.font = M(24); x.fillStyle = '#57555f'; x.fillText('PLAN', px + 50, y); x.textAlign = 'right'; x.fillText(`JAN ${r.year}`, px + pw - 230, y); x.fillText('NOW', px + pw - 50, y); x.textAlign = 'left'; y += 50;
  for (const l of show) { x.fillStyle = '#1d1b22'; x.font = M(30); const n = l.name.length > 24 ? l.name.slice(0, 23) + '…' : l.name; x.fillText(n, px + 50, y); x.textAlign = 'right'; x.fillText(money(l.thenC), px + pw - 230, y); x.fillText(money(l.nowC), px + pw - 50, y); x.textAlign = 'left';
    if (l.begins) { y += 34; x.font = M(22); x.fillStyle = '#57555f'; x.fillText(`records begin ${dayFmt(l.begins)}`, px + 70, y); } y += 50; }
  if (show.length < r.lines.length) { x.font = M(26); x.fillStyle = '#57555f'; x.fillText(`+ ${r.lines.length - show.length} more on the receipt`, px + 50, y); y += 46; }
  dash(y - 18); y += 26; x.font = M(30); x.fillStyle = '#1d1b22'; x.fillText('A MONTH', px + 50, y); x.textAlign = 'right'; x.fillText(money(r.thenC), px + pw - 230, y); x.fillText(money(r.nowC), px + pw - 50, y); x.textAlign = 'left';
  y += 40; const bw = (pw - 100) / Math.max(r.byMonth.length, 1), max = Math.max(...r.byMonth.map((m) => m.c), 1), bh = 110;
  r.byMonth.forEach((m, i) => { const h = (m.c / max) * bh; x.fillStyle = m.extra > 0 ? '#b2300b' : '#1d1b22'; x.fillRect(px + 50 + i * bw + 1, y + bh - h, Math.max(bw - 2, 1), h); });
  y += bh + 36; x.font = M(22); x.fillStyle = '#57555f'; x.fillText(`MONTHLY TAB ${monFmt(r.join).toUpperCase()} TO ${monFmt(r.months.at(-1) || r.join).toUpperCase()}, LIST PRICES`, px + 50, y);
  y += 70; x.textAlign = 'center'; x.font = M(26); x.fillText(r.extraC < 0 ? 'PAID LESS SINCE YOU JOINED' : 'EXTRA PAID SINCE YOU JOINED', W / 2, y);
  y += 100; x.font = M(96); x.fillStyle = r.extraC < 0 ? '#1f6b3a' : '#b2300b'; x.fillText(r.extraC < 0 ? '−' + money(-r.extraC) : '+' + money(r.extraC), W / 2, y);
  y += 76; x.font = M(32); x.fillStyle = '#1d1b22'; const words = r.share.split(' '); let line = '';
  for (const w of words) { if (x.measureText(line + w).width > pw - 110) { x.fillText(line.trim(), W / 2, y); y += 46; line = ''; } line += w + ' '; } x.fillText(line.trim(), W / 2, y);
  x.font = M(22); x.fillStyle = '#57555f'; x.fillText('totalmonthlypricing.com · every price dated and sourced', W / 2, H - 100); x.textAlign = 'left';
  return cv;
}
const shareDlg = $('share');
let blobUrl = null;
$('share-btn').addEventListener('click', async () => {
  const url = location.origin + location.pathname + encode(st.year, st.ids);
  history.replaceState(null, '', encode(st.year, st.ids));
  $('share-url').textContent = url; $('share-note').textContent = '';
  shareDlg.showModal();
  const cv = await drawReceipt(); const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
  if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = URL.createObjectURL(blob);
  $('share-img').src = blobUrl; $('share-dl').href = blobUrl;
  const file = new File([blob], 'price-hike-receipt.png', { type: 'image/png' });
  const nat = $('share-native'); nat.hidden = !(navigator.canShare && navigator.canShare({ files: [file] }));
  nat.onclick = () => navigator.share({ files: [file], text: R.share, url }).catch(() => {});
});
$('share-copy').addEventListener('click', async () => { const u = $('share-url').textContent; try { await navigator.clipboard.writeText(u); $('share-note').textContent = 'Link copied.'; } catch { const s = getSelection(), rg = document.createRange(); rg.selectNodeContents($('share-url')); s.removeAllRanges(); s.addRange(rg); $('share-note').textContent = 'Link selected. Copy it.'; } });
$('share-close').addEventListener('click', () => shareDlg.close());
for (const d of [pick, shareDlg]) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

window.__wire = { compute: () => R, drawReceipt, plans };
if (fromHash()) render(false); else render(false);
