/* =====================================================================
   NEXUS 4.38 · multimodal · phases 1 à 7 (sortie Image : matricielle et vectorielle, 4.38)
   Phase 1 : bande « Modèles spécialisés » (une carte par modèle) et étiquettes Sens / Mains.
   Phase 2 : registre des modèles spécialisés, avec états lus sur le moteur réel.
   Phases 3 à 5 : Son (Whisper), Son de sortie (MMS-TTS français), Image (Florence-2) : voir 37-modeles-specialises.js.
   Phase 6 : génération d'image (Janus-Pro-1B, WebGPU seul) : voir 38-sortie-image.js. Grisée sans WebGPU.
   Phase 7 : récapitulatif des modèles chargés, déchargement global.
   Aucun modèle n'est chargé au démarrage. Les modalités sans implémentation sont grisées et n'ont aucune commande.
   ===================================================================== */
const MODALITES = [
  {id: 'enc', kind: 'Embedding', label: 'Encodeur documentaire', phase: 2, real: true, note: 'MiniLM / E5 · déjà en service (phase 2 : lecture de son état)'},
  {id: 'stt', kind: 'STT', label: 'Parole → texte (Whisper)', phase: 3, real: true, note: 'Whisper Tiny · français · phase 3'},
  {id: 'tts', kind: 'TTS', label: 'Texte → parole (MMS-TTS fra)', phase: 4, real: true, note: 'MMS-TTS français · phase 4 (Kokoro non retenu pour l\'instant)'},
  {id: 'vis', kind: 'Vision', label: 'Image → texte (Florence-2)', phase: 5, real: true, note: 'Florence-2 base · phase 5 · description en anglais'},
  {id: 'img', kind: 'Image', label: 'Texte → image (Janus-Pro-1B)', phase: 6, real: true, note: 'Janus-Pro-1B · phase 6 · WebGPU requis, grisée sans WebGPU · non testé avec de vrais poids'},
];

/* État d'un modèle, lu sur le moteur réel. Jamais simulé. */
function modState(m) {
  if (m.id === 'enc') {
    if (!encActive) return {code: 'aucun', text: 'aucun encodeur sélectionné'};
    const p = packById(encActive);
    if (!p) return {code: 'absent', text: 'pack inconnu'};
    if (E.phase === 'loading') return {code: 'chargement', text: 'chargement en cours'};
    if (E.phase === 'error') return {code: 'erreur', text: 'erreur : ' + (E.err || '')};
    if (E.loaded && (E.phase === 'ready' || E.phase === 'busy')) return {code: 'en mémoire', text: p.name + ' · ' + (E.dev?.used === 'webgpu' ? 'WebGPU' : 'WASM')};
    if (isComplete(p)) return {code: 'stocké', text: p.name + ' · téléchargé, non chargé'};
    return {code: 'absent', text: p.name + ' · non téléchargé'};
  }
  if (m.id === 'img') return slotState('img');
  if (SPEC_TASK[m.id]) return specState(m.id);
  return {code: 'absent', text: 'non implémentée · phase ' + m.phase};
}

