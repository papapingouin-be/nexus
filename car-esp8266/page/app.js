'use strict';
const $ = id => document.getElementById(id);
const clip = (x, a, b) => Math.max(a, Math.min(b, x));
const copie = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const memo = {
  lire(k) { try { return localStorage.getItem('nx-' + k) || ''; } catch { return ''; } },
  ecrire(k, v) { try { localStorage.setItem('nx-' + k, v); } catch { /* navigation privée */ } }
};
const COUL = { g: '#8f6ae8', d: '#1aa3c4', p: '#2ba877', s: '#c98500', texte: '#91a5b9', blanc: '#eef6ff', grille: '#1a2938' };

const moi = Math.floor(Math.random() * 0x7fffffff + 1).toString(16);
let code = memo.lire('code'), prenom = memo.lire('prenom');
let E = null;          // état complet du robot
let F = null;          // dernier flux
let H = [];            // échantillons : [t, µs g, µs d, % g, % d, m1, m2, action, confiance, cerveau, vitesse]
let A = [], aN = 0;    // A0
let scores = [];       // banc : [t, écart au normal]
let POL = null;        // réseau de pilotage
let IA = { ex: [], courbe: [], w: null };
let vue = '';

// ---------- API ----------

// L'aperçu remplace ce transport par l'ESP virtuel.
const transport = window.NEXUS_TRANSPORT || (async (methode, url, corps) => {
  const ctl = new AbortController(), m = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(url, { method: methode, body: corps, headers: corps == null ? {} : { 'Content-Type': 'text/plain' }, cache: 'no-store', signal: ctl.signal });
    return { statut: r.status, texte: await r.text() };
  } finally { clearTimeout(m); }
});
const adresse = (chemin, p = {}) => `/api/${chemin}?${new URLSearchParams({ c: code, i: moi, nom: prenom, ...p })}`;

async function api(methode, chemin, p, corps) {
  const r = await transport(methode, adresse(chemin, p), corps);
  if (r.statut >= 400) {
    let m = 'Le robot a répondu ' + r.statut + '.';
    try { m = JSON.parse(r.texte).erreur || m; } catch { /* réponse sans texte */ }
    throw Object.assign(new Error(m), { statut: r.statut });
  }
  return r.texte;
}
let minuteurAlerte;
function alerter(m, durable) {
  $('alerte').textContent = m;
  $('alerte').hidden = !m;
  clearTimeout(minuteurAlerte);
  if (m && !durable) minuteurAlerte = setTimeout(() => { $('alerte').hidden = true; }, 6000);
}
// Demande au robot ; l'erreur s'affiche, le résultat dit si c'est passé.
async function demander(chemin, p, corps) {
  try {
    await api('POST', chemin, p, corps);
    if (chemin === 'charger') polCle = '';
    alerter('');
    lireEtat();
    return true;
  } catch (e) {
    alerter(e.statut ? e.message : 'Robot injoignable.');
    if (e.statut === 403 && !E?.role) montrerVue('code');
    return false;
  }
}

// ---------- Dessin ----------

const survols = new WeakMap();
function toile(cv) {
  const r = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); }
  const c = cv.getContext('2d');
  c.setTransform(r, 0, 0, r, 0, 0);
  c.clearRect(0, 0, w, h);
  c.font = '11px Consolas,ui-monospace,monospace';
  c.textBaseline = 'middle';
  return [c, w, h];
}
let bulle;
function infobulle(x, y, texte) {
  if (!bulle) { bulle = document.createElement('div'); bulle.className = 'infobulle'; document.body.append(bulle); }
  bulle.hidden = !texte;
  if (!texte) return;
  bulle.textContent = texte;
  bulle.style.left = clip(x + 14, 4, innerWidth - bulle.offsetWidth - 6) + 'px';
  bulle.style.top = clip(y + 14, 4, innerHeight - bulle.offsetHeight - 6) + 'px';
}
function survoler(cv, texte) {
  survols.set(cv, null);
  const bouge = e => { const b = cv.getBoundingClientRect(); survols.set(cv, { x: e.clientX - b.left, y: e.clientY - b.top }); infobulle(e.clientX, e.clientY, texte(survols.get(cv))); };
  cv.addEventListener('pointermove', bouge);
  cv.addEventListener('pointerdown', bouge);
  for (const n of ['pointerleave', 'pointercancel']) cv.addEventListener(n, () => { survols.set(cv, null); infobulle(0, 0, ''); });
}

// Courbes : séries [{nom, couleur, v: x → y}], un seul axe.
const traces = new WeakMap();
function courbes(cv, xs, series, { min, max, unite = '', duree, ligne, temps = true, marche }) {
  const [c, w, h] = toile(cv);
  const g = 40, d = 12, ht = 20, b = temps ? 20 : 8, pw = w - g - d, ph = h - ht - b;
  if (pw < 20 || ph < 20) return;
  const Y = v => ht + ph * (1 - (clip(v, min, max) - min) / (max - min));
  const x1 = xs.length ? xs[xs.length - 1] : 0, X = x => g + pw * (1 - (x1 - x) / duree);
  c.textAlign = 'right';
  c.lineWidth = 1;
  for (const v of [min, (min + max) / 2, max]) {
    c.strokeStyle = COUL.grille;
    c.beginPath(); c.moveTo(g, Y(v)); c.lineTo(w - d, Y(v)); c.stroke();
    c.fillStyle = COUL.texte;
    c.fillText(+v.toFixed(1), g - 7, Y(v));
  }
  if (temps) {
    c.textAlign = 'left'; c.fillText(`-${+(duree / 1000).toFixed(1)} s`, g, h - 8);
    c.textAlign = 'right'; c.fillText('maintenant', w - d, h - 8);
  }
  if (ligne != null) {
    c.strokeStyle = '#ffbd66'; c.setLineDash([5, 4]);
    c.beginPath(); c.moveTo(g, Y(ligne)); c.lineTo(w - d, Y(ligne)); c.stroke(); c.setLineDash([]);
  }
  c.save();
  c.beginPath(); c.rect(g, ht - 3, pw + 2, ph + 6); c.clip();
  c.lineWidth = 2; c.lineJoin = 'round';
  for (const s of series) {
    c.strokeStyle = s.couleur;
    c.beginPath();
    xs.forEach((x, i) => {
      if (!i) c.moveTo(X(x), Y(s.v[i]));
      else { if (marche) c.lineTo(X(x), Y(s.v[i - 1])); c.lineTo(X(x), Y(s.v[i])); }
    });
    c.stroke();
  }
  c.restore();
  let lx = g;
  c.textAlign = 'left';
  if (series.length > 1) for (const s of series) {
    c.fillStyle = s.couleur; c.fillRect(lx, 5, 11, 4);
    c.fillStyle = COUL.texte; c.fillText(s.nom, lx + 16, 7); lx += c.measureText(s.nom).width + 34;
  }
  const s = survols.get(cv);
  if (s && xs.length) {
    let k = 0;
    for (let i = 1; i < xs.length; i++) if (Math.abs(X(xs[i]) - s.x) < Math.abs(X(xs[k]) - s.x)) k = i;
    c.strokeStyle = '#5d7c95'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(X(xs[k]), ht); c.lineTo(X(xs[k]), ht + ph); c.stroke();
    for (const q of series) { c.fillStyle = q.couleur; c.beginPath(); c.arc(X(xs[k]), Y(q.v[k]), 4, 0, 7); c.fill(); }
    traces.set(cv, `${temps ? '-' + ((x1 - xs[k]) / 1000).toFixed(2) + ' s\n' : 'époque ' + (xs[k] + 1) + '\n'}${series.map(q => `${q.nom} ${+q.v[k].toFixed(2)} ${unite}`).join('\n')}`);
  } else traces.delete(cv);
}
for (const id of ['gLum', 'gCmd', 'gAcq', 'oscillo', 'perte', 'score']) survoler($(id), () => traces.get($(id)) || '');

// ---------- Cerveaux, recalculés dans la page pour l'affichage ----------
// Les décisions affichées viennent du robot ; ces calculs servent aux cartes et aux schémas.

const ACTIONS = Array.from({ length: 9 }, (_, a) => [Math.floor(a / 3) - 1, a % 3 - 1]);
const nomAction = a => a > 8 ? 'attend' : [['recule', 'stop', 'avance'][ACTIONS[a][0] + 1], ['à gauche', 'tout droit', 'à droite'][ACTIONS[a][1] + 1]].join(' ');
const flottants = s => Array.from({ length: s.length >> 3 }, (_, i) => { const v = new DataView(new ArrayBuffer(4)); v.setUint32(0, parseInt(s.substr(i * 8, 8), 16)); return v.getFloat32(0); });
function propager(w, x, nh, no) {
  let k = 0;
  const h = [], y = [];
  for (let j = 0; j < nh; j++) { let s = w[k++]; for (let i = 0; i < x.length; i++) s += w[k++] * x[i]; h.push(Math.tanh(s)); }
  for (let j = 0; j < no; j++) { let s = w[k++]; for (let i = 0; i < nh; i++) s += w[k++] * h[i]; y.push(s); }
  return { h, y };
}
function probabilites(y) {
  const m = Math.max(...y), p = y.map(v => Math.exp(v - m)), s = p.reduce((a, b) => a + b);
  return p.map(v => v / s);
}
const meilleur = p => p.reduce((k, v, i) => v > p[k] ? i : k, 0);
const dernier = () => H[H.length - 1];

