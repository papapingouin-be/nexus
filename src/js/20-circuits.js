/* =====================================================================
   0.90 — CIRCUITS (orchestration)
   Un circuit est décrit par des composants (nœuds) à ports typés et des liens « sortie → entrée ».
   Il est vérifié avant toute exécution : types compatibles, entrées obligatoires reliées, boucles
   bornées par un composant OUTILS, composants opérationnels (modèle chargé, index compatible…).
   L'exécution est un flux de données réel : chaque composant appelle le vrai moteur (encodeur, index,
   LLM, outils) ; la trace enregistre chaque étape et chaque transfert. La relecture rejoue cette trace,
   sans recalculer et sans inventer de données internes.
   ===================================================================== */
const CTYPES = {Texte: {c: '#ffb347', d: 'texte'}, Vecteur: {c: '#b477ff', d: 'vecteur de l\'encodeur'}, Passages: {c: '#42eab0', d: 'passages classés et leur provenance'}, Prompt: {c: '#39dcff', d: 'description du prompt à composer'}, Reponse: {c: '#ff6fd8', d: 'réponse du LLM (texte, IDs, messages envoyés)'}};
const tname = t => t === 'Reponse' ? 'Réponse' : t;
const compatible = (a, b) => a === b || (a === 'Reponse' && b === 'Texte');   // une réponse est aussi un texte
const portSpec = s => ({type: s.replace(/[?*]$/, ''), optional: s.endsWith('?'), multi: s.endsWith('*')});
const llmReady = () => !S.loaded ? 'aucun LLM chargé (vue Inférence)' : S.phase !== 'ready' && !(CIR.running && S.phase === 'running') ? 'LLM occupé' : null;
const NODE_TYPES = {
  entree: {label: 'ENTRÉE', desc: 'La question saisie sous le synoptique.', in: {}, out: {question: 'Texte'}, ready: () => null,
    run: async (n, I, ctx) => ({question: {text: ctx.question}})},
  encodeur: {label: 'ENCODEUR', desc: 'Encodeur documentaire chargé (vue Embedding), rôle « query ».', in: {texte: 'Texte'}, out: {vecteur: 'Vecteur'},
    ready: () => !E.loaded ? 'aucun encodeur chargé (vue Embedding)' : E.phase !== 'ready' && E.phase !== 'busy' ? 'encodeur indisponible' : null,
    run: async (n, I) => { const t0 = performance.now(); const [q] = await encEmbed([I.texte.text], {role: 'query'}); return {vecteur: {vec: q.vec, T: q.T, ms: performance.now() - t0, text: I.texte.text}}; }},
  recherche: {label: 'RECHERCHE', desc: 'Similarité avec tous les passages de l\'index, top-k et seuil.', in: {vecteur: 'Vecteur'}, out: {passages: 'Passages'}, params: {k: 3, seuil: 0.2},
    ready: () => { const cs = ragCols(); if (!cs.length) return 'aucune collection sélectionnée (Inférence → Ressources du modèle)'; if (!cs.some(c => colChunks(c.id).length)) return 'collection(s) sélectionnée(s) vide(s)'; if (!E.loaded) return 'aucun encodeur chargé'; const c = idxCompat(); return c.ok ? null : c.why; },
    run: async (n, I) => {
      const P = n.params, s = searchIndex(I.vecteur.vec, P.k, P.seuil, new Set(ragCols().map(c => c.id)));
      const ranked = s.all.slice(0, Math.max(10, P.k)).map((x, i) => ({rank: i + 1, id: x.c.id, doc: docOf(x.c.doc)?.name || '?', n: x.c.n, start: x.c.start, end: x.c.end, s: x.s, state: i >= P.k ? 'hors top-k' : x.s < P.seuil ? 'sous le seuil' : 'candidat'}));
      const cand = ranked.filter(x => x.state === 'candidat').map(x => ({...x, text: chunkText_(X.chunks.find(c => c.id === x.id))}));
      return {passages: {question: I.vecteur.text, prefix: X.meta.encoder.prefixQuery, qvec: I.vecteur.vec, qT: I.vecteur.T, embMs: I.vecteur.ms, searchMs: s.ms, n: s.n, ranked, cand, k: P.k, min: P.seuil, enc: X.meta.encoder.name}};
    }},
  prompt: {label: 'PROMPT', desc: 'Décrit le prompt : question, passages éventuels (budget compté par le tokenizer du LLM), consigne des outils.', in: {question: 'Texte', passages: 'Passages?'}, out: {prompt: 'Prompt'}, params: {budget: 400, consigne: null, outils: false},
    ready: n => n.params.outils && !enabledTools().length ? 'outils demandés mais aucun autorisé (vue Outils)' : null,
    run: async (n, I) => {
      const P = n.params, q = I.question.text;
      const ragF = I.passages ? {...I.passages, cand: I.passages.cand.map(x => ({...x})), ranked: I.passages.ranked.map(x => ({...x})), question: q, budget: P.budget, instruction: P.consigne || rag.instruction} : null;
      return {prompt: {kind: 'compose', question: q, rag: ragF, tools: !!P.outils}};
    }},
  llm: {label: 'LLM', desc: 'Le LLM chargé (vue Inférence). Paramètres de génération propres au composant.', in: {prompt: 'Prompt*'}, out: {reponse: 'Reponse'}, params: {max: 128, sample: false},
    ready: () => llmReady(),
    run: async (n, I, ctx) => {
      if (ctx.llm >= ctx.lim.maxLLM) throw Error('limite de ' + ctx.lim.maxLLM + ' appel(s) LLM par exécution atteinte');
      if (ctx.tokens >= ctx.lim.maxTokens) throw Error('limite de ' + ctx.lim.maxTokens + ' tokens générés par exécution atteinte');
      const d = I.prompt, P = {...n.params}; P.max = Math.max(1, Math.min(P.max ?? gen.max, ctx.lim.maxTokens - ctx.tokens));
      ctx.llm++;
      const r = await runLLM(d, P);
      ctx.tokens += r.outIds.length; ctx.runs.push(r.no);
      if (['refus', 'erreur', 'arrêt forcé'].includes(r.end)) throw Error('run n°' + r.no + ' terminé par « ' + r.end + ' »');
      if (r.end === 'arrêt') throw Error('arrêt demandé pendant le run n°' + r.no);
      return {reponse: {text: r.text, run: r.no, end: r.end, n: r.outIds.length, prompt: r.promptIds.length, sent: r.sent, question: d.question, prefix: (d.prefix || ''), seed: r.gen.seed, sources: r.rag && r.rag.composed ? r.rag.cand.filter(x => x.state === 'injecté').map(x => '[' + x.label + '] ' + x.doc + ' §' + x.n) : null}};
    }},
  outils: {label: 'OUTILS', desc: 'Cherche une proposition <tool_call> dans la réponse. Appel exécuté (ou erreur) → « suite » vers le LLM ; sinon → « finale ».', in: {reponse: 'Reponse'}, out: {suite: 'Prompt', finale: 'Reponse'}, params: {max: 3},
    ready: () => enabledTools().length ? null : 'aucun outil autorisé (vue Outils)',
    run: async (n, I, ctx) => {
      const r = I.reponse, used = ctx.calls[n.id] || 0;
      const c = await toolProcess(r.text, 'modèle', r.run, {mode: 'LLM', instructions: r.sent?.find(m => m.role === 'system')?.content || null, blocked: used >= n.params.max ? 'limite de ' + n.params.max + ' appel(s) du composant ' + n.id + ' atteinte' : null});
      ctx.toolCalls.push({node: n.id, n: c.n, call: callText(c), state: c.state, result: c.result, error: c.error});
      if (['exécuté', 'erreur', 'invalide'].includes(c.state)) {
        toolTraceSet(c, 'résultat réinjecté', 'fait', null, toolMessage(c)); c.reinj = true;
        ctx.calls[n.id] = used + 1;
        return {suite: {kind: 'messages', question: r.question, tools: true, messages: r.sent.concat([{role: 'assistant', content: r.text}, {role: 'tool', content: toolMessage(c)}]), prefix: r.prefix + r.text + '\n⚙ ' + callText(c) + ' → ' + resultText(c) + '\n'}};
      }
      return {finale: {...r, call: c.state === 'aucun appel' ? null : callText(c) + ' · ' + c.state + (c.error ? ' (' + c.error + ')' : '')}};
    }},
  gabarit: {label: 'GABARIT', desc: 'Construit un texte à partir d\'un modèle contenant {texte}.', in: {texte: 'Texte'}, out: {texte: 'Texte'}, params: {modele: '{texte}'},
    ready: n => typeof n.params.modele === 'string' && n.params.modele.includes('{texte}') ? null : 'le modèle doit contenir {texte}',
    run: async (n, I) => ({texte: {text: n.params.modele.split('{texte}').join(I.texte.text)}})},
  sortie: {label: 'SORTIE', desc: 'Réponse finale du circuit.', in: {reponse: 'Reponse'}, out: {}, ready: () => null,
    run: async (n, I, ctx) => { ctx.result = I.reponse; return {}; }},
};
const L = (a, b) => [a, b];
const BUILTIN_CIRCUITS = [
  {format: 'nexus-circuit', version: 1, id: 'llm', name: 'LLM seul', description: 'La question va directement au LLM.',
    nodes: [{id: 'q', type: 'entree'}, {id: 'p', type: 'prompt'}, {id: 'llm', type: 'llm', params: {max: 128, sample: false}}, {id: 'out', type: 'sortie'}],
    links: [L('q.question', 'p.question'), L('p.prompt', 'llm.prompt'), L('llm.reponse', 'out.reponse')], limits: {maxSteps: 10, maxLLM: 1, maxTokens: 512}},
  {format: 'nexus-circuit', version: 1, id: 'rag', name: 'RAG', description: 'Question encodée, passages retrouvés dans l\'index, recopiés dans le prompt.',
    nodes: [{id: 'q', type: 'entree'}, {id: 'enc', type: 'encodeur'}, {id: 'ret', type: 'recherche', params: {k: 3, seuil: 0.2}}, {id: 'p', type: 'prompt', params: {budget: 400}}, {id: 'llm', type: 'llm', params: {max: 128, sample: false}}, {id: 'out', type: 'sortie'}],
    links: [L('q.question', 'enc.texte'), L('enc.vecteur', 'ret.vecteur'), L('q.question', 'p.question'), L('ret.passages', 'p.passages'), L('p.prompt', 'llm.prompt'), L('llm.reponse', 'out.reponse')], limits: {maxSteps: 12, maxLLM: 1, maxTokens: 512}},
  {format: 'nexus-circuit', version: 1, id: 'outils', name: 'LLM + outils', description: 'Le LLM peut proposer un appel d\'outil ; le résultat lui est renvoyé (boucle bornée).',
    nodes: [{id: 'q', type: 'entree'}, {id: 'p', type: 'prompt', params: {outils: true}}, {id: 'llm', type: 'llm', params: {max: 128, sample: false}}, {id: 'tools', type: 'outils', params: {max: 3}}, {id: 'out', type: 'sortie'}],
    links: [L('q.question', 'p.question'), L('p.prompt', 'llm.prompt'), L('llm.reponse', 'tools.reponse'), L('tools.suite', 'llm.prompt'), L('tools.finale', 'out.reponse')], limits: {maxSteps: 20, maxLLM: 4, maxTokens: 1024}},
  {format: 'nexus-circuit', version: 1, id: 'rag-outils', name: 'RAG + outils', description: 'Passages de l\'index et outils dans le même circuit.',
    nodes: [{id: 'q', type: 'entree'}, {id: 'enc', type: 'encodeur'}, {id: 'ret', type: 'recherche', params: {k: 3, seuil: 0.2}}, {id: 'p', type: 'prompt', params: {budget: 400, outils: true}}, {id: 'llm', type: 'llm', params: {max: 128, sample: false}}, {id: 'tools', type: 'outils', params: {max: 2}}, {id: 'out', type: 'sortie'}],
    links: [L('q.question', 'enc.texte'), L('enc.vecteur', 'ret.vecteur'), L('q.question', 'p.question'), L('ret.passages', 'p.passages'), L('p.prompt', 'llm.prompt'), L('llm.reponse', 'tools.reponse'), L('tools.suite', 'llm.prompt'), L('tools.finale', 'out.reponse')], limits: {maxSteps: 24, maxLLM: 3, maxTokens: 1024}},
  {format: 'nexus-circuit', version: 1, id: 'deux-passes', name: 'Deux passes', description: 'Un premier LLM répond, un gabarit transforme la réponse en nouvelle demande, un second appel la résume.',
    nodes: [{id: 'q', type: 'entree'}, {id: 'p1', type: 'prompt'}, {id: 'brouillon', type: 'llm', params: {max: 96, sample: false}}, {id: 'g', type: 'gabarit', params: {modele: 'Summarize the following answer in one sentence:\n\n{texte}'}}, {id: 'p2', type: 'prompt'}, {id: 'resume', type: 'llm', params: {max: 48, sample: false}}, {id: 'out', type: 'sortie'}],
    links: [L('q.question', 'p1.question'), L('p1.prompt', 'brouillon.prompt'), L('brouillon.reponse', 'g.texte'), L('g.texte', 'p2.question'), L('p2.prompt', 'resume.prompt'), L('resume.reponse', 'out.reponse')], limits: {maxSteps: 12, maxLLM: 2, maxTokens: 512}},
];
const DEFAULT_LIMITS = {maxSteps: 20, maxLLM: 4, maxTokens: 1024};
const CIR = {user: [], sel: 'rag', running: false, abort: false, ctx: null, trace: [], states: {}, replaying: false, last: null, layout: null};
try { CIR.user = JSON.parse(localStorage.getItem('nexus.circuits') || '[]'); CIR.sel = localStorage.getItem('nexus.circuit') || 'rag'; } catch {}
const saveCir = () => { try { localStorage.setItem('nexus.circuits', JSON.stringify(CIR.user)); localStorage.setItem('nexus.circuit', CIR.sel); } catch {} };
const allCircuits = () => BUILTIN_CIRCUITS.concat(CIR.user);
const curCircuit = () => allCircuits().find(c => c.id === CIR.sel) || BUILTIN_CIRCUITS[1];
const nodeParams = n => ({...(NODE_TYPES[n.type]?.params || {}), ...(n.params || {})});
/* Vérification statique : structure, types, entrées, boucles. Ne dépend pas de l'état des modèles. */
function checkCircuit(c) {
  const errors = [], info = [];
  if (!c || c.format !== 'nexus-circuit') return {errors: ['format attendu : « nexus-circuit »'], info, ok: false};
  if (c.version !== 1) errors.push('version ' + c.version + ' non prise en charge (1 attendue)');
  if (!Array.isArray(c.nodes) || !Array.isArray(c.links)) return {errors: errors.concat(['« nodes » et « links » doivent être des listes']), info, ok: false};
  const ids = new Set();
  for (const n of c.nodes) {
    if (!n || typeof n.id !== 'string' || !/^[\w-]{1,24}$/.test(n.id)) { errors.push('identifiant de composant invalide : ' + JSON.stringify(n?.id)); continue; }
    if (ids.has(n.id)) errors.push('identifiant en double : ' + n.id); ids.add(n.id);
    if (!NODE_TYPES[n.type]) errors.push(n.id + ' : type de composant inconnu « ' + n.type + ' » (' + Object.keys(NODE_TYPES).join(', ') + ')');
  }
  const byId = new Map(c.nodes.filter(n => NODE_TYPES[n.type]).map(n => [n.id, n]));
  const ent = c.nodes.filter(n => n.type === 'entree'), out = c.nodes.filter(n => n.type === 'sortie');
  if (ent.length !== 1) errors.push('il faut exactement une ENTRÉE (' + ent.length + ')');
  if (out.length < 1) errors.push('il faut au moins une SORTIE');
  const inCount = {}, edges = [];
  c.links.forEach((l, i) => {
    if (!Array.isArray(l) || l.length !== 2) { errors.push('lien ' + (i + 1) + ' : [« composant.port », « composant.port »] attendu'); return; }
    const [a, b] = l.map(x => String(x).split('.')), na = byId.get(a[0]), nb = byId.get(b[0]);
    if (!na || !nb) { errors.push('lien ' + l.join(' → ') + ' : composant inconnu'); return; }
    const so = NODE_TYPES[na.type].out[a[1]], si = NODE_TYPES[nb.type].in[b[1]];
    if (!so) { errors.push('lien ' + l.join(' → ') + ' : ' + a[0] + ' n\'a pas de sortie « ' + a[1] + ' » (' + (Object.keys(NODE_TYPES[na.type].out).join(', ') || 'aucune') + ')'); return; }
    if (!si) { errors.push('lien ' + l.join(' → ') + ' : ' + b[0] + ' n\'a pas d\'entrée « ' + b[1] + ' » (' + (Object.keys(NODE_TYPES[nb.type].in).join(', ') || 'aucune') + ')'); return; }
    const ti = portSpec(si);
    if (!compatible(so, ti.type)) { errors.push('lien ' + l.join(' → ') + ' : type ' + tname(so) + ' incompatible avec ' + tname(ti.type)); return; }
    const k = b.join('.'); inCount[k] = (inCount[k] || 0) + 1;
    if (inCount[k] > 1 && !ti.multi) errors.push('entrée ' + k + ' reliée ' + inCount[k] + ' fois (une seule source permise)');
    edges.push({i, from: a[0], fp: a[1], to: b[0], tp: b[1], type: so});
  });
  for (const n of byId.values()) for (const [p, sp] of Object.entries(NODE_TYPES[n.type].in)) { const s = portSpec(sp); if (!s.optional && !inCount[n.id + '.' + p]) errors.push(n.id + ' : entrée obligatoire « ' + p + ' » (' + tname(s.type) + ') non reliée'); }
  // Boucles : chaque cycle doit passer par un composant OUTILS (borné par son « max » et par les limites globales).
  const adj = new Map([...byId.keys()].map(k => [k, []])); edges.forEach(e => adj.get(e.from).push(e.to));
  const color = new Map(), stack = [], cycles = [];
  const dfs = u => { color.set(u, 1); stack.push(u); for (const v of adj.get(u)) { if (color.get(v) === 1) cycles.push(stack.slice(stack.indexOf(v))); else if (!color.get(v)) dfs(v); } stack.pop(); color.set(u, 2); };
  for (const k of byId.keys()) if (!color.get(k)) dfs(k);
  for (const cy of cycles) { if (!cy.some(id => byId.get(id).type === 'outils')) errors.push('boucle sans composant OUTILS : ' + cy.concat(cy[0]).join(' → ') + ' (non bornée)'); else info.push('boucle ' + cy.concat(cy[0]).join(' → ') + ' bornée par OUTILS (max ' + nodeParams(byId.get(cy.find(id => byId.get(id).type === 'outils'))).max + ')'); }
  // Accessibilité depuis l'entrée
  if (ent.length === 1) { const seen = new Set([ent[0].id]), q = [ent[0].id]; while (q.length) { const u = q.shift(); for (const v of adj.get(u) || []) if (!seen.has(v)) { seen.add(v); q.push(v); } } for (const k of byId.keys()) if (!seen.has(k)) errors.push(k + ' : inaccessible depuis l\'entrée'); }
  const lim = {...DEFAULT_LIMITS, ...(c.limits || {})};
  for (const [k, v] of Object.entries(lim)) if (!Number.isInteger(v) || v < 1 || v > 100000) errors.push('limite ' + k + ' invalide : ' + v);
  return {errors, info, ok: !errors.length, edges, byId, lim, cycles};
}
/* Vérification dynamique : chaque composant est-il opérationnel maintenant ? */
function readiness(c) { return c.nodes.filter(n => NODE_TYPES[n.type]).map(n => ({id: n.id, type: n.type, why: NODE_TYPES[n.type].ready({...n, params: nodeParams(n)})})); }
const cirBlocker = c => { const k = checkCircuit(c); if (!k.ok) return k.errors[0]; const r = readiness(c).find(x => x.why); return r ? r.id + ' : ' + r.why : null; };
/* Résumé lisible d'une valeur transportée sur un lien */
function vSum(type, v) {
  if (!v) return '—';
  if (type === 'Texte') return '« ' + String(v.text).slice(0, 26).replace(/\s+/g, ' ') + (v.text.length > 26 ? '…' : '') + ' » ' + v.text.length + ' car.';
  if (type === 'Vecteur') return v.vec.length + ' dim · ' + v.T + ' tok';
  if (type === 'Passages') return v.cand.length + ' candidat(s) / ' + v.n + ' · top ' + (v.ranked[0] ? v.ranked[0].s.toFixed(2) : '—');
  if (type === 'Prompt') return v.kind === 'compose' ? 'question' + (v.rag ? ' + ' + v.rag.cand.length + ' passage(s)' : '') + (v.tools ? ' + outils' : '') : (v.messages.length) + ' messages (dont « tool »)';
  if (type === 'Reponse') return 'run n°' + v.run + ' · ' + v.n + ' IDs · ' + v.end;
  return '?';
}
/* Lance un run LLM et attend sa fin (onDone, refus, erreur ou arrêt). */
function runLLM(d, P) {
  return new Promise(async (res, rej) => {
    const opt = {circuit: true, gen: P, onEnd: r => res(r), text: d.question};
    if (d.kind === 'compose') Object.assign(opt, {rag: !!d.rag, ragFound: d.rag, tools: d.tools});
    else Object.assign(opt, {messages: d.messages, tools: true, prefix: d.prefix});
    const ok = await startRun(opt);
    if (!ok) rej(Error('run refusé : ' + $('hint').textContent));
  });
}
function cTrace(k, data) { const e = {k, t: performance.now() - CIR.ctx.t0, ...data}; CIR.trace.push(e); return e; }
async function runCircuit() {
  if (CIR.running || CIR.replaying) return;
  const c = curCircuit(), chk = checkCircuit(c);
  if (!chk.ok) { cHint('Circuit invalide : ' + chk.errors[0], 'err'); return; }
  const nr = readiness(c).filter(x => x.why);
  if (nr.length) { cHint('Composant non opérationnel : ' + nr.map(x => x.id + ' (' + x.why + ')').join(' ; '), 'err'); return; }
  const question = $('cQ').value.trim(); if (!question) { cHint('Question vide.', 'warn'); return; }
  CIR.running = true; CIR.abort = false; CIR.trace = []; CIR.states = Object.fromEntries(c.nodes.map(n => [n.id, 'attente']));
  const ctx = CIR.ctx = {question, lim: chk.lim, llm: 0, tokens: 0, steps: 0, calls: {}, toolCalls: [], runs: [], result: null, t0: performance.now(), started: new Date().toISOString(), circuit: JSON.parse(JSON.stringify(c)), env: cirEnv(), stop: null};
  const inbox = Object.fromEntries(c.nodes.map(n => [n.id, {}])), linked = {};
  chk.edges.forEach(e => { (linked[e.to] = linked[e.to] || new Set()).add(e.tp); });
  const queue = [];
  const tryFire = id => {
    const n = chk.byId.get(id), T = NODE_TYPES[n.type], box = inbox[id];
    const multi = Object.entries(T.in).filter(([, s]) => portSpec(s).multi).map(([p]) => p);
    if (multi.some(p => p in box)) { queue.push({id, inputs: {...box}}); for (const p of Object.keys(box)) delete box[p]; return; }
    const need = [...(linked[id] || [])];
    if (need.length && need.every(p => p in box)) { queue.push({id, inputs: {...box}}); for (const p of Object.keys(box)) delete box[p]; }
  };
  const emit = (id, port, val) => { for (const e of chk.edges.filter(e => e.from === id && e.fp === port)) { const s = vSum(e.type, val); cTrace('flux', {link: e.i, from: id + '.' + port, to: e.to + '.' + e.tp, type: e.type, sum: s}); cFly(e.i, s, e.type); inbox[e.to][e.tp] = val; tryFire(e.to); } };
  cHint('Exécution de « ' + c.name + ' »…'); cTrace('début', {circuit: c.name, question}); renderAll();
  const ent = c.nodes.find(n => n.type === 'entree'); queue.push({id: ent.id, inputs: {}});
  try {
    while (queue.length) {
      if (CIR.abort) { ctx.stop = 'arrêt demandé'; break; }
      if (ctx.steps >= ctx.lim.maxSteps) { ctx.stop = 'limite de ' + ctx.lim.maxSteps + ' étapes atteinte'; break; }
      const job = queue.shift(), n = chk.byId.get(job.id), T = NODE_TYPES[n.type];
      ctx.steps++; CIR.states[n.id] = 'calcul'; const ev0 = cTrace('début composant', {node: n.id, type: n.type, step: ctx.steps, in: Object.fromEntries(Object.entries(job.inputs).map(([p, v]) => [p, vSum(portSpec(T.in[p]).type, v)]))}); renderCir();
      const t0 = performance.now();
      let out;
      try { out = await T.run({...n, params: nodeParams(n)}, job.inputs, ctx); }
      catch (e) { CIR.states[n.id] = 'erreur'; cTrace('erreur', {node: n.id, error: e.message, ms: performance.now() - t0}); ctx.stop = n.id + ' : ' + e.message; break; }
      CIR.states[n.id] = 'fait';
      cTrace('fin composant', {node: n.id, type: n.type, step: ev0.step, ms: performance.now() - t0, out: Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined).map(([p, v]) => [p, vSum(T.out[p], v)])), run: out.reponse?.run ?? null});
      renderCir();
      for (const [p, v] of Object.entries(out)) if (v !== undefined) emit(n.id, p, v);
      if (CIR.abort) { ctx.stop = 'arrêt demandé'; break; }
    }
  } finally {
    CIR.running = false;
    ctx.ms = performance.now() - ctx.t0;
    const fin = ctx.result ? 'réponse obtenue' : ctx.stop || 'terminé sans réponse';
    cTrace('fin', {result: !!ctx.result, stop: ctx.stop, steps: ctx.steps, llm: ctx.llm, tokens: ctx.tokens});
    CIR.last = {ctx, trace: CIR.trace.slice(), states: {...CIR.states}, circuit: c, question};
    cHint(ctx.result ? 'Circuit terminé : ' + ctx.steps + ' étapes, ' + ctx.llm + ' appel(s) LLM, ' + ctx.tokens + ' tokens générés, ' + fmt(ctx.ms / 1000, 2) + ' s.' : 'Circuit arrêté : ' + fin, ctx.result ? '' : 'warn');
    log('Circuit « ' + c.name + ' » · ' + fin + ' · ' + ctx.steps + ' étapes');
    renderAll();
  }
}
function stopCircuit() { if (!CIR.running) return; CIR.abort = true; cHint('Arrêt demandé : fin après le composant en cours…', 'warn'); if (S.phase === 'running') stopRun(); }
/* Environnement d'exécution, pour la traçabilité et la reproductibilité */
function cirEnv() {
  const p = packById(S.loaded);
  return {nexus: VERSION, runtime: 'Transformers.js 3.8.1 · ONNX Runtime Web ' + (S.device?.used === 'webgpu' ? 'WebGPU' : 'WASM · ' + thrText()), device: S.device || null, llm: p ? {name: p.name, files: p.urls.map(([n]) => [basename(n), fileOf(p, n)?.size ?? null]), arch: S.arch ? {layers: S.arch.layers, hidden: S.arch.hidden, vocab: S.arch.vocab, limit: S.limit} : null, note: S.arch?.note || null} : null,
    encoder: E.loaded ? {name: E.info?.name, weight: E.info?.weight, sig: encSig()} : null, index: {docs: X.docs.length, chunks: X.chunks.length, encoder: X.meta.encoder?.name || null, checksum: X.chunks.length ? vecChecksum(X.chunks) : null},
    tools: {policy: {...toolCfg.policy}, enabled: enabledTools().map(t => t.name)}, rag: {instruction: rag.instruction}};
}
/* ----- Synoptique SVG : disposition en colonnes (longueur de chemin depuis l'entrée), liens orthogonaux ----- */
const NW = 158, PH = 15, COLW = 222;
function layoutCircuit(c, chk) {
  const ent = c.nodes.find(n => n.type === 'entree'); const col = {}; const fwd = chk.edges.filter(e => !chk.cycles.some(cy => cy.includes(e.from) && cy.includes(e.to) && cy.indexOf(e.to) <= cy.indexOf(e.from)));
  c.nodes.forEach(n => col[n.id] = 0);
  for (let it = 0; it < c.nodes.length; it++) for (const e of fwd) if (col[e.to] < col[e.from] + 1) col[e.to] = col[e.from] + 1;
  if (ent) col[ent.id] = 0;
  const cols = {}; c.nodes.forEach(n => (cols[col[n.id]] = cols[col[n.id]] || []).push(n));
  const pos = {}; let H = 0;
  for (const [k, ns] of Object.entries(cols)) { let y = 16; ns.forEach(n => { const T = NODE_TYPES[n.type]; const h = 34 + PH * Math.max(1, Object.keys(T?.in || {}).length, Object.keys(T?.out || {}).length); pos[n.id] = {x: 14 + k * COLW, y, h}; y += h + 22; }); H = Math.max(H, y); }
  const W = 14 + (Math.max(...Object.keys(cols).map(Number)) + 1) * COLW - (COLW - NW) + 14;
  const port = (id, p, side) => { const n = chk.byId.get(id), T = NODE_TYPES[n.type], ks = Object.keys(side === 'in' ? T.in : T.out), P = pos[id]; return [side === 'in' ? P.x : P.x + NW, P.y + 30 + PH * ks.indexOf(p) + PH / 2]; };
  const lane = H + 4; let back = 0;
  const paths = chk.edges.map(e => {
    const [x1, y1] = port(e.from, e.fp, 'out'), [x2, y2] = port(e.to, e.tp, 'in');
    if (x2 > x1 + 10) { const mx = x1 + 14 + (e.i % 3) * 6; return {e, pts: [[x1, y1], [mx, y1], [mx, y2], [x2, y2]]}; }
    const ly = lane + 8 + 10 * back++; return {e, back: true, pts: [[x1, y1], [x1 + 12, y1], [x1 + 12, ly], [x2 - 12, ly], [x2 - 12, y2], [x2, y2]]};
  });
  return {pos, paths, W, H: lane + 12 + 10 * back + 6, port};
}
function renderCirMap() {
  const svg = $('cSvg'); if (!svg) return;
  const c = curCircuit(), chk = checkCircuit(c);
  if (!chk.ok) { svg.innerHTML = '<text x="10" y="24" fill="#ff9aa2" font-size="12">Circuit invalide : ' + esc(chk.errors[0]) + '</text>'; svg.setAttribute('viewBox', '0 0 600 60'); svg.style.setProperty('--cw', '600px'); CIR.layout = null; return; }
  const lay = CIR.layout = layoutCircuit(c, chk), rd = Object.fromEntries(readiness(c).map(x => [x.id, x.why]));
  svg.setAttribute('viewBox', '0 0 ' + lay.W + ' ' + lay.H); svg.style.setProperty('--cw', lay.W + 'px');
  let h = '';
  for (const p of lay.paths) { const col = CTYPES[p.e.type].c; const d = 'M' + p.pts.map(q => q.join(' ')).join(' L'); h += '<path class="clink" id="cl-' + p.e.i + '" d="' + d + '" stroke="' + col + '"' + (p.back ? ' stroke-dasharray="5 3"' : '') + '/>'; const m = p.back ? [(p.pts[2][0] + p.pts[3][0]) / 2, p.pts[2][1]] : p.pts.at(-1); h += '<text class="ctl" text-anchor="' + (p.back ? 'middle' : 'end') + '" x="' + (p.back ? m[0] : m[0] - 7) + '" y="' + (m[1] - 3) + '" fill="' + col + '">' + tname(p.e.type) + '</text>'; }
  for (const n of c.nodes) {
    const T = NODE_TYPES[n.type], P = lay.pos[n.id], st = CIR.states[n.id] || (rd[n.id] ? 'off' : 'pret'), prm = nodeParams(n);
    const sub = rd[n.id] ? '⚠ ' + rd[n.id] : Object.entries(prm).filter(([k, v]) => v != null && v !== false && k !== 'consigne' && k !== 'modele').map(([k, v]) => k + ' ' + v).join(' · ') || T.desc;
    h += '<g class="cn ' + st + '" id="cn-' + n.id + '" data-node="' + n.id + '"><title>' + esc(n.id + ' — ' + T.desc + (rd[n.id] ? '\nNon opérationnel : ' + rd[n.id] : '')) + '</title><rect x="' + P.x + '" y="' + P.y + '" width="' + NW + '" height="' + P.h + '" rx="3"/>' +
      '<text class="cnt" x="' + (P.x + 6) + '" y="' + (P.y + 13) + '">' + T.label + ' · ' + esc(n.id) + '</text><text class="cns" x="' + (P.x + 6) + '" y="' + (P.y + 25) + '">' + esc(sub.length > 27 ? sub.slice(0, 26) + '…' : sub) + '</text>';
    Object.entries(T.in).forEach(([p, s], i) => { const t = portSpec(s), y = P.y + 30 + PH * i + PH / 2; h += '<circle cx="' + P.x + '" cy="' + y + '" r="3.5" fill="' + CTYPES[t.type].c + '"/><text class="cp" x="' + (P.x + 7) + '" y="' + (y + 3) + '">' + p + (t.optional ? '?' : '') + (t.multi ? '*' : '') + '</text>'; });
    Object.entries(T.out).forEach(([p, s], i) => { const y = P.y + 30 + PH * i + PH / 2; h += '<circle cx="' + (P.x + NW) + '" cy="' + y + '" r="3.5" fill="' + CTYPES[s].c + '"/><text class="cp" text-anchor="end" x="' + (P.x + NW - 7) + '" y="' + (y + 3) + '">' + p + '</text>'; });
    h += '</g>';
  }
  svg.innerHTML = h + '<g id="cFlyLayer"></g>';
  svg.querySelectorAll('.cn').forEach(g => g.onclick = () => openNode(g.dataset.node));
}
/* Paquet animé le long d'un lien, déclenché par un transfert réel (ou par la relecture d'un transfert enregistré). */
function cFly(i, text, type) {
  if (!gen.anim || S.view !== 'circuits' || !CIR.layout) return;
  const p = CIR.layout.paths.find(x => x.e.i === i); const layer = $('cFlyLayer'); if (!p || !layer) return;
  const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'g'), r = document.createElementNS(NS, 'rect'), t = document.createElementNS(NS, 'text');
  t.textContent = text.slice(0, 30); t.setAttribute('class', 'cft'); t.setAttribute('x', 4); t.setAttribute('y', 9); t.setAttribute('fill', CTYPES[type].c);
  r.setAttribute('class', 'cfr'); r.setAttribute('stroke', CTYPES[type].c); r.setAttribute('height', 13); r.setAttribute('rx', 2); g.append(r, t); layer.append(g);
  const w = t.getComputedTextLength() + 8; r.setAttribute('width', w);
  const pts = p.pts, seg = pts.slice(1).map((q, k) => Math.hypot(q[0] - pts[k][0], q[1] - pts[k][1])), tot = seg.reduce((a, b) => a + b, 0) || 1; let acc = 0;
  const fr = pts.map((q, k) => { if (k) acc += seg[k - 1]; return {transform: 'translate(' + (q[0] - w / 2) + 'px,' + (q[1] - 6.5) + 'px)', offset: Math.min(1, acc / tot)}; }); fr.at(-1).offset = 1;
  const an = g.animate(fr, {duration: 900, easing: 'linear'}); an.onfinish = an.oncancel = () => g.remove();
  if (CIR.flyLog) CIR.flyLog.push([i, text]);
}
function cHint(text, cls = '') { const h = $('cHint'); if (!h) return; h.textContent = text; h.className = cls; h.title = text; }
function renderCir() {
  if (S.view !== 'circuits') return;
  const c = curCircuit();
  $('cListMeta').textContent = allCircuits().length + ' circuits';
  $('cCircuits').innerHTML = '<table class="xt"><tr><th>circuit</th><th>composants</th><th>état</th></tr>' + allCircuits().map(x => { const b = cirBlocker(x); return '<tr data-cir="' + esc(x.id) + '" class="' + (x.id === c.id ? 'on' : '') + '"' + (BUILTIN_CIRCUITS.includes(x) ? '' : ' data-i18n-off="title"') + ' title="' + esc(x.description || '') + '"><td>' + (BUILTIN_CIRCUITS.includes(x) ? esc(x.name) : '<span data-i18n-off="">' + esc(x.name) + '</span>') + (BUILTIN_CIRCUITS.includes(x) ? '' : ' <span class="muted">(perso)</span>') + '</td><td>' + (x.nodes || []).length + '</td><td>' + (b ? '<span class="ko">⚠ ' + esc(b.slice(0, 48)) + '</span>' : '<span class="okc">✓ exécutable</span>') + '</td></tr>'; }).join('') + '</table>';
  document.querySelectorAll('[data-cir]').forEach(tr => tr.onclick = () => { if (CIR.running || CIR.replaying) return; CIR.sel = tr.dataset.cir; CIR.states = {}; saveCir(); renderAll(); });
  const chk = checkCircuit(c), rd = chk.ok ? readiness(c) : [];
  const li = (ok, t) => '<li class="' + (ok ? 'okc' : 'ko') + '">' + (ok ? '✓ ' : '✗ ') + t + '</li>';
  $('cCheckMeta').textContent = !chk.ok ? 'invalide' : rd.some(x => x.why) ? 'valide, non exécutable' : 'valide, exécutable';
  $('cChecks').innerHTML = '<ul class="cchk">' + (chk.ok ? li(true, 'structure : ' + c.nodes.length + ' composants, ' + c.links.length + ' liens, types compatibles, entrées obligatoires reliées') : chk.errors.map(e => li(false, esc(e))).join('')) +
    (chk.info || []).map(t => li(true, esc(t))).join('') + rd.map(x => li(!x.why, esc(x.id) + ' (' + NODE_TYPES[x.type].label + ') : ' + (x.why ? esc(x.why) : 'opérationnel'))).join('') +
    (chk.ok ? li(true, 'limites : ' + chk.lim.maxSteps + ' étapes, ' + chk.lim.maxLLM + ' appel(s) LLM, ' + chk.lim.maxTokens + ' tokens générés') : '') + '</ul>';
  $('cJob').textContent = CIR.replaying ? '↻ RELECTURE · événements enregistrés, aucun calcul' : CIR.running ? 'exécution · étape ' + CIR.ctx.steps + ' · ' + CIR.ctx.llm + ' appel(s) LLM' + (S.phase === 'running' && R ? ' · run n°' + R.no + ' pas ' + R.outIds.length : '') : (c.description || '');
  $('cJob').className = CIR.replaying ? 'meta replay' : 'meta';
  renderCirMap();
  const b = cirBlocker(c);
  $('cRun').disabled = !!b || CIR.running || CIR.replaying || isBusy(); $('cRun').title = b ? 'Impossible : ' + b : 'Exécuter le circuit avec la question ci-dessous';
  $('cStop').disabled = !CIR.running; $('cReplay').disabled = !CIR.last || CIR.running || CIR.replaying; $('cTraceExp').disabled = !CIR.last;
  ['cEdit', 'cImport', 'cExport', 'cDelete'].forEach(id => $(id).disabled = CIR.running || CIR.replaying);
  $('cDelete').disabled = CIR.running || BUILTIN_CIRCUITS.includes(c);
  // Résultat et trace
  const L = CIR.running ? {ctx: CIR.ctx, trace: CIR.trace} : CIR.last;
  if (!L) { $('cOut').innerHTML = '<span class="note">Le résultat du circuit s\'affichera ici. Chaque composant appelle le vrai moteur ; la trace liste chaque étape et chaque transfert.</span>'; $('cTrace').innerHTML = ''; $('cTrMeta').textContent = '—'; return; }
  const r = L.ctx.result;
  $('cTrMeta').textContent = L.ctx.steps + ' étapes · ' + L.ctx.llm + ' LLM · ' + L.ctx.tokens + ' tokens' + (L.ctx.ms != null ? ' · ' + fmt(L.ctx.ms / 1000, 2) + ' s' : '');
  $('cOut').innerHTML = r ? '<span class="prev">' + esc(r.prefix || '') + '</span>' + esc(r.text) + '<span class="end">\n[run n°' + r.run + ' · ' + r.n + ' IDs · fin ' + esc(r.end) + (r.seed != null ? ' · graine ' + r.seed : '') + (r.sources ? ' · sources : ' + esc(r.sources.join(', ') || 'aucune') : '') + (r.call ? ' · ' + esc(r.call) : '') + ']</span>' : '<span class="end">' + (CIR.running ? 'exécution en cours…' : esc('[' + (L.ctx.stop || 'aucune réponse') + ']')) + '</span>';
  $('cTrace').innerHTML = '<table class="xt"><tr><th>t (ms)</th><th>événement</th><th>détail</th></tr>' + L.trace.map(e => '<tr><td>' + fmt(e.t, 0) + '</td><td>' + esc(e.k) + (e.node ? ' · ' + esc(e.node) : '') + '</td><td title="' + esc(JSON.stringify(e)) + '">' + esc(e.k === 'flux' ? e.from + ' → ' + e.to + ' : ' + e.sum : e.k === 'début composant' ? Object.entries(e.in).map(([p, v]) => p + ' = ' + v).join(' ; ') : e.k === 'fin composant' ? fmt(e.ms, 1) + ' ms · ' + Object.entries(e.out).map(([p, v]) => p + ' = ' + v).join(' ; ') : e.k === 'erreur' ? e.error : e.k === 'fin' ? (e.stop || 'réponse obtenue') + ' · ' + e.steps + ' étapes' : e.question || '') + '</td></tr>').join('') + '</table>';
}
function openNode(id) {
  const c = curCircuit(), n = c.nodes.find(x => x.id === id); if (!n) return; const T = NODE_TYPES[n.type], why = T.ready({...n, params: nodeParams(n)});
  const io = (o, k) => Object.entries(o).map(([p, s]) => { const t = portSpec(s); return '<tr><td>' + k + '</td><td>' + p + '</td><td><i style="display:inline-block;width:9px;height:9px;border-radius:50%;background:' + CTYPES[t.type].c + '"></i> ' + tname(t.type) + '</td><td>' + (t.optional ? 'facultative' : t.multi ? 'plusieurs sources (boucle)' : k === 'entrée' ? 'obligatoire' : '') + '</td><td>' + esc(CTYPES[t.type].d) + '</td></tr>'; }).join('');
  const evs = (CIR.last?.trace || []).filter(e => e.node === id);
  popup('Composant ' + id + ' · ' + T.label, '<p>' + esc(T.desc) + '</p><p>État : <b>' + (why ? 'non opérationnel — ' + esc(why) : 'opérationnel') + '</b></p><table><tr><th>sens</th><th>port</th><th>type</th><th></th><th>contenu</th></tr>' + io(T.in, 'entrée') + io(T.out, 'sortie') + '</table>' +
    '<h4>Paramètres</h4><pre>' + esc(JSON.stringify(nodeParams(n), null, 1)) + '</pre>' + (evs.length ? '<h4>Dernière exécution ' + T_OBS() + '</h4><pre>' + esc(evs.map(e => JSON.stringify(e)).join('\n')) + '</pre>' : ''));
}
const T_OBS = () => T.obs;
/* Relecture : rejoue les événements enregistrés (aucun calcul, aucune donnée nouvelle). */
async function replayCircuit() {
  const L = CIR.last; if (!L || CIR.running || CIR.replaying) return;
  if (L.circuit.id !== curCircuit().id) { CIR.sel = L.circuit.id; }
  CIR.replaying = true; CIR.states = Object.fromEntries(L.circuit.nodes.map(n => [n.id, 'attente'])); renderAll();
  for (const e of L.trace) {
    if (!CIR.replaying || S.view !== 'circuits') break;
    if (e.k === 'début composant') { CIR.states[e.node] = 'calcul'; renderCirMap(); await sleep(380); }
    else if (e.k === 'fin composant') { CIR.states[e.node] = 'fait'; renderCirMap(); await sleep(120); }
    else if (e.k === 'erreur') { CIR.states[e.node] = 'erreur'; renderCirMap(); }
    else if (e.k === 'flux') { cFly(e.link, e.sum, e.type); await sleep(520); }
  }
  CIR.replaying = false; CIR.states = {...L.states}; cHint('Relecture terminée : ' + L.trace.length + ' événements enregistrés rejoués, sans recalcul.'); renderAll();
}
function download(name, obj) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 1)], {type: 'application/json'})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
const cleanCircuit = c => ({format: 'nexus-circuit', version: 1, id: c.id, name: c.name, description: c.description || '', nodes: c.nodes.map(n => ({id: n.id, type: n.type, params: nodeParams(n)})), links: c.links, limits: {...DEFAULT_LIMITS, ...(c.limits || {})}});
function exportCircuit() { const c = curCircuit(); download('nexus-circuit-' + c.id + '.json', {...cleanCircuit(c), exported: new Date().toISOString(), nexus: VERSION}); cHint('Configuration exportée : nexus-circuit-' + c.id + '.json'); }
function exportTrace() {
  const L = CIR.last; if (!L) return;
  download('nexus-trace-' + L.circuit.id + '-' + Date.now() + '.json', {format: 'nexus-circuit-trace', version: 1, nexus: VERSION, started: L.ctx.started, question: L.question, circuit: cleanCircuit(L.ctx.circuit), environment: L.ctx.env,
    result: L.ctx.result ? {text: L.ctx.result.text, run: L.ctx.result.run, end: L.ctx.result.end, ids: L.ctx.result.n, seed: L.ctx.result.seed, sources: L.ctx.result.sources, call: L.ctx.result.call} : null,
    stop: L.ctx.stop, counters: {steps: L.ctx.steps, llm: L.ctx.llm, tokens: L.ctx.tokens, ms: L.ctx.ms}, toolCalls: L.ctx.toolCalls, llmRuns: L.ctx.runs, events: L.trace});
  cHint('Trace exportée (' + L.trace.length + ' événements, configuration, environnement et versions).');
}
/* Ajout d'un circuit personnel (import de fichier ou édition JSON) : refusé s'il ne passe pas la vérification. */
function addCircuit(obj, how) {
  const chk = checkCircuit(obj);
  if (!chk.ok) return chk.errors;
  const c = cleanCircuit(obj); c.id = String(obj.id || 'perso').replace(/[^\w-]/g, '').slice(0, 24) || 'perso';
  if (BUILTIN_CIRCUITS.some(b => b.id === c.id)) c.id += '-perso';
  CIR.user = CIR.user.filter(u => u.id !== c.id).concat([c]); CIR.sel = c.id; CIR.states = {}; saveCir();
  cHint('Circuit « ' + c.name + ' » ' + how + ' et vérifié.'); renderAll(); return [];
}
async function importCircuitFile(f) {
  let obj; try { obj = JSON.parse(await f.text()); } catch (e) { cHint('Import refusé : JSON illisible (' + e.message + ')', 'err'); return; }
  const errs = addCircuit(obj, 'importé');
  if (errs.length) { cHint('Import refusé : ' + errs[0], 'err'); popup('Circuit refusé', '<p>Le fichier ne passe pas la vérification :</p><ul>' + errs.map(e => '<li>' + esc(e) + '</li>').join('') + '</ul>'); }
}
function openCircuitEditor() {
  const c = curCircuit();
  popup('Circuit « ' + c.name + ' » · JSON', '<p class="muted">Composants : ' + Object.entries(NODE_TYPES).map(([k, T]) => '<b>' + k + '</b> (' + Object.entries(T.in).map(([p, s]) => p + ':' + tname(portSpec(s).type) + (portSpec(s).optional ? '?' : portSpec(s).multi ? '*' : '')).join(', ') + ' → ' + Object.entries(T.out).map(([p, s]) => p + ':' + tname(s)).join(', ') + ')').join(' · ') + '. Types compatibles : identiques, ou Réponse → Texte. Les boucles doivent passer par « outils ».</p>' +
    '<textarea id="cJson" spellcheck="false" style="height:46vh;flex:none;font:11px var(--mono)">' + esc(JSON.stringify(cleanCircuit(c), null, 1)) + '</textarea><p><button id="cJCheck">Vérifier</button> <button class="go" id="cJSave">Enregistrer comme circuit personnel</button></p><div id="cJMsg" class="mini"></div>');
  const parse = () => { try { return JSON.parse($('cJson').value); } catch (e) { $('cJMsg').innerHTML = '<span class="ko">JSON illisible : ' + esc(e.message) + '</span>'; return null; } };
  $('cJCheck').onclick = () => { const o = parse(); if (!o) return; const k = checkCircuit(o); $('cJMsg').innerHTML = k.ok ? '<span class="okc">✓ valide' + (k.info.length ? ' · ' + esc(k.info.join(' · ')) : '') + '</span>' : '<ul>' + k.errors.map(e => '<li class="ko">' + esc(e) + '</li>').join('') + '</ul>'; };
  $('cJSave').onclick = () => { const o = parse(); if (!o) return; const errs = addCircuit(o, 'enregistré'); if (errs.length) $('cJMsg').innerHTML = '<ul>' + errs.map(e => '<li class="ko">' + esc(e) + '</li>').join('') + '</ul>'; else $('modal').close(); };
}
const cirLearn = () => '<h4>Circuits : ce qui est réel</h4><ul><li>Chaque composant appelle le vrai moteur : encodeur, index, LLM, outils. Les valeurs qui circulent sur les liens sont les données réelles (texte, vecteur, passages, réponse).</li><li>Un lien relie une sortie à une entrée du même type (une Réponse peut servir de Texte). Une boucle doit passer par OUTILS et reste bornée par des limites (étapes, appels LLM, tokens).</li><li>Un composant non opérationnel (modèle non chargé, index vide ou d\'un autre encodeur) bloque l\'exécution : rien n\'est simulé.</li><li>La relecture rejoue la trace enregistrée, sans recalcul. L\'export de la trace contient la configuration, les versions, l\'empreinte de l\'index et la graine : de quoi refaire la même exécution.</li></ul>';