/* 4.40 · un modèle par type multimodal, choisi dans PARAMÈTRES. Seuls les modèles complètement téléchargés sont proposés. */
const MOD_SLOTS = [
  {slot: 'txt', kind: 'LLM', label: 'Texte (LLM)'},
  {slot: 'stt', kind: 'STT', label: 'Son → texte (Whisper)'},
  {slot: 'tts', kind: 'TTS', label: 'Texte → son (MMS-TTS, voix de sortie)'},
  {slot: 'vis', kind: 'Vision', label: 'Image → texte (Florence-2)'},
  {slot: 'img', kind: 'Image', label: 'Texte → image (Janus-Pro-1B, WebGPU)'},
];
const MOD_CHOICE = {};   // type → id du pack choisi par l'utilisateur
const MOD_LABEL = {aucun: 'aucun', absent: 'absent', 'stocké': 'téléchargé', 'réseau': 'via réseau', 'déchargé': 'déchargé', chargement: 'chargement', 'en mémoire': 'chargé', calcul: 'en cours', erreur: 'erreur'};
function slotCandidates(slot) { const sl = MOD_SLOTS.find(s => s.slot === slot); return PACKS.filter(p => sl && p.kind === sl.kind).concat(slot === 'txt' ? ALT_PACKS : []); }   // 4.106 : moteurs iframe proposés pour le texte
/* 4.106 : un LLM est utilisable s'il est téléchargé (ancien moteur) ou s'il passe par un moteur iframe (poids pris sur le réseau). */
const llmUsable = p => !!p && (isAltPack(p) || (runtimeReady() && isComplete(p)));
/* Pack effectif d'un type : le choix de l'utilisateur s'il est téléchargé, sinon le premier téléchargé, sinon null. */
function slotPack(slot) {
  if (slot === 'txt') { if (TXT_NONE) return null; const a = packById(activeId); return llmUsable(a) ? a : null; }   // Texte : le LLM actif (même choix que PARAMÈTRES › LLM)
  if (MOD_CHOICE[slot] === '') return null;   // « aucun » choisi explicitement
  const dl = runtimeReady() ? slotCandidates(slot).filter(p => isComplete(p)) : [];
  return dl.find(p => p.id === MOD_CHOICE[slot]) || dl[0] || null;
}
/* Texte : état réel du LLM actif, lu sur le moteur (S). */
function txtState() {
  const p = packById(activeId);
  if (!p) return {code: 'absent', text: 'aucun modèle sélectionné'};
  if (!llmUsable(p)) return {code: 'absent', text: p.name + ' · non téléchargé'};
  if (S.loaded === p.id && S.phase === 'loading') return {code: 'chargement', text: p.name + ' · chargement en cours'};
  if (S.loaded === p.id && (S.phase === 'running' || S.phase === 'stopping')) return {code: 'calcul', text: p.name + ' · génération en cours'};
  if (S.loaded === p.id) return {code: 'en mémoire', text: p.name + ' · session prête'};
  if (isAltPack(p)) return {code: 'réseau', text: p.name + ' · moteur iframe, poids pris sur le réseau (cache du navigateur)'};   // 4.106
  return {code: 'stocké', text: p.name + ' · téléchargé, non chargé'};
}
function slotState(slot) {
  if (slot === 'txt') return txtState();
  if (MOD_CHOICE[slot] === '') return {code: 'aucun', text: 'aucun modèle choisi'};
  return slot === 'img' ? imgState() : specState(slot);
}
/* Paramètres : une liste par type, avec l'état réel de son modèle. */
/* 4.44 · une ligne compacte par type : icône, nom court du modèle, état réel. Un clic passe au modèle suivant (aucun → modèles téléchargés → aucun). */
const MOD_ICON = {txt: '⌨', stt: '🎙', tts: '🔊', vis: '👁', img: '🖼'};
function modShort(p) { return p ? p.name.split(' · ')[0] : 'aucun'; }
/* Nom court de chaque type, affiché quand aucun modèle n'est choisi (sinon la ligne ne dit pas à quoi elle sert). */
const MOD_SHORT = {txt: 'Texte', stt: 'Son → texte', tts: 'Texte → son', vis: 'Image → texte', img: 'Texte → image'};
/* Ligne grisée : dit pourquoi on ne peut pas choisir, et quoi faire (au lieu d'une ligne grisée muette). */
function slotDisabledReason(slot) {
  if (slot === 'img' && !navigator.gpu) return 'WebGPU absent sur cette page : Janus-Pro-1B ne peut pas tourner ici (pas de repli CPU).';
  if (!runtimeReady()) return 'Runtime Transformers.js absent : le télécharger dans ↓ Téléchargement.';
  const sl = MOD_SLOTS.find(s => s.slot === slot), pk = slotCandidates(slot);
  return 'Aucun modèle téléchargé pour ce type (' + (pk.length ? pk.map(p => p.name.split(' · ')[0]).join(' ou ') : sl.kind) + '). Le télécharger dans ↓ Téléchargement, puis le choisir ici.';
}
/* 4.105 : LLM texte « aucun » : l'app ne charge plus de LLM texte. Mémorisé dans ce navigateur. */
var TXT_NONE = (function () { try { return localStorage.getItem('nexus.txtNone') === '1'; } catch { return false; } })();
function modOptions(slot) {
  const dl = slotCandidates(slot).filter(p => isAltPack(p) || (runtimeReady() && isComplete(p))).map(p => p.id);
  return [''].concat(dl);   // 4.105 : « aucun » possible pour le texte aussi (plus de LLM imposé)
}
function modCurrentId(slot) { const cur = slotPack(slot); return cur ? cur.id : ''; }
function renderModSlots() {
  const host = document.getElementById('modSlots'); if (!host) return;
  const busy = !!(S.loaded || isBusy());
  const rows = MOD_SLOTS.map(sl => {
    const cur = modCurrentId(sl.slot), code = slotState(sl.slot).code, name = cur ? modShort(packById(cur)) : (MOD_SHORT[sl.slot] + ' · aucun');
    const opts = modOptions(sl.slot), disabled = opts.length < 2 || (sl.slot === 'txt' && busy);
    const tip = sl.label + ' : ' + name + ' · ' + (MOD_LABEL[code] || code) + (disabled ? ' · ' + slotDisabledReason(sl.slot) : ' (cliquer pour changer)');
    /* 4.49 · action par type : ▶ charge le modèle de ce type (état stocké ou déchargé), ⏏ le libère (état en mémoire). */
    const canLoad = (code === 'stocké' || code === 'déchargé' || code === 'réseau') && !isBusy(), canUnload = code === 'en mémoire';
    const one = canUnload ? '<button type="button" class="ibtn mini" data-modone="unload" data-slot="' + sl.slot + '" title="Décharger ' + esc(sl.label) + '" aria-label="Décharger ' + esc(sl.label) + '">⏏</button>'
      : '<button type="button" class="ibtn mini" data-modone="load" data-slot="' + sl.slot + '"' + (canLoad ? '' : ' disabled') + ' title="Charger ' + esc(sl.label) + ' en mémoire" aria-label="Charger ' + esc(sl.label) + '">▶</button>';
    return '<div class="mline"><button type="button" class="msl" id="ms-' + sl.slot + '" data-modcycle="' + sl.slot + '"' + (disabled ? ' disabled' : '') + ' title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' +
      '<span class="mic" aria-hidden="true">' + MOD_ICON[sl.slot] + '</span><span class="mname">' + esc(name) + '</span>' +
      '<span class="mstate" data-st="' + esc(code) + '">' + esc(MOD_LABEL[code] || code) + '</span></button>' + one + '</div>';
  }).join('');
  const anyLoaded = modAnyLoaded(), pending = modPendingLoad();
  host.innerHTML = rows;
  const acts = document.getElementById('modActs');
  if (acts) acts.innerHTML = '<button type="button" class="ibtn" data-modall="unload" title="Décharger tout" aria-label="Décharger tout"' + (modAnyLoaded() && !isBusy() ? '' : ' disabled') + '>⏏</button>' +
    '<button type="button" class="ibtn" data-modall="load" title="Charger la sélection" aria-label="Charger la sélection"' + (modPendingLoad() && !isBusy() ? '' : ' disabled') + '>▶</button>';
}
/* Ce qui est chargé (LLM, encodeur, modalités) et ce qui est sélectionné mais pas encore chargé. */
function modAnyLoaded() {
  return !!(S.loaded || (E && E.loaded) || IMG.w || Object.keys(SPEC_TASK).some(k => SPEC[k] && SPEC[k].w));
}
function modPendingLoad() {
  const multi = MOD_SLOTS.filter(sl => sl.slot !== 'txt').some(sl => { const st = sl.slot === 'img' ? IMG : SPEC[sl.slot]; return slotPack(sl.slot) && !st.w; });
  const p = packById(activeId);
  return multi || !!(llmUsable(p) && !S.loaded);
}
function modUnloadAll() {
  if (isBusy()) return log('Décharger : un calcul est en cours, rien n\'a été déchargé.');
  if (S.loaded) unloadModel();
  if (E && E.loaded && !encBusy()) encUnload();
  for (const k of Object.keys(SPEC_TASK)) specUnload(k);
  imgUnload();
  renderAll();
}
function modLoadSelection() {
  for (const sl of MOD_SLOTS) {
    if (sl.slot === 'txt' || !slotPack(sl.slot)) continue;
    const st = sl.slot === 'img' ? IMG : SPEC[sl.slot];
    if (!st.w) specLoad(sl.slot);   // img passe par imgLoad dans specLoad
  }
  const p = packById(activeId);
  if (!S.loaded && !isBusy() && llmUsable(p)) loadModel();
  renderAll();
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-modall]'); if (!b || b.disabled) return;
  if (b.dataset.modall === 'unload') modUnloadAll(); else modLoadSelection();
});
/* Choix d'un modèle pour un type (valeur vide = aucun). Libère le modèle en mémoire pour ce type si le choix change. */
function modSetChoice(slot, value) {
  if (slot === 'txt') {
    if (S.loaded || isBusy()) { log('Texte : décharger le LLM avant de changer de modèle'); renderAll(); return; }
    TXT_NONE = !value; try { localStorage.setItem('nexus.txtNone', TXT_NONE ? '1' : '0'); } catch {}
    if (value) { activeId = value; log('Texte : LLM actif ' + value); } else log('Texte : aucun LLM texte (rien ne se charge)');
    renderAll(); return;
  }
  const loadedId = slot === 'img' ? (IMG.w ? 'janus' : null) : (SPEC[slot] && SPEC[slot].w ? SPEC[slot].pack : null);
  if (loadedId && loadedId !== value && !isBusy()) specUnload(slot);
  MOD_CHOICE[slot] = value; log('Modalité ' + slot + ' : ' + (value ? modShort(packById(value)) : 'aucun')); renderAll();
}
document.addEventListener('click', e => {
  const one = e.target.closest && e.target.closest('[data-modone]');
  if (one) {
    if (one.disabled) return;
    const slot = one.dataset.slot, load = one.dataset.modone === 'load';
    if (slot === 'txt') { if (load && !S.loaded && !isBusy()) loadModel(); if (!load && !isBusy()) unloadModel(); }
    else if (load) specLoad(slot); else specUnload(slot);   // specLoad/specUnload gèrent aussi img (Janus)
    renderAll(); return;
  }
  const c = e.target.closest && e.target.closest('[data-modcycle]'); if (!c || c.disabled) return;
  const slot = c.dataset.modcycle, opts = modOptions(slot); if (opts.length < 2) return;
  const i = opts.indexOf(modCurrentId(slot));
  modSetChoice(slot, opts[(i + 1) % opts.length]);
});

