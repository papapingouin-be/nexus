"""nexus-v0.80.html = nexus-v0.71.html + outils (src/tools.js) : calculatrice et fonctions locales déterministes,
schémas d'arguments, validation, politique d'autorisation, appels visibles, erreurs contrôlées, limite de boucle.
Usage : build080.py nexus-v0.71.html nexus-v0.80.html"""
import sys, os
SRC, OUT = sys.argv[1], sys.argv[2]
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'src')
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:120]); s = s.replace(old, new)
for a, b in [('<title>NEXUS · 0.71</title>', '<title>NEXUS · 0.80</title>'), ('/* NEXUS 0.71 — feuille de style unique', '/* NEXUS 0.80 — feuille de style unique'),
             ('letter-spacing:1px;color:var(--dim)">0.71</small>', 'letter-spacing:1px;color:var(--dim)">0.80</small>'), ('<span>LOCAL · NEXUS 0.71</span>', '<span>LOCAL · NEXUS 0.80</span>'),
             ('   NEXUS 0.71 — laboratoire pédagogique local', '   NEXUS 0.80 — laboratoire pédagogique local'), ("const VERSION = '0.71';", "const VERSION = '0.80';")]: rep(a, b)

# ---------- HTML ----------
rep('<button data-mode="index">Index</button>', '<button data-mode="index">Index</button><button data-mode="tools">Outils</button>')
rep('<div class="srcline" id="srcLine" hidden title="Sources injectées : cliquer pour le détail"></div>',
    '<div class="srcline" id="srcLine" hidden title="Sources injectées : cliquer pour le détail"></div>\n   <div class="srcline toolline" id="toolLine" hidden title="Appels d\'outils de cette question : cliquer pour le détail (vue Outils)"></div>')
rep('<button id="ragToggle" title="Activer ou non la recherche dans l\'index avant la génération">RAG : désactivé</button>',
    '<button id="ragToggle" title="Activer ou non la recherche dans l\'index avant la génération">○ RAG</button>\n  <button id="toolToggle" title="Proposer les outils locaux au modèle">○ Outils</button>')
rep('<main id="viewAcq" hidden>', open(os.path.join(D, 'tools.html'), encoding='utf-8').read() + '\n<main id="viewAcq" hidden>')

# ---------- CSS ----------
rep('\n@media (max-width:999px){\n', '\n' + open(os.path.join(D, 'tools.css'), encoding='utf-8').read() + '@media (max-width:999px){\n')

# ---------- Worker : consigne système (outils) comptée dans la composition RAG ----------
rep("""    const tmpl = content => g.tokenizer.apply_chat_template([{role: 'user', content}], {tokenize: true, add_generation_prompt: true, return_tensor: false, return_dict: false}).length;""",
    """    const sys = r.system ? [{role: 'system', content: r.system}] : [];   // 0.80 : consigne des outils, comptée dans le budget
    const tmpl = content => g.tokenizer.apply_chat_template([...sys, {role: 'user', content}], {tokenize: true, add_generation_prompt: true, return_tensor: false, return_dict: false}).length;""")
rep("""    return [{role: 'user', content}];
  }""", """    return [...sys, {role: 'user', content}];
  }""")

# ---------- Page : lancement ----------
rep("""  const useRag = opt.rag ?? rag.on;""", """  const useRag = opt.messages ? false : (opt.rag ?? rag.on);
  const useTools = opt.tools ?? (toolCfg.on && !opt.cmp);
  if (useTools && !opt.messages && !enabledTools().length) { hint('Outils activés mais aucun outil autorisé (vue Outils → politique).', 'err'); return; }""")
rep("""  const messages = gen.history && !useRag ? [...S.history, {role: 'user', content: text}] : [{role: 'user', content: text}];""",
    """  let messages = opt.messages || (gen.history && !useRag && !useTools ? [...S.history, {role: 'user', content: text}] : [{role: 'user', content: text}]);
  const toolSys = useTools ? (opt.messages ? (opt.messages[0].role === 'system' ? opt.messages[0].content : null) : toolSystem()) : null;
  if (useTools && !opt.messages) messages = [{role: 'system', content: toolSys}, ...messages];""")
rep("""R.cmp = !!opt.cmp; R.session = S.sessionNo; R.gen = runGen(opt.seed);""",
    """R.cmp = !!opt.cmp; R.session = S.sessionNo; R.gen = runGen(opt.seed);
  R.sent = messages; R.tools = useTools; R.toolSys = toolSys; R.chain = useTools ? (opt.chain || {calls: [], end: null}) : null; R.chainPrefix = opt.prefix || '';""")
rep("""  const ragMsg = R.rag ? {question: text, budget: R.rag.budget, instruction: R.rag.instruction, passages: R.rag.cand.map(x => ({source: x.doc + ' §' + x.n, text: x.text}))} : null;""",
    """  const ragMsg = R.rag ? {question: text, budget: R.rag.budget, instruction: R.rag.instruction, system: R.toolSys, passages: R.rag.cand.map(x => ({source: x.doc + ' §' + x.n, text: x.text}))} : null;""")
rep("""  R.rag.composed = d;""", """  R.rag.composed = d;
  R.sent = (R.toolSys ? [{role: 'system', content: R.toolSys}] : []).concat([{role: 'user', content: d.content}]);   // messages réellement envoyés""")
rep("""  if (gen.history && !R.rag) { S.history =""", """  if (gen.history && !R.rag && !R.tools) { S.history =""")
rep("""  renderAll();
  cmpAfterRun();""", """  renderAll();
  cmpAfterRun();
  toolsAfterRun();""")
