/* =====================================================================
   ERREURS ET JOURNAL TECHNIQUE (4.80)
   Chargé AVANT le reste du script : une erreur qui stoppe le démarrage
   est donc quand même enregistrée et affichée.
   - capture : erreurs non gérées, promesses rejetées, console.error / console.warn
   - bouton « Journal » en bas à droite, avec compteur, ouvre le panneau
   - le panneau affiche les entrées horodatées, copie tout le texte
     (utile sur téléphone, sans ordinateur) et permet de vider le journal
   Rien n'est envoyé hors de la page.
   ===================================================================== */
var LOGS = {items: [], max: 300, errors: 0, ui: null, key: 'nexus.journal', prevErrors: 0};

/* Le journal est écrit dans localStorage à chaque entrée (écriture synchrone) :
   il survit à un plantage, à un rechargement et à la fermeture de l'onglet. */
function logSave() {
  try {
    localStorage.setItem(LOGS.key, JSON.stringify({items: LOGS.items.map(e => ({t: e.t.getTime(), level: e.level, source: e.source, message: e.message, stack: e.stack}))}));
  } catch (_) { /* stockage plein ou bloqué : le journal reste en mémoire */ }
}
function logRestore() {
  try {
    const raw = localStorage.getItem(LOGS.key);
    if (!raw) return;
    const saved = JSON.parse(raw);
    const prev = (saved.items || []).map(e => ({t: new Date(e.t), level: e.level, source: e.source, message: e.message, stack: e.stack}));
    if (!prev.length) return;
    LOGS.prevErrors = prev.filter(e => e.level === 'erreur').length;
    LOGS.errors = LOGS.prevErrors;
    LOGS.items = prev.concat([{t: new Date(), level: 'info', source: 'démarrage', message: '— nouvelle session —', stack: ''}]);
  } catch (_) { LOGS.items = []; }
}

function logEsc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c]);
}
function logStamp(d) {
  const p = n => String(n).padStart(2, '0');
  return p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}
