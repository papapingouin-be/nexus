/* =====================================================================
   VUE TÉLÉCHARGEMENT
   ===================================================================== */
function switchView(v) {
  if (isBusy() || dl.busy || encBusy() || X.busy || CIR.running || ((EXS.running || GB.running) && v !== 'exercises')) return;
  if (CIR.replaying && v !== 'circuits') CIR.replaying = false;
  if (v === 'infer' && S.view === 'models' && window.NXAteliers) outputForTask(mmTask().id);
  S.view = v; cancelFlow();
  if ($('viewTrain')) $('viewTrain').hidden = v !== 'train';
  if ($('viewAvatar')) $('viewAvatar').hidden = v !== 'avatar';
  if (v === 'train') trBindView();
  $('viewHistory').hidden = v !== 'history';
  $('viewModels').hidden = v !== 'models'; $('viewInfer').hidden = v !== 'infer'; $('viewDoc').hidden = v !== 'docs'; $('viewAcq').hidden = v !== 'acquire'; $('viewMem').hidden = v !== 'memory'; $('viewScen').hidden = v !== 'scenarios'; $('viewEmb').hidden = v !== 'embed'; $('viewTools').hidden = v !== 'tools'; $('viewCir').hidden = v !== 'circuits'; $('viewEx').hidden = v !== 'exercises'; $('viewVec').hidden = v !== 'vectors'; $('viewSql').hidden = v !== 'sql';
  if (v === 'memory') setMemTab(document.querySelector('[data-memtab].on')?.dataset.memtab || 'epi');
  if (v === 'acquire') { const p = packById(selectedAcq); if (p) scanPack(p).then(renderAcq); }
  renderAll();
}
function renderAcq() {
  const p = packById(selectedAcq);
  $('acqPacks').innerHTML = PACKS.filter(x => x.kind !== 'Voix Kokoro').map(x => '<button class="packbtn ' + (x.id === selectedAcq ? 'on' : '') + '" data-pk="' + x.id + '" ' + (dl.busy ? 'disabled' : '') + '>' + esc(x.name) + '<small>' + esc(x.kind + (x.lang ? ' · ' + x.lang : '') + ' · ' + (x.verified ? 'référence' : 'non vérifié') + ' · ' + (isComplete(x) ? 'complet' : isPresent(x) ? 'partiel' : 'absent')) + '</small></button>').join('');
  document.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => { selectedAcq = b.dataset.pk; dl.msg = ''; scanPack(packById(selectedAcq)).then(renderAcq); renderAcq(); });
  $('acqMeta').textContent = p.name + (p.note ? ' · ' + p.note : '');
  renderAcqRows();
  $('dlGo').disabled = dl.busy || !!S.loaded || isBusy() || isComplete(p);
  $('dlStop').disabled = !dl.busy;
  $('acqDest').disabled = dl.busy || !!S.loaded; $('acqImport').disabled = dl.busy || !!S.loaded; $('acqFilesBtn').disabled = dl.busy || !!S.loaded;
  $('acqDisk').textContent = (dest ? 'Dossier : ' + dest.name : 'Aucun dossier autorisé') + ' · ' + p.urls.filter(([n]) => fileOf(p, n)).length + '/' + p.urls.length + ' fichiers · ' + bytes(packBytes(p)) + (p.root ? ' · à la racine' : ' · sous-dossier ' + p.id + '/');
  $('acqLoad').disabled = dl.busy || !isComplete(p) || !runtimeReady() || (p.kind === 'LLM' ? !!S.loaded : p.kind === 'Embedding' ? !!E.loaded || encBusy() : true);
  $('dlMsg').textContent = dl.msg;
}
function renderAcqRows() {
  const p = packById(selectedAcq); if (!p) return;
  $('acqFiles').innerHTML = p.urls.map(([n, u]) => {
    const k = basename(n), r = dl.rows.get(p.id + '/' + k), f = fileOf(p, k);
    const done = r?.status === 'OK' || (!r && f); const pct = done ? 100 : r?.total && r.bytes <= r.total ? 100 * r.bytes / r.total : 0;
    const st = done ? '<span class="ok">présent · ' + bytes(f?.size || r?.bytes) + '</span>' : r ? (r.status === 'échec' ? '<span class="bad">échec</span>' : (r.total && r.bytes <= r.total ? Math.floor(pct) + ' % · ' : '') + bytes(r.bytes) + (r.rate ? ' · ' + bytes(r.rate) + '/s' : '') + ' · ' + r.status) : 'absent';
    return '<div class="frow"><a href="' + esc(u) + '?download=true" target="_blank" rel="noopener" title="Téléchargement manuel">' + esc(n) + '</a><div class="pbar"><i style="width:' + pct + '%"></i></div><span>' + st + '</span></div>';
  }).join('');
}


