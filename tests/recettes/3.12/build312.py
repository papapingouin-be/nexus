# NEXUS 3.12 = 3.11 + carte d'encodage en mode GPU : mécanisme CPU ⇄ GPU montré avec des mesures réelles.
# En mode CPU, la carte ne change pas.
import sys, json, re, os, hashlib
SRC, OUT, I18N_IN, I18N_OUT = sys.argv[1:5]
h = open(SRC, encoding='utf-8').read()
def rep(old, new):
    global h
    assert h.count(old) == 1, (h.count(old), old[:90]); h = h.replace(old, new)

# ---------- Worker : sortie laissée sur le GPU, lecture GPU → CPU mesurée à part ----------
rep('''...(device === 'webgpu' ? {session_options: {logSeverityLevel: 3}} : {})''',
    '''...(device === 'webgpu' ? {session_options: {logSeverityLevel: 3, preferredOutputLocation: 'gpu-buffer'}} : {})''')
rep('''          const H = out.last_hidden_state ?? out.token_embeddings ?? Object.values(out)[0];''',
'''          let H = out.last_hidden_state ?? out.token_embeddings ?? Object.values(out)[0];
          /* V3.12 : en WebGPU, la sortie reste dans un tampon du GPU (preferredOutputLocation) ; getData() attend la fin du calcul
             puis copie le tenseur dans la mémoire du CPU. Ce temps est mesuré à part. Les autres sorties sur GPU sont libérées. */
          let dlMs = null, loc = 'cpu';
          { const ot = H.ort_tensor;
            if (ot && ot.location === 'gpu-buffer') {
              for (const v of Object.values(out)) if (v !== H && v?.ort_tensor?.location === 'gpu-buffer') try { v.ort_tensor.dispose(); } catch {}
              const ta = performance.now(); const data = await ot.getData(true); dlMs = performance.now() - ta; H = new lib.Tensor(ot.type, data, ot.dims); loc = 'gpu-buffer';
            } }
          const t2b = t2 + (dlMs || 0);
          let upB = 0; for (const k of ['input_ids', 'attention_mask', 'token_type_ids']) if (enc[k]) upB += enc[k].data.length * 8;   // int64 : 8 octets''')
rep('''ms: {tok: t1 - t0, fwd: t2 - t1, pool: t3 - t2}, normPre: nrm,''', '''ms: {tok: t1 - t0, fwd: t2 - t1, dl: dlMs, pool: t3 - t2b}, loc, bytes: {up: upB, down: T * dim * 4}, normPre: nrm,''')

# ---------- Carte d'encodage : bloc « mécanisme GPU » ----------
rep('''  <span class="meta" id="eCpuMeta">Aucun encodeur en RAM</span>''', '''  <span class="meta" id="eCpuMeta">Aucun encodeur en RAM</span>
  <div class="egpu" id="eGpuMech" hidden></div>''')
