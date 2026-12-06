/* ===================================================================== 
   NEXUS 4.1 · phase 1 : cockpit d'inférence en 3 bandes / 5 cartes.
   Ce module ne fait que représenter des états RÉELS déjà tenus par le moteur
   (modèle chargé, collections, outils proposés, messages envoyés, historique).
   Les composants non implémentés sont grisés (◌) et n'ont aucune commande.
   ===================================================================== */
const NI_TIP = {
  ft: ['Fine-tuning', 'Ré-entraîner une partie des poids sur de nouveaux exemples : les connaissances entrent dans les paramètres. Le modèle chargé (version Instruct) a déjà été ajusté par ses auteurs ; NEXUS ne sait pas encore en faire.'],
  lora: ['Adaptateurs LoRA', 'Petites matrices ajoutées aux poids gelés, entraînées à part, chargeables à la demande. Elles modifient le calcul du modèle sans changer le fichier de base.'],
  rel: ['Base relationnelle', 'Tables et requêtes (SQL) : des faits structurés, récupérés par une requête exacte plutôt que par similarité.'],
  lex: ['Recherche lexicale', 'Recherche par mots (BM25, mots-clés) : complète la recherche vectorielle quand les termes exacts comptent (références, noms propres).'],
  graph: ['Graphe de connaissances', 'Entités reliées par des relations typées (GraphRAG) : récupération en suivant les liens.'],
  epi: ['Mémoire épisodique', 'Événements datés et contextualisés (une conversation, une expérience). Prévue dans l\'onglet Mémoire (phase 4).'],
  sem: ['Mémoire sémantique', 'Faits durables, indépendants de l\'événement où ils ont été appris, avec leur provenance. Prévue en phase 5.'],
  proc: ['Mémoire procédurale', 'Méthodes et étapes de résolution. Une procédure est une connaissance descriptive, pas un outil exécutable. Prévue en phase 6.'],
  mcp: ['Client MCP réel', 'Model Context Protocol : un client se connecte à des serveurs qui exposent des Tools, des Resources et des Prompts. NEXUS n\'a pas de client MCP : ses outils sont des fonctions JavaScript locales.'],
  api: ['API externes', 'Appels réseau vers des services. Non implémenté : NEXUS ne fait aucun appel réseau hors téléchargement explicite.'],
  code: ['Exécution de code', 'Faire exécuter du code produit par le modèle dans un bac à sable.'],
  web: ['Recherche Web', 'Interroger un moteur de recherche et injecter les résultats.'],
  sens: ['Capteurs', 'Lire des mesures physiques (température, tension…).'],
  act: ['Actionneurs', 'Agir sur le monde physique (relais, moteur…).'],
  prof: ['Profils de personnalité', 'Identité, rôle et style (ex. Merlin) : du texte d\'instruction, injecté sans vectorisation. Gestionnaire de profils prévu en phase 2.'],
  goal: ['Objectifs', 'But de la conversation donné au modèle dans les instructions. Prévu en phase 2.'],
  shot: ['Exemples few-shot', 'Paires question / réponse modèles placées avant la question, avec les rôles user et assistant. Prévu en phase 2.'],
  rules: ['Règles et autorisations', 'Contraintes de comportement écrites par l\'application. Prévu en phase 2 (aujourd\'hui : seule la consigne RAG existe).'],
  docin: ['Documents joints', 'Document injecté tel quel dans le contexte, sans recherche. Les documents indexés passent par la Mémoire IA (base vectorielle).'],
  img: ['Images', 'Entrée image : demande un modèle multimodal.'], aud: ['Audio', 'Entrée ou sortie audio : demande un modèle de parole.'], vid: ['Vidéo', 'Entrée vidéo : demande un modèle multimodal.'],
  struct: ['Données structurées', 'Sortie contrainte par un schéma (JSON). Aujourd\'hui seul l\'appel d\'outil produit du JSON.'],
  imgo: ['Images (sortie)', 'Génération d\'images : demande un autre type de modèle.'], acto: ['Actions externes', 'Déclencher une action hors de NEXUS à partir de la réponse.'],
  asm: ['Mémoires persistantes', 'Sources prévues pour l\'assembleur : épisodique, sémantique, procédurale (phases 4 à 6).'],
};
const ni = (k, label) => '<button type="button" class="ni" data-ni="' + k + '" title="Non implémenté : cliquer pour le concept">◌ ' + label + '</button>';
function niInfo(k) { const t = NI_TIP[k]; if (!t) return; popup(t[0], '<p><span class="nitag">Non implémenté</span></p><p>' + t[1] + '</p><p class="muted">Composant affiché pour situer le concept dans l\'architecture. Aucune commande, aucune animation.</p>'); }
const cdot_ = st => '<i class="cdot ' + st + '"></i>';
const ROLE_ORIG = (m, R_) => m.role === 'system' ? (R_ && m.content === R_.toolSys ? 'instructions NEXUS · profil et/ou outils' : 'instructions') :
  m.role === 'user' ? (R_ && R_.rag && R_.rag.used != null ? 'question + consigne RAG + passages récupérés' : 'question') :
  m.role === 'assistant' ? 'réponse précédente (historique ou chaîne d\'outils)' : m.role === 'tool' ? 'résultat d\'outil (rôle « tool » : convention NEXUS)' : '?';
