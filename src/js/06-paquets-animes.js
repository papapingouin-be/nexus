/* =====================================================================
   PAQUETS ANIMÉS — déclenchés par des événements réels du worker.
   Les trajets sont orthogonaux ; tout est annulé à l'arrêt ou au changement de session.
   ===================================================================== */
let flowEpoch = 0; const MAX_FLY = 10;
function cancelFlow() { flowEpoch++; if (typeof Anim !== 'undefined') Anim.reset(); $('anim').replaceChildren(); clearInterval(layerTimer); document.querySelectorAll('.layers i.on').forEach(e => e.classList.remove('on')); }
function later(fn, ms) { const e = flowEpoch, v = S.view; setTimeout(() => { if (e === flowEpoch && S.view === v) fn(); }, ms); }
const COLORS = {data: '#39dcff', ctx: '#ffb347', weight: '#b477ff', kv: '#9af6ff', next: '#ff6fd8', out: '#42eab0', cfg: '#ffd34d', mem: '#b98cff', cap: '#5aa2ff', ins: '#ff9a3c', io: '#42eab0'};
/* 4.52 : chemin orthogonal avec coins arrondis (rayon r, plafonné à la moitié des segments) */
function roundedPath(pts, r) {
  if (pts.length < 3) return 'M' + pts.map(p => p.join(' ')).join(' L');
  let d = 'M' + pts[0].join(' ');
  for (let i = 1; i < pts.length - 1; i++) {
    const [px, py] = pts[i - 1], [cx, cy] = pts[i], [nx, ny] = pts[i + 1];
    const l1 = Math.hypot(cx - px, cy - py), l2 = Math.hypot(nx - cx, ny - cy);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const ax = cx + (px - cx) / (l1 || 1) * rr, ay = cy + (py - cy) / (l1 || 1) * rr;
    const bx = cx + (nx - cx) / (l2 || 1) * rr, by = cy + (ny - cy) / (l2 || 1) * rr;
    d += ' L' + ax + ' ' + ay + ' Q' + cx + ' ' + cy + ' ' + bx + ' ' + by;
  }
  return d + ' L' + pts.at(-1).join(' ');
}
function fly(text, fromId, toId, kind = 'data', dur = 650) {
  if (S.view === 'infer' || S.view === 'embed') xchPush(text, fromId, toId);   // V3.4 : overlay des échanges (même avec l'animation coupée)
  if (!gen.anim) return;
  const shell = $('anim'); if (shell.querySelectorAll('.fly').length >= MAX_FLY) return;
  if (typeof Anim !== 'undefined') { Anim.flyLog.push([text, fromId, toId]); if (Anim.flyLog.length > 400) Anim.flyLog.shift(); }
  const A = $(fromId)?.getBoundingClientRect(), B = $(toId)?.getBoundingClientRect(); if (!A || !B || !A.width || !B.width) return;
  /* 4.52 : trajet le plus court de A à B, du centre du bloc de départ au centre du bloc d'arrivée (ligne droite). */
  const ax = A.left + A.width / 2, ay = A.top + A.height / 2, bx = B.left + B.width / 2, by = B.top + B.height / 2;
  const pts = [[ax, ay], [bx, by]];
  const col = COLORS[kind] || COLORS.data; const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', roundedPath(pts, 6)); path.setAttribute('fill', 'none'); path.setAttribute('stroke', col); path.setAttribute('stroke-opacity', '.5'); path.setAttribute('stroke-width', '1.4'); path.setAttribute('stroke-dasharray', '4 3');
  svg.append(path); shell.append(svg);
  /* 4.51 : l'étiquette du paquet reste visible (texte court) : on lit ce qui circule, pas seulement une pastille */
  const chip = document.createElement('span'); chip.className = 'fly'; chip.title = text; chip.textContent = text.length > 26 ? text.slice(0, 25) + '…' : text; chip.style.color = col; chip.style.borderColor = col; shell.append(chip);
  const w = chip.offsetWidth, h = chip.offsetHeight;
  const seg = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])); const tot = seg.reduce((a, b) => a + b, 0) || 1; let acc = 0;
  const frames = pts.map((p, i) => { if (i) acc += seg[i - 1]; return {transform: 'translate(' + (p[0] - w / 2) + 'px,' + (p[1] - h / 2) + 'px)', offset: Math.min(1, acc / tot)}; }); frames.at(-1).offset = 1;
  const an = chip.animate(frames, {duration: dur, easing: 'linear'}); an.onfinish = an.oncancel = () => { chip.remove(); svg.remove(); };
}
/* 4.54 : liaisons statiques TEXTE → TOKENS → CONTEXTE → ENTRÉE, tracées sur l'écran (coordonnées de la fenêtre).
   Chaque liaison s'allume au passage réel de l'événement correspondant (litLink), sans nouvelle valeur. */
const CHAIN = [['lkPrompt', 'prompt', 'tokBar'], ['lkTok', 'tokBar', 'cellCtx'], ['lkCtx', 'cellCtx', 'stIn']];
function drawChain() {
  const svg = document.getElementById('chainSvg'); if (!svg) return;
  if (S.view !== 'infer') { svg.style.display = 'none'; return; }
  svg.style.display = ''; svg.replaceChildren();
  const NS = 'http://www.w3.org/2000/svg';
  for (const [id, a, b] of CHAIN) {
    const A = document.getElementById(a)?.getBoundingClientRect(), B = document.getElementById(b)?.getBoundingClientRect();
    if (!A || !B || !A.width || !B.width) continue;
    /* trajet orthogonal : sortie du bord de A, entrée au bord de B (même fonction de coins que les paquets) */
    let pts;
    if (B.left >= A.right) pts = [[A.right, A.top + A.height / 2], [(A.right + B.left) / 2, A.top + A.height / 2], [(A.right + B.left) / 2, B.top + B.height / 2], [B.left, B.top + B.height / 2]];
    else if (B.top >= A.bottom) pts = [[A.left + A.width / 2, A.bottom], [A.left + A.width / 2, B.top]];
    else pts = [[A.left + A.width / 2, A.top + A.height / 2], [B.left + B.width / 2, B.top + B.height / 2]];
    const path = document.createElementNS(NS, 'path'); path.id = id; path.setAttribute('d', roundedPath(pts, 6)); svg.append(path);
  }
}
function litLink(id) { const p = document.getElementById(id); if (!p) return; p.classList.add('lit'); setTimeout(() => p.classList.remove('lit'), 650); }
addEventListener('resize', drawChain); addEventListener('scroll', drawChain, true); setInterval(drawChain, 700);
/* V3.4 : « Générer » reste dans la zone de saisie (au téléphone, la ligne des paramètres passe sur deux lignes). */
(() => { const box = document.getElementById('inBox'), ta = document.getElementById('prompt'), run = document.getElementById('run');
  if (!box || !ta || !run || typeof ResizeObserver === 'undefined') return;
  const place = () => { const b = box.getBoundingClientRect(), t = ta.getBoundingClientRect(); if (!b.height || !t.height) return;
    run.style.bottom = Math.max(4, Math.round(b.bottom - t.bottom + 6)) + 'px'; };
  new ResizeObserver(place).observe(box); new ResizeObserver(place).observe(ta); addEventListener('resize', place); place(); })();
function pulse(id) { const e = $(id); if (!e) return; e.classList.remove('pulse'); void e.offsetWidth; e.classList.add('pulse'); }
function flowRead(name) { pulse('wireLoad'); fly(name, 'storage', name.endsWith('.onnx') ? 'cellW' : 'ramBox', 'cfg', 700); }