function renderModBand() {
  renderModSlots();   // 4.55 : PARAMÈTRES › Modalités se rend même sans la zone cockpit (sinon le retour anticipé le sautait)
  const host = document.getElementById('modCards'); if (!host) return;
  host.innerHTML = MODALITES.map(m => {
    const s = modState(m), code = s.code, ready = code === 'en mémoire' || code === 'calcul';
    let act = '';
    if (ready) act = '<button type="button" class="mc-act" data-modunload="' + m.id + '">Décharger</button>';
    else if ((code === 'stocké' || code === 'déchargé') && (SPEC_TASK[m.id] || m.id === 'img')) act = '<button type="button" class="mc-act" data-modload="' + m.id + '">Charger</button>';
    const cls = code === 'calcul' ? ' run' : ready ? ' ready' : (code === 'stocké' || code === 'déchargé') ? ' dl' : '';
    return '<div class="modcard' + cls + '" id="mc-' + m.id + '" title="' + esc(m.note) + '"><b>' + esc(m.label) + '</b><span class="mstate" data-st="' + esc(code) + '">' + esc(MOD_LABEL[code] || code) + '</span><small>' + esc(s.text) + '</small>' + act + '</div>';
  }).join('');
  /* Phase 7 : récapitulatif de tous les modèles en mémoire, et déchargement global. */
  const loaded = modLoadedList();
  const sum = document.createElement('div'); sum.className = 'modsum';
  sum.innerHTML = '<span>' + (loaded.length ? loaded.length + ' modèle(s) en mémoire : ' + esc(loaded.join(', ')) : 'Aucun modèle en mémoire') +
    '. Mémoire GPU : non accessible depuis le navigateur. Mémoire WASM : voir le panneau RAM.</span>' +
    (loaded.length ? ' <button type="button" class="mc-act" data-modunload="all">Tout décharger</button>' : '');
  host.appendChild(sum);
  host.querySelectorAll('[data-modunload]').forEach(b => b.onclick = () => {
    const id = b.dataset.modunload;
    if (id === 'all') { encUnload(); for (const k of Object.keys(SPEC_TASK)) specUnload(k); imgUnload(); return; }
    if (id === 'enc') encUnload(); else specUnload(id);
  });
  host.querySelectorAll('[data-modload]').forEach(b => b.onclick = () => specLoad(b.dataset.modload));
  renderModSlots();
}

