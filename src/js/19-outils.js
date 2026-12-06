/* =====================================================================
   0.80 — OUTILS
   Fonctions JavaScript locales, déterministes et écrites dans NEXUS. Le modèle peut seulement PROPOSER un appel
   (texte <tool_call>{"name": …, "arguments": {…}}</tool_call>). NEXUS l'analyse, valide les arguments contre le
   schéma de l'outil, applique la politique d'autorisation, exécute la fonction, puis réinjecte le résultat (ou
   l'erreur) dans un message « tool » selon la convention interne NEXUS. Aucun code produit par le modèle n'est exécuté ; aucun accès réseau.
   ===================================================================== */
/* Calculatrice : analyseur à descente récursive (pas d'eval, pas de Function). */
function calcEval(src) {
  if (typeof src !== 'string') throw Error('expression : texte attendu');
  if (src.length > 200) throw Error('expression trop longue (' + src.length + ' > 200 caractères)');
  const toks = [], re = /(\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([A-Za-z_]\w*)|(\*\*|[-+*/%^(),])/y;
  for (let i = 0; i < src.length;) {
    if (/\s/.test(src[i])) { i++; continue; }
    re.lastIndex = i; const m = re.exec(src);
    if (!m) throw Error('caractère inattendu « ' + src[i] + ' » en position ' + i);
    toks.push(m[1] ? {t: 'n', v: parseFloat(m[1]), p: i} : m[2] ? {t: 'id', v: m[2], p: i} : {t: 'op', v: m[3] === '**' ? '^' : m[3], p: i});
    i = re.lastIndex;
  }
  if (!toks.length) throw Error('expression vide');
  const FN = {sqrt: [1, Math.sqrt], abs: [1, Math.abs], round: [1, Math.round], floor: [1, Math.floor], ceil: [1, Math.ceil], ln: [1, Math.log], log10: [1, Math.log10], min: [0, Math.min], max: [0, Math.max]};
  const CONST = {pi: Math.PI, e: Math.E};
  let k = 0, depth = 0;
  const peek = () => toks[k], next = () => toks[k++];
  const expect = v => { const t = next(); if (!t || t.v !== v) throw Error('« ' + v + ' » attendu' + (t ? ' en position ' + t.p : ' en fin d\'expression')); };
  const expr = () => { let v = term(); while (peek() && (peek().v === '+' || peek().v === '-')) { const o = next().v, w = term(); v = o === '+' ? v + w : v - w; } return v; };
  const term = () => { let v = unary(); while (peek() && ['*', '/', '%'].includes(peek().v)) { const t = next(), w = unary(); if ((t.v === '/' || t.v === '%') && w === 0) throw Error('division par zéro (position ' + t.p + ')'); v = t.v === '*' ? v * w : t.v === '/' ? v / w : v % w; } return v; };
  const unary = () => { if (peek() && (peek().v === '-' || peek().v === '+')) { const o = next().v, v = unary(); return o === '-' ? -v : v; } return power(); };
  const power = () => { const b = atom(); if (peek() && peek().v === '^') { next(); return Math.pow(b, unary()); } return b; };
  const atom = () => {
    const t = next(); if (!t) throw Error('expression incomplète');
    if (++depth > 40) throw Error('expression trop imbriquée');
    try {
      if (t.t === 'n') return t.v;
      if (t.v === '(') { const v = expr(); expect(')'); return v; }
      if (t.t === 'id') {
        const n = t.v.toLowerCase(); if (Object.hasOwn(CONST, n)) return CONST[n];
        const f = Object.hasOwn(FN, n) ? FN[n] : null; if (!f) throw Error('nom inconnu « ' + t.v + ' » (fonctions : ' + Object.keys(FN).join(', ') + ' ; constantes : pi, e)');
        expect('('); const args = [expr()]; while (peek() && peek().v === ',') { next(); args.push(expr()); } expect(')');
        if (f[0] && args.length !== f[0]) throw Error(n + ' attend ' + f[0] + ' argument(s), ' + args.length + ' reçu(s)');
        return f[1](...args);
      }
      throw Error('« ' + t.v + ' » inattendu en position ' + t.p);
    } finally { depth--; }
  };
  const v = expr();
  if (k < toks.length) throw Error('« ' + toks[k].v + ' » inattendu en position ' + toks[k].p);
  if (!Number.isFinite(v)) throw Error('résultat non fini (' + v + ')');
  return Number(v.toPrecision(12));
}
const UNITS = {
  longueur: {mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344},
  masse: {mg: 1e-6, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237},
  volume: {ml: 0.001, cl: 0.01, l: 1, m3: 1000, gal: 3.785411784},
  température: {C: null, F: null, K: null}};
const unitCat = u => Object.keys(UNITS).find(c => Object.hasOwn(UNITS[c], u));
function convertUnits({value, from, to}) {
  const cf = unitCat(from), ct = unitCat(to);
  if (cf !== ct) throw Error('unités incompatibles : ' + from + ' (' + cf + ') → ' + to + ' (' + ct + ')');
  let r;
  if (cf === 'température') { const k = from === 'C' ? value + 273.15 : from === 'F' ? (value - 32) * 5 / 9 + 273.15 : value; if (k < 0) throw Error('température sous le zéro absolu'); r = to === 'C' ? k - 273.15 : to === 'F' ? (k - 273.15) * 9 / 5 + 32 : k; }
  else r = value * UNITS[cf][from] / UNITS[cf][to];
  return {value: Number(r.toPrecision(10)), unit: to, category: cf};
}
function parseDay(s, field) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); const t = Date.UTC(+m[1], +m[2] - 1, +m[3]); const d = new Date(t);
  if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) throw Error(field + ' : date inexistante (' + s + ')');
  return t;
}
const allUnits = Object.values(UNITS).flatMap(o => Object.keys(o));
const TOOLS = [
  {name: 'calculator', title: 'Calculatrice', desc: 'Evaluate an arithmetic expression. Operators: + - * / % ^ and parentheses. Functions: sqrt, abs, round, floor, ceil, ln, log10, min, max. Constants: pi, e.',
    schema: {type: 'object', properties: {expression: {type: 'string', minLength: 1, maxLength: 200, description: 'arithmetic expression, e.g. (12 + 3) * 4'}}, required: ['expression'], additionalProperties: false},
    example: {expression: '(12 + 3) * 4'}, run: a => ({value: calcEval(a.expression)})},
  {name: 'convert_units', title: 'Conversion d\'unités', desc: 'Convert a value between units of the same kind: length (mm, cm, m, km, in, ft, yd, mi), mass (mg, g, kg, t, oz, lb), volume (ml, cl, l, m3, gal) or temperature (C, F, K).',
    schema: {type: 'object', properties: {value: {type: 'number', description: 'value to convert'}, from: {type: 'string', enum: allUnits}, to: {type: 'string', enum: allUnits}}, required: ['value', 'from', 'to'], additionalProperties: false},
    example: {value: 12, from: 'in', to: 'cm'}, run: convertUnits},
  {name: 'days_between', title: 'Jours entre deux dates', desc: 'Number of days from start date to end date (calendar days, UTC). Dates as YYYY-MM-DD.',
    schema: {type: 'object', properties: {start: {type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD'}, end: {type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'YYYY-MM-DD'}}, required: ['start', 'end'], additionalProperties: false},
    example: {start: '2026-01-01', end: '2026-12-04'}, run: a => ({days: Math.round((parseDay(a.end, 'end') - parseDay(a.start, 'start')) / 86400000)})},
  {name: 'text_stats', title: 'Statistiques de texte', desc: 'Count characters, words, sentences and lines of a text.',
    schema: {type: 'object', properties: {text: {type: 'string', maxLength: 5000}}, required: ['text'], additionalProperties: false},
    example: {text: 'A relay is a switch. It is operated by a coil.'},
    run: a => ({characters: [...a.text].length, words: a.text.split(/\s+/).filter(Boolean).length, sentences: a.text.split(/[.!?]+/).filter(x => x.trim()).length, lines: a.text.split('\n').length})}];
const toolByName = n => TOOLS.find(t => t.name === n);
/* Validation : sous-ensemble de JSON Schema (type, required, additionalProperties, enum, min/maxLength, pattern, minimum/maximum).
   Aucune conversion implicite : "12" n'est pas un nombre. */
function validateArgs(schema, a) {
  if (a === null || typeof a !== 'object' || Array.isArray(a)) return ['arguments : objet JSON attendu, ' + (Array.isArray(a) ? 'tableau' : a === null ? 'null' : typeof a) + ' reçu'];
  const errs = [];
  for (const r of schema.required || []) if (!(r in a)) errs.push('« ' + r + ' » manquant (obligatoire)');
  for (const [k, v] of Object.entries(a)) {
    const p = schema.properties[k];
    if (!p) { if (schema.additionalProperties === false) errs.push('« ' + k + ' » : argument inconnu'); continue; }
    const ty = Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v;
    const okType = p.type === 'integer' ? Number.isInteger(v) : p.type === 'number' ? ty === 'number' && Number.isFinite(v) : ty === p.type;
    if (!okType) { errs.push('« ' + k + ' » : ' + p.type + ' attendu, ' + ty + ' reçu (' + JSON.stringify(v).slice(0, 30) + ')'); continue; }
    if (p.enum && !p.enum.includes(v)) errs.push('« ' + k + ' » : valeur « ' + v + ' » hors liste (' + p.enum.join(', ') + ')');
    if (p.minLength != null && v.length < p.minLength) errs.push('« ' + k + ' » : au moins ' + p.minLength + ' caractère(s)');
    if (p.maxLength != null && v.length > p.maxLength) errs.push('« ' + k + ' » : ' + v.length + ' caractères > ' + p.maxLength);
    if (p.pattern && !new RegExp(p.pattern).test(v)) errs.push('« ' + k + ' » : format attendu ' + (p.description || p.pattern));
    if (p.minimum != null && v < p.minimum) errs.push('« ' + k + ' » : < ' + p.minimum);
    if (p.maximum != null && v > p.maximum) errs.push('« ' + k + ' » : > ' + p.maximum);
  }
  return errs;
}
/* Analyse d'une réponse : première balise <tool_call>…</tool_call>, contenu JSON {"name", "arguments"} (objet ou tableau). */
function parseToolCall(text) {
  const i = text.indexOf('<tool_call>');
  if (i < 0) return {found: false};
  const j = text.indexOf('</tool_call>', i);
  if (j < 0) return {found: true, raw: text.slice(i), error: 'balise <tool_call> non refermée (réponse tronquée ?)'};
  const raw = text.slice(i, j + 12), body = text.slice(i + 11, j).trim();
  let obj; try { obj = JSON.parse(body); } catch (e) { return {found: true, raw, error: 'JSON invalide : ' + e.message}; }
  let extra = 0; if (Array.isArray(obj)) { extra = obj.length - 1; obj = obj[0]; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {found: true, raw, error: 'objet {"name", "arguments"} attendu'};
  if (typeof obj.name !== 'string' || !obj.name) return {found: true, raw, error: 'champ « name » manquant'};
  let args = obj.arguments ?? obj.parameters ?? {};
  if (typeof args === 'string') { try { args = JSON.parse(args); } catch { return {found: true, raw, name: obj.name, error: 'arguments : chaîne JSON invalide'}; } }
  return {found: true, raw, name: obj.name, args, extra, more: text.indexOf('<tool_call>', j) > 0};
}
const DEFAULT_TOOLCFG = {on: false, max: 3, policy: {calculator: 'auto', convert_units: 'auto', days_between: 'auto', text_stats: 'ask'}};
let toolCfg = JSON.parse(JSON.stringify(DEFAULT_TOOLCFG));
try { const o = JSON.parse(localStorage.getItem('nexus.tools') || '{}'); Object.assign(toolCfg, o, {policy: {...DEFAULT_TOOLCFG.policy, ...(o.policy || {})}}); } catch {}
const saveTools = () => { try { localStorage.setItem('nexus.tools', JSON.stringify(toolCfg)); } catch {} };
const POLICY = {auto: 'exécuter sans demander', ask: 'demander à chaque appel', off: 'désactivé (jamais proposé ni exécuté)'};
const enabledTools = () => TOOLS.filter(t => toolCfg.policy[t.name] !== 'off');
if (!toolCfg.use) { toolCfg.use = {}; if (toolCfg.on) enabledTools().forEach(t => toolCfg.use[t.name] = true); }
toolSync();
/* Consigne système envoyée au LLM quand les outils sont actifs (anglais : SmolLM2 est anglophone). */
function toolSystem() {
  const list = (offeredTools().length ? offeredTools() : enabledTools()).map(t => ({name: t.name, description: t.desc, parameters: t.schema}));
  return 'You are a helpful assistant. You can call tools. To call a tool, reply with only:\n<tool_call>{"name": "TOOL_NAME", "arguments": {...}}</tool_call>\n' +
    'Then wait for the tool result, and use it to answer. If no tool is needed, answer normally.\nAvailable tools:\n<tools>\n' + JSON.stringify(list) + '\n</tools>';
}
const TL = {log: [], seq: 0, last: null, chain: null, pending: null};
const callText = c => c.name ? c.name + '(' + (c.args && typeof c.args === 'object' ? Object.entries(c.args).map(([k, v]) => k + '=' + JSON.stringify(v)).join(', ') : '…') + ')' : '?';
const resultText = c => c.state === 'exécuté' ? JSON.stringify(c.result) : c.error || c.state;
/* Chaîne complète pour une proposition (texte d'un modèle ou saisi à la main). Renvoie l'enregistrement de l'appel. */
async function toolProcess(text, origin, runNo = null, opts = {}) {
  const mode = opts.mode || (origin === 'modèle' ? 'LLM' : origin === 'orchestrateur' ? 'ORCHESTRATEUR' : 'MANUEL');
  const c = {n: ++TL.seq, origin, mode, runNo, t: new Date().toLocaleTimeString('fr-BE'), text, stage: 'proposition', state: null, trace: toolTraceInit(mode, text, opts), name: null, args: null, errors: [], result: null, error: null, ms: null, policy: null};
  const done = (state, error = null) => { c.state = state; if (error) { c.error = error; if (!c.trace?.some(x => x.status === 'echec')) toolTraceSet(c, ({analyse: 'analyse', validation: 'validation', autorisation: 'autorisation', exécution: 'exécution', résultat: 'résultat réinjecté'})[c.stage] || 'analyse', 'echec', c.text, null, error); } TL.last = c; TL.log.unshift(c); if (TL.log.length > 100) TL.log.length = 100; log(c.mode + ' · appel n°' + c.n + ' · ' + origin + ' · ' + callText(c) + ' · ' + state + (error ? ' · ' + error : '')); renderTools(); return c; };
  const p = parseToolCall(text); c.parse = p;
  if (!p.found) { c.stage = 'analyse'; if (origin === 'modèle') { const offered = offeredTools(); toolTraceSet(c, 'outil disponible', offered.length ? 'fait' : 'echec', offered.map(t => t.name).join(', ') || null, null, offered.length ? null : 'aucun outil proposé au modèle'); } toolTraceSet(c, 'outil proposé', 'non exécuté', text, null, 'aucune balise <tool_call> dans la réponse'); toolTraceSet(c, 'analyse', 'fait', text, 'Aucune balise <tool_call>'); toolTraceSet(c, 'appel généré', 'non exécuté', null, null, 'Aucune proposition d’outil dans la réponse'); return done('aucun appel'); }
  c.name = p.name || null; c.args = p.args ?? null; c.raw = p.raw;
  toolTraceSet(c, 'outil proposé', 'fait', opts.inputText ?? text, text, mode === 'ORCHESTRATEUR' ? 'proposition construite et imposée par NEXUS' : null);
  if (mode === 'LLM' || mode === 'ORCHESTRATEUR') toolTraceSet(c, 'appel généré', 'fait', mode === 'LLM' ? text : opts.imposedBy, p.raw, mode === 'ORCHESTRATEUR' ? 'appel imposé par NEXUS' : null);
  toolTraceSet(c, 'analyse', p.error ? 'echec' : 'fait', text, p.error ? null : JSON.stringify({name: p.name, arguments: p.args}), p.error || null);
  if (p.error) { c.stage = 'analyse'; return done('invalide', p.error); }
  if (opts.blocked) { c.stage = 'analyse'; toolTraceSet(c, 'exécution', 'echec', p.raw, null, opts.blocked); return done('non exécuté', opts.blocked); }
  const tool = toolByName(p.name);
  toolTraceSet(c, 'outil disponible', tool && toolCfg.policy[tool.name] !== 'off' ? 'fait' : 'echec', p.name, tool ? {name: tool.name, policy: toolCfg.policy[tool.name]} : null, tool ? (toolCfg.policy[tool.name] === 'off' ? 'outil désactivé par la politique' : null) : 'outil inconnu');
  if (!tool) { c.stage = 'analyse'; return done('invalide', 'outil inconnu « ' + p.name + ' » (outils : ' + enabledTools().map(t => t.name).join(', ') + ')'); }
  if (origin === 'modèle' && !offeredTools().includes(tool)) { c.stage = 'analyse'; toolTraceSet(c, 'outil disponible', 'echec', p.name, null, 'outil non proposé au modèle'); return done('refusé', 'outil non proposé au modèle (décoché dans Ressources du modèle)'); }
  c.stage = 'validation'; c.errors = validateArgs(tool.schema, p.args);
  toolTraceSet(c, 'validation', c.errors.length ? 'echec' : 'fait', p.args, c.errors.length ? c.errors : 'arguments conformes au schéma');
  if (c.errors.length) return done('invalide', 'arguments non conformes au schéma : ' + c.errors.join(' ; '));
  c.stage = 'autorisation'; c.policy = toolCfg.policy[tool.name];
  if (c.policy === 'off') { toolTraceSet(c, 'autorisation', 'echec', c.policy, null, 'outil désactivé par la politique'); return done('refusé', 'outil désactivé par la politique'); }
  if (c.policy === 'ask') {
    TL.pending = c; renderTools();
    const ok = await askToolPermission(c); TL.pending = null;
    c.decision = ok ? 'autorisé par l\'utilisateur' : 'refusé par l\'utilisateur';
    toolTraceSet(c, 'autorisation', ok ? 'fait' : 'echec', 'demande utilisateur', c.decision, ok ? null : 'appel refusé par l’utilisateur');
    if (!ok) return done('refusé', 'appel refusé par l\'utilisateur');
  } else { c.decision = 'autorisé (politique : exécuter sans demander)'; toolTraceSet(c, 'autorisation', 'fait', c.policy, c.decision); }
  c.stage = 'exécution';
  const t0 = performance.now();
  try { c.result = tool.run(p.args); c.ms = performance.now() - t0; toolTraceSet(c, 'exécution', 'fait', p.args, c.result); }
  catch (e) { c.ms = performance.now() - t0; toolTraceSet(c, 'exécution', 'echec', p.args, null, e.message); return done('erreur', 'erreur contrôlée de l\'outil : ' + e.message); }
  c.stage = 'résultat';
  return done('exécuté');
}
function askToolPermission(c) {
  return new Promise(res => {
    popup('Autoriser l\'appel d\'outil ?', '<p>' + (c.mode === 'LLM' ? 'Le modèle (run n°' + c.runNo + ') propose' : c.mode === 'ORCHESTRATEUR' ? 'NEXUS impose cet appel' : 'Proposition MANUELLE saisie directement') + ' :</p><pre>' + esc(callText(c)) + '</pre><p>Outil local et déterministe, sans accès réseau. Arguments validés par le schéma.</p><p><button class="go" id="tAllow">Autoriser cet appel</button> <button id="tDeny">Refuser</button></p>');
    let settled = false; const end = v => { if (settled) return; settled = true; $('modal').removeEventListener('close', onClose); if ($('modal').open) $('modal').close(); res(v); };
    const onClose = () => end(false);
    $('tAllow').onclick = () => end(true); $('tDeny').onclick = () => end(false); $('modal').addEventListener('close', onClose);
  });
}
/* Message réinjecté dans la conversation après un appel (résultat ou erreur contrôlée). */
const toolMessage = c => JSON.stringify(c.state === 'exécuté' ? {name: c.name, result: c.result} : {name: c.name, error: c.error});
/* Boucle d'inférence avec outils : après chaque run, on cherche une proposition d'appel. S'il y en a une et que la limite
   n'est pas atteinte, on exécute (ou on refuse) puis on relance le LLM avec le résultat. Sinon, la chaîne est terminée. */
async function toolsAfterRun() {
  if (!R || !R.tools || R.cmp || R.circuit) return;   // dans un circuit, la boucle est menée par le composant OUTILS
  const ch = R.chain; if (!ch) return;
  if (['arrêt', 'refus', 'erreur', 'arrêt forcé'].includes(R.end)) { const priorCall = [...ch.calls].reverse().find(x => x.state !== 'aucun appel'); if (priorCall) toolTraceSet(priorCall, 'réponse finale', 'echec', null, R.text || null, 'génération terminée par ' + R.end); ch.end = 'interrompue (' + R.end + ')'; renderToolLine(); return; }
  const run = R, prior = ch.calls.filter(x => x.state !== 'aucun appel').length;
  /* Limite de boucle : au-delà de toolCfg.max appels pour une même question, une nouvelle proposition est montrée mais pas exécutée. */
  const c = await toolProcess(run.text, 'modèle', run.no, {mode: 'LLM', instructions: run.toolSys || run.sent?.find(m => m.role === 'system')?.content || null, blocked: prior >= toolCfg.max ? 'limite de ' + toolCfg.max + ' appel(s) par question atteinte' : null});
  run.call = c; ch.calls.push(c);
  if (R !== run) return;
  if (c.state === 'aucun appel') { const priorCall = [...ch.calls].reverse().find(x => x !== c && x.state !== 'aucun appel'); if (priorCall) toolTraceSet(priorCall, 'réponse finale', 'fait', null, run.text); toolTraceSet(c, 'réponse finale', 'fait', null, run.text); ch.end = prior ? 'réponse finale après ' + prior + ' appel(s)' : 'aucun appel proposé'; renderToolLine(); renderAll(); return; }
  if (c.state === 'refusé' || c.state === 'non exécuté') { ch.end = 'arrêtée : ' + c.error; renderToolLine(); hint('Outils : ' + c.error + '. Chaîne arrêtée.', 'warn'); renderAll(); return; }
  const used = prior + 1;
  renderToolLine();
  if (gen.anim) { fly('LLM · ' + callText(c).slice(0, 20), 'output', 'capBox', 'cap', 450); later(() => fly('LLM · résultat · ' + resultText(c).slice(0, 16), 'capBox', 'tokBar', 'cap', 550), 500); }
  hint('Outil ' + c.name + ' : ' + c.state + ' → résultat réinjecté, nouvelle génération (' + used + '/' + toolCfg.max + ')…');
  c.reinj = true; toolTraceSet(c, 'résultat réinjecté', 'fait', null, toolMessage(c)); renderResFlow();
  const msgs = run.sent.concat([{role: 'assistant', content: run.text}, {role: 'tool', content: toolMessage(c)}]);
  const prefix = (run.chainPrefix || '') + run.text + '\n⚙ ' + callText(c) + ' → ' + resultText(c) + '\n';
  setTimeout(() => { if (R === run && S.phase === 'ready') startRun({messages: msgs, chain: ch, tools: true, prefix}); }, gen.anim ? 1100 : 50);
}
function renderToolLine() {
  const l = $('toolLine'); if (!l) return;
  const ch = R && R.chain;
  if (!ch) { l.hidden = true; return; }
  l.hidden = false;
  const calls = ch.calls.filter(c => c.state !== 'aucun appel');
  l.innerHTML = '<b>Outils</b> ' + T.obs + ' : ' + (calls.length ? calls.map(c => '<span class="tc ' + (c.state === 'exécuté' ? 'ok' : 'ko') + '">[' + esc(c.mode || c.origin) + '] ' + esc(callText(c)) + ' → ' + esc(resultText(c)).slice(0, 80) + ' · ' + esc(c.state) + '</span>').join(' ⟶ ') : (R.end && R.tEnd ? 'aucun appel proposé par le modèle' : 'en attente de la réponse…')) + (ch.end ? ' · <i>' + esc(ch.end) + '</i>' : '') + (ch.manual ? ' · <i>proposition initiale saisie à la main</i>' : '');
}
/* ----- Vue Outils ----- */
function tHint(text, cls = '') { const h = $('tHint'); if (!h) return; h.textContent = text; h.className = cls; h.title = text; }
function renderTools() {
  renderToolLine(); renderResTools(); renderResFlow();
  const tg = $('toolToggle'); if (tg) { tg.textContent = (toolCfg.on ? '● ' : '○ ') + 'Outils'; tg.classList.toggle('on', toolCfg.on); tg.disabled = isBusy(); tg.title = toolCfg.on ? 'Outils proposés au modèle (' + enabledTools().length + ') — cliquer pour désactiver' : 'Proposer les outils locaux au modèle'; }
  if (S.view !== 'tools') return;
  $('tCatMeta').textContent = enabledTools().length + ' / ' + TOOLS.length + ' autorisés';
  $('tList').innerHTML = '<table class="xt"><tr><th>outil</th><th>arguments (schéma)</th><th>politique</th></tr>' + TOOLS.map(t => '<tr><td title="' + esc(t.desc) + '"><b>' + t.name + '</b><br><span class="muted">' + esc(t.title) + '</span></td><td>' + Object.entries(t.schema.properties).map(([k, p]) => k + (t.schema.required.includes(k) ? '' : '?') + ' : ' + p.type + (p.enum ? ' ∈ {' + p.enum.length + '}' : '')).join('<br>') + '</td><td><select data-pol="' + t.name + '">' + Object.entries(POLICY).map(([k, v]) => '<option value="' + k + '" ' + (toolCfg.policy[t.name] === k ? 'selected' : '') + '>' + v + '</option>').join('') + '</select></td></tr>').join('') + '</table>';
  document.querySelectorAll('[data-pol]').forEach(s => s.onchange = () => { toolCfg.policy[s.dataset.pol] = s.value; toolSync(); saveTools(); renderAll(); });
  $('tMax').value = toolCfg.max; $('tOn').checked = toolCfg.on;
  $('tSys').textContent = toolSystem();
  const sel = $('tTool'); if (!sel.options.length) sel.innerHTML = TOOLS.map(t => '<option value="' + t.name + '">' + t.name + '</option>').join('');
  // Pipeline : appel en attente d'autorisation, sinon dernier appel
  const c = TL.pending || TL.last, st = (id, on, ok, big, note) => { const e = $(id); e.classList.toggle('done', on && ok); e.classList.toggle('bad', on && !ok); e.classList.toggle('idle', !on); e.querySelector('.big').textContent = big; e.querySelector('small').textContent = note; };
  const order = ['analyse', 'validation', 'autorisation', 'exécution', 'résultat'];
  const reached = s => c && (order.indexOf(c.stage) >= order.indexOf(s));
  if (!c) { ['tP', 'tA', 'tV', 'tAu', 'tE', 'tR'].forEach(id => st(id, false, false, '—', $(id).dataset.n)); $('tJob').textContent = 'aucun appel'; }
  else {
    st('tP', true, true, c.origin === 'modèle' ? 'run n°' + c.runNo : 'saisie', (c.text || '').slice(0, 90).replace(/\s+/g, ' '));
    st('tA', true, !!c.name && !(c.stage === 'analyse' && c.state !== 'exécuté'), c.state === 'aucun appel' ? 'aucun appel' : c.name || 'illisible', c.state === 'aucun appel' ? 'pas de balise <tool_call>' : c.stage === 'analyse' ? c.error : JSON.stringify(c.args).slice(0, 90));
    st('tV', reached('validation'), !c.errors.length, reached('validation') ? (c.errors.length ? c.errors.length + ' erreur(s)' : 'conforme') : '—', reached('validation') ? (c.errors.join(' ; ') || 'types, obligatoires, bornes, formats') : 'schéma de l\'outil');
    st('tAu', reached('autorisation'), c.state !== 'refusé', reached('autorisation') ? (c.state === 'refusé' ? 'refusé' : TL.pending === c ? 'en attente' : 'autorisé') : '—', reached('autorisation') ? (c.decision || c.error || POLICY[c.policy] || '') : 'politique de l\'outil');
    st('tE', reached('exécution'), c.state === 'exécuté', reached('exécution') ? (c.ms != null ? fmt(c.ms, 3) + ' ms' : '…') : '—', reached('exécution') ? (c.state === 'erreur' ? c.error : 'fonction locale ' + c.name + '()') : 'fonction JavaScript locale');
    st('tR', c.state === 'exécuté' || c.state === 'erreur' || c.state === 'invalide', c.state === 'exécuté', c.state === 'exécuté' ? JSON.stringify(c.result).slice(0, 40) : c.state === 'erreur' || c.state === 'invalide' ? 'erreur' : '—', c.state === 'exécuté' || c.state === 'erreur' || c.state === 'invalide' ? 'convention NEXUS « tool » : ' + toolMessage(c).slice(0, 80) : 'message réinjecté');
    $('tJob').textContent = (c.mode || c.origin) + ' · appel n°' + c.n + ' · ' + (c.state || (TL.pending === c ? 'en attente d\'autorisation' : c.stage)) + (c.error ? ' · cause : ' + c.error : '');
  }
  $('tLogMeta').textContent = TL.log.length + ' appel(s)';
  $('tLog').innerHTML = TL.log.length ? '<table class="xt"><tr><th>n°</th><th>mode</th><th>appel</th><th>état</th><th>résultat ou erreur</th><th>ms</th><th>étapes réelles</th></tr>' + TL.log.map(c => '<tr><td>' + c.n + '</td><td>' + (c.mode === 'LLM' ? 'LLM · run ' + c.runNo : esc(c.mode || c.origin)) + '</td><td title="' + esc(c.raw || c.text || '') + '">' + esc(callText(c)) + '</td><td>' + esc(c.state) + '</td><td title="' + esc(resultText(c)) + '">' + esc(resultText(c)) + '</td><td>' + (c.ms != null ? fmt(c.ms, 3) : '—') + '</td><td>' + toolTraceHtml(c) + '</td></tr>').join('') + '</table>' : '<p class="mini">Aucun appel. Essayer un outil à gauche, ou activer « Outils » dans la vue Inférence.</p>';
  $('tInject').disabled = !(TL.last && TL.last.origin === 'manuel' && ['exécuté', 'erreur', 'invalide'].includes(TL.last.state) && S.phase === 'ready');
  $('tInject').title = S.phase !== 'ready' ? 'Charger un LLM (Inférence) pour réinjecter' : 'Relancer le LLM avec cette proposition et son résultat (convention NEXUS « tool »)';
}
function toolExample() { const t = toolByName($('tTool').value); $('tArgs').value = $('tMode').value === 'args' ? JSON.stringify(t.example) : 'Let me compute this.\n<tool_call>{"name": "' + t.name + '", "arguments": ' + JSON.stringify(t.example) + '}</tool_call>'; }
async function toolTry() {
  const v = $('tArgs').value;
  const text = $('tMode').value === 'args' ? '<tool_call>{"name": ' + JSON.stringify($('tTool').value) + ', "arguments": ' + v + '}</tool_call>' : v;
  const c = await toolProcess(text, 'manuel', null, {mode: 'MANUEL'});
  if (parseToolCall(text).found && gen.anim && c.state === 'exécuté') fly('MANUEL · ' + callText(c).slice(0, 20), 'output', 'capBox', 'cap', 450);
  tHint('Appel n°' + c.n + ' : ' + c.state + (c.error ? ' — ' + c.error : c.state === 'exécuté' ? ' → ' + JSON.stringify(c.result) : ''), c.state === 'exécuté' ? '' : c.state === 'aucun appel' ? 'warn' : 'err');
}
/* Réinjection d'une proposition saisie à la main : le LLM reçoit la question de la vue Inférence, la proposition
   (comme réponse de l'assistant) et le résultat (message « tool »). Clairement marqué « saisi à la main ». */
function toolInject() {
  const c = TL.last; if (!c || c.origin !== 'manuel' || S.phase !== 'ready') return;
  const q = $('prompt').value.trim(); if (!q) { tHint('Écrire d\'abord une question dans la vue Inférence.', 'warn'); return; }
  const ch = {calls: [c], manual: true, end: null}; c.reinj = true;
  const sys = {role: 'system', content: toolSystem()};
  const msgs = [sys, {role: 'user', content: q}, {role: 'assistant', content: c.text}, {role: 'tool', content: toolMessage(c)}];
  toolTraceSet(c, 'instructions injectées', 'fait', null, sys.content);
  toolTraceSet(c, 'résultat réinjecté', 'fait', null, toolMessage(c));
  switchView('infer'); startRun({messages: msgs, chain: ch, tools: true, prefix: '[proposition saisie à la main] ' + c.text + '\n⚙ ' + callText(c) + ' → ' + resultText(c) + '\n'});
}
function exportToolLog() {
  const data = {format: 'nexus-tool-log', version: 1, nexus: VERSION, exported: new Date().toISOString(), policy: toolCfg, calls: TL.log.slice().reverse().map(c => ({n: c.n, origin: c.origin, run: c.runNo, mode: c.mode, time: c.t, trace: c.trace, failure: c.trace?.find(x => x.status === 'echec') || null, proposal: c.raw || c.text, name: c.name, arguments: c.args, state: c.state, errors: c.errors, decision: c.decision || null, result: c.result, error: c.error, ms: c.ms}))};
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], {type: 'application/json'})); a.download = 'nexus-outils-' + Date.now() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  tHint('Journal exporté (' + data.calls.length + ' appel(s)).');
}
const toolLearn = () => '<h4>Outils : ce qui se passe vraiment</h4><ol><li>NEXUS ajoute au prompt une <b>consigne système</b> qui décrit les outils (nom, rôle, schéma des arguments) et le format d\'appel.</li><li>Le modèle génère du texte, comme toujours. S\'il écrit <code>&lt;tool_call&gt;{…}&lt;/tool_call&gt;</code>, c\'est une <b>proposition</b>, rien de plus.</li><li>NEXUS analyse le JSON, <b>valide</b> les arguments contre le schéma, applique la <b>politique</b> (exécuter, demander, désactivé), puis <b>exécute</b> une fonction écrite dans NEXUS.</li><li>Le résultat (ou l\'erreur) reste un message « tool » selon la convention interne NEXUS. Avant le gabarit SmolLM2, il devient un message « user » annoté ; le modèle génère à nouveau. Le nombre d\'appels par question est limité.</li></ol><p>Le modèle n\'exécute rien lui-même et ne voit que du texte. Un petit modèle comme SmolLM2-135M n\'a pas été validé pour l\'appel d\'outils : il peut ne jamais en proposer, ou proposer un JSON invalide. NEXUS le montre au lieu de le cacher.</p>';