rep('''function renderEmbPipe() {''', '''/* V3.12 : mécanisme en mode GPU. Mesures du worker pour le texte sélectionné (OBS) ; tailles des tenseurs calculées
   à partir de leurs dimensions. Le temps de calcul du GPU seul n'est pas mesurable ici : il est compris dans ② et ④. */
function renderEmbGpu() {
  const g = E.dev?.used === 'webgpu', box = $('eGpuMech'); $('eCpu').classList.toggle('gpumode', g); $('viewEmb').classList.toggle('gpumode', g); box.hidden = !g; if (!g) return;
  const a = E.dev.adapter || {}, soft = a.fallback || /swiftshader/i.test(a.description + ' ' + a.architecture + ' ' + a.vendor);
  const L = E.last, r = L?.res[E.sel], I = E.info, ms = v => v == null ? '—' : fmt(v, v < 10 ? 1 : 0) + ' ms';
  const head = '<div class="eghead"><span>Adaptateur WebGPU :</span> <code>' + esc([a.vendor, a.architecture, a.description].filter(Boolean).join(' · ') || 'sans nom') + '</code>' + (soft ? ' · <b class="soft">adaptateur logiciel : le CPU imite un GPU, les temps ne représentent pas un vrai GPU</b>' : '') + '</div>';
  const st = (cls, lane, name, v, s) => '<div class="egs ' + cls + '"><b>' + lane + '</b><span>' + name + '</span><em>' + v + '</em><small>' + s + '</small></div>';
  const m = r?.ms || {}, b = r?.bytes || {}, ar = '<i class="ega">→</i>';
  const steps = st('cpu', '① CPU', '<span>découpage en tokens + tenseurs int64</span>', ms(m.tok), r ? r.T + ' IDs' : '<span>texte → IDs, masque</span>') + ar +
    st('up', '② CPU → GPU', '<span>envoi des tenseurs + lancement du calcul</span>', ms(m.fwd), r ? bytes(b.up) + ' <span>(IDs, masque, types)</span>' : '<span>tenseurs d\\'entrée</span>') + ar +
    st('gpu', '③ GPU', (I ? I.cfg.layers + ' ' : '') + '<span>couches de l\\'encodeur (attention + MLP)</span>', '<span>non mesuré seul</span>', '<span>compris dans ② et ④</span>') + ar +
    st('down', '④ GPU → CPU', '<span>attente de fin du calcul + copie du résultat</span>', ms(m.dl), r ? '[' + r.dims.join('×') + '] float32 · ' + bytes(b.down) : '<span>sortie par token</span>') + ar +
    st('cpu', '⑤ CPU', '<span>pooling + normalisation L2</span>', ms(m.pool), r ? r.dim + ' dim' : '<span>vecteur final</span>');
  let bar = '<div class="egbar empty"></div><div class="egleg"><span>Répartition du temps : après ▶ Encoder</span></div>';
  if (r && m.dl != null) {
    const parts = [['cpu', m.tok, 'CPU'], ['up', m.fwd, 'CPU → GPU'], ['down', m.dl, 'GPU → CPU'], ['cpu2', m.pool, 'CPU']], tot = parts.reduce((s, p) => s + p[1], 0);
    bar = '<div class="egbar">' + parts.map(p => '<i class="' + p[0] + '" style="width:' + Math.max(.6, 100 * p[1] / tot).toFixed(2) + '%" title="' + esc(p[2] + ' · ' + fmt(p[1], 1) + ' ms')+ '"></i>').join('') + '</div>' +
      '<div class="egleg"><span>Répartition (texte ' + (E.sel + 1) + ') :</span> ' + parts.map(p => '<span class="' + p[0] + '">' + ({cpu: '①', up: '②', down: '④', cpu2: '⑤'})[p[0]] + ' ' + fmt(p[1], 1) + ' ms (' + fmt(100 * p[1] / tot, 1) + ' %)</span>').join(' · ') + ' · <span>total</span> ' + fmt(tot, 1) + ' ms ' + T.obs + '</div>' +
      '<div class="egrows"><span>Par texte, ① · ② · ④ · ⑤ :</span> ' + L.res.map((x, i) => '<span' + (i === E.sel ? ' class="on"' : '') + '>n°' + (i + 1) + ' ' + [x.ms.tok, x.ms.fwd, x.ms.dl, x.ms.pool].map(v => v == null ? '—' : fmt(v, 1)).join(' · ') + ' ms</span>').join(' ; ') + ' · <span>le 1er passage inclut la première exécution sur le GPU</span></div>';
  }
  box.innerHTML = head + '<div class="egsteps">' + steps + '</div>' + bar;
}
function renderEmbPipe() {''')
rep('''  $('viewEmb').classList.toggle('rest', !r); renderEmbFlow();   // V3.6''', '''  $('viewEmb').classList.toggle('rest', !r); renderEmbFlow(); renderEmbGpu();   // V3.6, V3.12''')

i = h.index('</style>'); h = h[:i] + '''
/* V3.12 : mécanisme de l'encodeur en mode GPU (CPU cyan, transferts ambre, GPU magenta) */
.egpu{display:flex;flex-direction:column;gap:4px;flex:none}
.eghead{font:10.5px var(--mono);color:#ffd6f3}.eghead code{font:inherit;color:#fff}.eghead .soft{font-weight:normal;color:var(--amber)}
.egsteps{display:grid;grid-template-columns:minmax(0,1fr) 12px minmax(0,1.15fr) 12px minmax(0,1.15fr) 12px minmax(0,1.15fr) 12px minmax(0,1fr);gap:3px;align-items:stretch}
.egs{border:1px solid #2d6a80;border-radius:3px;background:#0a1d2b;padding:2px 6px;min-width:0;display:flex;flex-direction:column}
.egs b{font:bold 9.5px var(--mono);letter-spacing:.5px;color:#8fe6ff}.egs>span{font-size:11px;color:#e8f6ff}.egs em{font:bold 12px var(--mono);font-style:normal;color:#e8f6ff}.egs small{font:9.5px var(--mono);color:var(--dim);overflow-wrap:anywhere}
.egs.up,.egs.down{border-color:#a8742a;background:#22180a}.egs.up b,.egs.down b{color:var(--amber)}
.egs.gpu{border-color:#c24fa8;background:#2a0f24}.egs.gpu b{color:#ff9be6}.egs.gpu em{color:#ffc2ee;font-weight:normal;font-size:10.5px}
.ega{align-self:center;text-align:center;color:#6fa8bf;font-style:normal;font-size:11px}
.egbar{display:flex;height:9px;border-radius:3px;overflow:hidden;background:#0b2233}.egbar.empty{opacity:.5}
.egbar i{display:block;height:100%}.egbar .cpu,.egbar .cpu2{background:#3fb6d8}.egbar .up{background:#ffb347}.egbar .down{background:#c24fa8}
.egleg,.egrows{font:10px var(--mono);color:var(--dim);overflow-wrap:anywhere}.egleg .cpu,.egleg .cpu2{color:#8fe6ff}.egleg .up{color:var(--amber)}.egleg .down{color:#ff9be6}.egrows .on{color:#e8f6ff}
#eCpu.gpumode #eEncSt,#eCpu.gpumode #eHidSt{border-color:#c24fa8}
@media (min-width:641px){#viewEmb.gpumode:not(.rest){grid-template-rows:auto auto minmax(0,1.7fr) minmax(96px,1fr) auto}#viewEmb.gpumode.rest #eCpu .epipe{height:110px}
 #viewEmb.gpumode #eCpu{gap:4px}#viewEmb.gpumode #eCpu .epipe{min-height:0}}
@media (min-width:1000px) and (max-height:800px){#viewEmb.gpumode:not(.rest){grid-template-rows:auto auto minmax(0,2.4fr) minmax(90px,1fr) auto}.egrows,.egs small,.eghead .soft+*{display:none}.egs{padding:1px 6px}}
@media (max-width:999px){.egsteps{grid-template-columns:minmax(0,1fr)}.ega{transform:rotate(90deg);justify-self:start;padding-left:8px}}
''' + h[i:]