function entreesPolitique(g, d) {
  const n = H.length, x = [], capteurs = (q, gg, dd) => [2 * gg - 1, 2 * dd - 1, ...(POL.mode === 3 ? [q[10] / 100] : [])];
  const cmd = q => q && q[7] < 9 ? ACTIONS[q[7]] : q ? [q[5] / 100, q[6] / 100] : [0, 0];
  const ici = dernier();
  x.push(...capteurs(ici, g, d));
  for (let i = 1; i <= POL.historique; i++) { const q = H[n - 1 - i]; x.push(...(q ? capteurs(q, q[3] / 100, q[4] / 100) : capteurs(ici, g, d))); }
  return [...x, ...cmd(H[n - 2])];
}
const penserPolitique = (g, d) => { const x = entreesPolitique(g, d), r = propager(POL.w, x, POL.caches, POL.sorties); return { x, h: r.h, p: probabilites(r.y.slice(0, 9)) }; };
const penserAppris = (g, d, t) => { const x = [g, d, t, .5], r = propager(IA.w, x, 8, 9); return { x, h: r.h, p: probabilites(r.y) }; };
function voisins(x, douceur = 1) {
  const q = IA.ex.map((e, i) => ({ i, k: e[4], d: x.reduce((s, v, j) => s + (e[j] - v) ** 2, 0) })).sort((a, b) => a.d - b.d).slice(0, 9);
  const p = Array(9).fill(0);
  let s = 0;
  for (const v of q) { const u = 1 / (v.d + douceur); p[v.k] += u; s += u; }
  return { q, p: p.map(v => v / (s || 1)) };
}

// ---------- Carte des décisions : lumière gauche × lumière droite ----------

const teinte = a => a > 8 ? [60, 75, 90] : [[143, 106, 232], [43, 168, 119], [26, 163, 196]][ACTIONS[a][1] + 1];
const N = 26, petite = document.createElement('canvas');
petite.width = petite.height = N;
function carte(cv, decider, { exemples, proches, traine = true }) {
  const [c, w, h] = toile(cv);
  const cote = Math.min(w - 60, h - 44), x0 = (w - cote) / 2 + 12, y0 = 12;
  if (cote < 60) return;
  const X = v => x0 + v * cote, Y = v => y0 + (1 - v) * cote;
  c.fillStyle = '#0a131e'; c.fillRect(x0, y0, cote, cote);
  if (decider) {
    const pc = petite.getContext('2d'), im = pc.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const [a, conf] = decider((i + .5) / N, 1 - (j + .5) / N), [r, v, b] = teinte(a), f = a < 9 && a < 3 ? .25 : a < 6 ? .4 : 1, o = 4 * (j * N + i);
      im.data.set([r, v, b, 255 * f * clip(.15 + .6 * conf, .15, .75)], o);
    }
    pc.putImageData(im, 0, 0);
    c.imageSmoothingEnabled = false;
    c.drawImage(petite, x0, y0, cote, cote);
  }
  c.strokeStyle = '#304558'; c.lineWidth = 1; c.strokeRect(x0, y0, cote, cote);
  if (exemples) for (const e of IA.ex) {
    c.fillStyle = `rgb(${teinte(e[4])})`; c.strokeStyle = '#0b141f'; c.lineWidth = 1.5;
    c.beginPath(); c.arc(X(e[0]), Y(e[1]), 4.5, 0, 7); c.fill(); c.stroke();
  }
  const q = H.slice(-24);
  if (traine) q.forEach((e, i) => { c.fillStyle = `rgba(238,246,255,${.05 + .3 * i / q.length})`; c.beginPath(); c.arc(X(e[3] / 100), Y(e[4] / 100), 2.5, 0, 7); c.fill(); });
  const z = dernier();
  if (z) {
    const x = X(z[3] / 100), y = Y(z[4] / 100);
    if (proches) for (const v of proches) { const e = IA.ex[v.i]; c.strokeStyle = 'rgba(238,246,255,.45)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(X(e[0]), Y(e[1])); c.stroke(); }
    c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 8, 0, 7); c.stroke();
  }
  c.fillStyle = COUL.texte;
  c.textAlign = 'left'; c.fillText('sombre', x0, y0 + cote + 11);
  c.textAlign = 'center'; c.fillText('LDR gauche', x0 + cote / 2, y0 + cote + 25);
  c.textAlign = 'right'; c.fillText('clair', x0 + cote, y0 + cote + 11);
  c.save(); c.translate(x0 - 26, y0 + cote / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText('LDR droite', 0, 0); c.restore();
}
const LEGENDE = [['g', 'à gauche'], ['p', 'tout droit'], ['d', 'à droite']].map(([k, n]) => `<span><i style="background:${COUL[k]}"></i>${n}</span>`).join('');

// ---------- Schéma du réseau ----------

function schema(cv, w, pense, noms, choisi) {
  const [c, L, h] = toile(cv);
  if (L < 80 || h < 80) return;
  const { x, h: caches, p } = pense, marge = L < 520 ? 62 : 104, cell = Math.min(40, (h - 60) / 3.4, L / 9);
  const gx0 = L - marge * .3 - cell * 3, gy0 = h / 2 - cell * 1.5 + 6;
  const Pe = i => [marge, 22 + (h - 44) * (i + .5) / x.length], Pc = j => [marge + (gx0 - marge) * .5, 14 + (h - 28) * (j + .5) / caches.length];
  // Actions : avancer en haut, reculer en bas, comme sur la manette.
  const Ps = a => [gx0 + cell * (a % 3 + .5), gy0 + cell * (2 - Math.floor(a / 3) + .5)];
  const trait = (a, b, v) => {
    const f = Math.min(1, Math.abs(v));
    if (f < .06) return;
    c.strokeStyle = v > 0 ? `rgba(71,223,255,${f * .75})` : `rgba(255,189,102,${f * .75})`;
    c.lineWidth = .4 + f * 2.2; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke();
  };
  let k = 0;
  for (let j = 0; j < caches.length; j++) { k++; for (let i = 0; i < x.length; i++) trait(Pe(i), Pc(j), w[k++] * x[i] / 1.6); }
  const vers = choisi < 9 ? choisi : meilleur(p);
  for (let a = 0; a < 9; a++) { k++; for (let j = 0; j < caches.length; j++, k++) if (a === vers) trait(Pc(j), Ps(a), w[k] * caches[j] / 2); }
  const rond = ([px, py], v, r) => {
    c.fillStyle = '#0b141f'; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill();
    c.fillStyle = v > 0 ? `rgba(71,223,255,${Math.abs(v)})` : `rgba(255,189,102,${Math.abs(v)})`; c.fill();
    c.strokeStyle = '#5d7c95'; c.lineWidth = 1.2; c.stroke();
  };
  x.forEach((v, i) => { rond(Pe(i), clip(v, -1, 1), 6); c.fillStyle = COUL.texte; c.textAlign = 'right'; c.fillText(noms[i], marge - 13, Pe(i)[1]); });
  caches.forEach((v, j) => rond(Pc(j), v, Math.min(8, h / caches.length / 2.6)));
  for (let a = 0; a < 9; a++) {
    const [px, py] = Ps(a), r = cell / 2 - 2, ok = a === choisi;
    c.fillStyle = '#0e1b28'; c.fillRect(px - r, py - r, 2 * r, 2 * r);
    c.fillStyle = `rgba(71,223,255,${.08 + .72 * p[a]})`; c.fillRect(px - r, py + r - 2 * r * p[a], 2 * r, 2 * r * p[a]);
    c.strokeStyle = ok ? '#57e7b5' : '#304558'; c.lineWidth = ok ? 3 : 1; c.strokeRect(px - r, py - r, 2 * r, 2 * r);
    const [m, s] = ACTIONS[a];
    c.save(); c.translate(px, py); c.strokeStyle = c.fillStyle = ok ? '#fff' : '#91a5b9'; c.lineWidth = 1.8;
    if (!m && !s) c.fillRect(-3.5, -3.5, 7, 7);
    else { c.rotate(Math.atan2(s, m)); const q = r * .55; c.beginPath(); c.moveTo(0, q); c.lineTo(0, -q); c.moveTo(-q * .5, -q * .4); c.lineTo(0, -q); c.lineTo(q * .5, -q * .4); c.stroke(); }
    c.restore();
  }
  c.textAlign = 'center'; c.fillStyle = COUL.blanc; c.fillText(vers === choisi || choisi > 8 ? nomAction(vers) : nomAction(choisi), gx0 + cell * 1.5, gy0 - 14);
  c.fillStyle = COUL.texte; c.fillText(Math.round(100 * p[vers]) + ' %', gx0 + cell * 1.5, gy0 + cell * 3 + 14);
}
function nomsPolitique() {
  const c = ['G', 'D', 'vitesse'].slice(0, POL.mode), n = [...c];
  for (let i = 1; i <= POL.historique; i++) n.push(...c.map(v => `${v} -${i * 50} ms`));
  return [...n, 'propulsion', 'direction'].map(v => innerWidth < 761 ? v.replace(' ms', '').replace('propulsion', 'prop.').replace('direction', 'dir.') : v);
}

// ---------- Conduire ----------