function histState() { if (!gen.history) return 'off'; return offeredTools().length || !histCfg.inject ? 'skip' : 'on'; }
function renderCockpit() {
  const m = $('memTree'); if (!m) return;
  const busy = isBusy(), pk = typeof packById === 'function' ? packById(S.loaded) : null;
  /* ---------- MÉMOIRE IA ---------- */
  $('memParam').innerHTML = '<div class="crow">' + cdot_(S.loaded ? 'on' : 'in') + '<span class="cn">Modèle préentraîné · ' + (pk?.name || S.loaded ? '<code>' + esc(pk?.name || S.loaded) + '</code>' : '<span data-i18n>aucun modèle chargé</span>') + '</span>' +
    '<button type="button" class="ri" id="memArch" title="Architecture lue dans config.json et le graphe ONNX"' + (S.loaded ? '' : ' disabled') + '>ⓘ</button></div>' +
    '<div class="crow nirow">' + ni('ft', 'Fine-tuning') + ni('lora', 'LoRA') + '</div>';
  $('memNP').innerHTML = '<div class="crow nirow">' + ni('rel', 'Relationnelle') + ni('lex', 'Lexicale') + ni('graph', 'Graphe') + '</div>';
  $('memPers').innerHTML = '<div class="crow nirow">' + ni('epi', 'Épisodique') + ni('sem', 'Sémantique') + ni('proc', 'Procédurale') + '</div>';
  const hs = histState(), ctxN = (R && R.promptIds && R.promptIds.length) ? R.promptIds.length + (R.outIds ? R.outIds.length : 0) : 0;
  $('memWork').innerHTML = '<div class="crow">' + cdot_(ctxN ? 'on' : 'in') + '<span class="cn">Contexte actif · ' + (ctxN ? ctxN + ' / ' + (S.limit || '—') + ' <span>IDs</span> ' + T.obs : '<span>vide</span>') + '</span><button type="button" class="ri" id="memCtx" title="Inspecter le contexte actif">⌕</button></div>' +
    '<div class="crow">' + cdot_(hs === 'on' ? 'on' : 'in') + '<label class="cn"><input type="checkbox" id="memHist"' + (gen.history ? ' checked' : '') + (busy ? ' disabled' : '') + '> Historique actif · ' +
    (hs === 'on' ? (S.history.length ? S.history.length + ' <span>message(s)</span>' : '<span>aucun échange</span>') : hs === 'skip' ? '<span>non renvoyé (outils actifs ou injection désactivée)</span>' : '<span>désactivé</span>') + '</label></div>';
  /* ---------- CAPACITÉS EXTERNES ---------- */
  const used = offeredTools();
  $('capMcp').innerHTML = '<div class="crow">' + cdot_(used.length ? 'on' : 'in') + '<span class="cn">Simulation pédagogique · format d\'appel JSON</span><button type="button" class="ri" id="capSim" title="Ce que fait (et ne fait pas) la simulation">ⓘ</button></div>' +
    '<div class="crow nirow">' + ni('mcp', 'Client MCP réel · Tools · Resources · Prompts') + '</div>';
  $('capMore').innerHTML = ni('api', 'API') + ni('code', 'Code') + ni('web', 'Web') + ni('sens', 'Capteurs') + ni('act', 'Actionneurs');
  $('capMeta').textContent = used.length + ' proposé(s) au modèle';
  /* ---------- INSTRUCTIONS ---------- */
  const ron = ragOn(), sys = buildSystemPrompt(used.length > 0);
  $('insSys').innerHTML = '<div class="crow">' + cdot_(sys ? 'on' : 'in') + '<span class="cn">' + (sys ? 'profil et consigne active · ' + sys.length + ' <span>car. · contenu system</span>' : '<span>aucun message system NEXUS pour ce profil</span>') + '<br><small id="insSysTokens">' + (sys ? 'calcul du nombre de tokens…' : 'aucun message system') + '</small></span><button type="button" class="ri" id="insSysI" title="Texte exact du dernier message system envoyé">⌕</button></div>';
  $('insRules').innerHTML = '<div class="crow">' + cdot_(ron ? 'on' : 'in') + '<span class="cn">Contraintes · consigne RAG <span>(message user)</span></span><button type="button" class="ri" id="insRag" title="Réglages RAG : consigne, top-k, budget">⚙</button></div>' +
    '<div class="crow nirow">' + ni('rules', 'Autorisations') + '</div>';
  $('insFmt').innerHTML = '<div class="crow">' + cdot_(ron ? 'on' : 'in') + '<span class="cn">citer les sources [n] <span>(consigne RAG)</span></span></div>' +
    '<div class="crow">' + cdot_(sys ? 'on' : 'in') + '<span class="cn">appel d\'outil en JSON <span>(consigne des outils)</span></span></div>';
  $('insPerso').innerHTML = renderInstructionProfileSummary();
  $('insMore').innerHTML = ni('goal', 'Objectifs') + ni('shot', 'Few-shot');
  $('insMeta').textContent = 'gabarit : system · user · assistant · tool = convention NEXUS';
  renderSystemTokenCount(sys);
  /* ---------- ASSEMBLAGE ---------- */
  const src = [['ins', 'instructions', sys || ron ? 'on' : 'in'], ['mem', 'passages RAG', ron ? 'on' : 'in'], ['mem', 'historique', hs === 'on' ? 'on' : hs === 'skip' ? 'skip' : 'in'],
    ['cap', 'résultats d\'outils', used.length ? 'in' : 'in'], ['io', 'question', 'on']];
  const live = R && R.sent ? R.sent : null;
  if (live) { src[3][2] = live.some(x => x.role === 'tool') ? 'on' : 'in'; src[2][2] = live.some(x => x.role === 'assistant') && !live.some(x => x.role === 'tool') ? 'on' : src[2][2]; }
  $('asmSrc').innerHTML = src.map(([f, l, st]) => '<span class="asrc f-' + f + ' ' + st + '" title="' + (st === 'on' ? 'injecté' : st === 'skip' ? 'écarté : non renvoyé quand les outils sont actifs ou que l’injection est désactivée' : 'absent') + '">' + l + '</span>').join('') +
    ni('asm', 'mémoires persistantes') + '<span class="asum">' + (R && R.templCount ? '→ ' + R.templCount + ' <span>tokens après gabarit</span> ' + T.obs : '') + '</span>';
  /* ---------- ENTRÉE / SORTIE ---------- */
  $('inMods').innerHTML = '<span class="mod on">● Texte</span>' + ni('docin', 'Documents joints') + ni('img', 'Images') + ni('aud', 'Audio') + ni('vid', 'Vidéo');
  $('outMods').innerHTML = '<span class="mod on">● Texte</span><span class="mod ' + (used.length ? 'on' : 'in') + '" title="Le modèle peut proposer un appel d\'outil en JSON quand au moins un outil est proposé">' + (used.length ? '● ' : '○ ') + 'Appel d\'outil (JSON)</span>' +
    ni('struct', 'Données structurées') + ni('aud', 'Audio') + ni('imgo', 'Images') + ni('acto', 'Actions externes');
  /* ---------- gestionnaires ---------- */
  document.querySelectorAll('#viewInfer [data-ni]').forEach(b => b.onclick = e => { e.stopPropagation(); niInfo(b.dataset.ni); });
  const a = $('memArch'); if (a) a.onclick = () => $('btnArch').click();
  $('memCtx').onclick = openActiveContext; $('asmInfo').onclick = openActiveContext;
  $('memHist').onchange = e => { if (isBusy()) { e.target.checked = gen.history; return; } gen.history = e.target.checked; S.history = []; saveGen(); hint(gen.history ? 'Historique actif : les échanges précédents seront renvoyés (sauf avec RAG ou outils).' : 'Historique désactivé : chaque demande est indépendante.'); renderAll(); };
  $('capSim').onclick = () => popup('Outils : simulation pédagogique de MCP', '<p>Les 4 outils sont des <b>fonctions JavaScript locales</b>, réellement exécutées dans la page. Le modèle reçoit leur description (nom, paramètres) dans le message <code>system</code> unique, puis peut répondre par un appel au format JSON.</p><p>NEXUS analyse ce JSON, applique la règle d\'autorisation (vue Outils), exécute la fonction et renvoie le résultat selon la convention interne <code>tool</code>, puis relance la génération.</p><p><span class="nitag">Pas un serveur MCP</span> Aucun protocole MCP, aucun client, aucun serveur : seule la <i>forme</i> de l\'échange (description → appel → résultat) est imitée.</p>');
  $('insSysI').onclick = () => { const hasRun = !!(R && R.sent), sent = hasRun ? R.sent.find(m => m.role === 'system')?.content ?? null : null; const shown = sent ?? sys; const label = sent != null ? '<p>Texte exact du message system envoyé au dernier run :</p>' : hasRun ? '<p>Aucun message system n’a été envoyé au dernier run.</p>' : '<p>Aperçu calculé pour le prochain run ; ce texte n’a pas encore été envoyé :</p>'; popup('Message system exact', label + (shown ? '<pre class="asmpre">' + esc(shown) + '</pre>' : '') + '<p class="muted">Le message tool est une convention interne NEXUS. Les rôles du gabarit SmolLM2 restent system, user et assistant. Les passages et consignes RAG sont ajoutés au message user, jamais au system.</p>'); };
  $('insRag').onclick = openRag;
}
function openActiveContext() {
  if (!R || !R.sent) { popup('Contexte actif', '<p>Aucune génération pour l\'instant. Après ▶, cette fenêtre montre les messages réellement envoyés au modèle (rôle, origine, texte), puis le texte après gabarit et le nombre de tokens.</p>'); return; }
  const rows = R.sent.map((x, i) => '<tr><td>' + (i + 1) + '</td><td><code>' + esc(x.role) + '</code></td><td>' + esc(ROLE_ORIG(x, R)) + '</td><td>' + x.content.length + '</td><td><details><summary>texte</summary><pre class="asmpre">' + esc(x.content) + '</pre></details></td></tr>').join('');
  const ra = R.rag && R.rag.used != null ? '<p>RAG : ' + R.rag.used + ' / ' + R.rag.budget + ' <span>tokens de passages</span> ' + T.obs + ' · ' + (R.rag.cand || []).filter(c => c.state === 'injecté').length + ' <span>injecté(s)</span>, ' + (R.rag.cand || []).filter(c => c.state && c.state !== 'injecté').length + ' <span>écarté(s)</span> (détail : ⚙ RAG)</p>' : '';
  popup('Contexte actif · run n°' + R.no, '<p>Messages réellement envoyés au modèle ' + T.obs + ' :</p><table class="asmt"><tr><th>#</th><th>rôle</th><th>origine</th><th>car.</th><th></th></tr>' + rows + '</table>' + ra +
    (R.templ ? '<p>Après gabarit : ' + R.templCount + ' <span>tokens</span> ' + T.obs + ' · contexte ' + (R.promptIds?.length || 0) + ' + ' + (R.outIds?.length || 0) + ' / ' + (S.limit || '—') + ' <span>IDs</span></p><details><summary>texte après gabarit</summary><pre class="asmpre">' + esc(R.templ) + '</pre></details>' : '') +
    '<p class="muted">Le cache K/V (carte RAM) accélère l\'attention ; ce n\'est pas une source de connaissances. Les poids vont directement aux couches : ils ne passent pas par l\'assemblage.</p>');
}

