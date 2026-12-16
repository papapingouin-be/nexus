/* =====================================================================
   LIAISONS
   ===================================================================== */
$('exRun').onclick = exRun; $('exStop').onclick = exStop; $('exInfer').onclick = () => switchView('infer');
$('exFromRun').onclick = exFromRun; $('exExport').onclick = exExport; $('exImport').onclick = () => $('exFileInput').click();
$('exFileInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) exImportFile(f); };
$('exDelete').onclick = () => { const ex = curEx(); if (BUILTIN_EX.includes(ex) || EXS.running) return; EXS.user = EXS.user.filter(u => u.id !== ex.id); delete EXS.prog[ex.id]; EXS.sel = BUILTIN_EX[0].id; saveExUser(); saveExProg(); exHint('Exercice personnel supprimé.'); renderAll(); };
$('exResults').onclick = () => download('nexus-' + VERSION + '-resultats-exercices.json', exResultsSheet());
$('exLearn').onclick = () => popup('Exercices', exLearn());
$('devSel').onclick = e => e.stopPropagation();
$('thrSel').onclick = e => e.stopPropagation();
$('thrSel').onchange = e => { e.stopPropagation(); if (S.loaded) return; thrPref = Math.max(1, Math.min(hwCoreCount(), parseInt($('thrSel').value, 10) || 1)); saveThr(); hint('Prochain chargement : ' + thrPlural(thrPref) + ' CPU' + (self.crossOriginIsolated ? '.' : ' demandés ; page non isolée (file://) : ONNX Runtime utilisera 1 thread.')); renderAll(); };
$('devSel').onchange = e => { e.stopPropagation(); if (S.loaded) return; devPref = $('devSel').value; saveDev(); hint('Prochain chargement : ' + devName(devPref) + (devPref === 'webgpu' ? ' (repli automatique sur CPU si WebGPU est indisponible).' : '.')); renderAll(); };
$('btnBench').onclick = openBench;
$('btnAbout').onclick = () => openAbout();
renderAll();
$('cRun').onclick = runCircuit; $('cStop').onclick = stopCircuit; $('cReplay').onclick = replayCircuit; $('cTraceExp').onclick = exportTrace;
$('cEdit').onclick = openCircuitEditor; $('cExport').onclick = exportCircuit; $('cImport').onclick = () => $('cFileInput').click();
$('cFileInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importCircuitFile(f); };
$('cDelete').onclick = () => { const c = curCircuit(); if (BUILTIN_CIRCUITS.includes(c) || CIR.running) return; CIR.user = CIR.user.filter(u => u.id !== c.id); CIR.sel = 'rag'; CIR.states = {}; saveCir(); cHint('Circuit personnel « ' + c.name + ' » supprimé.'); renderAll(); };
$('cLearn').onclick = () => popup('Circuits', cirLearn());
$('cQ').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runCircuit(); } });
$('cLegend').innerHTML = Object.entries(CTYPES).map(([k, v]) => '<span title="' + esc(v.d) + '"><i style="background:' + v.c + '"></i>' + tname(k) + '</span>').join('') + '<span>· cadre gris pointillé : non opérationnel · ambre : en calcul · vert : fait · rouge : erreur · lien pointillé : boucle</span>';
setInterval(() => { if (CIR.running) renderCir(); }, 1000);
$('toolToggle').onclick = () => { if (isBusy()) return; const on = !offeredTools().length; toolCfg.use = {}; if (on) enabledTools().forEach(t => toolCfg.use[t.name] = true); toolSync(); saveTools(); hint(toolCfg.on ? 'Outils proposés au modèle : ' + enabledTools().map(t => t.name).join(', ') + ' (consigne système ajoutée au prompt).' : 'Outils désactivés.'); renderAll(); };
$('toolLine').onclick = () => switchView('tools');
$('tMode').onchange = () => { toolExample(); renderToolModes(); }; $('tTool').onchange = toolExample; $('tFill').onclick = toolExample;
$('tCall').onclick = toolTry; $('tInject').onclick = toolInject; $('tExport').onclick = exportToolLog;
$('tMax').onchange = () => { toolCfg.max = Math.max(1, Math.min(5, Math.round(Number($('tMax').value) || 3))); saveTools(); renderAll(); };
$('tOn').onchange = () => { toolCfg.use = {}; if ($('tOn').checked) enabledTools().forEach(t => toolCfg.use[t.name] = true); toolSync(); saveTools(); renderAll(); };
$('tLearn').onclick = () => popup('Outils', toolLearn() + '<h4>Consigne système envoyée au modèle</h4><pre>' + esc(toolSystem()) + '</pre>');
$('ragToggle').onclick = () => { if (isBusy()) return; if (RSEL.size) RSEL.clear(); else X.cols.forEach(c => { if (colChunks(c.id).length) RSEL.add(c.id); }); saveRsel(); renderAll(); };
$('resToolLink').onclick = () => switchView('tools');
$('ragCompare').onclick = startCompare;
$('run').onclick = () => runEntree();
$('ragBar').onclick = openRag; $('ragLink').onclick = openRag; $('srcLine').onclick = openRag;
$('xStop').onclick = () => { X.cancel = true; idxHint('Interruption demandée : fin après le lot en cours.', 'warn'); };
$('xReindex').onclick = reindexAll; $('xClear').onclick = () => { if (!X.docs.length) return; popup('Vider la base vectorielle', '<p>' + X.docs.length + ' document(s) et ' + X.chunks.length + ' passage(s) seront effacés de toutes les collections (les collections restent, vides). La bibliothèque de textes n\'est pas touchée.</p><p><button id="xcGo" class="danger">Vider la base</button> <button id="xcNo">Annuler</button></p>'); $('xcGo').onclick = () => { $('modal').close(); clearIndex(); }; $('xcNo').onclick = () => $('modal').close(); }; $('xDetails').onclick = openIdxLog; $('xCellStore').onclick = openIdxLog;
$('xExport').onclick = exportIndex; $('xImportIdx').onclick = () => { IMP_TARGET = null; $('xIdxInput').click(); };
$('xIdxInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; const t = IMP_TARGET; IMP_TARGET = null; if (f) importIndex(f, t); };
$('eColNew').onclick = async () => { const c = await colCreate($('eColName').value); if (c) { $('eColName').value = ''; EMB_COL = c.id; saveEmbCol(); renderAll(); } };
$('eColName').onkeydown = e => { if (e.key === 'Enter') $('eColNew').click(); };
$('xScope').onchange = () => { XSCOPE = $('xScope').value; };
$('xSearch').onclick = idxTrySearch; $('xQuery').onkeydown = e => { if (e.key === 'Enter') idxTrySearch(); };
const saveChunk = () => { chunkCfg = {mode: $('xMode').value, size: Math.max(50, Math.min(4000, Number($('xSize').value) || DEFAULT_CHUNK.size)), overlap: Math.max(0, Math.min(1000, Number($('xOverlap').value) || 0))}; try { localStorage.setItem('nexus.chunk', JSON.stringify(chunkCfg)); } catch {} renderAll(); };
['xMode', 'xSize', 'xOverlap'].forEach(id => $(id).onchange = saveChunk);
$('eBtnLoad').onclick = e => { e.stopPropagation(); E.loaded ? encUnload() : encLoad(); };
$('eBtnManage').onclick = e => { e.stopPropagation(); importTarget = encActive; openStorage(); };
$('eStorage').onclick = () => { importTarget = encActive; openStorage(); };
$('eRun').onclick = embRun;
$('dFileInput').onchange = e => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) docAdd(fs.map(f => ({name: f.name, file: f}))); };
$('dRun').onclick = () => docRun();
$('dStop').onclick = () => { DQ.stop = true; renderDocs(); };
$('dClear').onclick = () => { if (DQ.busy) return; docClearAsk(); };
$('eDocInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; embReadDoc(f); };
$('eTexts').addEventListener('input', () => { if (FP && !FP.run) { FP = null; renderEmbPath(); } if (EMB_SRC.kind !== 'text') { EMB_SRC = {kind: 'text'}; EMB_NOTE = null; IDX_MSG = null; renderEmbFlow(); renderEmb(); } });
$('eTexts').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); embRun(); } });
$('eExamples').onclick = () => { if (encBusy()) return; EMB_SRC = {kind: 'text'}; EMB_NOTE = null; $('eTexts').value = EMB_EXAMPLES.en.join('\n'); embHint('Exemples chargés : deux définitions proches, une phrase sans rapport, une traduction française, un fait. ▶ Encoder.'); };
$('eCard').onclick = openEncCard; $('eBtnVec').onclick = openEmbVectors; $('eBtnArch').onclick = openEncArch;
$('eCellW').onclick = openEncArch; $('eCellVec').onclick = openEmbVectors; $('eCellCfg').onclick = openEncCard; $('eHidSt').onclick = openEmbVectors; $('eVecSt').onclick = openEmbVectors; $('eTokSt').onclick = openEmbVectors;
document.querySelectorAll('#modes button').forEach(b => b.onclick = () => switchView(b.dataset.mode));
$('run').onclick = () => runEntree(); $('stop').onclick = stopRun; $('clear').onclick = clearAll; $('resume').onclick = resumeRun; $('genLine').onclick = openSettings;
$('prompt').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); startRun(); } });
$('btnLoad').onclick = e => { e.stopPropagation(); S.loaded ? unloadModel() : loadModel(); };
$('btnManage').onclick = e => { e.stopPropagation(); openStorage(); };
$('storage').onclick = () => openStorage();
$('btnSettings').onclick = openSettings; $('btnLearn').onclick = openLearn; $('btnContract').onclick = openContract;
/* 2.5 : valeurs réellement lues par le navigateur, affichées dans l'interface avec leur source. Rien n'est estimé. */
(function fillHardware() {
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  set('hwCores', navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : 'non fourni');
  set('hwMem', navigator.deviceMemory ? '≈ ' + navigator.deviceMemory + ' Go' : 'non fournie');
  set('hwAdapter', 'WebGPU absent sur cette page');
  set('hwMax', '—');
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => set('hwStore', e.usage != null && e.quota != null ? Math.round(e.usage / 1048576) + ' Mo utilisés sur ' + Math.round(e.quota / 1048576) + ' Mo' : 'non fourni')).catch(() => set('hwStore', 'non accessible'));
  else set('hwStore', 'non accessible');
  if (navigator.gpu) navigator.gpu.requestAdapter().then(a => {
    window.nexusAdapter = a || null; if (typeof renderCpu === 'function') renderCpu();
    if (!a) { set('hwAdapter', 'aucun adaptateur'); return; }
    const i = a.info || {};
    set('hwAdapter', (i.vendor || 'fabricant non fourni') + ' · ' + (i.architecture || 'architecture non fournie'));
    set('hwMax', a.limits.maxBufferSize.toLocaleString('fr-BE') + ' o');
  }).catch(() => set('hwAdapter', 'erreur de lecture'));
})();
/* 2.9 : flèches du parcours (txt in → RAM, VRAM → RAM, RAM → txt out). Tracées depuis les positions réelles des boîtes ; contrôlées par mesure. */
function drawFlows() {
  const svg = $('flows'); if (svg) svg.innerHTML = ''; return; /* 3.0 : plus de flèches statiques ; seul le trajet des événements réels s'anime */
  const main = $('viewInfer'); if (!main || !svg || main.hidden) return;
  const mr = main.getBoundingClientRect(), ox = main.scrollLeft - mr.left, oy = main.scrollTop - mr.top;
  const R = id => { const e = document.getElementById(id); if (!e || e.hidden || e.offsetParent === null) return null; const r = e.getBoundingClientRect(); return {l: r.left + ox, r: r.right + ox, t: r.top + oy, b: r.bottom + oy}; };
  const cpu = R('cpuBox'), ram = R('ramBox'), vram = R('vramBox'), inb = R('inBox'), outb = R('outBox');
  if (!cpu || !ram || !inb || !outb) { svg.innerHTML = ''; return; }
  const gl = cpu.l - 5, gapY = (cpu.b + inb.t) / 2, ramY = ram.t + 36, inY = inb.t + 34;
  const paths = [];
  // txt in → RAM : sortie à gauche de txt in, gouttière gauche, entrée à gauche de RAM
  paths.push({d: `M${inb.l} ${inY} H${gl} V${ramY} H${ram.l}`, label: 'IDs', lx: gl + 6, ly: (inY + ramY) / 2});
  // VRAM → RAM : horizontal dans l'espace entre RAM et VRAM (logits)
  if (vram) paths.push({d: `M${vram.l} ${ramY + 40} H${ram.r}`, label: 'logits', lx: (ram.r + vram.l) / 2 - 18, ly: ramY + 34});
  // RAM → txt out : gouttière gauche (décalée), puis entre CPU et entrées/sorties, puis descente dans txt out
  paths.push({d: `M${ram.l + 14} ${ram.b - 14} H${gl - 3} V${gapY} H${outb.l + 40} V${outb.t}`, label: 'texte', lx: outb.l + 46, ly: gapY - 4});
  svg.setAttribute('width', main.scrollWidth); svg.setAttribute('height', main.scrollHeight);
  svg.innerHTML = '<defs><marker id="fa" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#ffb347"/></marker></defs>' + paths.map(p => '<path d="' + p.d + '" marker-end="url(#fa)"/>' + (p.label === 'logits' ? '<text x="' + Math.round(p.lx) + '" y="' + Math.round(p.ly) + '">' + p.label + '</text>' : '')).join('');
  window.flowSegs = paths;
}

