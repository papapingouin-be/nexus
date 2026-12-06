"""nexus-v0.70.html = nexus-v0.60.html + RAG (src/rag.js)."""
import sys
SRC, OUT, D = sys.argv[1], sys.argv[2], '/home/user/work/src/'
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:100]); s = s.replace(old, new)
for a, b in [('<title>NEXUS · 0.60</title>', '<title>NEXUS · 0.70</title>'), ('/* NEXUS 0.60 — feuille de style unique', '/* NEXUS 0.70 — feuille de style unique'),
             ('letter-spacing:1px;color:var(--dim)">0.60</small>', 'letter-spacing:1px;color:var(--dim)">0.70</small>'), ('<span>LOCAL · NEXUS 0.60</span>', '<span>LOCAL · NEXUS 0.70</span>'),
             ('   NEXUS 0.60 — laboratoire pédagogique local', '   NEXUS 0.70 — laboratoire pédagogique local'), ("const VERSION = '0.60';", "const VERSION = '0.70';")]: rep(a, b)

# ---------- HTML ----------
rep('<div class="tokbar" id="tokBar" title="Inspecter la tokenisation">',
    '<div class="tokbar off" id="ragBar" title="RAG : requête, passages retrouvés, budget, prompt final"><b>RAG</b><div class="strip" id="ragBody"><span class="chip ghost">désactivé</span></div><small id="ragNote">génération sans documents</small></div>\n   <div class="tokbar" id="tokBar" title="Inspecter la tokenisation">')
rep('<div class="out" id="output" aria-live="polite"></div>', '<div class="out" id="output" aria-live="polite"></div>\n   <div class="srcline" id="srcLine" hidden title="Sources injectées : cliquer pour le détail"></div>')
rep('<button id="clear">↺ Effacer</button>', '<button id="clear">↺ Effacer</button>\n  <button id="ragToggle" title="Activer ou non la recherche dans l\'index avant la génération">RAG : désactivé</button>\n  <button id="ragCompare" title="Même question, sans puis avec RAG">⇄ Comparer</button>')

# ---------- CSS ----------
rep('\n@media (max-width:999px){\n', '''
/* 0.70 — RAG */
#ragBar{border-color:#2f7c62}#ragBar>b{color:#8ff0c8}#ragBar.off{opacity:.7}#ragBar.off>b{color:var(--dim)}
#ragToggle.on{border-color:var(--green);color:#bfffe6;background:#0f2a22}
.srcline{flex:none;font:10px var(--mono);color:#bfe9d8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer;border:1px dashed #2f7c62;padding:1px 5px;border-radius:2px}
.ragt tr.inj td{color:#bfffe6}.scb{display:inline-block;width:60px;height:7px;background:#0d2232;vertical-align:0}.scb i{display:block;height:100%;background:var(--green)}
details summary{cursor:pointer;color:#9fe9ff;font:11px var(--mono);margin:4px 0}
@media (max-width:999px){
''')
rep('@media (max-height:800px) and (min-width:1000px){\n', '@media (max-height:800px) and (min-width:1000px){\n #ragBar>small,#tokBar>small{display:none}\n')

# ---------- Worker : composition du prompt avec budget compté par le tokenizer du LLM ----------
rep("""        const G = d.gen; const messages = d.messages; const tRecv = epoch();""",
"""        const G = d.gen; let messages = d.messages; const tRecv = epoch();
        if (d.rag) messages = composeRag(d.rag, d.limit, G.max);""")
rep("""  self.onmessage = async ({data: d}) => {
    if (d.type === 'stop')""", """  /* RAG (0.70) : on ajoute les passages candidats dans l'ordre du classement tant que le nombre EXACT de tokens qu'ils
     occupent dans le prompt (gabarit compris) reste dans le budget. Le budget est réduit si la fenêtre de contexte l'exige. */
  function composeRag(r, limit, maxNew) {
    const tmpl = content => g.tokenizer.apply_chat_template([{role: 'user', content}], {tokenize: true, add_generation_prompt: true, return_tensor: false, return_dict: false}).length;
    const build = blocks => r.instruction + '\\n\\n' + (blocks.length ? 'Sources:\\n\\n' + blocks.join('\\n\\n') : 'Sources: none found.') + '\\n\\nQuestion: ' + r.question;
    const base = tmpl(build([]));
    const avail = limit ? limit - maxNew - base : Infinity;
    const budget = Math.max(0, Math.min(r.budget, avail));
    const blocks = [], inc = [], exc = []; let used = 0;
    r.passages.forEach((p, i) => {
      const block = '[' + (inc.length + 1) + '] (' + p.source + ')\\n' + p.text;
      const t = tmpl(build([...blocks, block])) - base;
      if (t <= budget) { inc.push({i, label: inc.length + 1, tok: t - used}); blocks.push(block); used = t; }
      else exc.push({i, tok: tmpl(build([block])) - base, reason: 'budget'});
    });
    const content = build(blocks);
    send('rag', {inc, exc, base, avail: isFinite(avail) ? avail : null, budget, used, total: tmpl(content), content, t: epoch()});
    return [{role: 'user', content}];
  }

  self.onmessage = async ({data: d}) => {
    if (d.type === 'stop')""")

