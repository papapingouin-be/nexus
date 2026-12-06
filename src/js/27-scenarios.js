/* =====================================================================
   NEXUS 4.2 — scénarios d'interface réels, séquentiels et traçables.
   Les sélecteurs sont des identifiants DOM ; aucune valeur n'est simulée.
   ===================================================================== */
(() => {
  'use strict';
  const SCENARIOS_VERSION = '__NEXUS_VERSION__';
  const PREFIX = 'nexusScenario';
  const CSS = `
    #${PREFIX}Open{position:fixed;right:12px;bottom:72px;z-index:10001;background:#10293b;color:#e8f4fa;border:1px solid #36708a;border-radius:6px;padding:8px 12px;font:12px system-ui;cursor:pointer;box-shadow:0 3px 14px #0008}
    #${PREFIX}Dialog{width:min(720px,94vw);max-height:88vh;background:#0a1823;color:#e8f4fa;border:1px solid #36708a;border-radius:10px;padding:16px;box-shadow:0 12px 50px #000b;font:13px system-ui}
    #${PREFIX}Dialog::backdrop{background:#0009}
    #${PREFIX}Dialog h2{margin:0 0 10px;font-size:17px}
    #${PREFIX}Dialog p{color:#abc4d3;line-height:1.45}
    #${PREFIX}Dialog .scActions{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}
    #${PREFIX}Dialog button{background:#10293b;color:#e8f4fa;border:1px solid #36708a;border-radius:5px;padding:6px 10px;cursor:pointer}
    #${PREFIX}Dialog button:disabled{opacity:.5;cursor:default}
    #${PREFIX}Dialog textarea{box-sizing:border-box;width:100%;height:130px;background:#06111b;color:#d9eef8;border:1px solid #28516a;border-radius:5px;padding:8px;font:12px ui-monospace,monospace;white-space:pre;}
    #${PREFIX}Status{max-height:180px;overflow:auto;white-space:pre-wrap;background:#06111b;padding:8px;border-radius:5px;color:#bed3df}
  `;

  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.append(style);

  const openButton = document.createElement('button');
  openButton.id = PREFIX + 'Open';
  openButton.type = 'button';
  openButton.textContent = '▣ Scénarios';
  openButton.title = 'Charger et exécuter un scénario sur l’interface réelle';

  const dialog = document.createElement('dialog');
  dialog.id = PREFIX + 'Dialog';
  dialog.innerHTML = `
    <h2>Scénarios d’interface</h2>
    <p>Les étapes agissent sur les éléments réels de la page. Les onglets ouverts doivent rester sur la même origine. Un échec arrête la suite et laisse les étapes suivantes marquées « non exécuté ».</p>
    <div class="scActions">
      <label>Fichier JSON <input id="${PREFIX}File" type="file" accept=".json,application/json"></label>
      <button id="${PREFIX}Run" type="button" disabled>▶ Exécuter</button>
      <button id="${PREFIX}Close" type="button">Fermer</button>
    </div>
    <textarea id="${PREFIX}Source" spellcheck="false" aria-label="Contenu JSON du scénario" placeholder="Charger un fichier scénario JSON"></textarea>
    <pre id="${PREFIX}Status" aria-live="polite">Aucun scénario chargé.</pre>`;
  document.body.append(openButton, dialog);

  const $s = name => document.getElementById(PREFIX + name);
  let scenario = null;
  let proof = null;
  let activeTab = window;

  const exactText = el => {
    if (!el) return '';
    const view = el.ownerDocument.defaultView;
    if (el instanceof view.HTMLInputElement || el instanceof view.HTMLTextAreaElement || el instanceof view.HTMLSelectElement) return el.value;
    return el.textContent ?? '';
  };
  const visible = el => {
    if (!el) return false;
    const css = el.ownerDocument.defaultView.getComputedStyle(el);
    return !el.hidden && css.display !== 'none' && css.visibility !== 'hidden' && el.getClientRects().length > 0;
  };
  const byId = (tab, id) => {
    if (typeof id !== 'string' || !id.trim()) throw new Error('identifiant DOM manquant');
    const el = tab.document.getElementById(id);
    if (!el) throw new Error('élément introuvable : #' + id);
    return el;
  };
  const sha256 = async text => {
    if (!crypto?.subtle) throw new Error('Web Crypto indisponible : empreinte SHA-256 non calculée');
    const bytes = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, '0')).join('');
  };
  const emitProof = result => {
    proof = result;
    const json = JSON.stringify(result, null, 2);
    $s('Status').textContent = json;
    const blob = new Blob([json + '\n'], {type: 'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'nexus-scenario-preuve-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  function validateScenario(value) {
    if (!value || value.format !== 'nexus-scenario' || value.version !== 1 || !Array.isArray(value.steps) || !value.steps.length) {
      throw new Error('Format attendu : nexus-scenario, version 1, avec un tableau steps non vide.');
    }
    const allowed = new Set(['openTab', 'select', 'type', 'click', 'waitFor', 'readText', 'assertEquals', 'assertPresent']);
    for (const [i, step] of value.steps.entries()) {
      if (!step || !allowed.has(step.action)) throw new Error('Étape ' + (i + 1) + ' : action absente ou inconnue.');
      if (step.action !== 'openTab' && !step.id) throw new Error('Étape ' + (i + 1) + ' : id requis.');
      if (step.action === 'openTab' && typeof step.url !== 'string') throw new Error('Étape ' + (i + 1) + ' : url requise.');
    }
    return value;
  }

  async function waitForStep(tab, step) {
    const timeout = Math.min(Math.max(Number(step.timeoutMs) || 10000, 50), 120000);
    const end = Date.now() + timeout;
    let last = null;
    while (Date.now() <= end) {
      const el = tab.document.getElementById(step.id);
      last = el;
      const shown = visible(el);
      const state = step.state || 'visible';
      const ok = state === 'present' ? !!el
        : state === 'visible' ? shown
        : state === 'hidden' ? !shown
        : state === 'enabled' ? !!el && !el.disabled
        : state === 'text' ? !!el && exactText(el) === String(step.expected ?? '')
        : false;
      if (ok) return el;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    throw new Error('état « ' + (step.state || 'visible') + ' » non atteint pour #' + step.id + ' après ' + timeout + ' ms');
  }

  async function perform(tab, step, popup) {
    if (step.action === 'openTab') {
      const before = tab.document.body?.textContent ?? '';
      const dest = step.url === 'current' ? new URL(location.href) : new URL(step.url, location.href);
      if (dest.protocol !== location.protocol || dest.host !== location.host) throw new Error('URL refusée : la navigation doit rester sur la même origine et le même protocole.');
      if (!popup || popup.closed) throw new Error('Le navigateur a bloqué le nouvel onglet. Autorisez les fenêtres surgissantes pour NEXUS.');
      popup.location.href = dest.href;
      const until = Date.now() + Math.min(Math.max(Number(step.timeoutMs) || 20000, 1000), 120000);
      while (Date.now() < until) {
        try { if (popup.document.readyState === 'complete' && popup.document.body) return {tab: popup, beforeText: before, afterText: popup.document.body.textContent ?? ''}; }
        catch { throw new Error('lecture refusée : l’onglet cible a quitté la même origine'); }
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      throw new Error('chargement du nouvel onglet expiré');
    }

    let el = step.action === 'waitFor' ? tab.document.getElementById(step.id) : byId(tab, step.id);
    const beforeText = exactText(el);
    if (step.action === 'select') {
      if (step.value === undefined) {
        el.focus();
      } else {
        if (!(el instanceof tab.HTMLSelectElement)) throw new Error('#' + step.id + ' n’est pas une liste select');
        el.value = String(step.value);
        if (el.value !== String(step.value)) throw new Error('option indisponible : ' + String(step.value));
        el.dispatchEvent(new tab.Event('input', {bubbles: true}));
        el.dispatchEvent(new tab.Event('change', {bubbles: true}));
      }
    } else if (step.action === 'type') {
      if (el instanceof tab.HTMLInputElement || el instanceof tab.HTMLTextAreaElement) {
        el.value = String(step.text ?? '');
      } else if (el.isContentEditable) {
        el.textContent = String(step.text ?? '');
      } else throw new Error('#' + step.id + ' n’accepte pas de texte');
      el.dispatchEvent(new tab.InputEvent('input', {bubbles: true, inputType: 'insertText', data: String(step.text ?? '')}));
      el.dispatchEvent(new tab.Event('change', {bubbles: true}));
    } else if (step.action === 'click') {
      if (typeof el.click !== 'function' || el.disabled) throw new Error('#' + step.id + ' ne peut pas être cliqué');
      el.click();
    } else if (step.action === 'waitFor') {
      el = await waitForStep(tab, step);
    } else if (step.action === 'readText') {
      // lecture seule : la valeur conservée est exactement celle du DOM à cet instant.
    } else if (step.action === 'assertEquals') {
      if (beforeText !== String(step.expected ?? '')) throw new Error('égalité refusée : texte lu ' + JSON.stringify(beforeText) + ', attendu ' + JSON.stringify(String(step.expected ?? '')));
    } else if (step.action === 'assertPresent') {
      const expected = step.contains == null ? null : String(step.contains);
      if (expected !== null && !beforeText.includes(expected)) throw new Error('présence refusée : #' + step.id + ' ne contient pas ' + JSON.stringify(expected));
    }
    return {tab, beforeText, afterText: exactText(el)};
  }

  async function runScenario() {
    const run = $s('Run');
    run.disabled = true;
    $s('Status').textContent = 'Exécution réelle en cours…';
    // L’ouverture immédiate garde l’activation utilisateur et évite un résultat simulé.
    const popup = scenario.steps.some(step => step.action === 'openTab') ? window.open('about:blank', 'nexus-scenario-target') : null;
    let tab = window;
    const steps = scenario.steps.map((step, index) => ({index: index + 1, action: step.action, id: step.id ?? null, status: 'non exécuté', beforeText: null, afterText: null, cause: null}));
    let failed = false;
    for (let i = 0; i < scenario.steps.length; i++) {
      if (failed) continue;
      const item = steps[i];
      const step = scenario.steps[i];
      let before = '';
      try { before = step.action === 'openTab' ? (tab.document.body?.textContent ?? '') : exactText(tab.document.getElementById(step.id)); } catch {}
      try {
        const out = await perform(tab, step, popup);
        tab = out.tab;
        activeTab = tab;
        item.beforeText = out.beforeText;
        item.afterText = out.afterText;
        item.status = 'fait';
      } catch (error) {
        item.status = 'échec';
        item.beforeText = before;
        item.cause = String(error?.message || error);
        failed = true;
        try { item.afterText = item.id ? exactText(tab.document.getElementById(item.id)) : (tab.document.body?.textContent ?? ''); } catch {}
      }
    }
    let htmlSha256 = null;
    try { htmlSha256 = await sha256(tab.document.documentElement.outerHTML); }
    catch (error) { failed = true; if (!steps.some(s => s.status === 'échec')) steps.push({index: steps.length + 1, action: 'sha256', id: null, status: 'échec', beforeText: null, afterText: null, cause: String(error?.message || error)}); }
    const result = {
      format: 'nexus-scenario-proof', version: 1,
      timestamp: new Date().toISOString(),
      nexusVersion: {source: 'VERSION', value: SCENARIOS_VERSION},
      htmlSha256,
      browser: navigator.userAgent,
      scenario: scenario.name || 'Sans nom',
      status: failed ? 'échec' : 'fait',
      steps,
    };
    emitProof(result);
    run.disabled = false;
  }

  openButton.addEventListener('click', () => dialog.showModal());
  $s('Close').addEventListener('click', () => dialog.close());
  $s('File').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      scenario = validateScenario(JSON.parse(await file.text()));
      $s('Source').value = JSON.stringify(scenario, null, 2);
      $s('Run').disabled = false;
      $s('Status').textContent = 'Scénario chargé : ' + (scenario.name || 'Sans nom') + ' · ' + scenario.steps.length + ' étapes.';
    } catch (error) {
      scenario = null;
      $s('Run').disabled = true;
      $s('Status').textContent = 'Scénario refusé : ' + String(error?.message || error);
    }
  });
  $s('Source').addEventListener('input', () => {
    try {
      scenario = validateScenario(JSON.parse($s('Source').value));
      $s('Run').disabled = false;
    } catch { scenario = null; $s('Run').disabled = true; }
  });
  $s('Run').addEventListener('click', runScenario);
})();