function logPush(level, source, message, stack) {
  const entry = {t: new Date(), level, source: source || '', message: String(message == null ? '' : message), stack: stack ? String(stack) : ''};
  LOGS.items.push(entry);
  if (LOGS.items.length > LOGS.max) LOGS.items.splice(0, LOGS.items.length - LOGS.max);
  if (level === 'erreur') LOGS.errors++;
  logSave();
  logRefresh();
}
function logText() {
  return LOGS.items.map(e => '[' + logStamp(e.t) + '] ' + e.level.toUpperCase() + ' ' + (e.source ? '(' + e.source + ') ' : '') + e.message + (e.stack ? '\n' + e.stack : '')).join('\n');
}
function logDownload() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  const name = 'nexus-journal-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.txt';
  const blob = new Blob([logText() || '(journal vide)'], {type: 'text/plain;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function logBootInfo() {
  const nav = typeof navigator !== 'undefined' ? navigator : {};
  logPush('info', 'démarrage', 'page : ' + (typeof location !== 'undefined' ? location.protocol : '?') +
    ' · isolation cross-origin : ' + (typeof crossOriginIsolated !== 'undefined' ? crossOriginIsolated : '?') +
    ' · WebAssembly : ' + (typeof WebAssembly !== 'undefined' ? 'oui' : 'non') +
    ' · Worker : ' + (typeof Worker !== 'undefined' ? 'oui' : 'non') +
    ' · cœurs : ' + (nav.hardwareConcurrency || '?') + ' · navigateur : ' + (nav.userAgent || '?'));
}

/* --- capture ------------------------------------------------------- */
/* capture = true : reçoit aussi les erreurs de chargement de ressources (script, image, feuille de style). */
window.addEventListener('error', ev => {
  if (ev.target && ev.target !== window && ev.target.tagName) {
    const src = ev.target.src || ev.target.href || '';
    logPush('erreur', 'ressource ' + ev.target.tagName.toLowerCase(), 'chargement impossible : ' + (src || '(sans adresse)'));
    logAlert();
    return;
  }
  const where = ev.filename ? ev.filename.split('/').pop() + ':' + ev.lineno + ':' + ev.colno : '';
  logPush('erreur', where || 'script', ev.message || 'erreur inconnue', ev.error && ev.error.stack);
  logAlert();
}, true);

/* Les erreurs des workers (chargement des modèles) ne remontent pas à window : on les écoute sur chaque Worker créé. */
(function wrapWorker() {
  if (typeof Worker === 'undefined') return;
  const Orig = Worker;
  function LoggedWorker(url, opts) {
    const w = new Orig(url, opts);
    const name = 'worker ' + (String(url).split('/').pop() || String(url).slice(0, 40));
    logPush('info', 'worker', 'créé : ' + name);
    w.addEventListener('error', ev => {
      ev.preventDefault();
      logPush('erreur', name, (ev.message || 'erreur sans message') + (ev.filename ? ' (' + ev.filename.split('/').pop() + ':' + ev.lineno + ')' : ''));
      logAlert();
    });
    w.addEventListener('messageerror', () => { logPush('erreur', name, 'message illisible reçu du worker'); logAlert(); });
    return w;
  }
  LoggedWorker.prototype = Orig.prototype;
  window.Worker = LoggedWorker;
})();
window.addEventListener('unhandledrejection', ev => {
  const r = ev.reason;
  logPush('erreur', 'promesse', r && r.message ? r.message : String(r), r && r.stack);
  logAlert();
});
(function wrapConsole() {
  ['error', 'warn'].forEach(name => {
    const orig = console[name].bind(console);
    console[name] = function (...args) {
      try {
        const msg = args.map(a => a instanceof Error ? a.message : (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
        const stack = args.find(a => a instanceof Error && a.stack);
        logPush(name === 'error' ? 'erreur' : 'attention', 'console', msg, stack ? stack.stack : '');
        if (name === 'error') logAlert();
      } catch (_) { /* le journal ne doit jamais casser la page */ }
      orig(...args);
    };
  });
})();

/* --- interface ----------------------------------------------------- */
function logBuildUi() {
  if (LOGS.ui || !document.body) return;
  const style = document.createElement('style');
  style.textContent =
    '#logBtn{position:fixed;right:10px;bottom:10px;z-index:99999;font:600 12px system-ui,sans-serif;padding:7px 11px;border-radius:999px;border:1px solid #475569;background:#0f172a;color:#e2e8f0;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.35)}' +
    '#logBtn.err{border-color:#ef4444;background:#7f1d1d;color:#fff}' +
    '#logPanel{position:fixed;left:6px;right:6px;bottom:50px;max-height:60vh;z-index:99999;display:none;flex-direction:column;background:#0f172a;color:#e2e8f0;border:1px solid #475569;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.5);font:12px/1.4 ui-monospace,Menlo,Consolas,monospace}' +
    '#logPanel.open{display:flex}' +
    '#logPanel header{display:flex;gap:6px;align-items:center;padding:8px;border-bottom:1px solid #334155;font:600 13px system-ui,sans-serif}' +
    '#logPanel header span{flex:1}' +
    '#logPanel button{font:600 12px system-ui,sans-serif;padding:5px 9px;border-radius:6px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;cursor:pointer}' +
    '#logList{overflow:auto;padding:8px;white-space:pre-wrap;word-break:break-word}' +
    '.lg-erreur{color:#fca5a5}.lg-attention{color:#fde68a}.lg-info{color:#93c5fd}' +
    '.lg-stack{color:#94a3b8;font-size:11px;margin:0 0 6px 12px}';
  document.head.appendChild(style);

  const btn = document.createElement('button');
  btn.id = 'logBtn';
  btn.type = 'button';
  btn.textContent = 'Journal (0)';
  btn.onclick = () => panel.classList.toggle('open');

  const panel = document.createElement('div');
  panel.id = 'logPanel';
  panel.innerHTML =
    '<header><span>Journal technique · NEXUS ' + logEsc(logVersion()) + '</span>' +
    '<button type="button" id="logCopy">Copier</button>' +
    '<button type="button" id="logFile">Télécharger</button>' +
    '<button type="button" id="logClear">Vider</button>' +
    '<button type="button" id="logClose">Fermer</button></header>' +
    '<div id="logList"></div>';
  document.body.appendChild(panel);
  document.body.appendChild(btn);
  panel.querySelector('#logClose').onclick = () => panel.classList.remove('open');
  panel.querySelector('#logClear').onclick = () => {
    LOGS.items = []; LOGS.errors = 0; LOGS.prevErrors = 0;
    try { localStorage.removeItem(LOGS.key); } catch (_) { /* ignoré */ }
    logRefresh();
  };
  panel.querySelector('#logCopy').onclick = () => logCopy(panel.querySelector('#logCopy'));
  panel.querySelector('#logFile').onclick = () => logDownload();
  LOGS.ui = {btn, panel, list: panel.querySelector('#logList')};
  logRefresh();
}
function logVersion() {
  /* VERSION est déclaré plus loin dans le même script : on lit sans risque de TDZ. */
  try { return VERSION; } catch (_) { return ''; }
}
function logRefresh() {
  if (!LOGS.ui) return;
  const {btn, list} = LOGS.ui;
  btn.textContent = 'Journal (' + LOGS.items.length + ')';
  btn.classList.toggle('err', LOGS.errors > 0);
  list.innerHTML = LOGS.items.length ? LOGS.items.map(e =>
    '<div class="lg-' + e.level + '">[' + logStamp(e.t) + '] ' + logEsc(e.level.toUpperCase()) + ' · ' + logEsc(e.source) + '<br>' + logEsc(e.message) + '</div>' +
    (e.stack ? '<div class="lg-stack">' + logEsc(e.stack.split('\n').slice(0, 4).join('\n')) + '</div>' : '')
  ).join('') : '<div class="lg-info">Aucun événement.</div>';
}
function logAlert() {
  logBuildUi();
  if (LOGS.ui && !LOGS.ui.panel.classList.contains('open')) LOGS.ui.btn.classList.add('err');
}
function logCopy(button) {
  const text = logText() || '(journal vide)';
  const done = ok => { button.textContent = ok ? 'Copié' : 'Échec'; setTimeout(() => button.textContent = 'Copier', 1500); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => done(true), () => done(logCopyFallback(text)));
  } else done(logCopyFallback(text));
}
function logCopyFallback(text) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
  ta.remove();
  return ok;
}

/* --- démarrage ----------------------------------------------------- */
logRestore();
logBootInfo();
if (LOGS.prevErrors) logAlert();
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', logBuildUi);
else logBuildUi();
