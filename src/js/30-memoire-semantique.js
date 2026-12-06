/* =====================================================================
   MÉMOIRE SÉMANTIQUE (phase 5, passation §8/§11)
   Faits dans le store « facts » de la base nexus-memoire. Une réponse du modèle n'est jamais un fait
   validé : provenance « modèle proposé » => statut « à valider », et seul l'utilisateur peut valider.
   Doublons et contradictions : détection déterministe, résolution explicite (rejeter un fait).
   ===================================================================== */
const factsReq = (mode, fn) => epiReq2('facts', mode, fn);
function epiReq2(store, mode, fn) {
  return epiOpen().then(db => new Promise((res, rej) => {
    const t = db.transaction(store, mode), rq = fn(t.objectStore(store));
    t.oncomplete = () => res(rq ? rq.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
const factsAll = async () => (await factsReq('readonly', st => st.getAll())) || [];
const factPut = f => factsReq('readwrite', st => st.put(f));
const factDel = id => factsReq('readwrite', st => st.delete(id));
function factNew(partial = {}) {
  const prov = partial.provenance || 'utilisateur';
  return Object.assign({id: 'fa_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), sujet: '', information: '', categorie: '', provenance: prov, date: new Date().toISOString().slice(0, 10), statut: prov === 'modèle proposé' ? 'à valider' : 'validé', tags: [], episodeId: null, sujetNorm: ''}, partial);
}
/* Doublons : même sujet et même information. Contradictions : même sujet et même catégorie, informations différentes, faits non rejetés. */
function factConflicts(facts) {
  const live = facts.filter(f => f.statut !== 'rejeté');
  const groups = [];
  const bySubj = {};
  for (const f of live) (bySubj[norm(f.sujet)] = bySubj[norm(f.sujet)] || []).push(f);
  for (const [subj, arr] of Object.entries(bySubj)) {
    if (arr.length < 2) continue;
    const byInfo = {};
    for (const f of arr) (byInfo[norm(f.information)] = byInfo[norm(f.information)] || []).push(f);
    for (const list of Object.values(byInfo)) if (list.length > 1) groups.push({type: 'doublon', subj, items: list});
    const cats = new Set(arr.map(f => norm(f.categorie)));
    const infos = new Set(arr.map(f => norm(f.information)));
    if (infos.size > 1 && cats.size >= 1) groups.push({type: 'contradiction', subj, items: arr});
  }
  return groups;
}
function renderFacts() {
  const box = $('semPanel'); if (!box) return;
  factsAll().then(all => {
    const ops = [...all].sort((a, b) => (a.sujet > b.sujet ? 1 : -1));
    const groups = factConflicts(all);
    const row = f => '<div style="padding:3px 0;border-bottom:1px solid #333"><b>' + esc(f.sujet) + '</b> : ' + esc(f.information) + ' <small>[' + esc(f.categorie || 'sans catégorie') + ' · ' + esc(f.provenance) + ' · ' + esc(f.statut) + ' · ' + esc(f.date) + (f.episodeId ? ' · épisode ' + esc(f.episodeId) : '') + ']</small> '
      + (f.statut === 'à valider' ? '<button data-fact-ok="' + esc(f.id) + '" type="button">Valider</button> ' : '')
      + (f.statut !== 'rejeté' ? '<button data-fact-rej="' + esc(f.id) + '" type="button">Rejeter</button> ' : '')
      + '<button data-fact-del="' + esc(f.id) + '" type="button">Supprimer</button></div>';
    const grp = g => '<div style="margin:4px 0;padding:4px;border:1px solid #a55"><b>' + (g.type === 'doublon' ? 'Doublon' : 'Contradiction') + '</b> sur « ' + esc(g.subj) + ' » : choisir ce qui est rejeté.' + g.items.map(f => '<div>' + esc(f.information) + ' <small>[' + esc(f.provenance) + ']</small> <button data-fact-rej="' + esc(f.id) + '" type="button">Rejeter</button></div>').join('') + '</div>';
    box.innerHTML = '<p><button id="semNew" type="button">Nouveau fait</button></p>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:4px;margin:4px 0">'
      + ['sujet', 'information', 'categorie', 'tags', 'date', 'episodeId'].map(k => '<label>' + ({sujet: 'Sujet', information: 'Information', categorie: 'Catégorie', tags: 'Tags (virgules)', date: 'Date', episodeId: 'Référence épisode (optionnelle)'})[k] + '<input data-fnew="' + k + '" style="width:100%"></label>').join('')
      + '<label>Provenance<select data-fnew="provenance"><option>utilisateur</option><option>document</option><option>modèle proposé</option></select></label></div>'
      + '<p class="meta">Un fait « modèle proposé » reste « à valider » tant que vous ne le validez pas.</p>'
      + '<h4>Doublons et contradictions (' + groups.length + ')</h4>' + (groups.map(grp).join('') || '<p class="meta">Aucun.</p>')
      + '<h4>Faits (' + ops.length + ')</h4>' + (ops.map(row).join('') || '<p class="meta">Aucun fait.</p>');
    $('semMeta').textContent = all.length + ' fait(s) · ' + all.filter(f => f.statut === 'à valider').length + ' à valider · ' + groups.length + ' conflit(s)';
  }).catch(err => { box.innerHTML = '<p class="bad">Mémoire sémantique indisponible : ' + esc(err.message || err) + '</p>'; });
}
document.addEventListener('click', async e => {
  const t = e.target, d = t.dataset || {};
  try {
    if (t.id === 'semNew') {
      const get = k => (document.querySelector('[data-fnew="' + k + '"]')?.value || '').trim();
      const sujet = get('sujet'), information = get('information');
      if (!sujet || !information) { hint('Un fait a besoin d\'un sujet et d\'une information.', 'warn'); return; }
      const f = factNew({sujet, information, categorie: get('categorie'), tags: get('tags').split(',').map(s => s.trim()).filter(Boolean), date: get('date') || new Date().toISOString().slice(0, 10), episodeId: get('episodeId') || null, provenance: document.querySelector('[data-fnew="provenance"]').value});
      f.sujetNorm = norm(f.sujet); await factPut(f); renderFacts(); hint('Fait enregistré (' + f.statut + ').');
    }
    else if (d.factOk) { const f = (await factsAll()).find(x => x.id === d.factOk); if (f) { f.statut = 'validé'; await factPut(f); renderFacts(); } }
    else if (d.factRej) { const f = (await factsAll()).find(x => x.id === d.factRej); if (f) { f.statut = 'rejeté'; await factPut(f); renderFacts(); } }
    else if (d.factDel) { if (!confirm('Supprimer ce fait ? Cette action est définitive.')) return; await factDel(d.factDel); renderFacts(); }
  } catch (err) { hint('Mémoire sémantique : ' + (err.message || err), 'err'); }
});
