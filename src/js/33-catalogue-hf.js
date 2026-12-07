/* =====================================================================
   CATALOGUE HUGGING FACE (ajout et retrait de LLM)
   Un LLM est compatible NEXUS quand son dépôt contient exactement ce que le
   worker lit (04-worker-inference.js) : pipeline 'text-generation' de
   Transformers.js avec dtype 'q4', donc onnx/model_q4.onnx, plus config.json,
   tokenizer.json et tokenizer_config.json. generation_config.json est ajouté
   s'il existe (absent : le worker répond 404, comme pour tout fichier optionnel).
   Les fichiers de données externes onnx/model_q4.onnx_data* sont ajoutés s'ils
   existent. Les dépôts à accès restreint (gated) sont refusés : le
   téléchargement direct échouerait sans compte.
   Seuls les LLM sont gérés ici : un encodeur demande des réglages (pooling,
   préfixes) lus sur la carte du modèle, qui ne se déduisent pas des fichiers.
   ===================================================================== */
const HF_API = HF + 'api/models';
const HF_REQ = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/model_q4.onnx'];
const HF_OPT = n => n === 'generation_config.json' || /^onnx\/model_q4\.onnx_data(_\d+)?$/.test(n);
const HF_KEY = 'nexus.catalogue';        // {added: [{repoId, files: [[nom, taille]]}], hidden: [id]}
const HF_FIXED = new Set(['smol', 'runtime']);   // référence du projet et runtime : jamais retirés
const hfId = repoId => 'hf-' + repoId.replace(/[^A-Za-z0-9._-]/g, '_');
let hfCat = {added: [], hidden: []};
try { const s = JSON.parse(localStorage.getItem(HF_KEY) || '{}'); hfCat = {added: Array.isArray(s.added) ? s.added : [], hidden: Array.isArray(s.hidden) ? s.hidden : []}; } catch {}
const hfSave = () => { try { localStorage.setItem(HF_KEY, JSON.stringify(hfCat)); } catch {} };
const HF_PRESET = PACKS.slice();          // présélection d'origine, pour « restaurer »
const hf = {busy: false, q: '', results: [], msg: ''};

/* Vérifie la liste des fichiers d'un dépôt (siblings de l'API Hugging Face). Renvoie la raison du refus, ou null. */
function hfCheck(m) {
  const names = new Set((m.siblings || []).map(s => s.rfilename));
  if (m.gated) return 'accès restreint (gated)';
  if (m.private) return 'dépôt privé';
  const miss = HF_REQ.filter(n => !names.has(n));
  return miss.length ? 'manque ' + miss.join(', ') : null;
}
function hfPack(repoId, files) {
  const sizes = Object.fromEntries(files.filter(([, s]) => s > 0).map(([n, s]) => [basename(n), s]));
  const total = files.reduce((a, [, s]) => a + (s || 0), 0);
  return {id: hfId(repoId), name: repoId.split('/').pop() + ' · Q4', kind: 'LLM', lang: '', verified: false, hf: true, repo: HF + repoId,
    note: 'ajouté depuis Hugging Face (' + repoId + ')' + (total ? ' · ' + bytes(total) : '') + ' · fichiers conformes au format lu par NEXUS ; jamais validé dans NEXUS',
    urls: files.map(([n]) => [n, HF + repoId + '/resolve/main/' + n]), hfSizes: sizes};
}
function hfApply() {
  for (const id of hfCat.hidden) { const i = PACKS.findIndex(p => p.id === id); if (i >= 0 && !HF_FIXED.has(id)) PACKS.splice(i, 1); }
  for (const a of hfCat.added) if (!packById(hfId(a.repoId))) PACKS.push(hfPack(a.repoId, a.files));
}
hfApply();

const hfRemovable = p => p && p.kind === 'LLM' && !HF_FIXED.has(p.id);
function hfRemove(id) {
  const p = packById(id);
  if (!hfRemovable(p) || dl.busy || S.loaded === id || (S.loaded && activeId === id)) return;
  PACKS.splice(PACKS.indexOf(p), 1);
  if (p.hf) hfCat.added = hfCat.added.filter(a => hfId(a.repoId) !== id); else if (!hfCat.hidden.includes(id)) hfCat.hidden.push(id);
  hfSave();
  if (selectedAcq === id) selectedAcq = 'smol';
  if (activeId === id) activeId = 'smol';
  autoSelect(); log('Catalogue · retiré : ' + p.name + ' (les fichiers déjà sur le disque ne sont pas effacés)'); renderAll();
}
function hfRestore() {
  hfCat.hidden = []; hfSave();
  HF_PRESET.forEach((p, i) => { if (!packById(p.id)) PACKS.splice(Math.min(i, PACKS.length), 0, p); });
  if (dest) Promise.all(HF_PRESET.map(scanPack)).then(renderAll);
  log('Catalogue · présélection restaurée'); renderAll();
}

