"""nexus-v0.71.html = nexus-v0.70.html + contrôles de génération (jalon roadmap 0.34).
- tirage effectué par NEXUS avec une graine (u = H(graine, index du pas)) : runs reproductibles ;
- paramètres du run figés au lancement et visibles (barre de commande, sélection, mesures) ;
- reprise exacte après un arrêt ou une limite : nouveau prefill sur prompt + IDs déjà produits.
Usage : build071.py nexus-v0.70.html nexus-v0.71.html"""
import sys, re
SRC, OUT = sys.argv[1], sys.argv[2]
s = open(SRC, encoding='utf-8').read()
def rep(old, new, count=1):
    global s
    n = s.count(old); assert n == count, (n, old[:120]); s = s.replace(old, new)
for a, b in [('<title>NEXUS · 0.70</title>', '<title>NEXUS · 0.71</title>'), ('/* NEXUS 0.70 — feuille de style unique', '/* NEXUS 0.71 — feuille de style unique'),
             ('letter-spacing:1px;color:var(--dim)">0.70</small>', 'letter-spacing:1px;color:var(--dim)">0.71</small>'), ('<span>LOCAL · NEXUS 0.70</span>', '<span>LOCAL · NEXUS 0.71</span>'),
             ('   NEXUS 0.70 — laboratoire pédagogique local', '   NEXUS 0.71 — laboratoire pédagogique local'), ("const VERSION = '0.70';", "const VERSION = '0.71';")]: rep(a, b)

# ---------- HTML ----------
rep('<button id="stop" disabled>■ Arrêter</button>', '<button id="stop" disabled>■ Arrêter</button>\n  <button id="resume" disabled title="Continuer la réponse interrompue (arrêt ou limite) : mêmes IDs, nouveau prefill">⏵ Reprendre</button>')
rep('<textarea id="prompt" spellcheck="false">Explain how a relay works in three simple sentences.</textarea>',
    '<textarea id="prompt" spellcheck="false">Explain how a relay works in three simple sentences.</textarea>\n   <button id="genLine" title="Paramètres de génération du prochain run (cliquer pour modifier)">⚙ —</button>')

# ---------- CSS ----------
rep('\n@media (max-width:999px){\n', '''
/* 0.71 — contrôles de génération */
#genLine{flex:none;align-self:stretch;text-align:left;font:10px var(--mono);color:#cfe9f5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:1px 5px;border:1px dashed #2b5870;background:transparent;border-radius:2px}
.bar button{white-space:nowrap}
#resume:not(:disabled){border-color:var(--amber);color:#ffe0b0}
.out .prev{color:#9fc7b8}
@media (max-width:999px){
''')

