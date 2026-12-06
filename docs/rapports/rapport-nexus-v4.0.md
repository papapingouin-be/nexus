# NEXUS 4.0 : rapport de livraison

**Fichier** : `nexus-v4.0.html` (1 084 402 o, SHA-256 `bc3613a64d1bc3a331731eae1dedf19d9d20ef1d5d9e39651e4308f98cf1a951`)
**Base** : 3.12, **non modifiée** (SHA-256 `7eead1a6…f602ab`, identique avant et après).
**Langues** : `i18n-4.0/` (fr, en-GB), 309 clés ajoutées (liste `NEXUS_LANG_ADDED["4.0"]`).
**Recette** : `recette-4.0/` (build, sources, scripts, résultats, captures).

> **À lire d'abord, ce qui n'est pas prouvé ici**
> - **GPU simulé ici** : aucun GPU matériel dans cet environnement. Le mode GPU n'a été exécuté qu'avec l'adaptateur logiciel SwiftShader (recette 3.12). Le GPU réel n'est pas testé.
> - **Le pack de test n'est pas une validation de SmolLM2** (correction 8). Les générations de la recette utilisent un pack de test : même architecture, poids aléatoires, texte sans sens. Elles prouvent le chemin (injection des passages, appels d'outils, flux), pas la qualité ni le fonctionnement de SmolLM2 réel.
> - Non testés : téléphone réel (Android, iOS), encodeur E5-small (non téléchargeable ici), VRAM (affichée N.D.).

## 1. Les 8 corrections : fait / non fait

| # | Correction | État | Preuve |
|---|---|---|---|
| 1 | Synoptique Embedding : le découpage avant la vectorisation, l'encodeur comme ressource du moteur | **Fait** | Chaîne affichée : `① SOURCE → ② DÉCOUPAGE → ③ VECTORISATION → ④ INDEXATION → ⑤ DESTINATION`. L'encodeur est dans la ligne `③ MOTEUR · ressources` (MiniLM / E5 · CPU / GPU), pas dans le flux. C-05 : 4 passages calculés **avant** l'encodage. Capture `parcours/apres-4.0-5-embedding-indexe.png`. |
| 2 | RESSOURCES DU MODÈLE en 2 colonnes, détails par fenêtre, flux pendant les traitements réels | **Fait** | Colonne gauche `CONNAISSANCES · RAG`, colonne droite `OUTILS · SIMULATION MCP`. Bouton ⓘ par collection et par outil. Les flux RAG et OUTILS ne bougent que sur des événements réels (C-11, C-18). Captures `apres-4.0-6`, `-7`, `-8`, `-9`, `-10`. |
| 3 | États disponible, sélectionné, chargé, prêt, incompatible ; collection sélectionnable sans encodeur | **Fait** | Légende avec les 5 états. C-08 : « disponible ». C-09 : « prêt ». C-22 : après rechargement, la collection est cochée **sans encodeur** et son état est « sélectionné » (« cochée ; encodeur non chargé (vue Embedding) : pas encore interrogeable »). |
| 4 | Un encodeur commun aux collections | **Fait** | Signature d'encodeur unique pour toute la base (`Encodeur (commun à la base)` dans la fenêtre de la collection). Un import ou une restauration avec un autre encodeur est refusé (« un seul encodeur par base »). |
| 5 | Sauvegarde et restauration réelles avant migration ; pas de collision d'identifiants | **Fait** | B-01 à B-10 (détail au §2). |
| 6 | Pas deux interfaces d'indexation | **Fait** | Onglet Index retiré du menu (B-04). Toutes ses fonctions sont dans Embedding (découpage, arbre, export, import, réindexation, recherche d'essai, vider la base). |
| 7 | Garder les représentations CPU/GPU et les animations | **Fait** | Carte CPU de l'encodeur identique à la 3.11/3.12, une ligne ajoutée (`③ MOTEUR DE VECTORISATION · RAM … · VRAM : non mesurable`). recette312 (CPU, GPU logiciel, mécanisme GPU) : 28/28 sur la 4.0. Inférence : recette34 identique à la 3.12, sauf le bouton RAG retiré (§4). |
| 8 | Pack de test ≠ validation de SmolLM2 | **Respecté** | Écrit en tête de ce rapport et de `recette40.js`. Aucun test n'est présenté comme une validation de SmolLM2. |

