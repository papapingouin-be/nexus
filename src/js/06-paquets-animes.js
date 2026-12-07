/* =====================================================================
   PAQUETS ANIMÉS — déclenchés par des événements réels du worker.
   Les trajets sont orthogonaux ; tout est annulé à l'arrêt ou au changement de session.
   ===================================================================== */
let flowEpoch = 0; const MAX_FLY = 10;
function cancelFlow() { flowEpoch++; if (typeof Anim !== 'undefined') Anim.reset(); $('anim').replaceChildren(); clearInterval(layerTimer); document.querySelectorAll('.layers i.on').forEach(e => e.classList.remove('on')); }
function later(fn, ms) { const e = flowEpoch, v = S.view; setTimeout(() => { if (e === flowEpoch && S.view === v) fn(); }, ms); }
const COLORS = {data: '#39dcff', ctx: '#ffb347', weight: '#b477ff', kv: '#9af6ff', next: '#ff6fd8', out: '#42eab0', cfg: '#ffd34d', mem: '#b98cff', cap: '#5aa2ff', ins: '#ff9a3c', io: '#42eab0'};
function fly(text, fromId, toId, kind = 'data', dur = 650) {
  if (S.view === 'infer' || S.view === 'embed') xchPush(text, fromId, toId);   // V3.4 : overlay des échanges (même avec l'animation coupée)
  if (!gen.anim) return;
  const shell = $('anim'); if (shell.querySelectorAll('.fly').length >= MAX_FLY) return;
  if (typeof Anim !== 'undefined') { Anim.flyLog.push([text, fromId, toId]); if (Anim.flyLog.length > 400) Anim.flyLog.shift(); }
  const A = $(fromId)?.getBoundingClientRect(), B = $(toId)?.getBoundingClientRect(); if (!A || !B || !A.width || !B.width) return;
  const ax = A.left + A.width / 2, bx = B.left + B.width / 2; const dy = (B.top + B.bottom - A.top - A.bottom) / 2;
  let pts;
  /* 4.43 : trajet orthogonal qui ne traverse pas les blocs. Descente dans la gouttière de la page (hors des blocs),
     horizontales dans l'espace entre deux blocs. */
  if (Math.abs(dy) > 24) { const down = dy > 0, y1 = down ? A.bottom : A.top, y2 = down ? B.top : B.bottom, lane = y1 + (down ? 6 : -6), yb = y2 + (down ? -6 : 6), gx = bx < window.innerWidth / 2 ? 5 : window.innerWidth - 5; pts = [[ax, y1], [ax, lane], [gx, lane], [gx, yb], [bx, yb], [bx, y2]]; }
  else { const y = A.top + A.height / 2, x1 = bx > ax ? A.right : A.left, x2 = bx > ax ? B.left : B.right; pts = [[x1, y], [x2, y]]; }
  const col = COLORS[kind] || COLORS.data; const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', 'M' + pts.map(p => p.join(' ')).join(' L')); path.setAttribute('fill', 'none'); path.setAttribute('stroke', col); path.setAttribute('stroke-opacity', '.5'); path.setAttribute('stroke-width', '1.4'); path.setAttribute('stroke-dasharray', '4 3');
  svg.append(path); shell.append(svg);
  /* 4.51 : l'étiquette du paquet reste visible (texte court) : on lit ce qui circule, pas seulement une pastille */
  const chip = document.createElement('span'); chip.className = 'fly'; chip.title = text; chip.textContent = text.length > 26 ? text.slice(0, 25) + '…' : text; chip.style.color = col; chip.style.borderColor = col; shell.append(chip);
  const w = chip.offsetWidth, h = chip.offsetHeight;
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])); const tot = seg.reduce((a, b) => a + b, 0) || 1; let acc = 0;
  const frames = pts.map((p, i) => { if (i) acc += seg[i - 1]; return {transform: 'translate(' + (p[0] - w / 2) + 'px,' + (p[1] - h / 2) + 'px)', offset: Math.min(1, acc / tot)}; }); frames.at(-1).offset = 1;
  const an = chip.animate(frames, {duration: dur, easing: 'linear'}); an.onfinish = an.oncancel = () => { chip.remove(); svg.remove(); };
}
/* V3.4 : « Générer » reste dans la zone de saisie (au téléphone, la ligne des paramètres passe sur deux lignes). */
(() => { const box = document.getElementById('inBox'), ta = document.getElementById('prompt'), run = document.getElementById('run');
  if (!box || !ta || !run || typeof ResizeObserver === 'undefined') return;
  const place = () => { const b = box.getBoundingClientRect(), t = ta.getBoundingClientRect(); if (!b.height || !t.height) return;
    run.style.bottom = Math.max(4, Math.round(b.bottom - t.bottom + 6)) + 'px'; };
  new ResizeObserver(place).observe(box); new ResizeObserver(place).observe(ta); addEventListener('resize', place); place(); })();
function pulse(id) { const e = $(id); if (!e) return; e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); }
function flowRead(name) { pulse('wireLoad'); fly(name, 'storage', name.endsWith('.onnx') ? 'cellW' : 'ramBox', 'cfg', 700); }