# Reprise d'un run de la chaîne d'outils
rep("""R.model = prev.model; R.session = S.sessionNo; R.rag = prev.rag;""", """R.model = prev.model; R.session = S.sessionNo; R.rag = prev.rag;
  R.sent = prev.sent; R.tools = prev.tools; R.toolSys = prev.toolSys; R.chain = prev.chain; R.chainPrefix = prev.chainPrefix;""")
# Sortie : préfixe de la chaîne d'outils et texte repris
i0 = s.index('function showOutput(text, tail = \'\') {'); i1 = s.index('function renderAll() {')
s = s[:i0] + r"""function showOutput(text, tail = '') {
  const o = $('output'); o.textContent = '';
  const cp = R && R.chainPrefix;
  if (!text && !tail && !cp) { o.innerHTML = '<span class="note">' + (S.loaded ? 'La réponse s\'affichera ici, fragment par fragment, à partir des IDs réellement choisis.' : 'Aucune session : choisir un dossier puis charger un modèle depuis STOCKAGE.') + '</span>'; return; }
  if (cp) { const p = document.createElement('span'); p.className = 'prev chainp'; p.title = 'Échanges précédents de cette question (réponses du modèle et appels d\'outils)'; p.textContent = cp; o.append(p); }
  if (R && R.resume && text && R.resume.text0 && text.startsWith(R.resume.text0)) { const p = document.createElement('span'); p.className = 'prev'; p.title = 'Texte produit par le run n°' + R.resume.of + ' (avant la reprise)'; p.textContent = R.resume.text0; o.append(p, text.slice(R.resume.text0.length)); }
  else o.append(text);
  if (tail) { const s = document.createElement('span'); s.className = 'end'; s.textContent = tail; o.append(s); }
  o.scrollTop = o.scrollHeight;
}
""" + s[i1:]
# Bouton RAG compact
rep("""  $('ragToggle').textContent = 'RAG : ' + (rag.on ? 'activé' : 'désactivé'); $('ragToggle').classList.toggle('on', rag.on);""",
    """  $('ragToggle').textContent = (rag.on ? '● ' : '○ ') + 'RAG'; $('ragToggle').classList.toggle('on', rag.on); $('ragToggle').title = rag.on ? 'RAG activé — cliquer pour désactiver' : 'Activer la recherche dans l\\'index avant la génération';""")
# Vues
rep("""$('viewIdx').hidden = v !== 'index';""", """$('viewIdx').hidden = v !== 'index'; $('viewTools').hidden = v !== 'tools';""")
rep("""if (S.view === 'acquire') renderAcq(); renderEmb(); renderIdx(); }""", """if (S.view === 'acquire') renderAcq(); renderEmb(); renderIdx(); renderTools(); }""")
# Mesures
rep("""  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');
  return rows;""", """  if (r && r.tools) {
    add('Outils n°' + r.no, 'Consigne des outils', r.toolSys ? r.toolSys.length + ' caractères (' + enabledTools().length + ' outils)' : null, 'obs', 'message système ajouté au prompt (compté dans les IDs du prompt)');
    if (r.call) add('Outils n°' + r.no, 'Proposition analysée', callText(r.call) + ' · ' + r.call.state, 'obs', 'balise <tool_call> dans la réponse, JSON, schéma, politique');
    if (r.call && r.call.ms != null) add('Outils n°' + r.no, 'Exécution de l\\'outil', fmt(r.call.ms, 3) + ' ms', 'obs', 'fonction locale mesurée par la page', 'page');
    if (r.chain) add('Outils n°' + r.no, 'Appels dans la chaîne', r.chain.calls.filter(c => c.state !== 'aucun appel').length + ' / ' + toolCfg.max + ' max', 'obs', 'limite de boucle par question');
  }
  add('Matériel', 'Charge CPU, GPU, température, énergie', null, 'nd', 'aucune API dans le navigateur');
  return rows;""")
# Comprendre
rep("    '<h4>Ce qui ne se passe pas</h4>", "    '<h4>Outils (bouton « Outils », vue Outils)</h4><p>Le modèle ne peut que <b>proposer</b> un appel, sous forme de texte. NEXUS le valide, applique la politique, exécute une fonction locale écrite dans NEXUS et renvoie le résultat au modèle dans un nouveau message. Aucun code écrit par le modèle n\\'est exécuté.</p>' +\n    '<h4>Ce qui ne se passe pas</h4>")
# JS
js = open(os.path.join(D, 'tools.js'), encoding='utf-8').read()
rep("""/* =====================================================================
   LIAISONS
   ===================================================================== */""", js + """
/* =====================================================================
   LIAISONS
   ===================================================================== */
$('toolToggle').onclick = () => { if (isBusy()) return; toolCfg.on = !toolCfg.on; saveTools(); hint(toolCfg.on ? 'Outils proposés au modèle : ' + enabledTools().map(t => t.name).join(', ') + ' (consigne système ajoutée au prompt).' : 'Outils désactivés.'); renderAll(); };
$('toolLine').onclick = () => switchView('tools');
$('tMode').onchange = toolExample; $('tTool').onchange = toolExample; $('tFill').onclick = toolExample;
$('tCall').onclick = toolTry; $('tInject').onclick = toolInject; $('tExport').onclick = exportToolLog;
$('tMax').onchange = () => { toolCfg.max = Math.max(1, Math.min(5, Math.round(Number($('tMax').value) || 3))); saveTools(); renderAll(); };
$('tOn').onchange = () => { toolCfg.on = $('tOn').checked; saveTools(); renderAll(); };
$('tLearn').onclick = () => popup('Outils', toolLearn() + '<h4>Consigne système envoyée au modèle</h4><pre>' + esc(toolSystem()) + '</pre>');""")
open(OUT, 'w', encoding='utf-8').write(s); print('ok', len(s))
