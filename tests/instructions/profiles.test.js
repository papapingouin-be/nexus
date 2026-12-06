'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const storage = new Map(), writes = [];
const context = {
  console, Date, Math, Object, Array, String, Number, RegExp, Error, Map, Set, JSON,
  localStorage: {getItem: key => storage.has(key) ? storage.get(key) : null, setItem: (key, value) => { writes.push(key); storage.set(key, value); }},
  document: {addEventListener: () => {}}, S: {loaded: null, phase: 'ready'}, worker: null,
  $: () => null, offeredTools: () => [], toolSystem: () => 'Consigne outils locale',
  tokenizeReq: undefined, confirm: () => true, esc: x => String(x), Blob, URL
};
vm.createContext(context);
const source = fs.readFileSync(path.join(root, 'src/js/28-instructions.js'), 'utf8');
vm.runInContext(source + `\nglobalThis.testApi = {activeProfile, profileFromImportedText, profileSystemText, composeSystemPrompt, mergeSystemMessages, estimateSystemTokens, profileExportData, profileStore};`, context);
const api = context.testApi;
assert.equal(api.activeProfile().name, 'Assistant neutre');
assert.ok(Object.values(api.activeProfile().fields).every(x => x === ''));
assert.deepEqual(writes, ['nexus.profiles']);
assert.deepEqual(Array.from(storage.keys()), ['nexus.profiles']);

const before = '# Merlin\nTu es Merlin, assistant de voyage.\nRéponds avec concision.\n';
const imported = api.profileFromImportedText('MERLIN.md', before);
assert.equal(imported.name, 'MERLIN');
assert.equal(imported.fields.role, before);
assert.equal(imported.enabled.role, true);
assert.equal(api.profileFromImportedText('MERLIN.txt', before).fields.role, before);
assert.equal(api.profileExportData(imported).format, 'nexus-profile');
const after = api.composeSystemPrompt(imported, null);
assert.equal(after, 'Profil actif : MERLIN\n\nRôle :\n' + before);
const toolPrompt = api.composeSystemPrompt(imported, 'Consigne outils locale');
const ragPassage = 'Passage RAG récupéré : gare de Lyon.';
const messages = api.mergeSystemMessages([
  {role: 'system', content: 'Consigne outils locale'},
  {role: 'system', content: 'Profil actif : ancien'},
  {role: 'user', content: 'Question\n\n' + ragPassage}
], toolPrompt);
assert.equal(messages.filter(m => m.role === 'system').length, 1);
assert.equal(messages[0].content, toolPrompt);
assert.equal(messages[1].role, 'user');
assert.match(messages[1].content, /Passage RAG récupéré/);
assert.equal(messages[0].content.includes(ragPassage), false);
assert.equal(api.estimateSystemTokens('12345678'), 2);

const doc = '# Texte exact avant / après — profil importé\n\nAvant — contenu intégral de `MERLIN.md` :\n\n```markdown\n' + before + '```\n\nAprès — contenu intégral du message `system` NEXUS :\n\n```text\n' + after + '```\n';
fs.writeFileSync(path.join(root, 'docs/rapports/exemple-message-systeme.md'), doc);
process.stdout.write('OK profil neutre vierge; import Markdown conservé tel quel; system unique; RAG maintenu en user; stockage limité à nexus.profiles.\n');
