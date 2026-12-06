# NEXUS 4.1 : rapport de la phase 1 (point de contrôle)

**Fichier** : `nexus-v4.1.html` (SHA-256 `6970aa3b…`, 1 114 349 o). Base : **4.0, non modifiée** (SHA-256 `bc3613a6…`).
**Statut** : phase 1 (cahier §18) : disposition et moteur intact. Les tests sont réellement exécutés ci-dessous. Phases 2 à 7 : non commencées.
**Scripts** : `recette-4.1/` (`build410.py`, `src410/`, `recette40-v41.js`, `recette312-v41.js`, `ui41.js`). Résultats bruts : `recette-4.1/resultats-finaux/`.

## 1. Disposition (cahier §2, §4)

- **Bande 1** : PARAMÈTRES NEXUS et STOCKAGE (jaune), MÉMOIRE IA (violet, arborescence repliable : paramétrique, non paramétrique, persistante, de travail), CAPACITÉS EXTERNES (bleu), INSTRUCTIONS (orange).
- **Bande 2** : ASSEMBLAGE DU CONTEXTE (sources et TOKENIZER), puis le moteur CPU/GPU inchangé.
- **Bande 3** : ENTRÉE et SORTIE (vert), avec modalités. Les modalités non prises en charge sont grisées.
- Proportions mesurées à 1366 px : PARAMÈTRES 150 px, STOCKAGE 229 px, MÉMOIRE IA 369 px, CAPACITÉS 293 px, INSTRUCTIONS 280 px ; hauteur commune 287 px.
- Téléphone (390 px) : les cinq cartes sont empilées, repliables, cibles de 30 px et plus.

## 2. Moteur conservé (cahier §3)

Contrôle par identifiants DOM : les **70 identifiants** de la carte CPU de la 4.0 sont présents dans la 4.1, aucun manquant. Les représentations (RAM, allocation WASM, poids, K/V, contexte, activations, entrée du passage, embedding interne, couches, attention, MLP, logits, sélection, ID choisi, boucle) ne sont pas modifiées. Neuf identifiants s'ajoutent (assemblage et TOKENIZER déplacés).

## 3. Fonctionnalités grisées (cahier §17)

- 27 boutons « non implémenté » (◌), en pointillé, sans animation. Un clic ouvre une explication avec la mention « Non implémenté » (vérifié). Un clic ne modifie pas la file d'animation.
- Limite : les explications de ces composants sont en français, même en anglais.

## 4. Flux (cahier §16)

- Les flux ne se déclenchent que sur des événements réels. Vérifié par la recette 40 : flux RAG (passages retenus, budget), flux outils (proposition, autorisation, exécution, résultat).
- Couleurs par famille : instructions orange, mémoire violet, capacités bleu, entrée et sortie vert.
- Instructions : le paquet « system » n'est tiré que si une consigne d'outils est réellement envoyée ; l'historique seulement s'il est renvoyé.

## 5. Tests exécutés

| Suite | Résultat | Remarque |
|---|---|---|
| recette40 (collections, RAG, outils, persistance, migration) | **34 PASS / 0 FAIL** | script copié, seul `#ragSk` devient `#memBox` |
| recette312-v41 (CPU/GPU, encodeur) | **28 PASS / 0 FAIL** | voir §6 : correction d'une hypothèse périmée |
| recette34 (Inférence) | **50 / 61** | mêmes 11 échecs qu'avec la 4.0 : P-01 (préambule déjà présent en 4.0), R-02 et L-02 (ancien bouton RAG global retiré) |
| ui41 (affichage 1366 / 1700 / 1000 / 390 px, anglais) | **29 / 36** | 6 échecs à 1000 px (en-tête de 1216 px) déjà présents en 4.0 ; 1 échec « anglais » faux positif (le mot « non » de « NON-PARAMETRIC ») |

## 6. Correction du test CPU/GPU

L'échec « même carte qu'en CPU » ne venait pas de la 4.1. Il se reproduit à l'identique sur la **4.0 non modifiée** (mesuré). La règle de la recette exige que la carte en mode GPU ne contienne pas « CPU → GPU », alors que le mécanisme CPU ⇄ GPU (étapes ② et ④) fait partie de cette carte depuis la 3.12. La règle a été remplacée dans `recette312-v41.js` par une règle plus stricte : titre GPU, mécanisme à 5 étapes présent, reste de la carte sans « CPU → GPU ». L'ancienne règle n'est pas conservée.

## 7. Régressions corrigées pendant la phase 1

- Préférences à 900 px : 289 px au lieu de 150 px (P-02). Corrigé : 142 px.
- Textes anglais des nouvelles cartes non traduits, dont « none message system » et « d'tools » : ajout de 65 entrées (dont fragments).
- Titres de cartes coupés par un `overflow` : corrigé.

## 8. Captures

- `recette-4.1/captures/phase1-1366-repos.png` : interface au repos, 1366 px.
- `recette-4.1/captures/phase1-390-repos.png` : téléphone, 390 px.
- `recette-4.1/captures/phase1-1366-run-rag-outils.png` : **interface après un vrai run** (RAG actif, collection cochée, FLUX RAG, assemblage avec instructions et passages injectés, historique écarté).

## 9. Non vérifié, limites

- Le LLM testé est le **pack de test à poids aléatoires** : il ne valide pas SmolLM2. Les messages et le contexte sont vérifiés, la qualité de réponse ne l'est pas.
- GPU matériel : non testé (SwiftShader uniquement).
- Téléphones réels : non testés (émulation Chrome).
- Encodeur E5 : non testé (MiniLM seulement).
- Pré-existant en 4.0, non corrigé : en-tête trop large à 1000 px.
- Le numéro affiché reste « 2.6 », comme depuis la 2.6.