NEW = {
 'ui.adaptateur_webgpu_v312': ('Adaptateur WebGPU :', 'WebGPU adapter:'), 'ui.sans_nom_v312': ('sans nom', 'unnamed'),
 'ui.adapt_logiciel_v312': ('adaptateur logiciel : le CPU imite un GPU, les temps ne représentent pas un vrai GPU', 'software adapter: the CPU imitates a GPU, the times do not represent a real GPU'),
 'ui.decoupage_tokens_v312': ('découpage en tokens + tenseurs int64', 'tokenization + int64 tensors'),
 'ui.texte_ids_v312': ('texte → IDs, masque', 'text → IDs, mask'),
 'ui.envoi_lancement_v312': ('envoi des tenseurs + lancement du calcul', 'tensor upload + compute launch'),
 'ui.ids_masque_types_v312': ('(IDs, masque, types)', '(IDs, mask, types)'), 'ui.tenseurs_entree_v312': ('tenseurs d\'entrée', 'input tensors'),
 'ui.couches_encodeur_v312': ('couches de l\'encodeur (attention + MLP)', 'encoder layers (attention + MLP)'),
 'ui.non_mesure_seul_v312': ('non mesuré seul', 'not measured alone'), 'ui.compris_v312': ('compris dans ② et ④', 'included in ② and ④'),
 'ui.attente_copie_v312': ('attente de fin du calcul + copie du résultat', 'wait for compute end + result copy'),
 'ui.sortie_token_v312': ('sortie par token', 'per-token output'),
 'ui.pooling_l2_v312': ('pooling + normalisation L2', 'pooling + L2 normalisation'), 'ui.vecteur_final_v312': ('vecteur final', 'final vector'),
 'ui.repartition_apres_v312': ('Répartition du temps : après ▶ Encoder', 'Time split: after ▶ Encode'),
 'ui.repartition_texte_v312': ('Répartition (texte', 'Split (text'), 'ui.total_v312': ('total', 'total'),
 'ui.par_texte_v312': ('Par texte, ① · ② · ④ · ⑤ :', 'Per text, ① · ② · ④ · ⑤:'),
 'ui.premier_passage_v312': ('le 1er passage inclut la première exécution sur le GPU', 'the 1st pass includes the first run on the GPU'),
}
line = [l for l in h.split('\n') if l.startswith('const NEXUS_LANGS = ')][0]
m = re.match(r'const NEXUS_LANGS = (.*), NEXUS_LANG_ADDED = (.*);$', line)
L = json.loads(m.group(1)); A = json.loads(m.group(2))
frv = set(L['fr']['strings'].values()); added = []
for k, (fr, en) in NEW.items():
    if fr in frv: continue
    L['fr']['strings'][k] = fr; L['en-GB']['strings'][k] = en; added.append(k); frv.add(fr)
A['3.12'] = added
h = h.replace(line, 'const NEXUS_LANGS = ' + json.dumps(L, ensure_ascii=False, separators=(',', ':')) + ', NEXUS_LANG_ADDED = ' + json.dumps(A, ensure_ascii=False, separators=(',', ':')) + ';')
os.makedirs(I18N_OUT, exist_ok=True)
for lg in ['fr', 'en-GB']:
    src = json.load(open(os.path.join(I18N_IN, lg + '.json'), encoding='utf-8')); src['strings'] = L[lg]['strings']
    json.dump(src, open(os.path.join(I18N_OUT, lg + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
open(OUT, 'w', encoding='utf-8').write(h)
print('ok', len(h.encode()), hashlib.sha256(h.encode()).hexdigest(), 'clés', len(added))