$('harnessToggle').onclick = () => { if (isBusy()) return; setHarness(!harnessOn()); renderAll(); hint('Harnais ' + (harnessOn() ? 'ON : profil, RAG et outils actifs.' : 'OFF : la demande seule, sans message système, sans RAG ni outils.'), harnessOn() ? '' : 'warn'); };
$('constrainToggle').onclick = () => { if (isBusy()) return; setConstrain(!constrainOn()); renderAll(); hint('Contrainte des noms d\'outils ' + (constrainOn() ? 'ON (non validée sur SmolLM2).' : 'OFF.'), ''); };
$('compareHarness').onclick = () => compareHarness();
$('btnHw').onclick = () => openHardware(); $('btnTelemetry').onclick = openTelemetry;
$('tokBar').onclick = openTokenizer; $('decBar').onclick = openDecoder;
$('cellW').onclick = openWeights; $('cellKV').onclick = openKV; $('cellBuf').onclick = openRamScale; $('scale').onclick = openRamScale;
$('cellCtx').onclick = openContext; $('cellCtx').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openContext(); } };
['stIn', 'stEmb', 'stBlk', 'stHead'].forEach(id => $(id).onclick = () => openStage(id));
$('btnArch').onclick = openArch; $('btnEvents').onclick = openEvents; $('stSel').onclick = openSelection; $('stOut').onclick = openSelection;
$('dlGo').onclick = downloadPack; $('dlStop').onclick = () => dl.abort?.abort();
$('acqDest').onclick = chooseDest; $('acqImport').onclick = () => { importTarget = selectedAcq === 'runtime' ? 'smol' : selectedAcq; $('folderInput').click(); };
$('toolInput').onchange = async e => { for (const f of [...e.target.files]) { if (!DTOOL_FILE.has(f.name)) { log('Outils · fichier ignoré : ' + f.name); continue; } await toolAdd(f); } e.target.value = ''; renderAll(); if ($('modal').open && $('courseReaderFiles')) courseReaders(); };
$('acqFilesBtn').onclick = () => { importTarget = selectedAcq === 'runtime' ? 'smol' : selectedAcq; $('fileInput').click(); };
$('acqLoad').onclick = () => { const p = packById(selectedAcq); if (p.kind === 'Embedding') { encActive = p.id; switchView('embed'); encLoad(); } else { activeId = selectedAcq; switchView('infer'); loadModel(); } };
$('fileInput').onchange = e => { importFiles(e.target.files, importTarget); e.target.value = ''; if ($('modal').open) openStorage(); };
$('folderInput').onchange = e => { importFiles(e.target.files, importTarget); e.target.value = ''; if ($('modal').open) openStorage(); };
let lastW = innerWidth; window.addEventListener('resize', () => { if (typeof isMobile === 'function' && isMobile() && innerWidth === lastW) return; lastW = innerWidth; cancelFlow(); });

/* Débit glissant (fenêtre de 8 s), calculé à partir des horodatages des IDs du run courant :
   aucun compteur partagé entre deux runs. Échantillonné chaque seconde, gelé à la fin du run. */
function slidingRate(r, now) {
  if (!r || r.tFirst == null) return null;
  const span = Math.min(8000, now - r.tFirst); if (span < 500) return null;
  let k = 0; for (let j = r.steps.length - 1; j > 0; j--) { const t = r.t0 + r.steps[j].t; if (t <= now - span) break; k++; }
  return k / (span / 1000);
}
setInterval(() => {
  if (R && R.tEnd == null && (S.phase === 'running' || S.phase === 'stopping')) {
    const v = slidingRate(R, performance.now()); if (v != null) { R.rate.push(v); if (R.rate.length > 60) R.rate.shift(); }
    renderMetrics();
  }
  renderRam();
}, 1000);

log('NEXUS ' + VERSION + ' · moteur local · page ' + location.protocol);
document.querySelectorAll('[data-nexus-version]').forEach(e => { e.textContent = VERSION; });
$('hfGo').onclick = hfSearch; $('hfQ').onkeydown = e => { if (e.key === 'Enter') hfSearch(); }; $('hfRestore').onclick = hfRestore;