# ---------- Page : lancement d'un run, avec ou sans recherche préalable ----------
rep("""function startRun() {
  if (S.phase !== 'ready' || !worker) return;
  const text = $('prompt').value.trim();
  if (!text) { hint('Demande vide : rien à envoyer au modèle.', 'warn'); return; }
  const messages = gen.history ? [...S.history, {role: 'user', content: text}] : [{role: 'user', content: text}];
  R = newRun(text); R.messages = messages; R.no = ++S.runNo; R.model = packById(S.loaded)?.name || '?';""",
"""async function startRun(opt = {}) {
  if (S.phase !== 'ready' || !worker) return;
  const text = $('prompt').value.trim();
  if (!text) { hint('Demande vide : rien à envoyer au modèle.', 'warn'); return; }
  const useRag = opt.rag ?? rag.on;
  if (useRag) { const why = ragBlocker(); if (why) { hint('RAG impossible : ' + why + '. Désactiver le RAG ou compléter la chaîne.', 'err'); return; } }
  if (!opt.cmp && CMP?.active) cmpAbort('nouveau run manuel');
  /* Avec RAG, l'historique n'est pas renvoyé : la demande porte sur les sources injectées. */
  const messages = gen.history && !useRag ? [...S.history, {role: 'user', content: text}] : [{role: 'user', content: text}];
  R = newRun(text); R.messages = messages; R.no = ++S.runNo; R.model = packById(S.loaded)?.name || '?'; R.cmp = !!opt.cmp;
  if (useRag) {
    const run = R;
    R.rag = {question: text, pending: true}; cancelFlow(); clearPipeline(); showOutput('');
    $('prompt').classList.add('sent'); setPhase('running', 'RECHERCHE'); hint('RAG : encodage de la requête et recherche dans l\\'index…'); renderAll();
    fly('requête', 'prompt', 'ragBar', 'data', 450);
    trace('ragQuery', {chars: text.length});
    let found;
    try { found = await ragRetrieve(text); }
    catch (e) { if (R === run && !run.aborted) runFail('Recherche impossible : ' + e.message); return; }
    if (R !== run || run.aborted) return;
    R.rag = found; R.rag.pending = false;
    trace('ragFound', {n: found.n, cand: found.cand.length, top: found.ranked[0]?.s ?? null});
    renderRag();
  }""")
rep("""  setPhase('running', 'TOKENISATION'); hint('Gabarit de conversation appliqué, tokenisation en cours…');
  $('stOut').removeAttribute('data-end'); $('loopline').classList.remove('stopped');
  trace('submit', {chars: text.length, text: text.slice(0, 40)});
  worker.postMessage({type: 'run', messages, limit: S.limit, gen: {max: gen.max, sample: gen.sample, temperature: gen.temperature, top_k: gen.top_k, top_p: gen.top_p, penalty: gen.penalty}});""",
"""  setPhase('running', 'TOKENISATION'); hint(R.rag ? 'RAG : composition du prompt (budget compté par le tokenizer du LLM), puis tokenisation…' : 'Gabarit de conversation appliqué, tokenisation en cours…');
  $('stOut').removeAttribute('data-end'); $('loopline').classList.remove('stopped');
  trace('submit', {chars: text.length, text: text.slice(0, 40)});
  const ragMsg = R.rag ? {question: text, budget: R.rag.budget, instruction: R.rag.instruction, passages: R.rag.cand.map(x => ({source: x.doc + ' §' + x.n, text: x.text}))} : null;
  worker.postMessage({type: 'run', messages, rag: ragMsg, limit: S.limit, gen: {max: gen.max, sample: gen.sample, temperature: gen.temperature, top_k: gen.top_k, top_p: gen.top_p, penalty: gen.penalty}});""")
# Arrêt pendant la recherche (le worker LLM n'a encore rien reçu)
rep("""function stopRun() {
  if (S.phase !== 'running' || !worker) return;""", """function stopRun() {
  if (S.phase !== 'running' || !worker) return;
  if (R && R.rag && R.rag.pending) {
    R.aborted = true; R.end = 'arrêt'; R.tEnd = performance.now(); $('prompt').classList.remove('sent');
    setPhase('ready', 'TERMINÉ · arrêt'); hint('Arrêt pendant la recherche : rien n\\'a été envoyé au modèle.'); showOutput('', '[Arrêt pendant la recherche RAG]');
    if (CMP?.active) cmpAbort('arrêt demandé'); renderAll(); return;
  }""")
