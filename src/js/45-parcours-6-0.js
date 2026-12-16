/* =====================================================================
   NEXUS 6.0 · parcours de l'utilisateur
   1. Navigation en quatre étapes (Inférence, Connaissances, Agir, Vérifier) ; la rangée du dessous
      ne montre que les vues de l'étape courante. Arrivée sur « Modèles et moteurs ».
   2. Un seul endroit pour choisir et charger un modèle : « Modèles et moteurs ».
      Les anciens points d'entrée (popup de configuration du LLM, PARAMÈTRES › Modalités,
      Téléchargement › Charger, Embedding › encodeur et CPU/GPU, fenêtre Stockage › Sélectionner/Charger)
      y renvoient au lieu de refaire le même travail ailleurs.
   3. PARAMÈTRES de l'Exécution devient un résumé de la configuration active.
   4. La carte Stockage quitte l'Exécution pour Téléchargement (où sont les fichiers).
   ===================================================================== */
const NAV = {last: {inf: 'models', kno: 'docs', act: 'tools', chk: 'exercises'}, label: {inf: 'Inférence', kno: 'Connaissances', act: 'Agir', chk: 'Vérifier'}};
const navGroupOf = v => document.querySelector('#modes button[data-mode="' + v + '"]')?.dataset.group || 'inf';
const navLocked = () => isBusy() || dl.busy || encBusy() || X.busy || CIR.running || EXS.running || GB.running;
function navRender() {
  const g = navGroupOf(S.view), lock = navLocked();
  NAV.last[g] = S.view;
  document.querySelectorAll('#navGroups button').forEach(b => { b.classList.toggle('on', b.dataset.group === g); b.disabled = lock && b.dataset.group !== g; b.setAttribute('aria-current', b.dataset.group === g ? 'step' : 'false'); });
  document.querySelectorAll('#modes button').forEach(b => { if (b.dataset.group === g) b.removeAttribute('data-hide'); else b.setAttribute('data-hide', ''); });
  const c = $('crGroup'); if (c) c.textContent = NAV.label[g];
  cfgRender();
}
(function navBind() {
  document.querySelectorAll('#navGroups button').forEach(b => b.onclick = () => { const g = b.dataset.group; if (navGroupOf(S.view) !== g) switchView(NAV.last[g]); });
})();

/* ---------- PARAMÈTRES (Exécution) : résumé de la configuration active ---------- */
const CFG_ROWS = [['txt', 'LLM'], ['stt', 'Parole'], ['vis', 'Vision'], ['tts', 'Voix'], ['enc', 'Encodeur'], ['img', 'Image']];
function cfgRender() {
  const box = $('prefsBox'); if (!box) return;
  let el = $('cfg6');
  if (!el) {
    box.classList.add('v6');
    el = document.createElement('div'); el.id = 'cfg6'; el.className = 'cfg6';
    box.querySelector('.ttl').after(el);
    el.addEventListener('click', e => { const b = e.target.closest('[data-cfg6]'); if (b && !b.disabled) mmOpen(b.dataset.cfg6 || null); });
  }
  const rows = CFG_ROWS.map(([id, lbl]) => {
    const t = mmTask(id), cur = mmCurrentId(t);
    if (!cur && id !== 'txt') return '';
    const p = packById(cur), st = mmState(t), on = mmIsLoaded(t), d = mmDevice(t);
    const where = d.dev === 'webgpu' ? 'GPU' : 'CPU';
    const eng = id === 'txt' && p ? ' · ' + MM_ENGINES.find(e => e.id === mmEngineId(t)).name : '';
    const txt = !p ? 'aucun' : mmShort(p) + eng + ' · ' + where + ' · ' + (on ? 'en mémoire' : st.code === 'chargement' ? 'chargement…' : mmUsable(p) ? 'non chargé' : 'à télécharger');
    return '<div class="c6row"><b>' + lbl + '</b><span class="' + (on ? 'c6on' : 'c6off') + '" title="' + esc(txt) + '">' + esc(txt) + '</span></div>';
  }).join('');
  const html = rows + '<button type="button" class="c6go" data-cfg6="" title="Choisir, charger ou décharger les modèles">Modèles et moteurs <span aria-hidden="true">›</span></button>';
  if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; }
  const go = el.querySelector('.c6go'); if (go) go.disabled = navLocked();
}

