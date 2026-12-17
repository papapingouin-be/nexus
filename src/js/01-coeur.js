'use strict';
/* =====================================================================
   NEXUS 4.1 — laboratoire pédagogique local (HTML + JS + WASM, file://)
   Contrat de vérité : chaque valeur affichée est OBS (observée), EST (estimée),
   ILL (illustrative) ou N.D. (non disponible). Aucune valeur inventée.
   ===================================================================== */
const VERSION = '__NEXUS_VERSION__';   /* lu depuis le fichier VERSION par build.py */
document.title = 'NEXUS · ' + VERSION;   /* onglet du navigateur : même version que l'en-tête */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fmt = (n, d = 2) => Number(n).toLocaleString('fr-BE', {maximumFractionDigits: d});
const bytes = n => n == null || !isFinite(n) ? '—' : n >= 1e9 ? fmt(n / 1e9) + ' Go' : n >= 1e6 ? fmt(n / 1e6) + ' Mo' : n >= 1e3 ? fmt(n / 1e3) + ' Ko' : n + ' o';
const T = {obs: '<i class="t obs" title="Observé : mesuré ou lu tel quel">OBS</i>', est: '<i class="t est" title="Estimé : calculé à partir d\'hypothèses déclarées">EST</i>', ill: '<i class="t ill" title="Illustratif : schéma pédagogique, pas une donnée du moteur">ILL</i>', nd: '<i class="t nd" title="Non disponible dans ce navigateur">N.D.</i>'};
/* Affichage d'un morceau de token : espaces et retours visibles. */
const pct = p => p >= 0.9995 ? '100 %' : p >= 0.001 ? fmt(100 * p, 1) + ' %' : p > 0 ? '<0,1 %' : '0 %';
const showPiece = s => String(s ?? '').replace(/ /g, '␣').replace(/\n/g, '⏎').replace(/\t/g, '⇥') || '∅';

/* ---------------- Journal ---------------- */
const logLines = [];
function log(text) {
  logLines.unshift(new Date().toLocaleTimeString('fr-BE') + ' · ' + text);
  if (logLines.length > 300) logLines.length = 300;
  xchPush(text);
}
/* V3.4 : overlay des échanges en cours (remplace la colonne « lecture / session prête »).
   Chaque ligne est un événement réel : un transfert animé (même source que les paquets) ou une ligne du journal.
   Visible pendant le chargement et la génération, puis 4 s après le dernier échange. Aucun calcul, aucune mesure. */
var XCH = {items: [], t: 0, raf: 0, timer: 0, lists: {infer: [], embed: []}, ts: {infer: 0, embed: 0}};
var XCH_NAMES = {asmBox: 'assemblage', gpuCache: 'cache K/V sur GPU', prompt: 'txt in', tokBar: 'TOKENIZER', cellCtx: 'contexte', stIn: 'entrée', cellW: 'poids', stEmb: 'embedding',
  att: 'attention', cellKV: 'cache K/V', mlp: 'MLP', stHead: 'tête', stSel: 'sélection', stOut: 'ID choisi', decBar: 'décodeur',
  output: 'txt out', stBlk: 'couches', storage: 'stockage', ramBox: 'RAM', ragBar: 'RAG', toolLine: 'outils', memBox: 'mémoire IA', capBox: 'capacités externes', insBox: 'instructions', rfCtx: 'contexte (RAG)', rfEnc: 'encodeur doc.',
  eStorage: 'stockage', eRam: 'RAM', eCellW: 'poids', eTexts: 'textes', eTokSt: 'TOKENIZER', eEncSt: 'encodeur', eHidSt: 'sortie par token',
  efSrc: 'source', ePoolSt: 'pooling', eNormSt: 'normalisation L2', eVecSt: 'vecteur', eSimBox: 'similarité'};
function xchPush(text, from, to) {
  let v = 'infer'; try { if (S.view === 'embed') v = 'embed'; } catch {}
  const L = XCH.lists[v]; L.unshift({text: String(text ?? ''), from, to}); if (L.length > 6) L.length = 6;
  XCH.ts[v] = XCH.t = performance.now(); clearTimeout(XCH.timer); XCH.timer = setTimeout(xchRender, 4100);
  if (!XCH.raf) XCH.raf = requestAnimationFrame(xchRender);
}
function xchRender() {
  XCH.raf = 0; let v = 'infer'; try { if (S.view === 'embed') v = 'embed'; } catch {}
  const other = document.getElementById(v === 'embed' ? 'xchg' : 'eXchg'); if (other) other.hidden = true;
  const box = document.getElementById(v === 'embed' ? 'eXchg' : 'xchg'); if (!box) return;
  XCH.items = XCH.lists[v];
  let busy = false; try { busy = v === 'embed' ? encBusy() : isBusy(); } catch {}
  const live = XCH.items.length && (busy || performance.now() - XCH.ts[v] < 4000);
  if (!live) { box.hidden = true; if (busy) { clearTimeout(XCH.timer); XCH.timer = setTimeout(xchRender, 1000); } return; }
  if (v === 'embed') {
    const r = $('eRun')?.parentNode?.getBoundingClientRect();
    if (r?.height) box.style.bottom = Math.max(8, innerHeight - Math.min(r.top, innerHeight) + 8) + 'px';
  }
  const nm = id => XCH_NAMES[id] ? '<span>' + XCH_NAMES[id] + '</span>' : '';
  document.getElementById(v === 'embed' ? 'eXchgList' : 'xchgList').innerHTML = XCH.items.map(x => x.from
    ? '<li><code>' + esc(x.text) + '</code> · ' + nm(x.from) + (XCH_NAMES[x.to] ? ' → ' + nm(x.to) : '') + '</li>'
    : '<li class="lg">' + esc(x.text) + '</li>').join('');
  box.hidden = false;
  if (busy) { clearTimeout(XCH.timer); XCH.timer = setTimeout(xchRender, 1000); }
}

/* ---------------- Paramètres (persistés localement) ---------------- */
const DEFAULT_GEN = {max: 128, sample: true, temperature: 0.2, top_k: 50, top_p: 0.9, penalty: 1.1, history: false, anim: true, seed: null};
/* Graine : null = une graine nouvelle est tirée à chaque run (et affichée, donc réutilisable). */
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
/* Paramètres figés au lancement d'un run : ceux qui sont réellement envoyés au worker. */
const runGen = (seed = null, o = gen) => ({max: o.max, sample: o.sample, temperature: o.temperature, top_k: o.top_k, top_p: o.top_p, penalty: o.penalty, seed: o.sample ? (seed ?? o.seed ?? newSeed()) >>> 0 : null, seedAuto: o.sample && seed == null && o.seed == null});
const genText = G => (G.sample ? 'tirage · T ' + G.temperature + ' · top-k ' + (G.top_k || '∞') + ' · top-p ' + G.top_p : 'greedy') + (G.penalty !== 1 ? ' · pén. ' + G.penalty : '') + ' · max ' + G.max + (G.sample ? ' · graine ' + (G.seed ?? 'auto') : '');
let gen = {...DEFAULT_GEN};
try { Object.assign(gen, JSON.parse(localStorage.getItem('nexus.gen') || '{}')); } catch {}
const saveGen = () => { try { localStorage.setItem('nexus.gen', JSON.stringify(gen)); } catch {} };

