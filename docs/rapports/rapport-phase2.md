# Rapport — phase 2 « Instructions »

## Fait

- Gestionnaire de profils : création, modification, suppression et activation ; profil vierge par défaut « Assistant neutre ».
- Stockage limité à la clé `nexus.profiles`. Les autres clés de `localStorage` ne sont ni lues ni modifiées par ce module.
- Import `.txt` et `.md`, dont `MERLIN.md`. Le texte du fichier est conservé tel quel dans la catégorie Rôle. Export JSON du profil sélectionné.
- Catégories activables : identité, rôle, style, règles, objectifs et format.
- Le profil et l’éventuelle consigne d’outils sont fusionnés dans un seul message `system`. Les messages système déjà présents sont regroupés ; aucun rôle supplémentaire n’est créé.
- Le nombre de tokens du contenu system utilise le tokenizer du modèle chargé et affiche `OBS` quand il répond. Sans tokenizer disponible, l’interface affiche `EST`, calculé à partir du nombre de caractères Unicode divisé par 4 et arrondi au supérieur.
- L’inspection montre le texte system exact du dernier run. Avant tout run, elle indique explicitement qu’il s’agit d’un aperçu.
- Les passages et la consigne RAG restent dans le message `user`. Ils ne sont jamais ajoutés au texte system. Few-shot demeure grisé et sans fonction. Le résultat `tool` reste nommé comme une convention interne NEXUS.
- Le texte exact avant et après l’import de `MERLIN.md` est dans [exemple-message-systeme.md](exemple-message-systeme.md).

## Non fait et limites

- Aucun run de SmolLM2 n’a été exécuté dans cet environnement. Un pack de test à poids aléatoires n’était pas disponible ; même s’il l’était, il ne validerait pas le comportement de SmolLM2 réel.
- Le tokenizer réel et son affichage `OBS` n’ont pas pu être vérifiés avec un modèle chargé. Le calcul `EST` est couvert par le test local.
- L’interface et les contrôles du navigateur n’ont pas été ouverts dans un navigateur automatisable ; les captures ci-dessous restent à prendre.
- La base `main` décrit la version 4.2.1, mais le fichier suivi `VERSION` contient `4.2`. Il est resté inchangé, conformément à la contrainte de ne pas changer le numéro.

## Tests et construction

- `node tests/instructions/profiles.test.js` : réussi — profil vierge, import TXT/Markdown sans altération, export, regroupement en un seul rôle system, RAG conservé en user, et écriture limitée à `nexus.profiles`.
- `node --check` sur les fichiers JavaScript de `src/js/` : réussi.
- `python3 build/build.py dist/nexus-v4.3.html` : réussi ; artefact créé, 1 142 591 octets. SHA-256 : `528395e2675371e24d0bae1ad0e2f924d895a091a05157bf38ee55e6319d051f`.
- La comparaison de la branche avec le commit de départ confirme que `dist/nexus-v4.1.html`, `dist/nexus-v4.2*.html` et `versions/` ne changent pas. Aucun accès réseau externe n’a été utilisé ; GitHub a servi uniquement à lire, publier et vérifier ce dépôt ; aucun accès réseau externe n’a été utilisé.

## Fichiers et lignes modifiés

Les lignes indiquées correspondent aux fichiers finaux. L’HTML construit fait 7 274 lignes.

- `src/index.html` : ligne 474 — inclusion de `28-instructions.js`.
- `src/js/28-instructions.js` : lignes 1–179 — profils, stockage, import/export, composition system et comptage.
- `src/js/04-worker-inference.js` : lignes 390–392 — fusion des messages system avant le run.
- `src/js/16-cockpit-4-1.js` : lignes 35, 59–68 et 86 — résumé du profil, catégories, nombre de tokens, rôles et inspection exacte.
- `tests/instructions/profiles.test.js` : lignes 1–49 — test local des mécanismes de profils et d’assemblage.
- `docs/rapports/exemple-message-systeme.md` : lignes 1–20 — contenu exact importé et message system résultant.
- `docs/rapports/rapport-phase2.md` : ce rapport.
- `dist/nexus-v4.3.html` : artefact généré.

## Captures à prendre

Non prises, faute de navigateur disponible :

- `docs/rapports/captures/profils-gestionnaire.png`
- `docs/rapports/captures/profil-merlin-importe.png`
- `docs/rapports/captures/message-system-exact.png`
- `docs/rapports/captures/compteur-tokens-obs-est.png`
- `docs/rapports/captures/few-shot-grise.png`