/* 4.62 : mode de la boîte ENTRÉE (texte ou image) ; défini ici car la rangée ENTRÉE est dessinée avant 41-entree-media.js. */
var IN = {mode: 'texte'};
/* Étiquettes d'entrée et de sortie : deux familles, « Sens » (texte, son, image) et « Mains » (outils, données, actions). */
function modInHtml() {
  const choose = (key, label) => '<button type="button" class="mod ' + (IN.mode === key ? 'on' : 'in') +
    '" data-inmode="' + key + '" aria-pressed="' + (IN.mode === key) + '">' + label + '</button>';
  if (IN.mode === 'son') return choose('texte', 'Texte') + choose('son', 'Parole') +
    (SPEC.stt.phase === 'ready' ? '<button type="button" class="mod in" data-act="stt-mic">' + (sttRec ? 'Arrêter le micro' : 'Micro') + '</button>' : '');
  if (IN.mode === 'image') return choose('texte', 'Texte') + choose('image', 'Image');
  return choose('texte', 'Texte') + specItem('stt') + specItem('vis') +
    '<span class="mod fam">DOCS</span>' + ni('docin', 'Documents joints') + ni('vid', 'Vidéo');
}
/* Le vecteur numérique d’un encodeur est distinct d’une image vectorielle SVG. */
const OUT = {mode: 'texte', sub: 'matricielle'};
const OUT_MODES = [['texte', 'Texte'], ['son', 'Son'], ['image', 'Image'], ['vecteur', 'Vecteur']];
const outputKind = () => OUT.mode === 'image' ? (OUT.sub === 'vectorielle' ? 'svg' : 'png') : OUT.mode;
const OUT_SUBS = [['matricielle', 'Matricielle (PNG)'], ['vectorielle', 'Vectorielle (SVG)']];

