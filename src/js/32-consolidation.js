/* =====================================================================
   CONSOLIDATION (phase 7, passation §10)
   Chaîne : source -> extraction -> classification -> validation humaine -> stockage (épisode, fait ou procédure).
   Mode manuel : fonctionnel. Mode assisté (le modèle propose) et automatique : grisés, non validés.
   Déterministe : NEXUS ne rédige rien à la place de l'utilisateur ; il copie le texte choisi.
   ===================================================================== */
let consSrc = 'free', consType = 'épisode';
function renderConsolidation() {
  const box = $('consPanel'); if (!box) return;
  let memo = []; try { memo = JSON.parse(localStorage.getItem('nexus.memo') || '[]'); } catch {}
  const msgs = consSrc !== 'free' && memo[+consSrc] ? memo[+consSrc].msgs || [] : [];
  box.innerHTML = '<p class="meta"><b>Mode manuel</b> (actif). Les modes « assisté » et « automatique » sont grisés : le modèle ne propose pas encore de contenu, et la fiabilité de l\'automatisme n\'est pas démontrée.</p>'
    + '<p><label>Mode <select disabled><option>manuel</option></select></label> <button type="button" disabled title="Non disponible : le modèle ne propose pas encore de contenu à valider">assisté (grisé)</button> <button type="button" disabled title="Non disponible : fiabilité non démontrée">automatique (grisé)</button></p>'
    + '<p><label>1. Source <select id="consSrc"><option value="free"' + (consSrc === 'free' ? ' selected' : '') + '>saisie libre</option>' + memo.map((m, i) => '<option value="' + i + '"' + (String(i) === consSrc ? ' selected' : '') + '>conversation mémorisée du ' + esc(String(m.t || '').slice(0, 16).replace('T', ' ')) + '</option>').join('') + '</select></label></p>'
    + (msgs.length ? '<p class="meta">Choisir un message à copier dans l\'extraction :</p>' + msgs.map((m, i) => '<div><button type="button" data-cons-pick="' + i + '">Copier</button> <b>' + esc(m.role) + '</b> ' + esc(String(m.content ?? '').slice(0, 120)) + '</div>').join('') : '')
    + '<p><label>2. Extraction (texte repris tel quel, modifiable)<textarea id="consText" style="width:100%;min-height:70px"></textarea></label></p>'
    + '<p><label>3. Classification <select id="consType"><option' + (consType === 'épisode' ? ' selected' : '') + '>épisode</option><option' + (consType === 'fait' ? ' selected' : '') + '>fait</option><option' + (consType === 'procédure' ? ' selected' : '') + '>procédure</option></select></label></p>'
    + '<p><label>Titre (épisode ou nom de procédure) ou sujet (fait)<input id="consTitre" style="width:100%"></label></p>'
    + '<p class="meta">Pour une procédure, chaque ligne de l\'extraction devient une étape.</p>'
    + '<p><label><input type="checkbox" id="consOk"> 4. Je valide ce contenu : je l\'ai relu et il est exact.</label></p>'
    + '<p><button id="consStore" type="button">5. Stocker</button></p>';
  $('consType').value = consType;
  const t = document.getElementById('consText'); if (t && !t.value && msgs.length === 0) t.value = '';
}
document.addEventListener('change', e => {
  if (e.target.id === 'consSrc') { consSrc = e.target.value; renderConsolidation(); }
  if (e.target.id === 'consType') consType = e.target.value;
});
document.addEventListener('click', async e => {
  const t = e.target, d = t.dataset || {};
  try {
    if (d.consPick != null) {
      let memo = []; try { memo = JSON.parse(localStorage.getItem('nexus.memo') || '[]'); } catch {}
      const m = (memo[+consSrc]?.msgs || [])[+d.consPick]; if (m) { document.getElementById('consText').value = String(m.content ?? ''); }
      return;
    }
    if (t.id !== 'consStore') return;
    const text = document.getElementById('consText').value.trim(), titre = document.getElementById('consTitre').value.trim();
    if (!text) { hint('Consolidation : l\'extraction est vide.', 'warn'); return; }
    if (!document.getElementById('consOk').checked) { hint('Consolidation : cochez la validation humaine avant de stocker.', 'warn'); return; }
    const provenance = consSrc === 'free' ? 'utilisateur' : 'conversation';
    const type = document.getElementById('consType').value;
    if (type === 'épisode') { await epiPut(epiNew({titre: titre || text.slice(0, 60), description: text, provenance, mode: 'consolidation manuelle', statut: 'validé'})); }
    else if (type === 'fait') { const f = factNew({sujet: titre || text.slice(0, 40), information: text, provenance: provenance === 'conversation' ? 'document' : 'utilisateur', statut: 'validé'}); f.sujetNorm = norm(f.sujet); await factPut(f); }
    else { await epiReq2('procedures', 'readwrite', st => st.put(procNew({nom: titre || text.slice(0, 40), etapes: text.split('\n').map(s => s.trim()).filter(Boolean), provenance, statut: 'validé'}))); }
    document.getElementById('consOk').checked = false; document.getElementById('consText').value = ''; document.getElementById('consTitre').value = '';
    renderEpisodes(); renderFacts(); renderProcedures();
    hint('Consolidation : stocké comme ' + type + ' (validé par vous).');
  } catch (err) { hint('Consolidation : ' + (err.message || err), 'err'); }
});

/* Onglets de la vue Mémoire : un type à la fois, même disposition à deux colonnes que les autres vues. */
function setMemTab(k) {
  document.querySelectorAll('[data-memsec]').forEach(el => { el.style.display = el.dataset.memsec === k ? '' : 'none'; });
  document.querySelectorAll('[data-memtab]').forEach(b => b.classList.toggle('on', b.dataset.memtab === k));
  if (k === 'epi') renderEpisodes(); else if (k === 'sem') renderFacts(); else if (k === 'proc') renderProcedures(); else if (k === 'cons') renderConsolidation();
}
document.addEventListener('click', e => { const k = e.target.dataset && e.target.dataset.memtab; if (k) setMemTab(k); });