const CERVEAUX = [['manuel', 'Manette'], ['blocs', 'Blocs'], ['sequence', 'Séquence'], ['reseau', 'Réseau PPO'], ['voisins', 'Voisins'], ['appris', 'Appris ici']];
let ecranCarte = false;
$('choix').innerHTML = CERVEAUX.map(([k, n]) => `<button role="radio" data-cerveau="${k}"><b>${n}</b><small></small></button>`).join('');
$('choix').onclick = e => { const b = e.target.closest('button'); if (b) demander('cerveau', { quoi: b.dataset.cerveau }); };
document.addEventListener('click', e => { const q = e.target.dataset?.lancer; if (q) demander('cerveau', { quoi: q }).then(ok => ok && q !== 'appris' && q !== 'voisins' && montrerVue('conduire')); });

function majChoix() {
  const ia = E.ia, r = E.reseau;
  const infos = [['à la main', 1], [E.blocs ? 'prêt' : 'vide', E.blocs], [E.pas ? E.pas + ' pas' : 'vide', E.pas],
    [r ? `${r.poids} poids` : 'absent', r && (r.mode === 2 || E.cfg.roue)], [`${ia.n} ex.`, ia.n >= ia.min],
    [ia.entraine && !ia.cours ? (ia.test < 0 ? 'prêt' : ia.test + ' % juste') : 'à entraîner', ia.entraine && !ia.cours]];
  [...$('choix').children].forEach((b, i) => { b.lastChild.textContent = infos[i][0]; b.disabled = !infos[i][1]; });
}

const cran = { x: 0 };
function dessinerRobot(z) {
  const [c, w, h] = toile($('film')), ech = w / 240, n = 46, haut = 36 * ech, pas = (h - haut - 44 * ech) / n;
  // Le film sous chaque capteur : la lumière lue pendant les dernières secondes.
  for (let i = 0; i < n && i < H.length; i++) {
    const e = H[H.length - 1 - i];
    [[94, 3], [146, 4]].forEach(([x, k]) => { const v = Math.round(12 + e[k] * 2.2); c.fillStyle = `rgba(${v},${v},${v},${1 - i / n})`; c.fillRect((x - 11) * ech, haut + 32 * ech + i * pas, 22 * ech, pas + .6); });
  }
  const gris = v => { const q = Math.round(12 + v * 2.35); return `rgb(${q},${q},${q})`; };
  $('ldrG').style.fill = gris(z[3]); $('ldrD').style.fill = gris(z[4]);
  $('valG').textContent = z[3] + ' %'; $('valD').textContent = z[4] + ' %';
  $('usG').textContent = z[1] + ' µs'; $('usD').textContent = z[2] + ' µs';
  const a = z[6] * .26;
  $('roueG').setAttribute('transform', `rotate(${a} 48 108)`); $('roueD').setAttribute('transform', `rotate(${a} 192 108)`);
  cran.x = z[5];
  const L = Math.abs(z[5]) * .55, s = z[5] < 0 ? 1 : -1, y0 = z[5] < 0 ? 252 : 14, tx = 120 + z[6] * .28 * (L / 55);
  $('fleche').setAttribute('d', L < 4 ? '' : `M120 ${y0}Q120 ${y0 + s * L * .5} ${tx} ${y0 + s * L * .6}m-6 ${-s * 7}l6 ${s * 7} 6 ${-s * 7}`);
}
// Les pneus défilent à la commande de propulsion appliquée.
let cranPos = 0, cranT = 0;
(function defiler(t) {
  const dt = Math.min(60, t - cranT || 0); cranT = t;
  if (vue === 'conduire' && cran.x) {
    cranPos += cran.x * dt * .0006;
    $('crans').setAttribute('patternTransform', `translate(0 ${(cranPos % 1) * 9})`);
    $('crans2').setAttribute('patternTransform', `translate(0 ${(cranPos % 1) * 8})`);
  }
  requestAnimationFrame(defiler);
})(0);

function dessinerPensee(z) {
  const cv = $('pensee'), t = $('texteCerveau'), q = F.c === 2 ? F.sc : F.c, ch = $('optionsCerveau');
  let texte = '';
  if ((q === 3 && POL) || (q === 5 && IA.w)) {
    const net = q === 3, f = net ? penserPolitique : (g, d) => penserAppris(g, d, F.tr);
    if (ecranCarte) carte(cv, (g, d) => { const p = f(g, d).p, a = meilleur(p); return [a, p[a]]; }, {});
    else schema(cv, net ? POL.w : IA.w, f(z[3] / 100, z[4] / 100), net ? nomsPolitique() : ['G', 'D', 'trace', 'constante'], z[7]);
  } else if (q === 4) {
    const v = voisins([z[3] / 100, z[4] / 100, F.tr, .5]);
    carte(cv, (g, d) => { const { p } = voisins([g, d, F.tr, .5]), a = meilleur(p); return [a, p[a]]; }, { exemples: true, proches: v.q });
  } else {
    toile(cv);
    if (q === 1) texte = `<div class="editeur">${blocsHtml(blocsRobot || [], z)}</div>`;
    else if (F.c === 2) texte = `<div class="frise">${friseHtml(seqRobot, F.pas)}</div>`;
    else carte(cv, null, {});
  }
  if (t.dataset.h !== texte) { t.innerHTML = texte; t.dataset.h = texte; }
  const opt = [
    (q === 3 || q === 5) && `<span class="segments"><button data-ecran="0" class="${ecranCarte ? '' : 'oui'}">Réseau</button><button data-ecran="1" class="${ecranCarte ? 'oui' : ''}">Carte des décisions</button></span>`,
    ((q >= 3 && ecranCarte) || q === 4) && `<span class="legende">${LEGENDE}</span>`,
    q >= 3 && `<label class="coche"><input type="checkbox" id="prudence" ${E.cfg.prudence ? 'checked' : ''}>Ralentir quand il hésite</label>`,
    q === 3 && `<button class="bouton" data-importer>Importer de RobotLab</button><button class="bouton" id="livre">Réseau livré</button>`
  ].filter(Boolean).join('');
  if (ch.dataset.h !== opt) { ch.innerHTML = opt; ch.dataset.h = opt; }
  const etat = [['manette', 'blocs', 'séquence', E.reseau?.nom, 'plus proches voisins', 'petit réseau appris ici'][q]];
  if (F.c) { if (z[7] < 9) etat.push(z[8] + ' % sûr'); if (F.us) etat.push(`${(F.us / 1000).toFixed(2)} ms mesurées`); }
  $('etatCerveau').textContent = etat.join(' · ');
  document.querySelector('.chaine').classList.toggle('vif', F.c > 0 || z[5] !== 0 || z[6] !== 0);
}
$('optionsCerveau').addEventListener('click', e => {
  if (e.target.dataset.ecran) { ecranCarte = e.target.dataset.ecran === '1'; rendre(); }
  if (e.target.id === 'livre') demander('charger', { quoi: 'livre' }, '');
});
$('optionsCerveau').addEventListener('change', e => { if (e.target.id === 'prudence') demander('reglage', { cle: 'prudence', v: +e.target.checked }); });

function dessinerMoteurs(z) {
  const j = (el, v, a, b) => { el.style[a] = v > 0 ? '50%' : 'auto'; el.style[b] = v > 0 ? 'auto' : '50%'; };
  const P = $('jP'), D = $('jD');
  j(P, z[5], 'bottom', 'top'); P.style.height = Math.abs(z[5]) / 2 + '%';
  j(D, z[6], 'left', 'right'); D.style.width = Math.abs(z[6]) / 2 + '%';
  $('nP').textContent = z[5] + ' %'; $('nD').textContent = z[6] + ' %';
}

// Manette : doigt, souris ou flèches. Une commande toutes les 100 ms, jamais deux à la fois.
const tenue = { x: 0, y: 0, actif: false, touches: new Set() };
const manche = $('manche');
function poser(x, y, actif) {
  tenue.x = x; tenue.y = y;
  if (actif && !tenue.actif) { tenue.actif = true; envoyerCommandes(); }
  tenue.actif = actif;
  manche.classList.toggle('tenu', actif);
  manche.firstChild.style.transform = `translate(${x * 95}%,${-y * 95}%)`;
}
async function envoyerCommandes() {
  if (envoyerCommandes.enCours) return;
  envoyerCommandes.enCours = true;
  let arret = false;
  while (tenue.actif || !arret) {
    arret = !tenue.actif;
    const seuil = v => Math.abs(v) < .18 ? 0 : v, p = +$('puissance').value;
    // La direction est à ressort, en tout ou rien dans RobotLab : la manette y atteint vite la butée.
    const m1 = Math.round(seuil(tenue.y) * p), m2 = Math.round(clip(seuil(tenue.x) * 1.5, -1, 1) * 100);
    try { await api('POST', 'commande', arret ? { m1: 0, m2: 0 } : { m1, m2 }); } catch (e) {
      alerter(e.statut ? e.message : 'Robot injoignable.');
      if (e.statut === 403) montrerVue('code');
      poser(0, 0, false);
      break;
    }
    if (!arret) await new Promise(r => setTimeout(r, 100));
  }
  envoyerCommandes.enCours = false;
}
function viser(e) {
  const b = manche.getBoundingClientRect();
  let x = (e.clientX - b.left) / b.width * 2 - 1, y = 1 - (e.clientY - b.top) / b.height * 2;
  x /= .66; y /= .66;
  const n = Math.max(1, Math.hypot(x, y));
  poser(x / n, y / n, true);
}
manche.addEventListener('pointerdown', e => { e.preventDefault(); manche.setPointerCapture(e.pointerId); manche.focus({ preventScroll: true }); viser(e); });
manche.addEventListener('pointermove', e => { if (manche.hasPointerCapture(e.pointerId)) viser(e); });
for (const n of ['pointerup', 'pointercancel']) manche.addEventListener(n, () => tenue.actif && poser(0, 0, false));
const FLECHES = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
const saisie = e => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range';
const clavier = () => { let x = 0, y = 0; for (const k of tenue.touches) { x += FLECHES[k][0]; y += FLECHES[k][1]; } poser(x, y, tenue.touches.size > 0); };
addEventListener('keydown', e => {
  if (saisie(e)) return;
  if (e.code === 'Space' && e.target.tagName !== 'BUTTON') { e.preventDefault(); stop(); }
  if (FLECHES[e.key] && (vue === 'conduire' || vue === 'apprendre') && e.target.type !== 'range') { e.preventDefault(); if (!tenue.touches.has(e.key)) { tenue.touches.add(e.key); clavier(); } }
});
addEventListener('keyup', e => { if (tenue.touches.delete(e.key)) clavier(); });
addEventListener('blur', () => { tenue.touches.clear(); if (tenue.actif) poser(0, 0, false); });
$('puissance').oninput = e => { e.target.nextElementSibling.textContent = e.target.value + ' %'; };