function outModeButtons() {
  const btn = (attr, key, label, cur) => '<button type="button" class="mod ' + (cur ? 'on' : 'in') + '" ' + attr + '="' + key + '" aria-pressed="' + (cur ? 'true' : 'false') + '">' + (cur ? '● ' : '○ ') + label + '</button>';
  let html = OUT_MODES.map(([k, l]) => btn('data-outmode', k, l, OUT.mode === k)).join('');
  if (OUT.mode === 'image') html += '<span class="mod fam">Format</span>' + OUT_SUBS.map(([k, l]) => btn('data-outsub', k, l, OUT.sub === k)).join('');
  return html;
}
function modOutHtml(usedLen) {
  return outModeButtons() + (OUT.mode === 'texte' && usedLen && harnessOn() && IN.mode === 'texte'
    ? '<span class="mod on">Outils proposés · ' + usedLen + '</span>' : '');
}
function selectOutput(mode, sub = OUT.sub) {
  if (OUT.mode === 'son' && mode !== 'son') $('ttsPlayer').querySelector('audio')?.pause();
  OUT.mode = mode; OUT.sub = sub;
  if (mode !== 'texte' && IN.mode !== 'texte') entreeSetMode('texte');
}
function outputForTask(id) {
  if (id === 'txt' && OUT.configureSvg && outputKind() === 'svg') { OUT.configureSvg = false; return; }
  OUT.configureSvg = false;
  selectOutput(({enc: 'vecteur', img: 'image', tts: 'son'})[id] || 'texte', 'matricielle');
  const input = id === 'vis' ? 'image' : id === 'stt' ? 'son' : 'texte';
  if (IN.mode !== input) entreeSetMode(input);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-outmode],[data-outsub]');
  if (!b || b.disabled || executionBusy()) return;
  selectOutput(b.dataset.outmode || 'image', b.dataset.outsub);
  renderAll();
  // Garder le sélecteur visible, notamment pour choisir PNG ou SVG juste après Image.
  $('outMods').scrollIntoView({block: 'nearest'});
});
