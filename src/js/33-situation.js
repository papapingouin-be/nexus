/* =====================================================================
   INDICATEUR DE SITUATION (4.27) — cinq positions de la recette, lisibles d'un coup d'œil.
   1 à 5 en vert, 6 en rouge (position non conforme). Un clic sur une position applique
   la configuration correspondante (harnais, historique, RAG, outils) via les réglages existants.
   ===================================================================== */
const SITU_POS = {
  1: {label: 'LLM direct + système natif', harness: false, hist: false, rag: false, tools: false},
  2: {label: 'LLM + historique, harnais OFF', harness: false, hist: true, rag: false, tools: false},
  3: {label: 'Harnais ON + historique (RAG et outils OFF)', harness: true, hist: true, rag: false, tools: false},
  4: {label: 'Harnais ON, historique OFF (RAG et outils OFF)', harness: true, hist: false, rag: false, tools: false},
  5: {label: 'Harnais ON, historique OFF, RAG et outils ON', harness: true, hist: false, rag: true, tools: true},
};
const situState = () => ({harness: harnessOn(), hist: !!gen.history, rag: ragOn(), tools: offeredTools().length > 0});
function situLevel() {
  const s = situState();
  if (!s.harness) return s.hist ? 2 : 1;          /* harnais OFF : RAG et outils ne sont pas utilisés */
  if (s.hist) return s.rag || s.tools ? 6 : 3;     /* historique ON + RAG/outils : combinaison non testable en 4.26 */
  if (s.rag && s.tools) return 5;
  if (!s.rag && !s.tools) return 4;
  return 6;
}
function situApply(n) {
  if (isBusy()) { hint('Attendez la fin du traitement en cours.', 'warn'); return; }
  const p = SITU_POS[n];
  if (!p) { hint('Position non conforme : choisir une position de 1 à 5.', 'warn'); return; }
  const withRag = p.rag ? X.cols.filter(c => colChunks(c.id).length) : [];
  if (p.rag && !withRag.length) { hint('Position ' + n + ' : aucune collection indexée. Importer un index dans « Base vectorielle » d\'abord.', 'err'); return; }
  const withTools = p.tools ? enabledTools() : [];
  if (p.tools && !withTools.length) { hint('Position ' + n + ' : aucun outil autorisé (vue Outils).', 'err'); return; }
  setHarness(p.harness);
  if (!!gen.history !== p.hist) S.history = [];
  gen.history = p.hist; saveGen();
  RSEL = new Set(p.rag ? withRag.map(c => c.id) : []); saveRsel();
  toolCfg.use = {}; if (p.tools) withTools.forEach(t => toolCfg.use[t.name] = true); toolSync(); saveTools();
  renderAll();
  hint('Position ' + n + ' appliquée : ' + p.label + '.');
}
function situTable() {
  const cur = situLevel(), busy = isBusy();
  const link = n => {
    const k = n <= 5 ? '#2fbf71' : '#e5484d', on = cur === n;
    return '<button type="button" id="situ' + n + '" data-situ="' + n + '"' + (busy ? ' disabled' : '') + ' style="display:block;width:100%;text-align:left;margin:4px 0;padding:6px 8px;border-radius:6px;border:1px solid ' + k + ';background:' + (on ? k + '33' : 'transparent') + ';color:#e8f4fa;font:13px system-ui">'
      + '<b style="color:' + k + '">' + n + '</b> · ' + (n <= 5 ? SITU_POS[n].label : 'position non conforme (historique avec RAG ou outils)') + (on ? ' · actuelle' : '') + '</button>';
  };
  return '<p class="muted">Cliquer sur une position applique la configuration correspondante. La pastille de la colonne Paramètres indique la position actuelle.</p>' + [1, 2, 3, 4, 5, 6].map(link).join('');
}
let situOpen = false;
function situPopup() { situOpen = true; popup('Situation de la recette', situTable()); }
$('modal').addEventListener('close', () => { situOpen = false; });
function renderSituation() {
  const box = $('situBox'); if (!box) return;
  const cur = situLevel();
  const ok = cur <= 5, c = ok ? '#2fbf71' : '#e5484d';
  const pill = '<span id="situPill" data-situhelp="1" role="button" tabindex="0" title="Position actuelle : cliquer pour voir la situation" style="cursor:pointer;display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;border:2px solid ' + c + ';background:' + c + ';color:#06111b;font-weight:700;box-shadow:0 0 10px ' + c + '">' + cur + '</span>';
  const help = '<button type="button" id="situHelpBtn" data-situhelp="1" title="Aide et sélection" style="width:26px;height:26px;padding:0;border-radius:50%;border:1px solid #6aa3c9;color:#6aa3c9">?</button>';
  box.innerHTML = '<div style="display:flex;gap:8px;align-items:center;margin:8px 0 4px"><span class="mini" style="color:#9fb8c6">Situation</span>' + pill + help + '</div>';
  if (situOpen && $('modal').open) $('modalBody').innerHTML = '<h3>Situation de la recette</h3>' + situTable();
}
document.addEventListener('click', e => {
  const t = e.target;
  if (t.dataset && t.dataset.situ != null) { situApply(+t.dataset.situ); return; }
  if (t.dataset && t.dataset.situhelp != null) { situPopup(); return; }
  if (t.closest && t.closest('#prefsBox')) setTimeout(renderSituation, 0);
});
document.addEventListener('change', () => setTimeout(renderSituation, 0));
/* 4.50 · le chiffre de situation s'ouvre comme le bouton ? (clavier : Entrée ou Espace) */
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.id === 'situPill') { e.preventDefault(); situPopup(); } });