# ---------- Worker : tirage avec graine ----------
i0 = s.index('  /* Sélection du prochain ID, appliquée aux logits réels du modèle.')
i1 = s.index('  /* RAG (0.70)')
s = s[:i0] + r'''  /* Sélection du prochain ID, appliquée aux logits réels du modèle (0.71 : NEXUS fait aussi le tirage).
     Ordre (convention Hugging Face) : pénalité de répétition → température → top-k → top-p → tirage.
     Tirage : u = H(graine, index du pas) ∈ [0, 1[ ; on parcourt les candidats gardés par probabilité décroissante
     et on prend le premier dont la probabilité cumulée dépasse u. Même graine et même index → même u : un run
     est reproductible, et une reprise continue exactement la même suite de tirages.
     Les logits sont ensuite réduits à l'ID choisi : Transformers.js (mode glouton) ne fait que le recopier. */
  const unit = (seed, i) => { let t = ((seed >>> 0) ^ Math.imul(i + 1, 0x9E3779B1)) >>> 0; for (let r = 0; r < 2; r++) { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); t = (x ^ (x >>> 14)) >>> 0; } return t / 4294967296; };
  function makeSelector(G) {
    return (inputIds, logits) => {
      const z = logits[0].data, V = z.length;
      const pRaw = softmaxInto(z, new Float32Array(V));
      let Hraw = 0; for (let i = 0; i < V; i++) if (pRaw[i] > 0) Hraw -= pRaw[i] * Math.log2(pRaw[i]);
      if (G.penalty !== 1) for (const id of new Set(inputIds[0])) { const t = Number(id); z[t] = z[t] < 0 ? z[t] * G.penalty : z[t] / G.penalty; }
      if (G.sample && G.temperature !== 1) for (let i = 0; i < V; i++) z[i] /= G.temperature;
      const pAdj = softmaxInto(z, new Float32Array(V));
      let order = []; for (let i = 0; i < V; i++) if (pAdj[i] > 1e-9) order.push(i);
      order.sort((a, b) => pAdj[b] - pAdj[a]);
      const kept = new Uint8Array(V); let nKeep;
      if (!G.sample) { nKeep = 1; }
      else {
        nKeep = order.length; const filtering = G.top_k > 0 || G.top_p < 1;
        if (G.top_k > 0) nKeep = Math.min(nKeep, G.top_k);
        if (G.top_p < 1) { let mk = 0; for (let k = 0; k < nKeep; k++) mk += pAdj[order[k]]; let cum = 0; for (let k = 0; k < nKeep; k++) { cum += pAdj[order[k]] / mk; if (cum >= G.top_p) { nKeep = k + 1; break; } } }
        if (!filtering) nKeep = V;
      }
      let massKept = 0;
      if (nKeep >= V) { kept.fill(1); massKept = 1; }
      else { for (let k = 0; k < nKeep; k++) { kept[order[k]] = 1; massKept += pAdj[order[k]]; } }
      const pFinal = i => kept[i] ? (G.sample ? pAdj[i] / massKept : 1) : 0;
      // Tirage (ou argmax en mode greedy)
      const idx = (cur.offset || 0) + cur.step;
      let chosen = order.length ? order[0] : 0, u = null;
      if (G.sample) {
        u = unit(G.seed, idx); let cum = 0, last = chosen; chosen = -1;
        for (let k = 0; k < order.length; k++) { const id = order[k]; if (!kept[id]) continue; last = id; cum += pFinal(id); if (u < cum) { chosen = id; break; } }
        if (chosen < 0) chosen = last;   // arrondi flottant : dernier candidat gardé
      }
      // Affichage : les 8 meilleurs candidats selon le modèle brut, et ce que les filtres en font.
      const topRaw = [];
      for (let i = 0; i < V; i++) { if (topRaw.length < 8 || pRaw[i] > pRaw[topRaw[topRaw.length - 1]]) { let j = topRaw.length; while (j > 0 && pRaw[topRaw[j - 1]] < pRaw[i]) j--; topRaw.splice(j, 0, i); if (topRaw.length > 8) topRaw.pop(); } }
      const rawRank = id => { let r = 1; const q = pRaw[id]; for (let i = 0; i < V; i++) if (pRaw[i] > q) r++; return r; };
      const top = topRaw.map((id, r) => ({id, rank: r + 1, pRaw: pRaw[id], pAdj: pAdj[id], pFinal: pFinal(id), kept: !!kept[id]}));
      cur.sel = {V, entropy: Hraw, nKeep: Math.min(nKeep, V), massKeptRaw: null, top, draw: {u, idx, chosen, seed: G.sample ? G.seed : null}, lookup: id => ({rank: rawRank(id), rankAdj: order.indexOf(id) + 1, pRaw: pRaw[id], pAdj: pAdj[id], pFinal: pFinal(id), kept: !!kept[id]})};
      let mr = 0; if (nKeep < V) for (let k = 0; k < nKeep; k++) mr += pRaw[order[k]]; else mr = 1; cur.sel.massKeptRaw = mr;
      for (let i = 0; i < V; i++) z[i] = -Infinity; z[chosen] = 0;
      return logits;
    };
  }

''' + s[i1:]

rep("""              const sel = cur.sel ? {V: cur.sel.V, entropy: cur.sel.entropy, nKeep: cur.sel.nKeep, massKeptRaw: cur.sel.massKeptRaw, top: cur.sel.top.map(c => ({...c, piece: piece(c.id)})), chosen: cur.sel.lookup(id)} : null;""",
    """              const sel = cur.sel ? {V: cur.sel.V, entropy: cur.sel.entropy, nKeep: cur.sel.nKeep, massKeptRaw: cur.sel.massKeptRaw, top: cur.sel.top.map(c => ({...c, piece: piece(c.id)})), chosen: cur.sel.lookup(id), draw: cur.sel.draw} : null;""")