rep("    case 'stopAck':", "    case 'rag': onRagComposed(d); break;\n    case 'stopAck':")
rep("""  showOutput(R.text, R.end === 'arrêt' ? '\\n[Arrêt demandé]' : '');
  renderAll();
}""", """  showOutput(R.text, R.end === 'arrêt' ? '\\n[Arrêt demandé]' : '');
  renderAll();
  cmpAfterRun();
}""")
rep("""  log(text); hint(text.split('\\n')[0], 'err'); renderAll();
}""", """  log(text); hint(text.split('\\n')[0], 'err'); renderAll();
  if (CMP?.active) cmpAbort('demande refusée');
}""")
rep("""  log(text); hint('Erreur : ' + text.split('\\n')[0], 'err'); renderAll();
}""", """  log(text); hint('Erreur : ' + text.split('\\n')[0], 'err'); renderAll();
  if (CMP?.active) cmpAbort('erreur');
}""")
rep("  if (gen.history) { S.history = [...R.messages, {role: 'assistant', content: d.text}]; }", "  if (gen.history && !R.rag) { S.history = [...R.messages, {role: 'assistant', content: d.text}]; }")
rep("  $('inMeta').textContent = R.prompt.length + ' caractères → ' + n + ' tokens';",
    "  $('inMeta').textContent = R.prompt.length + ' caractères → ' + n + ' tokens' + (R.rag?.composed ? ' (dont ' + R.rag.composed.used + ' de passages RAG)' : '');")
rep("function renderAll() { renderHeader();", "function renderAll() { renderRag(); renderHeader();")
rep("  $('ramMeta').innerHTML = 'Alloué · WASM du worker : <b style=\"color:#e8f6fb\">' + (S.wasm == null ? '—' : bytes(S.wasm)) + '</b> ' + (S.wasm == null ? T.nd : T.obs) + ' · Système : inconnu ' + T.nd;",
    "  $('ramMeta').innerHTML = 'Alloué · WASM du worker : <b style=\"color:#e8f6fb\">' + (S.wasm == null ? '—' : bytes(S.wasm)) + '</b> ' + (S.wasm == null ? T.nd : T.obs) + (E.wasm != null ? ' · encodeur (autre worker) : ' + bytes(E.wasm) : '') + ' · Système : inconnu ' + T.nd;")
# Registre des mesures
rep("  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');",
"""  if (r && r.rag && !r.rag.pending) {
    add('RAG n°' + r.no, 'Encodage de la requête', fmt(r.rag.embMs, 1) + ' ms · ' + r.rag.qT + ' tokens encodeur', 'obs', 'encEmbed (worker encodeur) mesuré par la page', 'page');
    add('RAG n°' + r.no, 'Recherche', fmt(r.rag.searchMs, 2) + ' ms · ' + r.rag.n + ' passages', 'obs', 'produits scalaires dans la page (force brute)', 'page');
    if (r.rag.composed) { add('RAG n°' + r.no, 'Passages injectés', r.rag.composed.inc.length + ' / ' + r.rag.cand.length + ' candidats', 'obs', 'composition dans le worker LLM'); add('RAG n°' + r.no, 'Tokens de passages / budget', r.rag.composed.used + ' / ' + r.rag.composed.budget, 'obs', 'différence de longueur du prompt gabarisé avec et sans passages (tokenizer du LLM)', 'worker'); }
  }
  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');""")
# Comprendre
rep("    '<h4>Ce qui ne se passe pas</h4>", "    '<h4>RAG (bouton « RAG »)</h4><p>Avant la génération, la question est encodée par l\\'encodeur documentaire, comparée aux passages de l\\'index, et les plus proches sont <b>recopiés dans le prompt</b>. Le modèle ne « consulte » rien : il lit un prompt plus long. Ses poids ne changent pas.</p>' +\n    '<h4>Ce qui ne se passe pas</h4>")
# JS
js = open(D + 'rag.js', encoding='utf-8').read()
rep("""/* =====================================================================
   LIAISONS
   ===================================================================== */""", js + """
/* =====================================================================
   LIAISONS
   ===================================================================== */
$('ragToggle').onclick = () => { if (isBusy()) return; rag.on = !rag.on; saveRag(); const why = ragBlocker(); hint(rag.on ? (why ? 'RAG activé mais indisponible : ' + why : 'RAG activé : la question sera d\\'abord cherchée dans l\\'index.') : 'RAG désactivé.', rag.on && why ? 'warn' : ''); renderAll(); };
$('ragCompare').onclick = startCompare;
$('run').onclick = () => startRun();
$('ragBar').onclick = openRag; $('srcLine').onclick = openRag;""")
open(OUT, 'w', encoding='utf-8').write(s); print('ok', len(s))