/* ---------- IndexedDB ---------- */
function idbReq(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
function idbTx(stores, mode, fn) { return new Promise((res, rej) => { const tx = X.db.transaction(stores, mode); const out = fn(tx); tx.oncomplete = () => res(out); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || Error('transaction annulée')); }); }
async function idxEstimate() {
  try { const e = await navigator.storage?.estimate?.(); X.estimate = e ? {usage: e.usage, quota: e.quota} : null; } catch { X.estimate = null; }
  try { X.persisted = await navigator.storage?.persisted?.() ?? null; } catch { X.persisted = null; }
}
async function idxSaveMeta() { if (!X.persist) return; await idbTx(['meta'], 'readwrite', tx => { const st = tx.objectStore('meta'); st.put({k: 'encoder', v: X.meta.encoder}); st.put({k: 'chunking', v: X.meta.chunking}); }); }
function idxLog(t) { X.log.unshift(new Date().toLocaleTimeString('fr-BE') + ' · ' + t); if (X.log.length > 200) X.log.length = 200; log('Index · ' + t); }

/* ---------- Signature de l'encodeur : les vecteurs de deux encodeurs différents ne sont pas comparables ---------- */
function encSig() {
  if (!E.info) return null; const p = packById(E.info.pack);
  return {pack: p.id, name: p.name, weight: E.info.weight, dtype: E.info.dtype, sha: E.info.sha, dim: E.info.dim, pooling: 'mean', normalize: true, maxTokens: p.enc.maxTokens, prefixPassage: p.enc.prefix?.passage || '', prefixQuery: p.enc.prefix?.query || ''};
}
const sameSig = (a, b) => !!a && !!b && a.sha === b.sha && a.dim === b.dim && a.prefixPassage === b.prefixPassage && a.pooling === b.pooling && a.maxTokens === b.maxTokens;
function idxCompat() {
  if (!X.chunks.length) return {ok: true, empty: true};
  if (!E.info) return {ok: false, why: 'aucun encodeur chargé'};
  if (!sameSig(X.meta.encoder, encSig())) return {ok: false, why: 'index produit par ' + (X.meta.encoder ? X.meta.encoder.name + ' (' + X.meta.encoder.weight + ', ' + X.meta.encoder.sha.slice(0, 8) + '…)' : 'un encodeur inconnu') + ', encodeur chargé : ' + E.info.name + ' (' + E.info.weight + ', ' + E.info.sha.slice(0, 8) + '…). Réindexer ou charger le même encodeur.'};
  return {ok: true};
}