# Lancement : run ordinaire (messages) ou reprise (IDs exacts)
rep("""        const G = d.gen; let messages = d.messages; const tRecv = epoch();
        if (d.rag) messages = composeRag(d.rag, d.limit, G.max);
        const templ = g.tokenizer.apply_chat_template(messages, {tokenize: false, add_generation_prompt: true});
        const enc = g.tokenizer.apply_chat_template(messages, {tokenize: true, add_generation_prompt: true, return_tensor: false, return_dict: false});
        send('templated', {text: templ, count: enc.length, tRecv, t: epoch()});
        if (d.limit && enc.length + G.max > d.limit) throw Error('Entrée (' + enc.length + ' tokens) + sortie max (' + G.max + ') > fenêtre de contexte (' + d.limit + ').');
        cur = {sel: null, pass: null, out: [], printed: '', step: 0};""",
"""        const G = d.gen; let messages = d.messages; const tRecv = epoch();
        if (d.resume) {
          /* Reprise (0.71) : on repart des IDs exacts (prompt + réponse déjà produite), sans re-tokeniser le texte.
             Le cache K/V n'est pas conservé entre deux appels : il est reconstruit par un nouveau prefill. */
          const ids = d.resume.ids.map(Number);
          send('templated', {text: g.tokenizer.decode(ids, {skip_special_tokens: false}), count: ids.length, tRecv, t: epoch(), resume: true});
          if (d.limit && ids.length + G.max > d.limit) throw Error('Reprise : séquence (' + ids.length + ' tokens) + sortie max (' + G.max + ') > fenêtre de contexte (' + d.limit + ').');
          const prev = d.resume.out.map(Number);
          cur = {sel: null, pass: null, out: [...prev], printed: g.tokenizer.decode(prev, {skip_special_tokens: true}).replace(/�+$/, ''), step: 0, offset: prev.length};
        } else {
        if (d.rag) messages = composeRag(d.rag, d.limit, G.max);
        const templ = g.tokenizer.apply_chat_template(messages, {tokenize: false, add_generation_prompt: true});
        const enc = g.tokenizer.apply_chat_template(messages, {tokenize: true, add_generation_prompt: true, return_tensor: false, return_dict: false});
        send('templated', {text: templ, count: enc.length, tRecv, t: epoch()});
        if (d.limit && enc.length + G.max > d.limit) throw Error('Entrée (' + enc.length + ' tokens) + sortie max (' + G.max + ') > fenêtre de contexte (' + d.limit + ').');
        cur = {sel: null, pass: null, out: [], printed: '', step: 0, offset: 0};
        }""")
rep("""        const opts = {max_new_tokens: G.max, do_sample: G.sample, streamer, stopping_criteria: stopper,
          temperature: 1, top_k: G.sample ? G.top_k : 0, top_p: 1, repetition_penalty: 1, no_repeat_ngram_size: 0,
          logits_processor: [makeSelector(G)]};
        const r = await g(messages, opts);
        const v = r[0].generated_text; const finalText = Array.isArray(v) ? v.at(-1).content : String(v);
        const interrupted = stopper.interrupted; stopper = null;
        reportRam('run-end');
        send('done', {text: finalText, interrupted, n: cur.out.length});""",
"""        /* do_sample: false — le choix est déjà fait par makeSelector ; la bibliothèque prend l'argmax, c'est-à-dire l'ID choisi. */
        const opts = {max_new_tokens: G.max, do_sample: false, streamer, stopping_criteria: stopper,
          temperature: 1, top_k: 0, top_p: 1, repetition_penalty: 1, no_repeat_ngram_size: 0,
          logits_processor: [makeSelector(G)]};
        let finalText;
        if (d.resume) {
          const ids = d.resume.ids.map(Number), n = ids.length;
          await g.model.generate({input_ids: new lib.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, n]), attention_mask: new lib.Tensor('int64', new BigInt64Array(n).fill(1n), [1, n]), ...opts});
          finalText = g.tokenizer.decode(cur.out, {skip_special_tokens: true});
        } else {
          const r = await g(messages, opts);
          const v = r[0].generated_text; finalText = Array.isArray(v) ? v.at(-1).content : String(v);
        }
        const interrupted = stopper.interrupted; stopper = null;
        reportRam('run-end');
        send('done', {text: finalText, interrupted, n: cur.out.length - cur.offset});""")

