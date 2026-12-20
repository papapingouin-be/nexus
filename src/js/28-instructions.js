/* =====================================================================
   PHASE 2 — profils d’instructions.
   Les profils ne touchent qu’à la clé nexus.profiles. Le contenu importé
   est conservé tel quel dans le champ Rôle ; aucun modèle n’est simulé.
   ===================================================================== */
const PROFILE_STORAGE_KEY = 'nexus.profiles';
const PROFILE_CATEGORIES = [
  {id: 'identity', label: 'Identité'},
  {id: 'role', label: 'Rôle'},
  {id: 'style', label: 'Style'},
  {id: 'rules', label: 'Limites'},
  {id: 'objectives', label: 'Objectifs'},
  {id: 'format', label: 'Format'}
];
const PROFILE_EMPTY_FIELDS = () => Object.fromEntries(PROFILE_CATEGORIES.map(c => [c.id, '']));
const PROFILE_EMPTY_SWITCHES = () => Object.fromEntries(PROFILE_CATEGORIES.map(c => [c.id, false]));
const makeNeutralProfile = () => ({id: 'assistant-neutre', name: 'Assistant neutre', fields: PROFILE_EMPTY_FIELDS(), enabled: PROFILE_EMPTY_SWITCHES()});
let profileStore = {version: 1, activeId: 'assistant-neutre', profiles: [makeNeutralProfile()]};
const profileTokenCache = new Map(), profileTokenPending = new Map();
const profileById = id => profileStore.profiles.find(p => p.id === id) || profileStore.profiles[0];
const activeProfile = () => profileById(profileStore.activeId);
function normalizeProfile(p) {
  const fields = PROFILE_EMPTY_FIELDS(), enabled = PROFILE_EMPTY_SWITCHES();
  for (const c of PROFILE_CATEGORIES) {
    if (typeof p?.fields?.[c.id] === 'string') fields[c.id] = p.fields[c.id];
    enabled[c.id] = p?.enabled?.[c.id] === true;
  }
  return {id: String(p?.id || 'profile-' + Date.now().toString(36)), name: String(p?.name || 'Nouveau profil'), fields, enabled};
}
function saveProfileStore() {
  try { localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profileStore)); return true; }
  catch (e) { console.error('Profils : enregistrement impossible', e); return false; }
}
function loadProfileStore() {
  let raw = null;
  try { raw = localStorage.getItem(PROFILE_STORAGE_KEY); }
  catch (e) { console.error('Profils : lecture impossible', e); return; }
  if (raw == null) { saveProfileStore(); return; }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.profiles)) throw Error('format de profils invalide');
    profileStore = {version: 1, activeId: String(parsed.activeId || ''), profiles: parsed.profiles.map(normalizeProfile)};
    if (!profileStore.profiles.length) profileStore.profiles = [makeNeutralProfile()];
    if (!profileStore.profiles.some(p => p.id === profileStore.activeId)) profileStore.activeId = profileStore.profiles[0].id;
  } catch (e) { console.error('Profils : données ignorées', e); }
}
function profileFromImportedText(filename, exactText) {
  const name = String(filename || 'Profil').replace(/\.(txt|md)$/i, '') || 'Profil importé';
  const fields = PROFILE_EMPTY_FIELDS(), enabled = PROFILE_EMPTY_SWITCHES();
  fields.role = String(exactText); enabled.role = true;
  return {id: 'profile-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), name, fields, enabled};
}
function profileSystemText(profile = activeProfile()) {
  if (!profile) return '';
  const parts = PROFILE_CATEGORIES.filter(c => profile.enabled[c.id] && profile.fields[c.id] !== '')
    .map(c => c.label + ' :\n' + profile.fields[c.id]);
  return parts.length ? 'Profil actif : ' + profile.name + '\n\n' + parts.join('\n\n') : '';
}
function composeSystemPrompt(profile = activeProfile(), toolInstructions = null) {
  return [profileSystemText(profile), toolInstructions || ''].filter(Boolean).join('\n\n') || null;
}
function buildSystemPrompt(toolsActive = offeredTools().length > 0) {
  return composeSystemPrompt(activeProfile(), toolsActive ? toolSystem() : null);
}
function isManagedSystemText(text) {
  return text.startsWith('Profil actif : ') || text.startsWith('You are a helpful assistant. You can call tools.');
}
function mergeSystemMessages(messages, systemText) {
  const prior = messages.filter(m => m.role === 'system').map(m => String(m.content ?? ''));
  const extras = prior.filter(t => t && !isManagedSystemText(t) && !(systemText && (systemText.includes(t) || t.includes(systemText))));
  const content = [...extras, systemText].filter(Boolean).join('\n\n');
  const rest = messages.filter(m => m.role !== 'system');
  return content ? [{role: 'system', content}, ...rest] : rest;
}
function profileExportData(profile) { return {format: 'nexus-profile', version: 1, profile}; }
function estimateSystemTokens(text) { return Math.ceil([...String(text)].length / 4); }
function renderSystemTokenCount(text) {
  const out = $('insSysTokens'); if (!out) return;
  if (!text) { out.textContent = 'aucun message system'; out.title = 'Le profil actif et les outils ne produisent aucun contenu system.'; return; }
  const estimate = estimateSystemTokens(text), key = String(S.loaded || '') + '\u0000' + text;
  out.textContent = estimate + ' tokens · EST'; out.title = 'Estimation · longueur du contenu system / 4, arrondie au supérieur.';
  if (!S.loaded || !worker || S.phase !== 'ready' || typeof tokenizeReq !== 'function') return;
  if (profileTokenCache.has(key)) {
    const n = profileTokenCache.get(key); out.textContent = n + ' tokens · OBS'; out.title = 'OBS · nombre d’IDs renvoyés par le tokenizer du modèle chargé pour le contenu system.'; return;
  }
  if (profileTokenPending.has(key)) return;
  const task = tokenizeReq(text).then(result => {
    const n = result.ids.length; profileTokenCache.set(key, n);
    if (profileTokenCache.size > 100) profileTokenCache.delete(profileTokenCache.keys().next().value);
    if ($('insSysTokens') && buildSystemPrompt(offeredTools().length > 0) === text) {
      $('insSysTokens').textContent = n + ' tokens · OBS';
      $('insSysTokens').title = 'OBS · nombre d’IDs renvoyés par le tokenizer du modèle chargé pour le contenu system.';
    }
  }).catch(() => { /* l’EST reste affichée si le tokenizer ne répond pas */ })
    .finally(() => profileTokenPending.delete(key));
  profileTokenPending.set(key, task);
}
function renderInstructionProfileSummary() {
  const p = activeProfile(), enabled = PROFILE_CATEGORIES.filter(c => p.enabled[c.id] && p.fields[c.id] !== '').map(c => c.label);
  return '<div class="crow"><span class="cn"><b>' + esc(p.name) + '</b> · profil actif · ' + (enabled.length ? esc(enabled.join(', ')) : 'vide') + '</span><button type="button" class="ri" id="profileManage" title="Créer, modifier, importer ou exporter un profil d’instructions">⚙</button></div>';
}
function profileManagerMarkup(selectedId) {
  const options = profileStore.profiles.map(p => '<option value="' + esc(p.id) + '"' + (p.id === selectedId ? ' selected' : '') + '>' + esc(p.name) + (p.id === profileStore.activeId ? ' · actif' : '') + '</option>').join('');
  const fields = PROFILE_CATEGORIES.map(c => '<fieldset><legend><label><input type="checkbox" id="profileOn-' + c.id + '"> ' + c.label + '</label></legend><textarea id="profileField-' + c.id + '" rows="3" class="asmpre" aria-label="' + c.label + '"></textarea></fieldset>').join('');
  return '<p>Un profil ajoute du texte au message system unique. Les catégories désactivées sont omises. RAG reste dans le message user. Few-shot est non implémenté.</p>' +
    '<div class="crow"><label>Profil <select id="profileSelect">' + options + '</select></label><label>Nom <input id="profileName" type="text" maxlength="80"></label></div>' +
    '<div class="erow"><button id="profileNew" type="button">Créer</button><button id="profileSave" type="button">Enregistrer</button><button id="profileActivate" type="button">Activer</button><button id="profileDelete" type="button">Supprimer</button></div>' +
    fields + '<p><label>Importer TXT ou Markdown (.txt, .md, dont MERLIN.md) <input id="profileImport" type="file" accept=".txt,.md,text/plain,text/markdown"></label></p>' +
    '<p class="mini">Le fichier importé est conservé caractère pour caractère dans la catégorie Rôle. Exporter le profil sélectionné en JSON.</p>' +
    '<button id="profileExport" type="button">⇣ Exporter le profil</button><span id="profileStatus" class="mini"></span>';
}
function openInstructionProfiles() {
  const selected = profileById(profileStore.activeId);
  popup('Profils d’instructions', profileManagerMarkup(selected.id));
  const select = $('profileSelect');
  const refreshOptions = id => {
    select.innerHTML = profileStore.profiles.map(p => '<option value="' + esc(p.id) + '"' + (p.id === id ? ' selected' : '') + '>' + esc(p.name) + (p.id === profileStore.activeId ? ' · actif' : '') + '</option>').join('');
    select.value = id;
  };
  const fill = id => {
    const p = profileById(id); if (!p) return;
    $('profileName').value = p.name;
    for (const c of PROFILE_CATEGORIES) { $('profileField-' + c.id).value = p.fields[c.id]; $('profileOn-' + c.id).checked = p.enabled[c.id]; }
  };
  const status = text => { $('profileStatus').textContent = text; };
  select.onchange = () => fill(select.value);
  $('profileNew').onclick = () => {
    const p = {id: 'profile-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), name: 'Nouveau profil', fields: PROFILE_EMPTY_FIELDS(), enabled: PROFILE_EMPTY_SWITCHES()};
    profileStore.profiles.push(p);
    if (!saveProfileStore()) { profileStore.profiles.pop(); status('Échec d’écriture dans localStorage : le profil n’a pas été créé.'); return; }
    refreshOptions(p.id); fill(p.id); status('Profil créé.'); renderAll();
  };
  $('profileSave').onclick = () => {
    const p = profileById(select.value); if (!p) return;
    p.name = $('profileName').value.trim() || 'Nouveau profil';
    for (const c of PROFILE_CATEGORIES) { p.fields[c.id] = $('profileField-' + c.id).value; p.enabled[c.id] = $('profileOn-' + c.id).checked; }
    if (saveProfileStore()) { refreshOptions(p.id); status('Profil enregistré.'); renderAll(); }
    else status('Échec d’écriture dans localStorage : le profil n’a pas été enregistré.');
  };
  $('profileActivate').onclick = () => {
    if (!profileStore.profiles.some(p => p.id === select.value)) return;
    profileStore.activeId = select.value;
    if (saveProfileStore()) { refreshOptions(select.value); status('Profil activé pour les prochains runs.'); renderAll(); }
    else status('Échec d’écriture dans localStorage : aucun changement activé.');
  };
  $('profileDelete').onclick = () => {
    const p = profileById(select.value); if (!p || !confirm('Supprimer le profil « ' + p.name + ' » ?')) return;
    const previous = profileStore;
    profileStore = {version: previous.version, activeId: previous.activeId, profiles: previous.profiles.filter(x => x.id !== p.id)};
    if (!profileStore.profiles.length) profileStore.profiles = [makeNeutralProfile()];
    if (profileStore.activeId === p.id) profileStore.activeId = profileStore.profiles[0].id;
    const next = profileStore.activeId;
    if (!saveProfileStore()) { profileStore = previous; refreshOptions(p.id); fill(p.id); status('Échec d’écriture : suppression annulée.'); return; }
    refreshOptions(next); fill(next); status('Profil supprimé.'); renderAll();
  };
  $('profileExport').onclick = () => {
    const p = profileById(select.value); if (!p) return;
    const data = profileExportData(p);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], {type: 'application/json'}));
    a.download = 'nexus-profil-' + p.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-|-$/g, '').toLowerCase() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('profileImport').onchange = async e => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    if (!/\.(txt|md)$/i.test(file.name)) { status('Format refusé : choisir un fichier TXT ou Markdown.'); return; }
    try {
      const p = profileFromImportedText(file.name, await file.text());
      const previous = profileStore;
      profileStore = {version: previous.version, activeId: p.id, profiles: [...previous.profiles, p]};
      if (!saveProfileStore()) { profileStore = previous; status('Échec d’écriture : import annulé.'); return; }
      refreshOptions(p.id); fill(p.id); status('Fichier importé sans modification dans Rôle et profil activé.'); renderAll();
    } catch (err) { status('Import impossible : ' + err.message); }
  };
  fill(selected.id);
}
function initializeInstructionProfiles() {
  loadProfileStore();
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#profileManage')) { e.preventDefault(); openInstructionProfiles(); } });
}
initializeInstructionProfiles();
