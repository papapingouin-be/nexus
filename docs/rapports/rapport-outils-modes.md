# Rapport — modes d’outils NEXUS

## Fait

- La vue Outils identifie **MANUEL** comme un appel direct sans modèle, **LLM** comme un appel proposé dans la sortie du modèle et **ORCHESTRATEUR** comme un appel imposé par NEXUS à partir de l’outil et des arguments choisis.
- Le bouton ORCHESTRATEUR passe par `toolProcess`, le même schéma, la politique d’autorisation et la fonction locale que les autres appels. Il ne modifie pas l’activation LLM et ne détourne pas `toolsAfterRun` ni le composant OUTILS des circuits.
- Le mode est visible dans les journaux et la chaîne Inférence. Les animations existantes portent le nom du mode et ne partent qu’après le traitement réel d’une proposition et une exécution réussie.
- Chaque entrée du journal conserve les dix étapes demandées avec leur état et les textes exacts avant/après quand ils existent : outil disponible, outil proposé, instructions injectées, appel généré, analyse, validation, autorisation, exécution, résultat réinjecté et réponse finale. Une cause connue est attachée à l’étape en échec.
- Le résultat `tool` reste une convention interne NEXUS. Avant le worker et le gabarit SmolLM2, il est converti en message `user` annoté. Le garde-fou n’accepte ensuite que `system`, `user` et `assistant`.
- Le fichier construit est `dist/nexus-v4.3-outils.html`. Le numéro lu dans la source reste `4.1`, tel qu’il est dans la base ; aucun numéro de version n’a été changé.

## Non fait / limites

- **Aucune génération SmolLM2 n’a été exécutée** : ni modèle réel ni pack de test à poids aléatoires n’étaient disponibles. Le fichier `docs/outils/preuves/llm.json` déclare explicitement cette absence et ne contient aucun résultat inventé.
- L’interface n’a pas été ouverte dans un navigateur automatisable ici. Les captures n’ont donc pas été prises.
- Les tests locaux exercent le véritable parseur, validateur et exécuteur `toolProcess` avec la calculatrice déterministe. Ils ne valident pas le rendu navigateur, une autorisation interactive, ni la sortie d’un modèle.

## Vérifications exécutées

- `python3 build/build.py dist/nexus-v4.3-outils.html` : réussi ; fichier présent, 1 124 789 octets. SHA-256 : `b9964cad29241b10a87715ca9164e531c6c3c618c0bee8034e6dd985652944f7`.
- `node tests/outils/tool-modes.test.js` : réussi. MANUEL et ORCHESTRATEUR ont chacun exécuté la calculatrice NEXUS avec l’expression `(12 + 3) * 4`, résultat observé `60`. Le test vérifie aussi la trace des étapes et la conversion des rôles avant envoi.
- `node --check` sur les fichiers `src/js/*.js` : réussi.
- Comparaison GitHub de la branche finale avec `claude/project-thread-vyld3y` : aucun changement dans `dist/nexus-v4.1.html`, `dist/nexus-v4.2*.html` ou `versions/`.
- Aucun accès réseau externe n’a été utilisé. L’accès GitHub a servi uniquement à lire la base et publier la branche demandée.

## Fichiers et lignes modifiés

Les numéros ci-dessous sont ceux des fichiers finaux ; l’artefact HTML est généré en une ligne.

- `src/index.html` : 363, 386, 389–390, 474 — libellés de mode, bouton ORCHESTRATEUR, inclusion du module.
- `src/js/19-outils.js` : 140–172, 187–203, 213, 230–246, 256–263 — mode, étapes du traitement, journal, animations, réinjection et export.
- `src/js/27-modes-outils.js` : 1–58 — orchestrateur, trace structurée et normalisation des rôles.
- `src/js/04-worker-inference.js` : 420 — normalisation des messages avant envoi au worker.
- `src/js/20-circuits.js` : 53–57 — mode LLM et traçage du résultat réinjecté dans un circuit.
- `src/js/24-liaisons.js` : 25 — rafraîchissement de l’état du bouton ORCHESTRATEUR au changement de format.
- `tests/outils/tool-modes.test.js` : 1–61 — test local des modes réels disponibles et des rôles.
- `docs/outils/preuves/manuel.json` (1–93), `docs/outils/preuves/orchestrateur.json` (1–94), `docs/outils/preuves/llm.json` (1–13) : preuves par mode ; les deux premières proviennent des exécutions locales réelles, la troisième documente le non-test du modèle.
- `docs/rapports/rapport-outils-modes.md` : ce rapport.
- `dist/nexus-v4.3-outils.html` : artefact généré.

## Captures à faire

Captures absentes faute de navigateur disponible :

- `docs/rapports/captures/outils-manuel.png`
- `docs/rapports/captures/outils-llm.png`
- `docs/rapports/captures/outils-orchestrateur.png`
- `docs/rapports/captures/outils-journal-tracabilite.png`