# ---------- Page ----------
rep("const DEFAULT_GEN = {max: 128, sample: true, temperature: 0.2, top_k: 50, top_p: 0.9, penalty: 1.1, history: false, anim: true};",
    "const DEFAULT_GEN = {max: 128, sample: true, temperature: 0.2, top_k: 50, top_p: 0.9, penalty: 1.1, history: false, anim: true, seed: null};\n"
    "/* Graine : null = une graine nouvelle est tirée à chaque run (et affichée, donc réutilisable). */\n"
    "const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];\n"
    "/* Paramètres figés au lancement d'un run : ceux qui sont réellement envoyés au worker. */\n"
    "const runGen = (seed = null) => ({max: gen.max, sample: gen.sample, temperature: gen.temperature, top_k: gen.top_k, top_p: gen.top_p, penalty: gen.penalty, seed: gen.sample ? (seed ?? gen.seed ?? newSeed()) >>> 0 : null, seedAuto: gen.sample && seed == null && gen.seed == null});\n"
    "const genText = G => (G.sample ? 'tirage · T ' + G.temperature + ' · top-k ' + (G.top_k || '∞') + ' · top-p ' + G.top_p : 'greedy') + (G.penalty !== 1 ? ' · pén. ' + G.penalty : '') + ' · max ' + G.max + (G.sample ? ' · graine ' + (G.seed ?? 'auto') : '');")
rep("  loadMarks: {}, runNo: 0, runs: [],", "  loadMarks: {}, runNo: 0, runs: [], sessionNo: 0,")
rep("      clearTimeout(loadDeadline); S.loaded = p.id;", "      clearTimeout(loadDeadline); S.sessionNo++; S.loaded = p.id;")
rep("    case 'templated': if (R) { R.tRecv = w2p(d.tRecv); R.tTpl = w2p(d.t); R.tTempl = performance.now(); R.templ = d.text; R.templCount = d.count; trace('templated', {count: d.count}); } break;",
    "    case 'templated': if (R) { R.tRecv = w2p(d.tRecv); R.tTpl = w2p(d.t); R.tTempl = performance.now(); R.templ = d.text; R.templCount = d.count; trace('templated', {count: d.count, resume: !!d.resume}); } break;")
rep("""  R = newRun(text); R.messages = messages; R.no = ++S.runNo; R.model = packById(S.loaded)?.name || '?'; R.cmp = !!opt.cmp;""",
    """  R = newRun(text); R.messages = messages; R.no = ++S.runNo; R.model = packById(S.loaded)?.name || '?'; R.cmp = !!opt.cmp; R.session = S.sessionNo; R.gen = runGen(opt.seed);""")
