/* =====================================================================
   NEXUS 6.4 · onglet Avatar, étape 1
   Chat avec le LLM déjà chargé (startRun, historique partagé avec Exécution),
   popup de configuration. Pas de GLB, pas de TTS, pas de profil vocal :
   ces réglages restent grisés, avec la raison affichée.
   ===================================================================== */
const AV = {busy: false};
function avHint(text, cls = '') { const h = $('avMeta'); if (h) { h.textContent = text; h.className = cls; } }
function avAppend(role, text) {
  const log = $('avLog'); if (!log) return;
  const d = document.createElement('div'); d.className = 'av-msg av-' + role;
  const who = document.createElement('b'); who.textContent = role === 'user' ? 'Vous' : 'IA';
  const body = document.createElement('span'); body.textContent = text;
  d.append(who, ' ', body); log.append(d); log.scrollTop = log.scrollHeight;
}
function avSetBusy(on) {
  AV.busy = on;
  $('avSend').disabled = on; $('avStop').hidden = !on; $('avInput').disabled = on;
}
function avSend(ev) {
  ev.preventDefault();
  const text = $('avInput').value.trim();
  if (!text || AV.busy) return;
  if (S.phase !== 'ready' || !worker) { avHint('Modèle non prêt : chargez-le dans Modèles et moteurs.', 'warn'); return; }
  avSetBusy(true); avHint('Génération en cours…');
  avAppend('user', text); $('avInput').value = '';
  /* Même consigne de langue que le cours (47-cours.js) : le modèle répond en français. Le texte affiché reste celui de l'utilisateur. */
  const ok = startRun({text: text + ' Réponds en français.', onEnd: r => {
    avSetBusy(false);
    if (!r || r.aborted) { avHint('Réponse interrompue.', 'warn'); return; }
    avAppend('ia', r.text || '(réponse vide)');
    avHint('Texte affiché.');
    if ($('avAutoRead') && $('avAutoRead').checked && typeof avvSpeak === 'function') avvSpeak(r.text);
  }});
  if (!ok) { avSetBusy(false); avHint('Génération non lancée (voir Exécution).', 'err'); }
}
(function avBind() {
  const f = $('avForm'); if (!f) return;
  f.addEventListener('submit', avSend);
  $('avInput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } });
  $('avStop').onclick = () => { stopRun(); if (typeof avvStop === 'function') avvStop(); };
})();