/* ---------- flux en double : un seul chemin de configuration et de chargement ---------- */
const KIND_TASK = {LLM: 'txt', Embedding: 'enc', STT: 'stt', Vision: 'vis', TTS: 'tts', Image: 'img'};
/* popup « Configuration du LLM » (4.109) → Modèles et moteurs */
openLlmConfig = () => mmOpen('txt');
/* Téléchargement : le bouton de chargement ouvre la configuration sur le modèle choisi */
(function acqBind() {
  const b = $('acqLoad'); if (!b) return;
  b.textContent = 'Configurer et charger ›';
  b.title = 'Ouvrir Modèles et moteurs sur ce modèle : moteur, CPU ou GPU, puis chargement';
  b.onclick = () => { const p = packById(selectedAcq); if (p && KIND_TASK[p.kind]) mmOpen(KIND_TASK[p.kind], p.id); };
  const base = renderAcq;
  renderAcq = function () { base(); const p = packById(selectedAcq); b.disabled = dl.busy || !p || !KIND_TASK[p.kind] || !isComplete(p); };
})();
/* Embedding : choix de l'encodeur, CPU/GPU et chargement → Modèles et moteurs (l'atelier garde les mesures et l'index) */
(function embBind() {
  const v = $('viewEmb'); if (!v) return;
  v.addEventListener('click', e => {
    const t = e.target.closest('[data-enc],[data-encdev],#eBtnLoad'); if (!t || !v.contains(t)) return;
    e.preventDefault(); e.stopPropagation();
    if (encBusy() || X.busy) return;
    mmOpen('enc', t.dataset.enc && !E.loaded ? t.dataset.enc : null);
  }, true);
  const relabel = () => { const b = $('eBtnLoad'); if (b && b.textContent !== 'Configurer ›') { b.textContent = 'Configurer ›'; b.title = 'Encodeur, CPU ou GPU, chargement : dans Modèles et moteurs'; } if (b) b.disabled = encBusy() || X.busy; };
  const base = renderAll;
  renderAll = function () { base(); relabel(); };
  relabel();
})();
/* Fenêtre Stockage : la gestion des fichiers reste ; sélection et chargement → Modèles et moteurs */
(function storageBind() {
  const base = openStorage;
  openStorage = function () {
    base();
    const close = () => $('modal').close();
    document.querySelectorAll('#modalBody [data-use]').forEach(b => b.onclick = () => { close(); mmOpen('txt', b.dataset.use); });
    document.querySelectorAll('#modalBody [data-enc-use]').forEach(b => b.onclick = () => { close(); mmOpen('enc', b.dataset.encUse); });
    const l = $('sLoad'); if (l) { l.textContent = 'Modèles et moteurs ›'; l.disabled = false; l.onclick = () => { close(); mmOpen('txt'); }; }
  };
  /* le gestionnaire du clic sur la carte Stockage appelait l'ancienne fonction par sa référence */
  const s = $('storage'); if (s) s.onclick = () => openStorage();
})();

/* ---------- la carte Stockage rejoint Téléchargement ---------- */
(function moveStorage() {
  const s = $('storage'), acq = $('viewAcq'); if (!s || !acq) return;
  acq.append(s);
})();

/* ---------- arrivée : Modèles et moteurs ---------- */
/* Les rendus 6.0 ne s'activent qu'ici : avant, les constantes des modules 44 et 45 ne sont pas encore initialisées. */
window.NX6 = true;
switchView('models');