rep("""  worker.postMessage({type: 'run', messages, rag: ragMsg, limit: S.limit, gen: {max: gen.max, sample: gen.sample, temperature: gen.temperature, top_k: gen.top_k, top_p: gen.top_p, penalty: gen.penalty}});
  renderAll();
}""", """  worker.postMessage({type: 'run', messages, rag: ragMsg, limit: S.limit, gen: R.gen});
  log('Run n°' + R.no + ' · ' + genText(R.gen));
  renderAll();
}
/* Reprise (0.71) : continuer une réponse interrompue par ■ ou par la limite de tokens. On renvoie les IDs exacts
   (prompt + réponse déjà produite) ; le worker refait un prefill sur cette séquence puis continue. Avec la même graine,
   les tirages continuent la même suite (u dépend de l'index global du pas) : la réponse reprise est celle qu'aurait
   donnée un run sans interruption, aux arrondis près du calcul (prefill au lieu de pas incrémentaux). */
function resumeBlocker(r = R) {
  if (!r) return 'aucun run';
  if (S.phase !== 'ready' || !worker) return 'session non prête';
  if (r.session !== S.sessionNo) return 'le modèle a été rechargé depuis ce run';
  if (r.end !== 'arrêt' && r.end !== 'limite') return r.end === 'EOS' ? 'le modèle a terminé (EOS)' : 'run terminé par « ' + (r.end || 'en cours') + ' »';
  if (!r.outIds.length) return 'aucun ID produit : relancer plutôt que reprendre';
  if (!r.promptIds.length) return 'prompt non observé';
  if (S.limit && r.promptIds.length + r.outIds.length + gen.max > S.limit) return 'fenêtre de contexte insuffisante (' + (r.promptIds.length + r.outIds.length) + ' + ' + gen.max + ' > ' + S.limit + ')';
  return null;
}
function resumeRun() {
  const prev = R, why = resumeBlocker(prev);
  if (why) { hint('Reprise impossible : ' + why + '.', 'warn'); return; }
  if (CMP?.active) cmpAbort('reprise manuelle');
  const ids = prev.promptIds.concat(prev.outIds), outAll = (prev.resume ? prev.resume.out : []).concat(prev.outIds);
  R = newRun(prev.prompt); R.messages = prev.messages; R.no = ++S.runNo; R.model = prev.model; R.session = S.sessionNo; R.rag = prev.rag;
  R.gen = runGen(prev.gen && prev.gen.seed != null ? prev.gen.seed : null);
  R.resume = {of: prev.no, out: outAll, n0: outAll.length, text0: prev.text, ids: ids.length};
  R.text = prev.text;
  cancelFlow(); clearPipeline(); showOutput(R.text);
  $('prompt').classList.add('sent');
  setPhase('running', 'REPRISE'); hint('Reprise du run n°' + prev.no + ' : prefill sur ' + ids.length + ' IDs (prompt ' + prev.promptIds.length + ' + réponse ' + prev.outIds.length + '), puis decode.');
  $('stOut').removeAttribute('data-end'); $('loopline').classList.remove('stopped');
  trace('submit', {chars: 0, text: '(reprise du run n°' + prev.no + ')', resume: prev.no});
  worker.postMessage({type: 'run', resume: {ids, out: outAll}, limit: S.limit, gen: R.gen});
  log('Run n°' + R.no + ' · reprise du run n°' + prev.no + ' · ' + genText(R.gen));
  renderAll();
}""")
# Sortie : le texte repris est distingué
rep("""function showOutput(text, tail = '') {
  const o = $('output'); o.textContent = text;""", """function showOutput(text, tail = '') {
  const o = $('output'); o.textContent = text;
  if (R && R.resume && text && text.startsWith(R.resume.text0) && R.resume.text0) { o.textContent = ''; const p = document.createElement('span'); p.className = 'prev'; p.title = 'Texte produit par le run n°' + R.resume.of + ' (avant la reprise)'; p.textContent = R.resume.text0; o.append(p, text.slice(R.resume.text0.length)); }""")
rep("""  showOutput(R.text, R.end === 'arrêt' ? '\\n[Arrêt demandé]' : '');
  renderAll();
  cmpAfterRun();""", """  showOutput(R.text, R.end === 'arrêt' ? '\\n[Arrêt demandé après ' + R.outIds.length + ' ID(s) · ⏵ Reprendre pour continuer]' : R.end === 'limite' ? '\\n[Limite de ' + R.gen.max + ' tokens · ⏵ Reprendre pour continuer]' : '');
  renderAll();
  cmpAfterRun();""")
rep("""  R.end = d.interrupted ? 'arrêt' : (last != null && S.eos.includes(last)) ? 'EOS' : R.outIds.length >= gen.max ? 'limite' : 'fin';""",
    """  R.end = d.interrupted ? 'arrêt' : (last != null && S.eos.includes(last)) ? 'EOS' : R.outIds.length >= R.gen.max ? 'limite' : 'fin';
  if (R.outIds.length !== d.n) log('Contrôle : ' + d.n + ' IDs annoncés par le worker, ' + R.outIds.length + ' reçus par la page.');""")