## 2. Sauvegarde, migration, restauration (recette40, phase B)

Une vraie base v1 a été produite par la **3.12** (corpus d'exemple, MiniLM réel), puis la 4.0 a été ouverte sur le même profil.

| Test | Résultat observé |
|---|---|
| B-01 sauvegarde avant migration | Base `nexus-index-sauvegarde-v1` : 3 documents, 6 passages, somme `60d27347` (identique à la v1) |
| B-02 migration v1 → v2 | Tout dans « Par défaut » : 3 / 6, somme `60d27347` |
| B-03 identifiants | `55e9b55096af3a7a:0-486` devient `default/55e9b55096af3a7a:0-486` |
| B-05 export JSON v1 | Format v1, 3 / 6, somme `60d27347` |
| B-06 restauration | Nouvelle collection « Restauration v1 · date » : 3 / 6, somme `60d27347` |
| B-07, B-08 collisions | Même texte dans deux collections : 12 identifiants, 12 uniques ; IndexedDB contient bien les 2 copies |
| B-09 suppression | Après confirmation, « Par défaut » est intacte |
| B-10 retour arrière | La sauvegarde JSON v1 se réimporte **dans la 3.12** : 3 / 6, somme `60d27347` |

Journal réel : « Base v1 trouvée : sauvegarde complète avant la migration v1 → v2… », puis « Sauvegarde v1 vérifiée : 3 document(s), 6 passage(s), somme de contrôle 60d27347 », puis « Migration v1 → v2 : 3 document(s) et 6 passage(s) placés dans « Par défaut » · somme 60d27347 = sauvegarde ».

## 3. Parcours demandé (recette40, phase C) : **34 PASS / 0 FAIL**

Encodeur MiniLM-L6 v2 **réel**. LLM : **pack de test** (voir l'avertissement en tête).

| Étape du cahier | Tests | Résultat |
|---|---|---|
| 1. PDF → texte | C-01, C-02 | pdf.js 4.10.38, 3 pages, 1 340 caractères, OCR non utilisé. Texte enregistré dans la bibliothèque IndexedDB `nexus-library`. |
| 2. Texte visible automatiquement dans Embedding | C-03 | `▤ cours-electrotechnique.pdf` présent dans SOURCE sans action |
| 3. Collection « Électrotechnique », indexation | C-04 à C-07 | 4 passages, 4 × 384, progression réelle « passages encodés 1 / 4 ». Identifiants `cmxazpg78kf3m/9576e134ef79e502:0-478`. |
| 4. Collection visible automatiquement dans Inférence | C-08 | « Électrotechnique · disponible · 1 doc · 4 pass. · 4 vec » |
| 5. Collection cochée, question, passages injectés | C-09 à C-11 | Passage injecté : `Électrotechnique · cours-electrotechnique.pdf §2 · 0.600`, présent dans le message envoyé. Le flux RAG a réellement passé ses 7 étapes. |
| 6. Collection décochée : absente de la recherche | C-12 | Seule « Par défaut » est comparée |
| 7. Outils basculés un par un | C-14 à C-19 | Seul l'outil coché est décrit au modèle. Un outil décoché est refusé : « outil non proposé au modèle (décoché dans Ressources du modèle) ». Flux réel : proposition → autorisation → `convert_units()` 0,1 ms → résultat → message « tool ». |
| 8. Persistance après rechargement | C-20 | Bibliothèque, collections, sélection, outils et destination identiques avant et après |
| (en plus) Source supprimée | C-21, C-22 | La connaissance reste : 4 passages, « source supprimée (connaissance conservée) » |
| Erreurs JavaScript | Z-01 | Aucune |

**Observation honnête (C-10)** : la question était « Quelle est la résistance de la bobine du relais R-40 ? ». Le passage qui contient « 410 ohms » arrive au **rang 2** (score 0.588) et n'est pas injecté, car il dépasse le budget de contexte. Le passage injecté (§2, 0.600) parle de la puissance de la même bobine. MiniLM est un modèle anglais. Le test prouve l'injection, pas la pertinence.

## 4. Affichage, anglais, non-régression

**Affichage** (`ui40.js`) : **30 PASS / 6 FAIL**.
- Aucun chevauchement ni débordement à 1366 et 1700 px, au téléphone 390 px, et en anglais (1366 et 390 px), dans les vues Inférence, Documents et Embedding.
- Les 6 FAIL sont à **1000 px** : l'en-tête déborde (largeur 1216 px). **Ce défaut existait déjà en 3.12**, en pire (1265 px). La 4.0 le réduit, parce que l'onglet Index est retiré. **Non corrigé.**
- Correction faite pendant la recette : la barre d'actions d'Embedding recouvrait le bas des cadres quand la vue défilait. Elle est maintenant sous la zone qui défile, comme celle d'Inférence depuis la 3.4.

**Anglais** : plus aucun texte français dans les vues Inférence, Documents, Embedding ni dans les fenêtres de collection et d'outil (`affichage/non-traduit.txt` vide). Deux choses restent en français, et c'est voulu :
- les noms saisis, dont celui de la collection « Par défaut », qui est une donnée ;
- les textes des documents.

**Non-régression** :

| Suite | 3.12 | 4.0 | Écart |
|---|---|---|---|
| recette34 (Inférence) | 56/61 | 50/61 | Les 6 tests en plus en échec (R-02 ×5, L-02) visent l'ancien bouton RAG global. Il est remplacé par les cases à cocher des collections : **obsolète par choix**. P-01 échoue déjà en 3.12. |
| recette312 (encodeur CPU/GPU) | 28/28 | 24/28 → **28/28** (variante) | L'original échoue sur 2 points de méthode : la vue défile maintenant, et une ligne `#eHw` est ajoutée. La variante `recette312-v40.js` rogne les cadres à la partie visible et retire cette ligne du texte comparé. |
| recette311, recette310, recette39 | verts | non exécutables | Elles pilotent l'onglet Index, le bouton « Index · RAG » et `dToIdx`, qui sont supprimés (correction 6). Ce qu'elles vérifiaient est couvert par recette40 (PDF, indexation réelle) et recette312 (CPU/GPU). |

## 5. Avant / après (textes exacts)

**Inférence, carte RAG.**
- Avant (3.12) : « INDEX · RAG … RAG désactivé … documents : — (ajouter dans Index) … export / import JSON : disponible dans Index ».
- Après (4.0) : « ◈ RESSOURCES DU MODÈLE · 2 collection(s) · 1 sélectionnée(s) · 1 outil(s) proposé(s) », avec les colonnes « CONNAISSANCES · RAG » et « OUTILS · SIMULATION MCP ».

**Menu.**
- Avant : Inférence, Documents, Embedding, **Index**, Outils, Circuits, Exercices, Téléchargement.
- Après : Inférence, Documents, Embedding, Outils, Circuits, Exercices, Téléchargement.

**Documents.** Le titre devient « ▤ BIBLIOTHÈQUE DE TEXTES · persistante ». La carte indique « Documents ne fait que produire du texte. Le découpage, la vectorisation et l'indexation se font dans Embedding (mode Production). »

**Captures.**
- Avant : `parcours/avant-3.12-*.png`.
- Après : `parcours/apres-4.0-*.png` et `affichage/*.png`.

Les textes complets sont dans `parcours/textes.json`.

## 6. Non vérifié (liste explicite)

- **GPU matériel : simulé ici** (seulement SwiftShader logiciel, en 3.12).
- **Génération SmolLM2 réelle** : non testée. Seul le pack de test à poids aléatoires a été utilisé.
- Téléphones réels (Chrome Android, Safari iOS) : seulement l'émulation Chrome en 390 px.
- Encodeur E5-small multilingue : non téléchargeable ici. La règle « un seul encodeur par base » n'a été testée qu'avec MiniLM, et par refus de signature.
- Pertinence du RAG en français avec MiniLM : faible, voir C-10.
- Quota et VRAM : la VRAM n'est pas mesurable dans le navigateur (N.D.).
- Plusieurs onglets ouverts en même temps : la synchronisation BroadcastChannel est codée mais non testée.
- Le numéro affiché dans la page reste « 2.6 », comme dans toutes les versions depuis la 2.6.