async function hfSearch() {
  if (hf.busy) return;
  hf.busy = true; hf.msg = 'Recherche sur huggingface.co…'; hf.q = ($('hfQ')?.value || '').trim(); renderHf();
  try {
    const u = HF_API + '?library=transformers.js&pipeline_tag=text-generation&sort=downloads&direction=-1&limit=40&full=true' + (hf.q ? '&search=' + encodeURIComponent(hf.q) : '');
    const r = await fetch(u); if (!r.ok) throw Error('HTTP ' + r.status);
    const list = await r.json();
    hf.results = list.map(m => ({id: m.id || m.modelId, downloads: m.downloads || 0, likes: m.likes || 0, why: hfCheck(m)}));
    const ok = hf.results.filter(x => !x.why).length;
    hf.msg = hf.results.length + ' dépôt(s) Transformers.js « text-generation » · ' + ok + ' avec les fichiers attendus (onnx/model_q4.onnx…)';
  } catch (e) { hf.results = []; hf.msg = 'Recherche impossible : ' + (e.message || e) + ' (réseau, ou huggingface.co bloqué).'; }
  finally { hf.busy = false; renderHf(); }
}
async function hfAdd(repoId) {
  if (hf.busy || packById(hfId(repoId))) return;
  hf.busy = true; hf.msg = 'Vérification de ' + repoId + '…'; renderHf();
  try {
    const r = await fetch(HF_API + '/' + repoId.split('/').map(encodeURIComponent).join('/') + '?blobs=true'); if (!r.ok) throw Error('HTTP ' + r.status);
    const m = await r.json(); const why = hfCheck(m); if (why) throw Error(why);
    const sib = new Map((m.siblings || []).map(s => [s.rfilename, s.size || 0]));
    const files = [...HF_REQ.filter(n => n !== 'onnx/model_q4.onnx'), ...[...sib.keys()].filter(HF_OPT).sort(), 'onnx/model_q4.onnx'].map(n => [n, sib.get(n) || 0]);
    hfCat.added.push({repoId, files}); hfSave();
    const p = hfPack(repoId, files); PACKS.push(p); selectedAcq = p.id; dl.msg = '';
    if (dest) await scanPack(p);
    hf.msg = 'Ajouté : ' + repoId + ' (' + bytes(files.reduce((a, [, s]) => a + s, 0)) + ').'; log('Catalogue · ajouté depuis Hugging Face : ' + repoId);
  } catch (e) { hf.msg = 'Non ajouté : ' + repoId + ' · ' + (e.message || e); }
  finally { hf.busy = false; renderAll(); renderHf(); }
}
function renderHf() {
  const box = $('hfResults'); if (!box) return;
  $('hfGo').disabled = hf.busy; $('hfMsg').textContent = hf.msg;
  box.innerHTML = hf.results.map(x => {
    const have = !!packById(hfId(x.id));
    return '<div class="frow hfrow"><a href="' + esc(HF + x.id) + '" target="_blank" rel="noopener">' + esc(x.id) + '</a><span class="mini">⇣ ' + x.downloads + ' · ♥ ' + x.likes + '</span>' +
      (x.why ? '<span class="bad" title="Incompatible avec le chargement de NEXUS">' + esc(x.why) + '</span>' : have ? '<span class="ok">dans le catalogue</span>' : '<button data-hfadd="' + esc(x.id) + '" ' + (hf.busy || dl.busy ? 'disabled' : '') + '>＋ Ajouter</button>') + '</div>';
  }).join('');
  box.querySelectorAll('[data-hfadd]').forEach(b => b.onclick = () => hfAdd(b.dataset.hfadd));
}
/* Boutons de retrait dans la liste du catalogue (après chaque rendu de renderAcq). */
function hfDecorate() {
  document.querySelectorAll('#acqPacks [data-pk]').forEach(b => {
    const p = packById(b.dataset.pk); if (!hfRemovable(p)) return;
    const x = document.createElement('span'); x.className = 'hfdel'; x.textContent = '✕'; x.title = 'Retirer du catalogue (les fichiers sur le disque restent)';
    x.setAttribute('role', 'button'); x.dataset.hfdel = p.id;
    if (dl.busy || S.loaded === p.id) x.classList.add('off');
    x.onclick = e => { e.stopPropagation(); hfRemove(p.id); };
    b.prepend(x);
  });
  const r = $('hfRestore'); if (r) r.hidden = !HF_PRESET.some(p => !packById(p.id));
}
const _renderAcqBase = renderAcq;
renderAcq = function () { _renderAcqBase(); hfDecorate(); };