rep("  hint(R.end === 'EOS' ? 'Fin par le token spécial de fin (EOS) : le modèle a « choisi » de s\\'arrêter.' : R.end === 'limite' ? 'Fin par la limite de tokens (réglable dans ⚙).' : R.end === 'arrêt' ? 'Arrêt coopératif : le modèle reste chargé.' : 'Génération terminée.');",
    "  hint(R.end === 'EOS' ? 'Fin par le token spécial de fin (EOS) : le modèle a « choisi » de s\\'arrêter.' : R.end === 'limite' ? 'Fin par la limite de tokens (réglable dans ⚙) : ⏵ Reprendre continue la réponse.' : R.end === 'arrêt' ? 'Arrêt coopératif après ' + R.outIds.length + ' ID(s) : le modèle reste chargé ; ⏵ Reprendre continue la réponse.' : 'Génération terminée.');")
rep("  if (gen.history && !R.rag) { S.history = [...R.messages, {role: 'assistant', content: d.text}]; }",
    "  if (gen.history && !R.rag) { S.history = [...R.messages, {role: 'assistant', content: R.resume ? R.text : d.text}]; }")
# Arrêt : délai mesuré entre la demande et l'accusé du worker
rep("""  setPhase('stopping', 'ARRÊT…'); worker.postMessage({type: 'stop'});""", """  setPhase('stopping', 'ARRÊT…'); worker.postMessage({type: 'stop'}); if (R) { R.tStopReq = performance.now(); R.nAtStop = R.outIds.length; }""")
# Contrôles et affichage des paramètres
rep("""  $('stop').disabled = S.phase !== 'running';""", """  $('stop').disabled = S.phase !== 'running';
  const rb = resumeBlocker(); $('resume').disabled = !!rb; $('resume').title = rb ? 'Reprise impossible : ' + rb : 'Continuer le run n°' + R.no + ' : prefill sur ' + (R.promptIds.length + R.outIds.length) + ' IDs puis ' + gen.max + ' tokens au plus' + (R.gen?.seed != null && gen.sample ? ', même graine (' + R.gen.seed + ')' : '');
  $('genLine').textContent = '⚙ ' + genText({...gen, seed: gen.sample ? gen.seed : null});
  $('genLine').title = 'Prochain run : ' + genText(gen) + (gen.sample && gen.seed == null ? ' (graine nouvelle à chaque run, affichée ensuite)' : '') + ' — cliquer pour modifier';""")
rep("""    $('selCfg').innerHTML = (gen.sample ? 'tirage · T=' + gen.temperature + ' · top-k=' + (gen.top_k || '∞') + ' · top-p=' + gen.top_p : 'greedy (argmax)') + (gen.penalty !== 1 ? ' · pénalité ' + gen.penalty : '') + '<span>""",
    """    const G = R.gen || gen;
    $('selCfg').innerHTML = (G.sample ? 'tirage · T=' + G.temperature + ' · top-k=' + (G.top_k || '∞') + ' · top-p=' + G.top_p + ' · graine ' + G.seed : 'greedy (argmax)') + (G.penalty !== 1 ? ' · pénalité ' + G.penalty : '') + '<span>""")
rep("""  $('bigP').innerHTML = s ? 'p tirage ' + pct(s.chosen.pFinal) + ' · modèle ' + pct(s.chosen.pRaw) + '<br>rang ' + s.chosen.rank + ' du modèle' + (d.special ? ' · spécial' : '') : '—';""",
    """  $('bigP').innerHTML = s ? 'p tirage ' + pct(s.chosen.pFinal) + ' · modèle ' + pct(s.chosen.pRaw) + '<br>rang ' + s.chosen.rank + ' du modèle' + (s.draw && s.draw.u != null ? ' · u = ' + s.draw.u.toFixed(4) : '') + (d.special ? ' · spécial' : '') : '—';""")
rep("""  $('outMeta').textContent = R ? (R.end ? 'terminé · ' + R.end : 'génération') + (R.text ? ' · ' + R.text.length + ' caractères' : '') : '—';""",
    """  $('outMeta').textContent = R ? 'run n°' + R.no + (R.resume ? ' (reprise du n°' + R.resume.of + ')' : '') + ' · ' + (R.end ? 'terminé · ' + R.end : 'génération') + (R.text ? ' · ' + R.text.length + ' caractères' : '') + (R.gen?.seed != null ? ' · graine ' + R.gen.seed : R.gen ? ' · greedy' : '') : '—';
  $('outMeta').title = R && R.gen ? 'Paramètres du run n°' + R.no + ' : ' + genText(R.gen) : '';""")
