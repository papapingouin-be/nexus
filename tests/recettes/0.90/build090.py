"""nexus-v0.90.html = nexus-v0.80.html + orchestration (src/circuits.js) : circuits décrits par ports typés,
vérification statique et dynamique, exécution réelle par flux de données, limites de boucle, trace, relecture,
export et import des configurations.
Usage : build090.py nexus-v0.80.html nexus-v0.90.html"""
import sys, os
SRC, OUT = sys.argv[1], sys.argv[2]
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:120]); s = s.replace(old, new)
for a, b in [('<title>NEXUS · 0.80</title>', '<title>NEXUS · 0.90</title>'), ('/* NEXUS 0.80 — feuille de style unique', '/* NEXUS 0.90 — feuille de style unique'),
             ('letter-spacing:1px;color:var(--dim)">0.80</small>', 'letter-spacing:1px;color:var(--dim)">0.90</small>'), ('<span>LOCAL · NEXUS 0.80</span>', '<span>LOCAL · NEXUS 0.90</span>'),
             ('   NEXUS 0.80 — laboratoire pédagogique local', '   NEXUS 0.90 — laboratoire pédagogique local'), ("const VERSION = '0.80';", "const VERSION = '0.90';")]: rep(a, b)

# ---------- HTML / CSS ----------
rep('<button data-mode="tools">Outils</button>', '<button data-mode="tools">Outils</button><button data-mode="circuits">Circuits</button>')
rep('<main id="viewAcq" hidden>', open(os.path.join(D, 'circuits.html'), encoding='utf-8').read() + '\n<main id="viewAcq" hidden>')
rep('\n@media (max-width:999px){\n', '\n' + open(os.path.join(D, 'circuits.css'), encoding='utf-8').read() + '@media (max-width:999px){\n')

# ---------- Paramètres de génération propres à un composant ----------
rep("const runGen = (seed = null) => ({max: gen.max, sample: gen.sample, temperature: gen.temperature, top_k: gen.top_k, top_p: gen.top_p, penalty: gen.penalty, seed: gen.sample ? (seed ?? gen.seed ?? newSeed()) >>> 0 : null, seedAuto: gen.sample && seed == null && gen.seed == null});",
    "const runGen = (seed = null, o = gen) => ({max: o.max, sample: o.sample, temperature: o.temperature, top_k: o.top_k, top_p: o.top_p, penalty: o.penalty, seed: o.sample ? (seed ?? o.seed ?? newSeed()) >>> 0 : null, seedAuto: o.sample && seed == null && o.seed == null});")

# ---------- startRun : appelable par un circuit (texte, paramètres, passages déjà retrouvés, rappel de fin) ----------
rep("""async function startRun(opt = {}) {
  if (S.phase !== 'ready' || !worker) return;
  const text = $('prompt').value.trim();
  if (!text) { hint('Demande vide : rien à envoyer au modèle.', 'warn'); return; }""", """async function startRun(opt = {}) {
  if (S.phase !== 'ready' || !worker) return false;
  if (CIR.running && !opt.circuit) { hint('Un circuit est en cours d\\'exécution (vue Circuits).', 'warn'); return false; }
  const text = String(opt.text ?? $('prompt').value).trim();
  if (!text) { hint('Demande vide : rien à envoyer au modèle.', 'warn'); return false; }""")
rep("""  if (useTools && !opt.messages && !enabledTools().length) { hint('Outils activés mais aucun outil autorisé (vue Outils → politique).', 'err'); return; }
  if (useRag) { const why = ragBlocker(); if (why) { hint('RAG impossible : ' + why + '. Désactiver le RAG ou compléter la chaîne.', 'err'); return; } }""",
    """  if (useTools && !opt.messages && !enabledTools().length) { hint('Outils activés mais aucun outil autorisé (vue Outils → politique).', 'err'); return false; }
  if (useRag && !opt.ragFound) { const why = ragBlocker(); if (why) { hint('RAG impossible : ' + why + '. Désactiver le RAG ou compléter la chaîne.', 'err'); return false; } }""")
rep("""R.gen = runGen(opt.seed);
  R.sent = messages;""", """R.gen = runGen(opt.seed, opt.gen ? {...gen, ...opt.gen} : gen);
  R.circuit = !!opt.circuit; R.onEnd = opt.onEnd || null;
  R.sent = messages;""")
rep("""  if (useRag) {
    const run = R;
    R.rag = {question: text, pending: true};""", """  if (useRag && opt.ragFound) {
    /* Circuit : la recherche a déjà été faite par les composants ENCODEUR et RECHERCHE. */
    R.rag = opt.ragFound; R.rag.pending = false;
    trace('ragFound', {n: R.rag.n, cand: R.rag.cand.length, top: R.rag.ranked[0]?.s ?? null, circuit: true});
  } else if (useRag) {
    const run = R;
    R.rag = {question: text, pending: true};""")
rep("""  log('Run n°' + R.no + ' · ' + genText(R.gen));
  renderAll();
}
/* Reprise (0.71)""", """  log('Run n°' + R.no + (R.circuit ? ' (circuit)' : '') + ' · ' + genText(R.gen));
  renderAll();
  return true;
}
/* Fin d'un run, quelle qu'en soit la cause : prévient l'appelant (composant LLM d'un circuit). */
function endRun() { const r = R, f = r && r.onEnd; if (f) { r.onEnd = null; setTimeout(() => f(r), 0); } }
/* Reprise (0.71)""")
rep("""  renderAll();
  cmpAfterRun();
  toolsAfterRun();""", """  renderAll();
  cmpAfterRun();
  toolsAfterRun();
  endRun();""")
