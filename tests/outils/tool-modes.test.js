'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const src19 = fs.readFileSync(path.join(root, 'src/js/19-outils.js'), 'utf8');
const core = fs.readFileSync(path.join(root, 'src/js/01-coeur.js'), 'utf8');
const version = core.match(/const VERSION = '([^']+)'/)[1];
const src27 = fs.readFileSync(path.join(root, 'src/js/27-modes-outils.js'), 'utf8');
const helpers = src27.slice(0, src27.indexOf('/* Modes MANUEL')) + '\nglobalThis.testRoles = nexusToolMessages;';
const context = {
  console, Date, JSON, Math, Object, Array, String, Number, RegExp, Error, Map, Set,
  performance: {now: () => 1}, localStorage: {getItem: () => null, setItem: () => {}},
  S: {view: 'infer', phase: 'ready'}, R: null, VERSION: version,
  $: () => null, toolSync: () => {}, offeredTools: () => [], enabledTools: () => [],
  renderResTools: () => {}, renderResFlow: () => {}, log: () => {}, isBusy: () => false,
  esc: x => String(x), fmt: x => String(x), T: {obs: ''}, document: {querySelectorAll: () => []}
};
vm.createContext(context);
vm.runInContext(helpers + '\n' + src19 + `\nglobalThis.testApi = {toolProcess, toolMessage, TL, toolCfg, VERSION};`, context);
const api = context.testApi;
(async () => {
  const args = '{"expression":"(12 + 3) * 4"}';
  const proposal = '<tool_call>{"name": "calculator", "arguments": ' + args + '}</tool_call>';
  const manual = await api.toolProcess(proposal, 'manuel', null, {mode: 'MANUEL', inputText: args});
  assert.equal(manual.mode, 'MANUEL');
  assert.equal(manual.state, 'exécuté');
  assert.equal(manual.result.value, 60);
  assert.equal(manual.trace.find(x => x.stage === 'appel généré').status, 'non exécuté');
  assert.equal(manual.trace.find(x => x.stage === 'exécution').status, 'fait');
  assert.equal(manual.trace.find(x => x.stage === 'outil proposé').status, 'fait');

  const imposed = await api.toolProcess(proposal, 'orchestrateur', null, {mode: 'ORCHESTRATEUR', imposedBy: 'application', inputText: args});
  assert.equal(imposed.mode, 'ORCHESTRATEUR');
  assert.equal(imposed.state, 'exécuté');
  assert.equal(imposed.result.value, 60);
  assert.equal(imposed.trace.find(x => x.stage === 'outil proposé').status, 'fait');
  assert.equal(imposed.trace.find(x => x.stage === 'appel généré').status, 'fait');
  assert.equal(imposed.trace.find(x => x.stage === 'appel généré').cause, 'appel imposé par NEXUS');

  const mapped = context.testRoles([
    {role: 'system', content: 'system'}, {role: 'user', content: 'question'},
    {role: 'assistant', content: proposal}, {role: 'tool', content: api.toolMessage(manual)}
  ]);
  assert.deepEqual(Array.from(mapped, x => x.role), ['system', 'user', 'assistant', 'user']);
  assert.match(mapped[3].content, /convention interne, pas un rôle SmolLM2/);
  assert.deepEqual(Array.from(manual.trace, x => x.stage), [
    'outil disponible', 'outil proposé', 'instructions injectées', 'appel généré', 'analyse',
    'validation', 'autorisation', 'exécution', 'résultat réinjecté', 'réponse finale'
  ]);

  const proofs = path.join(root, 'docs/outils/preuves');
  fs.mkdirSync(proofs, {recursive: true});
  const base = {format: 'nexus-tool-proof', version: api.VERSION, created: new Date().toISOString(), htmlSha256: require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root, 'dist/nexus-v4.3-outils.html'))).digest('hex')};
  const write = (name, data) => fs.writeFileSync(path.join(proofs, name), JSON.stringify(data, null, 2) + '\n');
  write('manuel.json', {...base, mode: 'MANUEL', execution: 'fait', beforeExact: args, proposalExact: manual.text, afterExact: JSON.stringify(manual.result), reinjectedExact: null, trace: manual.trace});
  write('orchestrateur.json', {...base, mode: 'ORCHESTRATEUR', execution: 'fait', beforeExact: args, proposalExact: imposed.text, afterExact: JSON.stringify(imposed.result), reinjectedExact: null, imposedBy: 'application / NEXUS', trace: imposed.trace});
  write('llm.json', {...base, mode: 'LLM', execution: 'non exécuté', modelGeneration: 'non testée', reason: 'Modèle réel SmolLM2 et pack de test indisponibles dans cet environnement ; aucun appel ni résultat de génération n’a été simulé.', beforeExact: null, afterExact: null, trace: []});
  process.stdout.write('OK MANUEL: calculator réel -> 60; OK ORCHESTRATEUR: calculator réel -> 60; OK mapping des rôles SmolLM2; LLM non exécuté (modèle indisponible).\n');
})().catch(err => { console.error(err); process.exitCode = 1; });