rep("""  $('mTok').querySelector('b').textContent = n + ' / ' + gen.max;""", """  $('mTok').querySelector('b').textContent = n + ' / ' + (R?.gen ? R.gen.max : gen.max) + (R?.resume ? ' (+' + R.resume.n0 + ')' : '');""")
# Résumé des runs : paramètres et graine
rep("""    kvPeak: r.kvPeak || null, wasmStart: r.mem.start, wasmPeak: r.mem.peak, wasmEnd: r.mem.end, dur: r.tEnd != null ? r.tEnd - r.t0 : null};""",
    """    kvPeak: r.kvPeak || null, wasmStart: r.mem.start, wasmPeak: r.mem.peak, wasmEnd: r.mem.end, dur: r.tEnd != null ? r.tEnd - r.t0 : null,
    gen: r.gen ? genText(r.gen) : '—', seed: r.gen?.seed ?? null, resumeOf: r.resume?.of ?? null, ids: r.outIds.slice(0, 2048)};""")
rep("""<th>K/V pic</th><th>WASM fin</th></tr>' + S.runs.slice().reverse().map(x => '<tr><td>' + x.no + '</td>""",
    """<th>K/V pic</th><th>WASM fin</th><th>paramètres</th></tr>' + S.runs.slice().reverse().map(x => '<tr><td>' + x.no + (x.resumeOf ? ' ⏵' + x.resumeOf : '') + '</td>""")
rep("""'</td><td>' + bytes(x.kvPeak) + '</td><td>' + bytes(x.wasmEnd) + '</td></tr>').join('')""",
    """'</td><td>' + bytes(x.kvPeak) + '</td><td>' + bytes(x.wasmEnd) + '</td><td>' + esc(x.gen) + '</td></tr>').join('')""")
rep("""    add('Run n°' + r.no, 'IDs générés', r.outIds.length, 'obs', 'IDs reçus par la page');""",
    """    add('Run n°' + r.no, 'IDs générés', r.outIds.length, 'obs', 'IDs reçus par la page' + (r.resume ? ' (reprise du run n°' + r.resume.of + ', ' + r.resume.n0 + ' IDs déjà produits)' : ''));
    if (r.gen) add('Run n°' + r.no, 'Paramètres et graine', genText(r.gen) + (r.gen.seedAuto ? ' (graine tirée pour ce run)' : ''), 'obs', 'valeurs figées au lancement et envoyées au worker');""")
rep("""    if (r.gen) add('Run n°' + r.no, 'Paramètres et graine',""", """    if (r.tStopReq != null) add('Run n°' + r.no, 'Arrêt : demande → accusé du worker', r.tStopAck != null ? ms(r.tStopAck - r.tStopReq) + ' · ' + r.nAtStop + ' → ' + r.outIds.length + ' IDs' : null, 'obs', 'clic ■ (page) → message stopAck (horloge du worker alignée) ; IDs reçus au clic puis au total', 'page + worker');
    if (r.gen) add('Run n°' + r.no, 'Paramètres et graine',""")
# Réglages : graine
rep("""    num('gR', 'Pénalité de répétition', gen.penalty, 1, 2, 0.05, '1 = aucune') +""",
    """    num('gR', 'Pénalité de répétition', gen.penalty, 1, 2, 0.05, '1 = aucune') +
    '<label>Graine du tirage<input id="gS" type="number" min="0" max="4294967295" step="1" placeholder="nouvelle à chaque run" value="' + (gen.seed ?? '') + '"><small>vide = graine nouvelle à chaque run (affichée sous la réponse). Même graine + même prompt + mêmes paramètres = mêmes IDs</small></label>' +
    (R && R.gen && R.gen.seed != null ? '<p><button id="gSeedLast">Reprendre la graine du run n°' + R.no + ' (' + R.gen.seed + ')</button></p>' : '') +""")
rep("""    const h = $('gH').value === '1'; if (h !== gen.history) S.history = []; gen.history = h; gen.anim = $('gA').value === '1';""",
    """    const h = $('gH').value === '1'; if (h !== gen.history) S.history = []; gen.history = h; gen.anim = $('gA').value === '1';
    const sv = $('gS').value.trim(); gen.seed = sv === '' ? null : Math.round(clamp(sv, 0, 4294967295, 0)) >>> 0;""")
