/* =====================================================================
   MÉMOIRE ÉPISODIQUE (phase 4, passation §7/§6/§11)
   Base IndexedDB dédiée « nexus-memoire » (version 1, store « episodes »). Aucun autre stockage touché.
   Récupération lexicale (mots du prompt ↔ titre, description, tags) : pas de recherche sémantique.
   ===================================================================== */
const EPI_DB = 'nexus-memoire', EPI_V = 3;
let epiDb = null, epiSel = null;
const epiOn = () => { try { return localStorage.getItem('nexus.epi') === 'on'; } catch { return false; } };
function setEpiOn(v) { try { localStorage.setItem('nexus.epi', v ? 'on' : 'off'); } catch {} }
function epiOpen() {
  if (epiDb) return Promise.resolve(epiDb);
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('IndexedDB indisponible'));
    /* Avant toute montée de version : copie de secours des épisodes dans le stockage local (si petite), sans écraser une copie existante. */
    const go = () => {
      const r = indexedDB.open(EPI_DB, EPI_V);
      r.onupgradeneeded = e => epiUpgrade(r.result, e.oldVersion, r);
      r.onsuccess = () => { epiDb = r.result; res(epiDb); };
      r.onerror = () => rej(r.error);
    };
    if (!window.indexedDB.databases) return go();
    indexedDB.databases().then(list => {
      const old = list.find(d => d.name === EPI_DB);
      if (!old || old.version >= EPI_V) return go();
      const pre = indexedDB.open(EPI_DB);
      pre.onsuccess = () => {
        const db0 = pre.result, v0 = db0.version;
        const tx = db0.transaction('episodes', 'readonly').objectStore('episodes').getAll();
        tx.onsuccess = () => { db0.close(); try { if (!localStorage.getItem('nexus.backup.episodes.v' + v0)) localStorage.setItem('nexus.backup.episodes.v' + v0, JSON.stringify(tx.result)); } catch {} go(); };
        tx.onerror = () => { db0.close(); go(); };
      };
      pre.onerror = () => go();
    }).catch(go);
  });
}
/* Schéma : création des stores manquants uniquement (aucun store existant n'est recréé ni vidé). */
function epiUpgrade(db, oldV, req) {
  if (!db.objectStoreNames.contains('episodes')) { const st = db.createObjectStore('episodes', {keyPath: 'id'}); st.createIndex('date', 'date'); st.createIndex('tags', 'tags', {multiEntry: true}); }
  if (oldV < 2 && !db.objectStoreNames.contains('facts')) { const f = db.createObjectStore('facts', {keyPath: 'id'}); f.createIndex('sujet', 'sujetNorm'); f.createIndex('categorie', 'categorie'); }
  if (oldV < 3 && !db.objectStoreNames.contains('procedures')) db.createObjectStore('procedures', {keyPath: 'id'});
}
function epiReq(mode, fn) {
  return epiOpen().then(db => new Promise((res, rej) => {
    const t = db.transaction('episodes', mode), rq = fn(t.objectStore('episodes'));
    t.oncomplete = () => res(rq ? rq.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
  }));
}
const epiAll = async () => (await epiReq('readonly', st => st.getAll())) || [];
const epiPut = ep => epiReq('readwrite', st => st.put(ep));
const epiDel = id => epiReq('readwrite', st => st.delete(id));
function epiNew(partial = {}) {
  return Object.assign({id: 'ep_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), date: new Date().toISOString().slice(0, 10), titre: '', description: '', contexte: '', participants: '', resultat: '', tags: [], provenance: 'utilisateur', conversation: null, mode: 'manuel', statut: 'brouillon'}, partial);
}
/* Récupération : épisodes validés seulement, score = nombre de mots (≥ 4 lettres) du prompt présents dans titre, description, tags. */
async function epiRetrieve(text, max = 3) {
  const words = [...new Set(String(text).toLowerCase().match(/[\p{L}]{4,}/gu) || [])];
  if (!words.length) return [];
  const eps = (await epiAll()).filter(e => e.statut === 'validé');
  return eps.map(e => {
    const hay = (e.titre + ' ' + e.description + ' ' + (e.tags || []).join(' ')).toLowerCase();
    return {e, s: words.filter(w => hay.includes(w)).length};
  }).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, max).map(x => x.e);
}
function epiBlock(eps) {
  return 'Souvenirs pertinents (épisodes validés par l\'utilisateur) :\n' + eps.map(e => '- ' + e.date + ' · ' + e.titre + (e.description ? ' : ' + e.description : '') + (e.resultat ? ' → ' + e.resultat : '')).join('\n');
}
function renderEpisodes() {
  const box = $('epiPanel'); if (!box) return;
  const q = ($('epiQ')?.value || '').toLowerCase(), tag = ($('epiTag')?.value || '').toLowerCase().trim();
  epiAll().then(all => {
    const list = all.filter(e => (!q || (e.titre + ' ' + e.description).toLowerCase().includes(q)) && (!tag || (e.tags || []).some(t => t.toLowerCase() === tag)))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const sel = all.find(e => e.id === epiSel) || null;
    const row = e => '<div class="epiRow" data-epi="' + esc(e.id) + '" style="cursor:pointer;padding:3px 0;border-bottom:1px solid #333"><b>' + esc(e.date) + '</b> · ' + esc(e.titre || '(sans titre)') + ' <small>[' + esc(e.statut) + ' · ' + esc(e.provenance) + ']</small>' + (e.tags?.length ? ' <small>' + esc(e.tags.join(', ')) + '</small>' : '') + '</div>';
    const f = (k, label, v, tip) => '<label style="display:block;margin:4px 0">' + label + '<input data-f="' + k + '" value="' + esc(v ?? '') + '" style="width:100%"' + (tip ? ' title="' + esc(tip) + '"' : '') + '></label>';
    const form = sel ? '<div style="margin-top:8px">' + f('titre', 'Titre', sel.titre) + '<label style="display:block;margin:4px 0">Description<textarea data-f="description" style="width:100%;min-height:50px">' + esc(sel.description) + '</textarea></label>'
      + f('date', 'Date (AAAA-MM-JJ)', sel.date) + f('participants', 'Participants', sel.participants) + f('contexte', 'Contexte', sel.contexte) + f('resultat', 'Résultat', sel.resultat)
      + f('tags', 'Tags (séparés par des virgules)', (sel.tags || []).join(', ')) + f('provenance', 'Provenance', sel.provenance, 'utilisateur, document, modèle proposé, conversation')
      + '<label style="display:block;margin:4px 0">Statut <select data-f="statut"><option' + (sel.statut === 'brouillon' ? ' selected' : '') + '>brouillon</option><option' + (sel.statut === 'validé' ? ' selected' : '') + '>validé</option></select></label>'
      + '<p class="meta">Mode d\'acquisition : ' + esc(sel.mode) + (sel.conversation ? ' · conversation de ' + sel.conversation.length + ' message(s)' : '') + '</p>'
      + '<button id="epiSave" type="button">Enregistrer</button> <button id="epiDelete" type="button">Supprimer</button></div>' : '<p class="meta">Sélectionnez un épisode ou créez-en un.</p>';
    box.innerHTML = '<p><button id="epiNew" type="button">Nouvel épisode</button> <button id="epiExport" type="button">Exporter JSON</button> <label>Importer JSON <input id="epiFile" type="file" accept="application/json"></label> <button id="epiFromMemo" type="button">Importer les conversations mémorisées</button></p>'
      + '<p><input id="epiQ" placeholder="texte" value="' + esc($('epiQ')?.value || '') + '"> <input id="epiTag" placeholder="tag" value="' + esc($('epiTag')?.value || '') + '"></p>'
      + '<p class="meta">' + list.length + ' épisode(s) affiché(s) sur ' + all.length + ' (chronologie, plus ancien en premier)</p>'
      + (list.map(row).join('') || '<p class="meta">Aucun épisode.</p>') + form;
    $('epiMeta').textContent = all.length + ' épisode(s) · ' + all.filter(e => e.statut === 'validé').length + ' validé(s)';
    $('epiInfOn').checked = epiOn();
  }).catch(err => { box.innerHTML = '<p class="bad">Mémoire épisodique indisponible : ' + esc(err.message || err) + '</p>'; });
}
function epiFormRead() {
  const v = k => document.querySelector('#epiPanel [data-f="' + k + '"]')?.value ?? '';
  return {titre: v('titre').trim(), description: v('description'), date: v('date').trim(), participants: v('participants'), contexte: v('contexte'), resultat: v('resultat'), tags: v('tags').split(',').map(s => s.trim()).filter(Boolean), provenance: v('provenance').trim() || 'utilisateur', statut: v('statut') || 'brouillon'};
}
document.addEventListener('click', async e => {
  const t = e.target;
  try {
    if (t.closest && t.closest('[data-epi]') && !t.id) { epiSel = t.closest('[data-epi]').dataset.epi; renderEpisodes(); return; }
    if (t.id === 'epiNew') { const ep = epiNew(); await epiPut(ep); epiSel = ep.id; renderEpisodes(); }
    else if (t.id === 'epiSave' && epiSel) { const cur = (await epiAll()).find(x => x.id === epiSel); if (cur) { await epiPut(Object.assign(cur, epiFormRead())); renderEpisodes(); hint('Épisode enregistré.'); } }
    else if (t.id === 'epiDelete' && epiSel) { if (!confirm('Supprimer cet épisode ? Cette action est définitive.')) return; await epiDel(epiSel); epiSel = null; renderEpisodes(); }
    else if (t.id === 'epiExport') { const blob = new Blob([JSON.stringify({format: 'nexus-episodes', version: 1, exporté: new Date().toISOString(), episodes: await epiAll()}, null, 2)], {type: 'application/json'}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'nexus-episodes.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
    else if (t.id === 'epiFromMemo') {
      let memo = []; try { memo = JSON.parse(localStorage.getItem('nexus.memo') || '[]'); } catch {}
      for (const m of memo) await epiPut(epiNew({date: String(m.t || '').slice(0, 10), titre: 'Conversation mémorisée du ' + String(m.t || '').slice(0, 16).replace('T', ' '), description: (m.msgs || []).find(x => x.role === 'user')?.content?.slice(0, 200) || '', mode: 'conversation', conversation: m.msgs || [], provenance: 'conversation', statut: 'brouillon'}));
      hint(memo.length + ' conversation(s) importée(s) comme brouillons.'); renderEpisodes();
    }
  } catch (err) { hint('Mémoire épisodique : ' + (err.message || err), 'err'); }
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'epiQ' || t.id === 'epiTag') { renderEpisodes(); return; }
  if (t.id === 'epiInfOn') { setEpiOn(t.checked); hint('Récupération épisodique ' + (t.checked ? 'ON : seuls les épisodes validés et pertinents sont injectés.' : 'OFF.')); return; }
  if (t.id === 'epiFile' && t.files[0]) {
    try { const data = JSON.parse(await t.files[0].text()); const eps = Array.isArray(data) ? data : data.episodes || []; for (const ep of eps) if (ep && ep.id) await epiPut(ep); hint(eps.length + ' épisode(s) importé(s).'); renderEpisodes(); }
    catch (err) { hint('Import refusé : ' + (err.message || err), 'err'); }
  }
});