async function stop() {
  tenue.touches.clear();
  poser(0, 0, false);
  for (let i = 0; i < 3; i++) { try { await api('POST', 'stop'); return; } catch { /* nouvel essai */ } }
  alerter('STOP non reçu : robot injoignable. Il s\'arrête seul après 5 s.', true);
}
$('stop').onclick = stop;

// ---------- Apprendre ----------

$('montrer').onclick = () => demander('ia', { faire: 'montrer', on: E?.ia.montrer ? 0 : 1 });
$('entrainer').onclick = $('entrainerBanc').onclick = () => demander('ia', { faire: 'entrainer' });
$('legendeEx').innerHTML = LEGENDE;
// Effacer demande un second appui.
function deuxTemps(b, f) {
  const nom = b.textContent;
  let t;
  b.onclick = () => {
    if (b.dataset.sur) { clearTimeout(t); delete b.dataset.sur; b.textContent = nom; f(); return; }
    b.dataset.sur = 1; b.textContent = 'Confirmer'; t = setTimeout(() => { delete b.dataset.sur; b.textContent = nom; }, 3000);
  };
}
deuxTemps($('viderEx'), () => demander('ia', { faire: 'vider' }));
deuxTemps($('viderBanc'), () => demander('ia', { faire: 'vider' }));

function vueApprendre(z) {
  const [n, cours, ep, eps] = F.ia, voisin = F.c === 4;
  const decide = voisin || !IA.w ? (IA.ex.length > 9 ? (g, d) => { const { p } = voisins([g, d, F.tr, .5]), a = meilleur(p); return [a, p[a]]; } : null)
    : (g, d) => { const { p } = penserAppris(g, d, F.tr), a = meilleur(p); return [a, p[a]]; };
  carte($('carteEx'), decide, { exemples: true, proches: voisin ? voisins([z[3] / 100, z[4] / 100, F.tr, .5]).q : null });
  $('nbEx').textContent = `${n} / ${E.ia.max} exemples`;
  $('montrer').textContent = E.ia.montrer ? 'Arrêter de montrer' : 'Montrer';
  $('montrer').classList.toggle('actif', E.ia.montrer);
  $('entrainer').disabled = !!cours || n < E.ia.min;
  $('epoque').textContent = cours ? `époque ${ep} / ${eps}` : E.ia.entraine ? 'entraîné' : '';
  $('just').textContent = E.ia.entraine ? E.ia.justesse + ' %' : 'N.D.';
  $('justT').textContent = E.ia.entraine && E.ia.test >= 0 ? E.ia.test + ' %' : 'N.D.';
  const y = IA.courbe.map(v => v / 1000);
  courbes($('perte'), y.map((_, i) => i), [{ nom: 'erreur', couleur: COUL.d, v: y }], { min: 0, max: Math.max(1, Math.ceil(Math.max(0, ...y) * 2) / 2), duree: Math.max(1, y.length - 1), temps: false });
  $('aide').hidden = !F.aide;
  document.querySelector('[data-lancer=appris]').disabled = !E.ia.entraine || !!cours;
  document.querySelector('[data-lancer=voisins]').disabled = n < E.ia.min;
  if (IA.w) schema($('reseauAppris'), IA.w, penserAppris(z[3] / 100, z[4] / 100, F.tr), ['G', 'D', 'trace', 'constante'], z[7]);
  else toile($('reseauAppris'));
  $('reseauAppris').hidden = !IA.w;
}

// ---------- Blocs ----------

const OPS = { LT: '<', LTE: '<=', GT: '>', GTE: '>=', EQ: '=', NEQ: '!=', AND: 'et', OR: 'ou', ADD: '+', MINUS: '-', MULTIPLY: '*', DIVIDE: '/', POWER: '^' };
const COMPARE = ['LT', 'LTE', 'GT', 'GTE', 'EQ', 'NEQ'], CALCUL = ['ADD', 'MINUS', 'MULTIPLY', 'DIVIDE', 'POWER'];
const SIGNES = { ...OPS, LTE: '≤', GTE: '≥', NEQ: '≠', MULTIPLY: '×', DIVIDE: '÷', MINUS: '−' };
const CAPTEUR = { left: 'LDR gauche', right: 'LDR droite', speed: 'vitesse' };
const nb = v => ({ t: 'num', v }), cap = v => ({ t: 'sensor', v }), op = (v, a, b) => ({ t: 'op', v, a, b });
const moteurs = (a, b) => ({ t: 'motors', a: nb(a), b: nb(b) });
let prog = [{ t: 'if', branches: [{ if: op('LT', cap('left'), nb(45)), do: [moteurs(55, -100)] }, { if: op('LT', cap('right'), nb(45)), do: [moteurs(55, 100)] }], otherwise: [moteurs(60, 0)] }];
let blocsRobot = null, cible = [];

const exprTexte = e => e.t === 'num' ? String(e.v) : e.t === 'bool' ? (e.v ? 'vrai' : 'faux') : e.t === 'sensor' ? { left: 'g', right: 'd', speed: 'v' }[e.v] : e.t === 'not' ? 'non ' + exprTexte(e.a) : `${OPS[e.v]} ${exprTexte(e.a)} ${exprTexte(e.b)}`;
const blocTexte = b => `( ${b.map(i => i.t === 'motors' ? `m ${exprTexte(i.a)} ${exprTexte(i.b)}` : i.t === 'stop' ? 'stop' : `si ${i.branches.length} ${i.branches.map(x => exprTexte(x.if) + ' ' + blocTexte(x.do)).join(' ')} ${blocTexte(i.otherwise)}`).join(' ')} )`;
const exprLisible = e => e.t === 'num' ? e.v : e.t === 'bool' ? (e.v ? 'vrai' : 'faux') : e.t === 'sensor' ? CAPTEUR[e.v] : e.t === 'not' ? 'non ' + exprLisible(e.a) : `(${exprLisible(e.a)} ${SIGNES[e.v]} ${exprLisible(e.b)})`;
// Valeur d'une expression avec les capteurs du moment : sert à montrer la branche suivie.
function valeur(e, z) {
  if (e.t === 'num' || e.t === 'bool') return e.v;
  if (e.t === 'sensor') return z[{ left: 3, right: 4, speed: 10 }[e.v]];
  if (e.t === 'not') return !valeur(e.a, z);
  const a = valeur(e.a, z), b = valeur(e.b, z);
  return { LT: a < b, LTE: a <= b, GT: a > b, GTE: a >= b, EQ: a === b, NEQ: a !== b, AND: a && b, OR: a || b, ADD: a + b, MINUS: a - b, MULTIPLY: a * b, DIVIDE: b ? a / b : 0, POWER: a ** b }[e.v];
}
function blocsHtml(b, z) {
  return b.map(i => {
    if (i.t === 'motors') return `<div class="bloc moteurs ${z ? 'actif' : ''}">moteurs : propulsion ${esc(exprLisible(i.a))}, direction ${esc(exprLisible(i.b))}</div>`;
    if (i.t === 'stop') return `<div class="bloc stop-b ${z ? 'actif' : ''}">arrêt</div>`;
    let pris = !z;
    const h = i.branches.map((x, k) => { const oui = !pris && valeur(x.if, z); if (oui) pris = true; return `<div>${k ? 'sinon si' : 'si'} <b>${esc(String(exprLisible(x.if)).replace(/^\((.*)\)$/, '$1'))}</b></div><div class="corps">${blocsHtml(x.do, oui ? z : null)}</div>`; }).join('');
    return `<div class="bloc si">${h}${i.otherwise.length ? `<div>sinon</div><div class="corps">${blocsHtml(i.otherwise, pris ? null : z)}</div>` : ''}</div>`;
  }).join('');
}

