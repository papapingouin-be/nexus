/* =====================================================================
   MÉMOIRE PROCÉDURALE (phase 6, passation §9)
   Procédures dans le store « procedures » de nexus-memoire. Une procédure est une connaissance descriptive :
   elle n'est jamais exécutée par NEXUS. Chaque modification enregistrée incrémente la version.
   ===================================================================== */
let procSel = null;
const procsAll = async () => (await epiReq2('procedures', 'readonly', st => st.getAll())) || [];
const procPut = p => epiReq2('procedures', 'readwrite', st => st.put(p));
const procDel = id => epiReq2('procedures', 'readwrite', st => st.delete(id));
function procNew(partial = {}) {
  return Object.assign({id: 'pr_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), nom: '', objectif: '', conditions: '', prerequis: '', etapes: [], resultat: '', provenance: 'utilisateur', version: 1, statut: 'brouillon', date: new Date().toISOString().slice(0, 10)}, partial);
}
/* Représentation des étapes : boîtes numérotées reliées par des flèches (lecture seule). */
function procGraph(etapes) {
  if (!etapes.length) return '<p class="meta">Aucune étape.</p>';
  return '<div style="display:flex;flex-wrap:wrap;align-items:stretch;gap:4px;margin:6px 0">' + etapes.map((s, i) =>
    '<div style="border:1px solid #6aa3c9;border-radius:4px;padding:4px 6px;max-width:200px;font-size:12px"><b>' + (i + 1) + '</b> ' + esc(s) + '</div>' + (i < etapes.length - 1 ? '<span style="align-self:center">→</span>' : '')).join('') + '</div>';
}
function renderProcedures() {
  const box = $('procPanel'); if (!box) return;
  procsAll().then(all => {
    const sel = all.find(p => p.id === procSel) || null;
    const row = p => '<div data-proc="' + esc(p.id) + '" style="cursor:pointer;padding:3px 0;border-bottom:1px solid #333"><b>' + esc(p.nom || '(sans nom)') + '</b> <small>v' + p.version + ' · ' + esc(p.statut) + ' · ' + esc(p.provenance) + '</small></div>';
    const fld = (k, label, v) => '<label style="display:block;margin:4px 0">' + label + (k === 'etapes' ? '<textarea data-pf="etapes" style="width:100%;min-height:70px" placeholder="une étape par ligne">' + esc((v || []).join('\n')) + '</textarea>' : '<input data-pf="' + k + '" value="' + esc(v ?? '') + '" style="width:100%">') + '</label>';
    const form = sel ? '<div style="margin-top:8px">' + fld('nom', 'Nom', sel.nom) + fld('objectif', 'Objectif', sel.objectif) + fld('conditions', 'Conditions', sel.conditions) + fld('prerequis', 'Prérequis', sel.prerequis) + fld('etapes', 'Étapes (ordonnées)', sel.etapes) + fld('resultat', 'Résultat attendu', sel.resultat)
      + '<label style="display:block;margin:4px 0">Provenance <select data-pf="provenance"><option' + (sel.provenance === 'utilisateur' ? ' selected' : '') + '>utilisateur</option><option' + (sel.provenance === 'document' ? ' selected' : '') + '>document</option><option' + (sel.provenance === 'modèle proposé' ? ' selected' : '') + '>modèle proposé</option></select></label>'
      + '<label style="display:block;margin:4px 0">Statut <select data-pf="statut"><option' + (sel.statut === 'brouillon' ? ' selected' : '') + '>brouillon</option><option' + (sel.statut === 'validé' ? ' selected' : '') + '>validé</option></select></label>'
      + '<p class="meta">Version ' + sel.version + ' · la version augmente à chaque enregistrement modifié.</p>'
      + '<h4>Déroulé (lecture seule : NEXUS ne l\'exécute pas)</h4>' + procGraph(sel.etapes || [])
      + '<p><button id="procSave" type="button">Enregistrer</button> <button id="procDelete" type="button">Supprimer</button></p></div>' : '<p class="meta">Sélectionnez une procédure ou créez-en une.</p>';
    box.innerHTML = '<p><button id="procNew" type="button">Nouvelle procédure</button></p>' + (all.map(row).join('') || '<p class="meta">Aucune procédure.</p>') + form;
    $('procMeta').textContent = all.length + ' procédure(s) · ' + all.filter(p => p.statut === 'validé').length + ' validée(s)';
  }).catch(err => { box.innerHTML = '<p class="bad">Mémoire procédurale indisponible : ' + esc(err.message || err) + '</p>'; });
}
document.addEventListener('click', async e => {
  const t = e.target, d = t.dataset || {};
  try {
    if (d.proc) { procSel = d.proc; renderProcedures(); return; }
    if (t.id === 'procNew') { const p = procNew(); await procPut(p); procSel = p.id; renderProcedures(); }
    else if (t.id === 'procSave' && procSel) {
      const all = await procsAll(), cur = all.find(p => p.id === procSel); if (!cur) return;
      const v = k => document.querySelector('#procPanel [data-pf="' + k + '"]')?.value ?? '';
      const next = {...cur, nom: v('nom').trim(), objectif: v('objectif'), conditions: v('conditions'), prerequis: v('prerequis'), etapes: v('etapes').split('\n').map(s => s.trim()).filter(Boolean), resultat: v('resultat'), provenance: v('provenance') || 'utilisateur', statut: v('statut') || 'brouillon'};
      const changed = JSON.stringify([next.nom, next.objectif, next.conditions, next.prerequis, next.etapes, next.resultat]) !== JSON.stringify([cur.nom, cur.objectif, cur.conditions, cur.prerequis, cur.etapes, cur.resultat]);
      if (changed) next.version = (cur.version || 1) + 1;
      await procPut(next); renderProcedures(); hint('Procédure enregistrée (v' + next.version + ').');
    }
    else if (t.id === 'procDelete' && procSel) { if (!confirm('Supprimer cette procédure ? Cette action est définitive.')) return; await procDel(procSel); procSel = null; renderProcedures(); }
  } catch (err) { hint('Mémoire procédurale : ' + (err.message || err), 'err'); }
});
