/* Les raccourcis réutilisent switchView et les contrôles du laboratoire. */
const NX_PAGES = {
  infer: ['cpu', 'Exécution', 'Suivre la demande, le contexte et la génération token par token.', 'history', 'docs'],
  history: ['reset', 'Historique et contexte', 'Comparer les échanges conservés aux messages inclus dans la prochaine demande.', 'memory', 'infer'],
  acquire: ['upload', 'Ressources locales', 'Choisir les fichiers des modèles et activer les lecteurs de documents.', 'docs', 'models'],
  docs: ['book', 'Mes documents', 'Importer des fichiers de tout type, lire leur contenu et les rendre disponibles aux modèles.', 'history', 'embed'],
  embedtext: ['vector', 'Embedding texte', 'Transformer un document en vecteurs mesurés, observer les dimensions et la proximité en 2D.', 'embed', 'vectors'],
  embed: ['vector', 'Découpage et indexation', 'Vérifier la source, la taille des passages et la collection de destination.', 'docs', 'vectors'],
  vectors: ['cube', 'Carte des vecteurs', 'Chaque point représente un passage. La recherche compare toutes les dimensions.', 'docs', 'sql'],
  sql: ['stack', 'Laboratoire SQL', 'Interroger une copie des données avec SQLite. Le RAG utilise son propre index.', 'vectors', 'docs'],
  memory: ['stack', 'Mémoires de l’IA', 'Observer ce qui reste entre deux conversations et ce qui revient dans le contexte.', 'history', 'infer'],
  tools: ['config', 'Outils locaux', 'Examiner les arguments, les autorisations et le résultat d’un appel JavaScript.', 'tools', 'circuits'],
  circuits: ['diagram', 'Circuits', 'Assembler plusieurs étapes et vérifier les entrées avant l’exécution.', 'tools', 'exercises'],
  exercises: ['flask', 'Exercices', 'Choisir une expérience et confronter une hypothèse aux mesures.', 'infer', 'scenarios'],
  scenarios: ['diagram', 'Scénarios', 'Rejouer les étapes d’un atelier à partir d’un fichier JSON de confiance.', 'exercises', 'models']
};
const NX_PATHS = {
  cube: '<path d="M12 2 2 7.5v9L12 22l10-5.5v-9L12 2Zm0 20V12L2 7.5M12 12l10-4.5M7 5l10 5"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  upload: '<path d="M12 16V3m-6 6 6-6 6 6M3 15v5h18v-5"/>'
};
function nxIcon(name) {
  return '<svg class="nxIcon" viewBox="0 0 24 24" aria-hidden="true">' +
    (NX_PATHS[name] || '<use href="#mm-i-' + name + '"></use>') + '</svg>';
}
function nxAddIcons(root) {
  root.querySelectorAll('[data-icon]').forEach(el => el.insertAdjacentHTML('afterbegin', nxIcon(el.dataset.icon)));
}
function nxJump(v) {
  if (navLocked()) return;
  switchView(v);
  const el = document.querySelector('main:not([hidden])');
  if (el) el.scrollTop = 0;
  if (isMobile()) { mobMenu(false); window.scrollTo(0, 0); }
}
function nxLink(v) {
  const b = document.querySelector('#modes [data-mode="' + v + '"]');
  return '<button data-nx-view="' + v + '">' + esc(b.textContent) + nxIcon('chev') + '</button>';
}
function renderAteliers() {
  const bar = $('nxRoute'), info = NX_PAGES[S.view];
  bar.hidden = !info;
  if (info && bar.dataset.page !== S.view) {
    const [icon, name, intro, ...links] = info;
    bar.dataset.page = S.view;
    bar.innerHTML = '<h1>' + nxIcon(icon) + name + '</h1><p>' + intro + '</p><div class="nxRow">' + links.map(nxLink).join('') + '</div>';
  }
  bar.querySelectorAll('[data-nx-view]').forEach(b => b.disabled = navLocked());
  if (S.view === 'infer') {
    if (!$('jumpCompute')) {
      bar.querySelector('.nxRow').insertAdjacentHTML('afterbegin', '<button id="situPill" data-situhelp="1" aria-haspopup="dialog">Situation de la recette</button><button id="jumpCompute" aria-controls="cpuBox">CPU et mémoire ↓</button>');
      $('jumpCompute').onclick = () => {
        const panel = $('cpuBox');
        if (isMobile()) mobFold(panel, false);
        panel.focus({preventScroll: true});
        panel.scrollIntoView({block: 'start'});
      };
    }
    renderSituation();
    $('historyShortcut').disabled = navLocked();
    $('historyShortcut').title = gen.history ? 'Historique actif' : 'Enregistrement en pause';
  }
}
function historyCopies() {
  try {
    const list = JSON.parse(localStorage.getItem('nexus.memo') || '[]');
    return Array.isArray(list) ? list.filter(x => Array.isArray(x?.msgs)) : [];
  } catch { return []; }
}
function renderHistoryPreview(next) {
  $('historyEnabled').checked = gen.history;
  $('historyEnabled').disabled = isBusy();
  $('historyHelp').textContent = !gen.history ? 'En pause. Les échanges existants restent ici, hors du prochain envoi.'
    : !histCfg.inject ? 'Enregistrement actif. L’injection est coupée pour tester une demande indépendante.'
    : harnessOn() && offeredTools().length ? 'Les appels avec outils écartent l’historique. Désélectionnez les outils pour le réintégrer.'
    : 'Décochez un message pour le garder ici sans l’envoyer. Le RAG peut ajouter des sources après cet historique.';
  $('historyN').textContent = next.length + ' message(s)';
  $('historyPreview').innerHTML = next.map(m => '<div class="nxBubble"><b>' + (m.role === 'user' ? 'Vous' : 'IA') + '</b>' + esc(m.content) + '</div>').join('') +
    '<div class="nxBubble nxPending"><b>Demande actuelle</b>' + esc($('prompt').value || 'À écrire dans Exécution') + '</div>';
  $('historyActual').disabled = !R?.sent || R.rag?.pending || !R.templ;
  const copies = historyCopies();
  $('historyArchive').innerHTML = copies.length ? copies.map((x, i) =>
    '<div class="nxRow"><span>' + esc(new Date(x.t).toLocaleString('fr-BE')) + ' · ' + x.msgs.length + ' messages</span><button data-recall="' + i + '">Reprendre</button><button data-forget="' + i + '">Supprimer</button></div>').reverse().join('') : 'Aucune copie enregistrée.';
}
function initAteliers() {
  document.querySelector('header').insertAdjacentHTML('afterend', '<div id="nxRoute" hidden></div>');
  nxAddIcons(document);
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-nx-view]');
    if (b) nxJump(b.dataset.nxView);
  });
  $('historyEnabled').onchange = e => { gen.history = e.target.checked; saveGen(); renderAll(); };
  $('historyActual').onclick = openActiveContext;
  $('historyArchive').onclick = e => {
    const b = e.target.closest('button');
    if (!b || isBusy()) return;
    const list = historyCopies();
    if (b.dataset.recall != null) {
      if (S.history.length && !confirm('Remplacer les échanges en cours par cette copie ?')) return;
      S.history = list[b.dataset.recall].msgs.filter(m => ['user','assistant'].includes(m.role) && typeof m.content === 'string').map(({role, content, off}) => ({role, content, off: !!off}));
      gen.history = true; saveGen(); lastInjN = null;
    } else {
      if (!confirm('Supprimer cette copie du navigateur ?')) return;
      list.splice(Number(b.dataset.forget), 1);
      try { localStorage.setItem('nexus.memo', JSON.stringify(list)); } catch { popup('Historique', '<p>Suppression impossible.</p>'); }
    }
    renderAll();
  };
  // Le graphique et l’inspecteur restent accessibles même sur un petit écran.
  const vec = $('viewVec'), source = $('vlSrcBox').parentElement;
  const guide = document.createElement('details');
  guide.className = 'nxExplain';
  guide.innerHTML = '<summary>Comprendre la projection et les distances</summary>';
  guide.append(source.firstElementChild);
  vec.append(guide);
  source.classList.add('nxVecSource');
  $('vlVecInfo').insertAdjacentHTML('afterend', '<div id="courseWeights"></div>');
  $('vlCanvas').setAttribute('aria-label', 'Projection des passages. Utilisez la liste pour sélectionner un point au clavier.');
  $('toolBox').insertAdjacentHTML('beforeend', '<div class="nxRow">' + nxLink('docs') + nxLink('sql') + '</div>');
  window.NXAteliers = true;
  renderAteliers();
}
initAteliers();