const el = (nom, classe, ...enfants) => { const n = document.createElement(nom); if (classe) n.className = classe; n.append(...enfants); return n; };
const bouton = (texte, f, classe = 'bouton') => { const b = el('button', classe, texte); b.onclick = f; return b; };
function liste(options, v, f) { const s = el('select'); for (const [k, n] of options) s.add(new Option(n, k, false, k === v)); s.onchange = () => f(s.value); return s; }
const genre = e => e.t === 'bool' || e.t === 'not' || (e.t === 'op' && !CALCUL.includes(e.v)) ? 'b' : 'n';
function expr(e, mettre) {
  const b = genre(e) === 'b', s = el('span', 'expr');
  const refaire = v => { mettre(v); dessinerEditeur(); };
  if (e.t === 'op') {
    s.append(expr(e.a, v => { e.a = v; }), liste((b ? (COMPARE.includes(e.v) ? COMPARE : ['AND', 'OR']) : CALCUL).map(k => [k, SIGNES[k]]), e.v, v => { e.v = v; }), expr(e.b, v => { e.b = v; }));
  } else if (e.t === 'not') s.append('non', expr(e.a, v => { e.a = v; }));
  else if (e.t === 'num') { const i = el('input'); i.type = 'number'; i.value = e.v; i.oninput = () => { e.v = +i.value || 0; }; s.append(i); }
  else if (e.t === 'bool') s.append(liste([['1', 'vrai'], ['', 'faux']], e.v ? '1' : '', v => { e.v = !!v; }));
  const formes = b ? { cmp: ['comparer', () => op('LT', cap('left'), nb(45))], et: ['et / ou', () => op('AND', e, op('LT', cap('right'), nb(45)))], non: ['non', () => ({ t: 'not', a: e })], bool: ['vrai / faux', () => ({ t: 'bool', v: true })] }
    : { num: ['nombre', () => nb(50)], left: ['LDR gauche', () => cap('left')], right: ['LDR droite', () => cap('right')], speed: ['vitesse', () => cap('speed')], calc: ['calcul', () => op('ADD', e, nb(10))] };
  const quoi = b ? (e.t === 'not' ? 'non' : e.t === 'bool' ? 'bool' : COMPARE.includes(e.v) ? 'cmp' : 'et') : e.t === 'sensor' ? e.v : e.t === 'num' ? 'num' : 'calc';
  const f = liste(Object.entries(formes).map(([k, [n]]) => [k, n]), quoi, k => refaire(formes[k][1]()));
  f.setAttribute('aria-label', 'Type');
  if (e.t !== 'sensor') { f.className = 'type'; }
  s.append(f);
  return s;
}
function corps(b) {
  const d = el('div', 'corps' + (b === cible ? ' cible' : ''), ...b.map((i, k) => blocEditeur(i, b, k)));
  if (b !== cible) d.append(bouton('ajouter ici', () => { cible = b; dessinerEditeur(); }, 'bouton plus'));
  return d;
}
function blocEditeur(i, b, k) {
  const fin = el('span', 'fin', bouton('↑', () => { if (k) { [b[k - 1], b[k]] = [b[k], b[k - 1]]; dessinerEditeur(); } }, ''), bouton('↓', () => { if (k < b.length - 1) { [b[k + 1], b[k]] = [b[k], b[k + 1]]; dessinerEditeur(); } }, ''), bouton('✕', () => { b.splice(k, 1); cible = prog; dessinerEditeur(); }, ''));
  if (i.t === 'motors') return el('div', 'bloc moteurs', el('div', 'tete', 'propulsion', expr(i.a, v => { i.a = v; }), 'direction', expr(i.b, v => { i.b = v; }), fin));
  if (i.t === 'stop') return el('div', 'bloc stop-b', el('div', 'tete', 'arrêt', fin));
  const n = el('div', 'bloc si');
  i.branches.forEach((x, j) => {
    n.append(el('div', 'tete', j ? 'sinon si' : 'si', expr(x.if, v => { x.if = v; }), j ? el('span', 'fin', bouton('✕', () => { i.branches.splice(j, 1); cible = prog; dessinerEditeur(); }, '')) : fin), corps(x.do));
  });
  n.append(el('div', 'tete', 'sinon', el('span', 'fin', bouton('+ sinon si', () => { i.branches.push({ if: op('LT', cap('right'), nb(45)), do: [] }); dessinerEditeur(); }, ''))), corps(i.otherwise));
  return n;
}
function dessinerEditeur() { $('editeur').replaceChildren(corps(prog)); }
cible = prog;
$('palette').append(
  bouton('+ si', () => { cible.push({ t: 'if', branches: [{ if: op('LT', cap('left'), nb(45)), do: [] }], otherwise: [] }); dessinerEditeur(); }),
  bouton('+ moteurs', () => { cible.push(moteurs(60, 0)); dessinerEditeur(); }),
  bouton('+ arrêt', () => { cible.push({ t: 'stop' }); dessinerEditeur(); }));
async function envoyerBlocs() {
  if (await demander('charger', { quoi: 'blocs' }, `NX-BLOCS 1\n${blocTexte(prog)}\n---\n${JSON.stringify({ body: prog })}`)) { blocsRobot = copie(prog); $('etatBlocs').textContent = 'dans le robot'; return true; }
}
$('envoyerBlocs').onclick = envoyerBlocs;

// ---------- Fichiers de RobotLab ----------

function depuisBlockly(b) {
  const val = (x, n) => x.inputs?.[n]?.block || x.inputs?.[n]?.shadow, ch = (x, n) => x.fields?.[n];
  const expression = (x, defaut) => {
    if (!x) return defaut;
    if (x.type === 'math_number') return nb(+ch(x, 'NUM') || 0);
    if (x.type === 'robot_sensor') return cap(ch(x, 'NAME'));
    if (x.type === 'logic_boolean') return { t: 'bool', v: ch(x, 'BOOL') === 'TRUE' };
    if (x.type === 'logic_negate') return { t: 'not', a: expression(val(x, 'BOOL'), { t: 'bool', v: true }) };
    const z = x.type === 'logic_operation' ? { t: 'bool', v: false } : nb(0);
    if (['logic_compare', 'logic_operation', 'math_arithmetic'].includes(x.type)) return op(ch(x, 'OP'), expression(val(x, 'A'), z), expression(val(x, 'B'), z));
    throw new Error('Bloc inconnu du robot : ' + x.type);
  };
  const suite = x => {
    const r = [];
    for (; x; x = x.next?.block) {
      if (x.type === 'robot_motors') r.push({ t: 'motors', a: expression(val(x, 'M1'), nb(0)), b: expression(val(x, 'M2'), nb(0)) });
      else if (x.type === 'robot_stop') r.push({ t: 'stop' });
      else if (x.type.startsWith('controls_if')) {
        const branches = [];
        for (let i = 0; i <= (x.extraState?.elseIfCount || 0); i++) branches.push({ if: expression(val(x, 'IF' + i), { t: 'bool', v: false }), do: suite(val(x, 'DO' + i)) });
        r.push({ t: 'if', branches, otherwise: suite(val(x, 'ELSE')) });
      } else throw new Error('Bloc inconnu du robot : ' + x.type);
    }
    return r;
  };
  const boucle = b.blocks?.blocks?.find(x => x.type === 'robot_loop');
  if (!boucle) throw new Error('Ce programme n\'a pas de boucle robot.');
  return suite(val(boucle, 'BODY'));
}
function depuisRegles(b) {
  return [{ t: 'if', branches: b.rules.map(r => ({ if: op(r.op === '>' ? 'GT' : 'LT', cap(r.sensor), nb(+r.threshold)), do: [moteurs(+r.drive, +r.steer)] })), otherwise: [moteurs(+b.fallback.drive, +b.fallback.steer)] }];
}
const hexa = v => { const b = new DataView(new ArrayBuffer(4)); b.setFloat32(0, v); return b.getUint32(0).toString(16).padStart(8, '0'); };
async function importer(texte, nomFichier) {
  const f = JSON.parse(texte);
  if (f.format === 'nexus-robot-policy-v2') {
    const c = f.config, n = f.network, nom = (nomFichier.replace(/\.json$/i, '') + ' ' + (f.algorithm || '')).slice(0, 36);
    if (await demander('charger', { quoi: 'reseau' }, `NX-POLITIQUE 2\n${c.mode} ${c.history} ${n.h} ${n.out} ${c.maxSpeed}\n${nom}\n${n.w.map(hexa).join('')}`)) return 'Réseau chargé dans le robot.';
    return '';
  }
  if (f.format === 'nexus-robot-program-v3') prog = f.blocks.kind === 'blockly' ? f.blocks.body : depuisRegles(f.blocks);
  else if (f.format === 'nexus-blockly-v3') prog = depuisBlockly(f.workspace);
  else throw new Error('Ce fichier ne vient pas de RobotLab.');
  cible = prog;
  dessinerEditeur();
  montrerVue('programmer');
  return await envoyerBlocs() ? 'Programme chargé dans le robot.' : '';
}
document.addEventListener('click', e => { if (e.target.dataset && 'importer' in e.target.dataset) $('fichier').click(); });
$('fichier').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try { const m = await importer(await f.text(), f.name); if (m) alerter(m); } catch (x) { alerter(x instanceof SyntaxError ? 'Ce fichier n\'est pas un JSON de RobotLab.' : x.message); }
};

// ---------- Séquence ----------