rep("""  $('gReset').onclick = () => { gen = {...DEFAULT_GEN}; saveGen(); $('modal').close(); renderAll(); };""",
    """  $('gReset').onclick = () => { gen = {...DEFAULT_GEN}; saveGen(); $('modal').close(); renderAll(); };
  if ($('gSeedLast')) $('gSeedLast').onclick = () => { $('gS').value = R.gen.seed; $('gMode').value = '1'; };""")
rep("""'<p><button id="gSave">Appliquer</button> <button id="gReset">Valeurs par défaut</button></p><p class="muted">Backend""",
    """'<p><button id="gSave">Appliquer</button> <button id="gReset">Valeurs par défaut</button></p><p class="muted">Les paramètres sont figés au lancement de chaque run et affichés avec lui (sortie, ⌁ Mesures). ⏵ Reprendre utilise les réglages actuels et la graine du run repris.</p><p class="muted">Backend""")
# Fenêtre « Sélection » : le tirage n'est plus fait par la bibliothèque
rep("""NEXUS exécute lui-même les étapes 1 à 4 sur les logits réels, car Transformers.js 3.8.1 ignore top-p ; le tirage est fait par la bibliothèque.""",
    """NEXUS exécute lui-même les étapes 1 à 5 sur les logits réels (Transformers.js 3.8.1 ignore top-p). Le tirage utilise un nombre u ∈ [0, 1[ calculé à partir de la graine et de l\\'index du pas : on prend le premier candidat (par probabilité décroissante) dont la probabilité cumulée dépasse u.""")
rep("""'<p class="muted">Le hasard du tirage n\\'est pas reproductible (Math.random, sans graine). Une probabilité""",
    """'<p class="muted">Le hasard est reproductible : même graine, même prompt, mêmes paramètres → mêmes IDs (graine du run : ' + (R?.gen?.seed ?? '—') + '). Une probabilité""")
rep("""<th>entropie (bits)</th><th>passage (ms)</th><th></th></tr>' + hist""", """<th>entropie (bits)</th><th>passage (ms)</th><th>u</th><th></th></tr>' + hist""")
rep("""'</td><td>' + (s.pass ? fmt(s.pass.ms, 0) : '—') + '</td><td><button data-replay=""", """'</td><td>' + (s.pass ? fmt(s.pass.ms, 0) : '—') + '</td><td>' + (s.sel && s.sel.draw && s.sel.draw.u != null ? s.sel.draw.u.toFixed(4) : '—') + '</td><td><button data-replay=""")
rep("""<li><b>Tirage</b> au hasard parmi les survivants, selon leur probabilité renormalisée. En mode greedy : le plus probable, sans hasard.</li></ol>'""",
    """<li><b>Tirage</b> au hasard parmi les survivants, selon leur probabilité renormalisée. En mode greedy : le plus probable, sans hasard.</li></ol>' +
    '<p>Paramètres du run affiché : <b>' + esc(R?.gen ? genText(R.gen) : genText(gen)) + '</b>.</p>'""")
# Comprendre
rep("    '<h4>RAG (bouton « RAG »)</h4>", "    '<h4>Graine, arrêt et reprise</h4><p>Le « hasard » du tirage vient d\\'une <b>graine</b> : avec la même graine, le même prompt et les mêmes paramètres, le modèle produit exactement les mêmes IDs. ■ Arrêter interrompt après le pas en cours sans décharger le modèle ; ⏵ Reprendre renvoie au modèle le prompt et les IDs déjà produits, qui sont relus d\\'un coup (nouveau prefill), puis la génération continue.</p>' +\n    '<h4>RAG (bouton « RAG »)</h4>")
# Liaisons
rep("$('run').onclick = startRun; $('stop').onclick = stopRun; $('clear').onclick = clearAll;",
    "$('run').onclick = () => startRun(); $('stop').onclick = stopRun; $('clear').onclick = clearAll; $('resume').onclick = resumeRun; $('genLine').onclick = openSettings;")
open(OUT, 'w', encoding='utf-8').write(s); print('ok', len(s))
