
const TOOL_TRACE_STAGES = ['outil disponible', 'outil proposé', 'instructions injectées', 'appel généré', 'analyse', 'validation', 'autorisation', 'exécution', 'résultat réinjecté', 'réponse finale'];
function toolTraceInit(mode, text, opts = {}) {
  const trace = TOOL_TRACE_STAGES.map(stage => ({stage, status: 'non exécuté', avant: null, après: null, cause: mode === 'LLM' ? 'étape en attente du résultat réel' : 'non requis pour ce mode'}));
  const set = (stage, status, before, after, cause) => {
    const e = trace.find(x => x.stage === stage); if (!e) return;
    e.status = status; e.avant = before ?? null; e.après = after ?? null; e.cause = cause ?? null;
  };
  if (mode === 'LLM') {
    const instructions = opts.instructions ?? null;
    set('instructions injectées', instructions ? 'fait' : 'echec', null, instructions, instructions ? null : 'consigne système absente du run');
  }
  if (mode === 'MANUEL') set('outil proposé', 'fait', opts.inputText ?? text, text);
  if (mode === 'ORCHESTRATEUR') set('outil proposé', 'fait', opts.inputText ?? text, text, 'proposition construite et imposée par NEXUS');
  return trace;
}
function toolTraceSet(call, stage, status, before = null, after = null, cause = null) {
  if (!call.trace) call.trace = toolTraceInit(call.mode || 'LLM', call.text || '');
  const step = call.trace.find(x => x.stage === stage); if (!step) return;
  step.status = status; step.avant = before ?? null; step.après = after ?? null; step.cause = cause;
}
function nexusToolMessages(messages) {
  const mapped = messages.map(m => m.role === 'tool'
    ? {role: 'user', content: '[Résultat d’outil NEXUS — convention interne, pas un rôle SmolLM2]\n' + m.content}
    : m);
  const allowed = new Set(['system', 'user', 'assistant']);
  const invalid = mapped.find(m => !allowed.has(m.role));
  if (invalid) throw Error('Rôle de conversation non pris en charge par le gabarit SmolLM2 : ' + invalid.role);
  return mapped;
}

/* Modes MANUEL, LLM et ORCHESTRATEUR. L'ORCHESTRATEUR impose une proposition côté application
   à partir du sélecteur et des arguments JSON ; il ne désactive ni ne remplace le chemin LLM. */
function renderToolModes() {
  const b = $('tOrchestrate'); if (!b) return;
  b.disabled = false;
  b.title = $('tMode').value === 'args'
    ? 'ORCHESTRATEUR · NEXUS impose cet appel à partir de l’outil et des arguments choisis'
    : 'ORCHESTRATEUR · NEXUS impose l’appel <tool_call> trouvé dans le texte saisi ; le modèle n’est pas consulté';
}
async function toolOrchestrate() {
  /* Arguments JSON : NEXUS construit l'appel. Texte : NEXUS impose l'appel <tool_call> trouvé dans le texte saisi.
     Dans les deux cas, le modèle n'est pas consulté : l'appel est marqué ORCHESTRATEUR dans la trace. */
  const argsMode = $('tMode').value === 'args';
  const text = argsMode
    ? '<tool_call>{"name": ' + JSON.stringify($('tTool').value) + ', "arguments": ' + $('tArgs').value + '}</tool_call>'
    : $('tArgs').value;
  if (!parseToolCall(text).found) {
    tHint('ORCHESTRATEUR : aucun appel <tool_call> dans le texte saisi. Aucun appel n’a été exécuté.', 'warn');
    return;
  }
  const imposedBy = argsMode ? 'application (arguments JSON)' : 'application (appel trouvé dans le texte ; le modèle n’est pas consulté)';
  const c = await toolProcess(text, 'orchestrateur', null, {mode: 'ORCHESTRATEUR', imposedBy});
  if (parseToolCall(text).found && gen.anim && c.state === 'exécuté') fly('ORCHESTRATEUR · ' + callText(c).slice(0, 16), 'output', 'capBox', 'cap', 450);
  tHint('ORCHESTRATEUR · appel n°' + c.n + ' : ' + c.state + (c.error ? ' — ' + c.error : c.state === 'exécuté' ? ' → ' + JSON.stringify(c.result) : ''), c.state === 'exécuté' ? '' : 'err');
}
$('tOrchestrate').onclick = toolOrchestrate;
renderToolModes();

function toolTraceHtml(call) {
  const steps = (call.trace || []).map(x => '<li><b>' + esc(x.stage) + '</b> · ' + esc(x.status) + (x.cause ? ' · cause : ' + esc(x.cause) : '') + '<br><small>avant : ' + esc(x.avant == null ? '—' : typeof x.avant === 'string' ? x.avant : JSON.stringify(x.avant)) + '<br>après : ' + esc(x.après == null ? '—' : typeof x.après === 'string' ? x.après : JSON.stringify(x.après)) + '</small></li>').join('');
  return '<details><summary>Voir les étapes</summary><ol>' + steps + '</ol></details>';
}