const GESTES = { avancer: [COUL.p, 1], reculer: [COUL.p, 1], gauche: [COUL.g, 0], droite: [COUL.d, 0], centrer: ['#91a5b9', 0], freiner: ['#c62f38', 0], stop: ['#c62f38', 0], attendre: ['#91a5b9', 0], blocs: ['#ffbd66', 0], reseau: ['#ffbd66', 0], voisins: ['#ffbd66', 0], appris: ['#ffbd66', 0] };
let seqRobot = [];
// Déroule les répétitions, comme le robot : un élément par pas exécuté.
function derouler(texte) {
  const piles = [{ n: 1, pas: [] }];
  for (let l of texte.split('\n')) {
    l = l.replace(/#.*/, '').trim().toLowerCase();
    if (!l) continue;
    const [g, a, b] = l.split(/\s+/);
    if (g === 'repeter') piles.push({ n: clip(+a || 1, 1, 50), pas: [] });
    else if (g === 'fin') { const p = piles.pop(); if (!piles.length) return []; for (let i = 0; i < p.n; i++) piles[piles.length - 1].pas.push(...p.pas); }
    else if (GESTES[g]) piles[piles.length - 1].pas.push({ g, ms: +a || 0, p: GESTES[g][1] ? +(b || 100) : null });
  }
  return piles[0].pas.slice(0, 200);
}
const friseHtml = (pas, i) => pas.map((p, k) => `<div class="${k === i ? 'actif' : ''}" style="flex-grow:${Math.max(1, p.ms / 100)};border-top-color:${GESTES[p.g][0]}">${p.g}<small>${p.ms ? (p.ms / 1000) + ' s' : ''}${p.p ? ' ' + p.p + ' %' : ''}</small></div>`).join('');
const majFrise = () => { const h = friseHtml(derouler($('texteSeq').value), F?.c === 2 ? F.pas : -1); if ($('frise').dataset.h !== h) { $('frise').innerHTML = h; $('frise').dataset.h = h; } };
$('texteSeq').oninput = () => { $('etatSeq').textContent = 'modifiée'; majFrise(); };
for (const l of ['avancer 800 60', 'reculer 500 60', 'gauche 400', 'droite 400', 'centrer', 'attendre 500', 'reseau 4000', 'repeter 3', 'fin', 'stop']) {
  $('gestes').append(bouton(l.split(' ')[0], () => { const t = $('texteSeq'), p = t.value; t.value = p + (p && !p.endsWith('\n') ? '\n' : '') + l + '\n'; t.oninput(); }));
}
$('envoyerSeq').onclick = async () => { if (await demander('charger', { quoi: 'sequence' }, $('texteSeq').value)) { seqRobot = derouler($('texteSeq').value); $('etatSeq').textContent = 'dans le robot'; } };

// ---------- Banc ----------

$('cadences').innerHTML = [20, 50, 100, 200].map(f => `<button data-fe="${f}">${f} Hz</button>`).join('');
$('cadences').onclick = e => { if (e.target.dataset.fe) { A = []; demander('reglage', { cle: 'fe', v: e.target.dataset.fe }); } };
const GRANDEURS = [['Moyenne', 0, 'mV'], ['Efficace AC', 1, 'mV'], ['Crête à crête', 0, 'mV'], ['Fréquence', 2, 'Hz'], ['Facteur de crête', 2, '']];
$('grandeurs').innerHTML = GRANDEURS.map(([n]) => `<div><span>${n}</span><b>N.D.</b></div>`).join('');
$('normal').onclick = () => demander('ia', { faire: 'normal', on: E?.normal.cours ? 0 : 1 });
$('seuil').oninput = e => { e.target.nextElementSibling.textContent = e.target.value + ' σ'; };
$('seuil').onchange = e => demander('reglage', { cle: 'seuil', v: Math.round(e.target.value * 10) });
$('montrerClasse').onclick = () => {
  const nom = $('nomClasse').value.trim(), c = E.ia.classes;
  if (!nom) { $('nomClasse').focus(); return; }
  let k = c.findIndex(q => q.nom === nom);
  if (k < 0) k = c.findIndex(q => !q.nom && !q.n);
  if (k < 0) alerter('9 signaux au plus.');
  else demander('ia', { faire: 'montrer', k, classe: nom });
};
$('classes').onclick = e => { if (e.target.dataset.k) { $('nomClasse').value = E.ia.classes[e.target.dataset.k].nom; $('montrerClasse').click(); } };
const SORTIES = [['D6', 'propulsion A'], ['D7', 'propulsion B'], ['D5', 'direction A'], ['D0', 'direction B']];
$('sorties').innerHTML = SORTIES.map(([b, n], i) => `<div><b>${b} · ${n} <span data-o="${i}"></span></b><label class="glissiere"><input type="range" min="10" max="100" step="5" value="50"><output>50 %</output></label><div class="ligne"><select><option value="200">0,2 s</option><option value="1000" selected>1 s</option><option value="5000">5 s</option><option value="10000">10 s</option></select><button class="bouton" data-n="${i}">Activer</button></div></div>`).join('');
$('sorties').oninput = e => { if (e.target.type === 'range') e.target.nextElementSibling.textContent = e.target.value + ' %'; };
$('sorties').onclick = e => { const n = e.target.dataset.n; if (n) { const d = e.target.closest('.sorties>div'); demander('sortie', { n, p: F.b.o[n] ? 0 : d.querySelector('input').value, ms: d.querySelector('select').value }); } };

function vueBanc() {
  const b = F.b, fe = E.cfg.fe;
  if (!b) return;
  const per = 1000 / fe, v = A.slice(-Math.min(A.length, 384)).map(x => x * 3300 / 1023);
  courbes($('oscillo'), v.map((_, i) => i * per), [{ nom: 'A0', couleur: COUL.d, v }], { min: 0, max: 3300, unite: 'mV', duree: 384 * per });
  for (const q of $('cadences').children) q.classList.toggle('oui', +q.dataset.fe === fe);
  $('retards').textContent = b.ret ? `${b.ret} échantillon${b.ret > 1 ? 's' : ''} en retard` : '';
  if (b.f) GRANDEURS.forEach(([, d, u], i) => { $('grandeurs').children[i].lastChild.textContent = i === 3 && !b.m[3] ? 'aucune' : `${b.m[i].toFixed(d)} ${u}`; });
  // Détecteur
  const nrm = E.normal, pret = b.nn >= nrm.min, seuil = E.cfg.seuil / 10;
  $('normal').textContent = nrm.cours ? 'Arrêter d\'apprendre' : 'Apprendre le normal';
  $('normal').classList.toggle('actif', nrm.cours);
  $('etatNormal').textContent = nrm.cours ? `${b.nn} fenêtres apprises` : !b.nn ? 'à apprendre' : !pret ? `${b.nn} / ${nrm.min} fenêtres` : b.s > seuil ? `ANOMALIE ${b.s.toFixed(1)} σ` : `normal ${b.s.toFixed(1)} σ`;
  $('etatNormal').style.color = pret && b.s > seuil ? '#ff8f95' : '';
  courbes($('score'), scores.map(q => q[0]), [{ nom: 'écart', couleur: COUL.d, v: scores.map(q => q[1]) }], { min: 0, max: Math.max(6, seuil * 1.5, ...scores.map(q => Math.min(50, q[1]))), unite: 'σ', duree: 60000, ligne: seuil });
  $('ecarts').innerHTML = pret ? ['moyenne', 'niveau AC', 'fréquence', 'facteur de crête'].map((n, i) => { const e = b.e[i], l = Math.min(50, Math.abs(e) * 5); return `<div>${n}<span class="barre"><i style="left:${e < 0 ? 50 - l : 50}%;width:${l}%"></i></span><b>${e > 0 ? '+' : ''}${e.toFixed(1)} σ</b></div>`; }).join('') : '';
  // Classement
  const cl = E.ia.classes;
  $('reconnu').textContent = b.r ? `encore ${b.r} fenêtres` : b.k < 9 && cl[b.k].nom ? `${cl[b.k].nom} · ${Math.round(b.cf * 100)} % · ${E.ia.entraine ? 'petit réseau' : 'voisins'}` : '';
  const h = cl.map((q, k) => q.nom ? `<button data-k="${k}" class="${b.k === k ? 'oui' : ''}">${esc(q.nom)} (${q.n})</button>` : '').join('');
  if ($('classes').dataset.h !== h) { $('classes').innerHTML = h; $('classes').dataset.h = h; }
  $('entrainerBanc').disabled = !!F.ia[1] || F.ia[0] < E.ia.min;
  $('entrainerBanc').textContent = F.ia[1] ? `Époque ${F.ia[2]} / ${F.ia[3]}` : 'Entraîner le petit réseau';
  nuage(b, fe, cl);
  b.o.forEach((p, i) => { document.querySelector(`[data-o="${i}"]`).textContent = p ? p + ' %' : ''; document.querySelector(`[data-n="${i}"]`).textContent = p ? 'Couper' : 'Activer'; });
}
// Fréquence en abscisse, niveau en ordonnée ; un groupe de points par signal montré, nommé sur place.
function nuage(b, fe, cl) {
  const [c, w, h] = toile($('nuage')), g = 46, bas = 34, pw = w - g - 14, ph = h - bas - 14;
  const X = f => g + pw * clip(f, 0, 1), Y = a => 14 + ph * (1 - clip(a, 0, 1));
  c.lineWidth = 1; c.strokeStyle = COUL.grille; c.strokeRect(g, 14, pw, ph);
  const etiquettes = [];
  c.fillStyle = COUL.texte; c.textAlign = 'center';
  for (const f of [0, .5, 1]) c.fillText(fe / 2 * f, X(f), h - bas + 12);
  c.fillText('fréquence (Hz)', g + pw / 2, h - 7);
  c.textAlign = 'right'; for (const a of [0, .5, 1]) c.fillText(Math.round(1650 * a * a), g - 6, Y(a));
  c.save(); c.translate(9, 14 + ph / 2); c.rotate(-Math.PI / 2); c.textAlign = 'center'; c.fillText('niveau AC (mV)', 0, 0); c.restore();
  cl.forEach((q, k) => {
    const p = IA.ex.filter(e => e[4] === k);
    if (!p.length) return;
    c.fillStyle = b.k === k ? '#57e7b5' : COUL.d; c.strokeStyle = '#0b141f';
    for (const e of p) { c.beginPath(); c.arc(X(e[2]), Y(e[1]), 5, 0, 7); c.fill(); c.stroke(); }
    const m = j => p.reduce((s, e) => s + e[j], 0) / p.length;
    const aDroite = m(2) > .7, x = X(m(2)) + (aDroite ? -12 : 12);
    let y = Y(m(1)) - 12;
    while (etiquettes.some(o => Math.abs(o[0] - x) < 110 && Math.abs(o[1] - y) < 13)) y -= 13;
    etiquettes.push([x, y]);
    c.fillStyle = COUL.blanc; c.textAlign = aDroite ? 'right' : 'left'; c.fillText(q.nom, x, y);
  });
  if (b.f) { c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(X(b.m[3] / (fe / 2)), Y(Math.sqrt(b.m[1] / 1650)), 9, 0, 7); c.stroke(); }
}

// ---------- Acquisition ----------

const duree = s => s < 90 ? Math.round(s) + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : s < 172800 ? (s / 3600).toFixed(1) + ' h' : Math.round(s / 86400) + ' j';
$('acqGo').onclick = () => demander('acquisition', E?.acq.cours ? { faire: 'arreter' } : { faire: 'demarrer', periode: $('periode').value });
deuxTemps($('acqVide'), () => demander('acquisition', { faire: 'effacer' }));
function vueAcquisition(xs) {
  const q = E.acq, p = q.cours ? E.cfg.periode : +$('periode').value;
  $('acqGo').textContent = q.cours ? 'Arrêter' : 'Démarrer';
  $('acqGo').classList.toggle('actif', q.cours);
  $('etatAcq').textContent = q.cours ? 'en cours' : q.serie ? 'série en mémoire' : '';
  $('acqN').textContent = F.q.toLocaleString('fr'); $('acqD').textContent = duree(F.q * p / 1000);
  $('acqM').textContent = (q.libre / 1024).toFixed(0) + ' ko';
  $('acqA').textContent = '≈ ' + duree(Math.max(0, q.libre - 65536) / 30 * p / 1000);
  $('periode').disabled = q.cours; $('acqVide').disabled = !q.serie;
  $('acqCsv').hidden = !q.serie;
  courbes($('gAcq'), xs, [{ nom: 'LDR gauche', couleur: COUL.g, v: H.map(e => e[1] / 1000) }, { nom: 'LDR droite', couleur: COUL.d, v: H.map(e => e[2] / 1000) }], { min: 0, max: Math.max(1, Math.ceil(Math.max(...H.map(e => Math.max(e[1], e[2]))) / 1000)), unite: 'ms', duree: 12000 });
}
// Le nom du fichier porte la date du téléchargement : le robot n'a pas d'horloge.
async function telecharger(chemin, nom) {
  try {
    const u = URL.createObjectURL(new Blob([await api('GET', chemin)], { type: 'text/csv' })), a = el('a');
    a.href = u; a.download = `${new Date().toISOString().slice(0, 10)}_${nom}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
  } catch (e) { alerter(e.message); }
}
$('acqCsv').onclick = e => { e.preventDefault(); telecharger('acquisition.csv', 'acquisition'); };
$('csv').onclick = e => { e.preventDefault(); telecharger('csv', 'essai'); };

// ---------- Code et volant ----------

$('code').value = code; $('prenom').value = prenom;
$('code').oninput = e => { code = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); e.target.value = code; memo.ecrire('code', code); if (code.length === 6) lireEtat(); };
$('prenom').oninput = e => { prenom = e.target.value; memo.ecrire('prenom', prenom); };
$('prendre').onclick = async () => { if (await demander('volant', {})) montrerVue(['conduire', 'banc', 'acquisition'][E.cfg.profil]); };
$('lacher').onclick = () => demander('volant', { faire: 'lacher' });
$('notes').onclick = () => { if (code.length !== 6) { code = E.codeProf; $('code').value = code; memo.ecrire('code', code); } demander('reglage', { cle: 'codesNotes', v: 1 }); };

// ---------- Professeur ----------

const regler = (cle, v) => demander('reglage', { cle, v });
$('gel').onclick = () => regler('verrou', E.cfg.verrou ? 0 : 1);
$('envoyerConsigne').onclick = () => regler('consigne', $('texteConsigne').value);
$('changerCode').onclick = async () => { const v = $('nouveauCode').value.trim(); if (await regler('codeProf', v)) { if (v) { code = v.toUpperCase().replace(/[^A-Z0-9]/g, ''); $('code').value = code; memo.ecrire('code', code); } lireEtat(); } };
$('profils').innerHTML = [['Voiture', '2 LDR, 2 moteurs'], ['Banc', 'A0, sorties'], ['Acquisition', 'série longue']].map(([n, d], i) => `<button data-profil="${i}"><b>${n}</b><small>${d}</small></button>`).join('');
$('profils').onclick = async e => { const b = e.target.closest('button'); if (b && await regler('profil', b.dataset.profil)) { A = []; aN = 0; scores = []; } };
for (const [id, cle] of [['rP', 'puissance'], ['rD', 'direction']]) { $(id).oninput = e => { e.target.nextElementSibling.textContent = e.target.value + ' %'; }; $(id).onchange = e => regler(cle, e.target.value); }
$('invP').onchange = $('invD').onchange = () => regler('inverse', +$('invP').checked + 2 * $('invD').checked);
$('roue').onchange = e => regler('roue', +e.target.checked);
$('reperes').onchange = e => regler('reperes', e.target.value);
$('diametre').onchange = e => regler('diametre', e.target.value);
$('etalonner').onclick = () => demander('etalonner', { faire: E.etal.cours ? 'fin' : 'debut' });
$('presents').onclick = e => { if (e.target.dataset.a) demander('volant', { a: e.target.dataset.a }); };
$('retourAp').onclick = () => demander('wifi', { mode: 'ap' });
$('changerAp').onclick = () => regler('passeAp', $('passeAp').value);
$('rejoindre').onclick = () => demander('wifi', { mode: 'client', ssid: $('ssid').value, passe: $('passe').value });
$('reseaux').onclick = e => { if (e.target.dataset.ssid) { $('ssid').value = e.target.dataset.ssid; $('passe').focus(); } };
$('scanner').onclick = async () => {
  $('scanner').disabled = true;
  try {
    let r = JSON.parse(await api('GET', 'scan', { lancer: 1 }));
    for (let i = 0; i < 12 && !r.fini; i++) { await new Promise(q => setTimeout(q, 700)); r = JSON.parse(await api('GET', 'scan')); }
    $('reseaux').innerHTML = r.reseaux.filter(q => q.nom).sort((a, b) => b.rssi - a.rssi).map(q => `<button class="bouton" data-ssid="${esc(q.nom)}">${esc(q.nom)} ${q.rssi} dBm</button>`).join('') || 'Aucun réseau trouvé.';
  } catch (e) { alerter(e.message); }
  $('scanner').disabled = false;
};
function vueProf() {
  const c = E.cfg, pose = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  $('gel').textContent = c.verrou ? 'Débloquer les élèves' : 'Bloquer les élèves'; $('gel').classList.toggle('actif', !!c.verrou);
  $('presents').innerHTML = (F.presents || []).map(p => `<div>${esc(p.nom || (p.role === 2 ? 'Professeur' : 'Sans prénom'))}${p.volant ? '<b>au volant</b>' : `<button class="bouton" data-a="${p.id}">Donner le volant</button>`}</div>`).join('');
  $('cE2').textContent = E.codeEleve; $('cP2').textContent = E.codeProf;
  [...$('profils').children].forEach((b, i) => b.setAttribute('aria-checked', i === c.profil));
  for (const [id, v] of [['rP', c.puissance], ['rD', c.direction]]) { pose(id, v); $(id).nextElementSibling.textContent = $(id).value + ' %'; }
  $('invP').checked = c.inverse & 1; $('invD').checked = c.inverse & 2; $('roue').checked = c.roue;
  pose('reperes', c.reperes); pose('diametre', c.diametre);
  const e = E.etal, w = E.wifi;
  $('etalonner').textContent = e.cours ? 'Terminer' : 'Commencer'; $('etalonner').classList.toggle('actif', e.cours);
  $('etatEtal').textContent = e.cours ? 'relevé en cours' : e.fait ? 'fait' : 'valeurs de départ';
  dessinerEtal(e);
  $('etatWifi').textContent = ['point d\'accès', 'connexion en cours', 'client DHCP'][w.lien];
  $('wifiInfo').innerHTML = `Point d'accès <b>${esc(E.nom)}</b>${w.ap ? (w.apProtege ? ', protégé' : ', ouvert') : ', fermé'}<br>${w.lien === 2 ? `Sur <b>${esc(w.ssid)}</b> : <b>http://${w.ip}/</b> ou <b>http://${w.local}/</b>` : ''}${w.erreur ? `<br>${esc(w.erreur)}` : ''}`;
}
// Échelle logarithmique du temps de charge, bornes de l'étalonnage et mesure en cours.
function dessinerEtal(e) {
  const [c, w, h] = toile($('etal')), X = us => 80 + (w - 100) * clip(Math.log10(Math.max(us, 10) / 100) / Math.log10(240), 0, 1), z = dernier();
  c.fillStyle = COUL.texte; c.textAlign = 'center';
  for (const [us, n] of [[100, '0,1 ms'], [1000, '1 ms'], [10000, '10 ms']]) { c.fillText(n, X(us), h - 8); c.strokeStyle = COUL.grille; c.beginPath(); c.moveTo(X(us), 8); c.lineTo(X(us), h - 20); c.stroke(); }
  [['gauche', COUL.g], ['droite', COUL.d]].forEach(([n, q], v) => {
    const y = 40 + v * 58, a = X(e.clair[v]), b = X(e.sombre[v]), d = c.createLinearGradient(a, 0, b, 0);
    d.addColorStop(0, '#e6e6e6'); d.addColorStop(1, '#141414');
    c.fillStyle = d; c.fillRect(a, y - 9, Math.max(2, b - a), 18); c.strokeStyle = '#304558'; c.strokeRect(a, y - 9, Math.max(2, b - a), 18);
    c.fillStyle = COUL.texte; c.textAlign = 'right'; c.fillText(n, 66, y);
    for (const p of H.slice(-80)) { c.fillStyle = q + '55'; c.fillRect(X(p[1 + v]) - 1, y + 12, 2, 8); }
    c.fillStyle = q; c.beginPath(); c.moveTo(X(z[1 + v]), y - 9); c.lineTo(X(z[1 + v]) - 6, y - 19); c.lineTo(X(z[1 + v]) + 6, y - 19); c.fill();
  });
}

// ---------- Vues ----------

const VUES = { conduire: ['Conduire', 'volant', 0], apprendre: ['Apprendre', 'ia', 0], programmer: ['Programmer', 'blocs', 0], banc: ['Banc de mesure', 'mesure', 1], acquisition: ['Acquisition', 'disque', 2], code: ['Code', 'code'], prof: ['Professeur', 'prof'] };
let ongletsPour = '';
function majOnglets() {
  const cle = E.cfg.profil + '/' + (E.role === 2);
  if (cle !== ongletsPour) {
    ongletsPour = cle;
    $('onglets').innerHTML = Object.entries(VUES).filter(([k, v]) => v[2] === undefined ? k !== 'prof' || E.role === 2 : v[2] === E.cfg.profil)
      .map(([k, [n, i]]) => `<button role="tab" data-vue="${k}" aria-label="${n}"><svg class="ico"><use href="#i-${i}"/></svg><span>${n.split(' ')[0]}</span></button>`).join('');
  }
  const permis = [...$('onglets').children].map(b => b.dataset.vue);
  if (!permis.includes(vue)) montrerVue(E.premiere || !E.role ? 'code' : permis[0]);
  else marquer();
}
$('onglets').onclick = e => { const b = e.target.closest('button'); if (b) montrerVue(b.dataset.vue); };
const marquer = () => { for (const b of $('onglets').children) b.setAttribute('aria-selected', b.dataset.vue === vue); };
function montrerVue(v) {
  if (vue === v) return;
  vue = v;
  for (const s of document.querySelectorAll('.vue')) s.hidden = s.id !== 'v-' + v;
  // La manette sert aussi à montrer : elle suit la vue.
  const m = document.querySelector('.moteurs'), a = v === 'apprendre' ? $('colMontrer') : document.querySelector('.chaine');
  if ((v === 'apprendre' || v === 'conduire') && m.parentNode !== a) a.append(m);
  marquer();
  scrollTo(0, 0);
  if (v === 'prof' && E) $('texteConsigne').value = E.cfg.consigne;
  rendre();
}

function rendre() {
  if (!E || !F || !H.length || document.hidden) return;
  const z = dernier(), xs = H.map(e => e[0]);
  $('volant').textContent = !F.volant ? 'volant libre' : F.volant.moi ? 'à toi de conduire' : `${F.volant.nom || 'quelqu\'un'} conduit`;
  $('volant').classList.toggle('moi', !!F.volant?.moi);
  manche.classList.toggle('bloque', !E.role || (!!F.volant && !F.volant.moi) || (E.cfg.verrou && E.role < 2));
  if (vue === 'conduire' || vue === 'apprendre') dessinerMoteurs(z);
  if (vue === 'conduire') {
    [...$('choix').children].forEach((b, i) => b.setAttribute('aria-checked', i === F.c));
    dessinerRobot(z);
    dessinerPensee(z);
    courbes($('gLum'), xs, [{ nom: 'gauche', couleur: COUL.g, v: H.map(e => e[3]) }, { nom: 'droite', couleur: COUL.d, v: H.map(e => e[4]) }], { min: 0, max: 100, unite: '%', duree: 12000 });
    courbes($('gCmd'), xs, [{ nom: 'propulsion', couleur: COUL.p, v: H.map(e => e[5]) }, { nom: 'direction', couleur: COUL.s, v: H.map(e => e[6]) }], { min: -100, max: 100, unite: '%', duree: 12000, marche: true });
  } else if (vue === 'apprendre') vueApprendre(z);
  else if (vue === 'programmer') majFrise();
  else if (vue === 'banc') vueBanc();
  else if (vue === 'acquisition') vueAcquisition(xs);
  else if (vue === 'prof' && E.role === 2) vueProf();
}

// ---------- Dialogue avec le robot ----------

let sourceLue = false, messageVu = '', polCle = '';
async function lireEtat() {
  if (lireEtat.enCours) { lireEtat.encore = true; return; }
  lireEtat.enCours = true;
  try {
    E = JSON.parse(await api('GET', 'etat'));
    dispatchEvent(new CustomEvent('nexus-etat', { detail: E }));
    document.title = $('nom').textContent = E.nom;
    $('consigne').textContent = E.cfg.consigne; $('consigne').hidden = !E.cfg.consigne;
    if (E.message && E.message !== messageVu) alerter(E.message);
    messageVu = E.message;
    const r = $('etatCode');
    r.textContent = ['', 'code élève reconnu', 'code professeur reconnu'][E.role] || (code.length === 6 ? 'code non reconnu' : '');
    $('code').classList.toggle('oui', E.role > 0);
    $('premiere').hidden = !E.premiere;
    if (E.premiere) { $('cE').textContent = E.codeEleve; $('cP').textContent = E.codeProf; }
    $('seuil').value = E.cfg.seuil / 10; $('seuil').nextElementSibling.textContent = E.cfg.seuil / 10 + ' σ';
    majChoix(); majOnglets();
    const cle = E.reseau ? `${E.reseau.nom}/${E.reseau.poids}` : '';
    if (cle !== polCle) {
      polCle = cle;
      const l = cle ? (await api('GET', 'reseau')).split('\n') : null;
      POL = l ? { mode: E.reseau.mode, historique: E.reseau.historique, caches: E.reseau.caches, sorties: +l[1].split(' ')[3], w: flottants(l[3]) } : null;
    }
    if (!sourceLue) {
      sourceLue = true;
      if (E.blocs) { const b = JSON.parse(await api('GET', 'blocs')); if (b?.body) { blocsRobot = b.body; prog = copie(b.body); cible = prog; $('etatBlocs').textContent = 'dans le robot'; dessinerEditeur(); } }
      if (E.pas) { $('texteSeq').value = await api('GET', 'sequence'); seqRobot = derouler($('texteSeq').value); $('etatSeq').textContent = 'dans le robot'; }
    }
    await lireIa(true);
  } catch { /* la boucle de flux signale la coupure */ }
  lireEtat.enCours = false;
  if (lireEtat.encore) { lireEtat.encore = false; lireEtat(); }
}
let iaCle = '', iaQuand = 0;
async function lireIa(force) {
  if (!F && !E) return;
  const cle = F ? F.ia.join() + E.ia.entraine : 'x';
  if (cle === iaCle || (!force && Date.now() - iaQuand < 600)) return;
  iaCle = cle; iaQuand = Date.now();
  const d = JSON.parse(await api('GET', 'ia'));
  IA = { ex: d.ex.map(e => [e[0] / 992, e[1] / 992, e[2] / 992, e[3] / 992, e[4]]), courbe: d.courbe, w: d.w ? flottants(d.w) : null };
}
async function boucle() {
  let n = 0, pannes = 0, coupe = false;
  for (;;) {
    try {
      const f = JSON.parse(await api('GET', 'flux', { depuis: n, a: aN }));
      if (f.n < n) { H = []; A = []; scores = []; polCle = iaCle = ''; sourceLue = false; }  // le robot a redémarré
      n = f.n;
      H.push(...f.e.filter(e => !H.length || e[0] > dernier()[0]));
      if (H.length > 240) H.splice(0, H.length - 240);
      if (f.b) {
        A.push(...f.b.v); aN = f.b.n; if (A.length > 512) A.splice(0, A.length - 512);
        if (f.b.nn >= (E?.normal.min || 12) && (!F?.b || F.b.f !== f.b.f)) { scores.push([f.t, f.b.s]); if (scores.length > 200) scores.shift(); }
      }
      const change = !E || E.rev !== f.rev;
      F = f;
      if (coupe) { coupe = false; alerter(''); }
      pannes = 0;
      if (change) await lireEtat(); else await lireIa();
      rendre();
    } catch (e) {
      if (++pannes >= 3 && !coupe) { coupe = true; alerter('Robot injoignable. Nouvel essai en cours.', true); }
      if (e instanceof TypeError || e instanceof ReferenceError) console.error(e);
      await new Promise(r => setTimeout(r, 700));
    }
    await new Promise(r => setTimeout(r, document.hidden ? 1000 : 120));
  }
}
addEventListener('resize', rendre);
dessinerEditeur();
majFrise();
boucle();