rep("""  log(text); hint(text.split('\\n')[0], 'err'); renderAll();
  if (CMP?.active) cmpAbort('demande refusée');
}""", """  log(text); hint(text.split('\\n')[0], 'err'); renderAll();
  if (CMP?.active) cmpAbort('demande refusée');
  endRun();
}""")
rep("""  log(text); hint('Erreur : ' + text.split('\\n')[0], 'err'); renderAll();
  if (CMP?.active) cmpAbort('erreur');
}""", """  log(text); hint('Erreur : ' + text.split('\\n')[0], 'err'); renderAll();
  if (CMP?.active) cmpAbort('erreur');
  endRun();
}""")
rep("""    if (CMP?.active) cmpAbort('arrêt demandé'); renderAll(); return;""", """    if (CMP?.active) cmpAbort('arrêt demandé'); renderAll(); endRun(); return;""")
rep("""    hint('Le calcul ne répondait pas : worker terminé, modèle déchargé.', 'warn'); renderAll();""", """    hint('Le calcul ne répondait pas : worker terminé, modèle déchargé.', 'warn'); renderAll(); endRun();""")
rep("""  if (!R || !R.tools || R.cmp) return;""", """  if (!R || !R.tools || R.cmp || R.circuit) return;   // dans un circuit, la boucle est menée par le composant OUTILS""")
rep("""function resumeBlocker(r = R) {
  if (!r) return 'aucun run';""", """function resumeBlocker(r = R) {
  if (!r) return 'aucun run';
  if (CIR.running) return 'circuit en cours';""")
rep("""  $('run').disabled = S.phase !== 'ready';""", """  $('run').disabled = S.phase !== 'ready' || CIR.running;""")

# ---------- Vues ----------
rep("""function switchView(v) {
  if (isBusy() || dl.busy || encBusy() || X.busy) return;""", """function switchView(v) {
  if (isBusy() || dl.busy || encBusy() || X.busy || CIR.running) return;
  if (CIR.replaying && v !== 'circuits') CIR.replaying = false;""")
rep("""$('viewTools').hidden = v !== 'tools';""", """$('viewTools').hidden = v !== 'tools'; $('viewCir').hidden = v !== 'circuits';""")
rep("""b.disabled = isBusy() || dl.busy || encBusy() || X.busy; });""", """b.disabled = isBusy() || dl.busy || encBusy() || X.busy || CIR.running; });""")
rep("""renderIdx(); renderTools(); }""", """renderIdx(); renderTools(); renderCir(); }""")

# ---------- Mesures ----------
rep("""  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');
  return rows;""", """  if (CIR.last) {
    const L = CIR.last.ctx;
    add('Circuit', 'Dernière exécution', '« ' + CIR.last.circuit.name + ' » · ' + (L.result ? 'réponse obtenue' : L.stop || '—'), 'obs', 'moteur de circuits (page)');
    add('Circuit', 'Étapes / appels LLM / tokens générés', L.steps + ' / ' + L.llm + ' / ' + L.tokens, 'obs', 'compteurs bornés par les limites du circuit (' + L.lim.maxSteps + ' / ' + L.lim.maxLLM + ' / ' + L.lim.maxTokens + ')');
    add('Circuit', 'Durée totale', L.ms != null ? fmt(L.ms, 0) + ' ms' : null, 'obs', 'clic ▶ Exécuter → fin', 'page');
  }
  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');
  return rows;""")
# ---------- Comprendre ----------
rep("    '<h4>Ce qui ne se passe pas</h4>", "    '<h4>Circuits (vue Circuits)</h4><p>Un circuit assemble les composants (encodeur, recherche, prompt, LLM, outils) par des liens typés. NEXUS vérifie le circuit avant de l\\'exécuter, n\\'active que des composants opérationnels, borne les boucles, et enregistre une trace exportable et rejouable.</p>' +\n    '<h4>Ce qui ne se passe pas</h4>")
# ---------- JS ----------
js = open(os.path.join(D, 'circuits.js'), encoding='utf-8').read()
rep("""/* =====================================================================
   LIAISONS
   ===================================================================== */""", js + """
/* =====================================================================
   LIAISONS
   ===================================================================== */
$('cRun').onclick = runCircuit; $('cStop').onclick = stopCircuit; $('cReplay').onclick = replayCircuit; $('cTraceExp').onclick = exportTrace;
$('cEdit').onclick = openCircuitEditor; $('cExport').onclick = exportCircuit; $('cImport').onclick = () => $('cFileInput').click();
$('cFileInput').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importCircuitFile(f); };
$('cDelete').onclick = () => { const c = curCircuit(); if (BUILTIN_CIRCUITS.includes(c) || CIR.running) return; CIR.user = CIR.user.filter(u => u.id !== c.id); CIR.sel = 'rag'; CIR.states = {}; saveCir(); cHint('Circuit personnel « ' + c.name + ' » supprimé.'); renderAll(); };
$('cLearn').onclick = () => popup('Circuits', cirLearn());
$('cQ').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runCircuit(); } });
$('cLegend').innerHTML = Object.entries(CTYPES).map(([k, v]) => '<span title="' + esc(v.d) + '"><i style="background:' + v.c + '"></i>' + tname(k) + '</span>').join('') + '<span>· cadre gris pointillé : non opérationnel · ambre : en calcul · vert : fait · rouge : erreur · lien pointillé : boucle</span>';
setInterval(() => { if (CIR.running) renderCir(); }, 1000);""")
open(OUT, 'w', encoding='utf-8').write(s); print('ok', len(s))
