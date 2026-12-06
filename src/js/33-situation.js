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
let situHelp = false;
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
function renderSituation() {
  const box = $('situBox'); if (!box) return;
  const cur = situLevel(), busy = isBusy();
  const btn = n => {
    const ok = n <= 5, c = ok ? '#2fbf71' : '#e5484d', on = cur === n;
    return '<button type="button" data-situ="' + n + '"' + (busy ? ' disabled' : '') + ' title="' + (ok ? 'Appliquer la position ' + n + ' : ' + SITU_POS[n].label : 'Position non conforme') + '" style="width:30px;height:30px;padding:0;border-radius:50%;border:2px solid ' + c + ';background:' + (on ? c : 'transparent') + ';color:' + (on ? '#06111b' : c) + ';font-weight:700;box-shadow:' + (on ? '0 0 10px ' + c : 'none') + '">' + n + '</button>';
  };
  const help = '<button type="button" data-situhelp="1" title="Aide" style="width:26px;height:26px;padding:0;border-radius:50%;border:1px solid #6aa3c9;color:#6aa3c9">?</button>';
  const rows = Object.keys(SITU_POS).map(k => '<li><b>' + k + '</b> · ' + SITU_POS[k].label + '</li>').join('');
  const helpText = situHelp ? '<div class="mini" style="border:1px dashed #4a6a7a;border-radius:8px;padding:8px;margin:6px 0;color:#9fb8c6">Cliquer sur un numéro applique cette configuration. Vert 1 à 5 : position reconnue ; rouge 6 : position non conforme (combinaison hors recette). Positions :<ul style="margin:4px 0 0 16px;padding:0">' + rows + '</ul></div>' : '';
  box.innerHTML = '<div class="mini" style="margin:8px 0 4px;color:#9fb8c6">Situation</div>'
    + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">' + [1, 2, 3, 4, 5, 6].map(btn).join('') + help + '</div>'
    + '<div class="mini" style="margin-top:4px">' + (cur === 6 ? 'Position actuelle : non conforme' : 'Position actuelle : ' + cur + ' · ' + SITU_POS[cur].label) + '</div>' + helpText;
}
document.addEventListener('click', e => {
  const t = e.target;
  if (t.dataset && t.dataset.situ != null) { situApply(+t.dataset.situ); return; }
  if (t.dataset && t.dataset.situhelp != null) { situHelp = !situHelp; renderSituation(); }
});
