# NEXUS 1.3 — Affichage sur téléphone : recette

**Fichier : `nexus-v1.3.html` (790 371 octets) · SHA-256 : `497b39e639d7cc1f4ecfb46f5cdcafbc41cddb56a5a925b7891a0649e6705f42`**
**Départ : `nexus-v1.2.html`, non modifié, plus les correctifs d'affichage GPU/CPU faits le 5 décembre dans `nexus-v1.1.html`. Moteurs, calculs, mesures et exports inchangés.**

## En bref

Sur un écran de **640 px de large ou moins** (téléphone en portrait, 360 à 430 px), NEXUS change de mise en page. Au-dessus de 640 px, l'affichage est celui de la 1.2, au pixel près (contrôle M-10).

- **En-tête compact** : NEXUS, l'état (● PRÊT…), la **puce CPU/GPU** et le bouton **☰**. Les vues (Inférence, Embedding, Index…) forment une **bande d'onglets** qu'on fait glisser du doigt.
- **Menu ☰ repliable** : Comprendre, Paramètres de génération (⚙), Guide/données/limites (ⓘ), Contrat de mesure et le badge du moteur. Il se referme quand on choisit une entrée, une vue, ou avec Échap.
- **Cadres empilés** : tous les cadres passent les uns sous les autres, sur toute la largeur. La carte de calcul se lit de haut en bas (↓ entre les étages). Chaque cadre a un bouton **▾ / ▸** pour le replier à son titre et à son résumé (par exemple RAM ou la carte de calcul pendant qu'on lit la sortie).
- **Barre d'actions collée en bas de l'écran** : ▶ et ■ restent toujours visibles ; les autres boutons (Reprendre, Effacer, RAG, Outils, Comparer, ⚖ GPU, Événements, Architecture, Mesures…) sont derrière **⋯**. Le message d'état s'affiche au-dessus des boutons.
- **Taille tactile et lisibilité** : boutons, listes et champs d'au moins 44 × 44 px ; texte d'au moins 11,5 px (étiquettes OBS/EST/ILL/W : 10 px) ; champs de saisie en 16 px (évite le zoom automatique d'iOS). Les fenêtres (inspecteurs, ⚙, ⓘ) s'ouvrent en plein écran.
- **Pas de défilement horizontal de la page.** Deux contenus larges défilent dans leur propre cadre : le **synoptique des circuits**, gardé à l'échelle 1 pour rester lisible (on le fait glisser), et les tableaux larges des fenêtres.

### GPU et CPU restent distincts

- **Correctifs de la 1.1 repris à l'identique** : carte de calcul **magenta** et titre « ◆ GPU · ONNX Runtime WebGPU » en GPU ; **cyan** « ▦ CPU · ONNX Runtime WASM » en CPU. Le chargement lit le sélecteur GPU/CPU affiché. Le worker essaie trois options de `requestAdapter` (sans option, haute performance, basse consommation) et, si aucune ne renvoie d'adaptateur, le motif affiché donne la réponse de chaque essai. Cause probable du repli observé sur Android : `requestAdapter` renvoie `null` dans le worker alors que la page voit WebGPU (non confirmé sur appareil).
- **Sur téléphone, en plus** : la puce de l'en-tête, toujours visible, indique le backend réel de la session :
  - `○ CPU` / `○ GPU` (pointillés) : aucun modèle chargé, choix pour le prochain chargement ;
  - `▦ CPU` (cyan) ; `◆ GPU` (magenta) ; `◆ GPU · logiciel` (magenta pointillé) si l'adaptateur WebGPU est logiciel (SwiftShader) ;
  - `▦ CPU · repli` (**ambre**), avec un cadre de calcul ambre, quand le GPU a été demandé et que NEXUS est reparti sur CPU. Le motif exact reste dans ⌁ Mesures, ligne « Backend demandé », et dans le message au-dessus des boutons.

### Petits changements liés

- Sur téléphone, la barre d'adresse qui se replie au défilement change la hauteur de la fenêtre. En 1.2, cela annulait l'animation en cours. Maintenant, seul un changement de largeur l'annule (comme avant sur ordinateur).
- En choisissant un exercice dans la liste, la consigne est amenée en haut de l'écran.
- **Langues** : 15 textes ajoutés (puce, ☰, ▾, ⋯, limites, correctifs 1.1), traduits en anglais. Fichiers `i18n-1.3/fr.json` et `en-GB.json` (2 224 clés), liste des ajouts dans `i18n-1.3/ajouts-1.3.json`. **Un fichier de langue fait pour la 1.2 reste accepté** : seules les clés ajoutées depuis peuvent y manquer, et ces textes s'affichent alors en français. Un fichier 1.3 incomplet est refusé comme avant.
- ⓘ → Limites : nouvelle ligne « Téléphone ». ⓘ → Traçabilité : ligne 1.2 ajoutée. La ligne 1.1 cite le fichier `nexus-v1.1.html` **tel qu'il est maintenant** (456 564 octets, `90660dbb…`), puisqu'il a été corrigé sur place.

## Recette 1.3 (téléphone)

Chrome (Playwright) en **émulation de téléphone** (`isMobile`, écran tactile, densité 2), `file://`, hors ligne, vrais workers. Gestes au doigt (`tap`). LLM = **pack de test à poids aléatoires** (fenêtre 4096), encodeur = **MiniLM-L6 v2 réel**, corpus `corpus-rag`. Les attentes portent sur la géométrie mesurée (positions, tailles, styles calculés) et sur l'état de l'application.

| ID | Statut | Preuve |
|---|---|---|
| M-01 aucun défilement horizontal | PASS | 7 vues × 360, 390 et 430 px : largeur de page jamais supérieure à l'écran ; 0 élément hors de l'écran (hors cadres qui défilent eux-mêmes) |
| M-02 cibles tactiles | PASS | 585 boutons, listes et champs visibles mesurés : 0 sous 44 × 44 px |
| M-03 texte lisible | PASS | 1 920 textes visibles : plus petit corps 10 px (étiquettes OBS/EST/ILL/W), tout le reste ≥ 11,5 px ; 0 cadre superposé |
| M-04 menu ☰ | PASS | Fermé : en-tête de 114 px, 4 boutons masqués ; ouvert : boutons de 48 px et badge ; Échap, choix d'une vue ou d'une entrée referment ; ⚙ en plein écran (390 × 844) sans débordement |
| M-05 cadres repliables | PASS | Vue Inférence : STOCKAGE 174→59 px, RAM 343→79, carte de calcul 1 126→79, ENTRÉE 395→61, SORTIE 432→61 ; seuls titre et résumé restent ; le ▾ de STOCKAGE n'ouvre pas le gestionnaire ; dépliés, hauteurs retrouvées |
| M-06 barre d'actions | PASS | 6 vues : barre collée au bas de l'écran pendant le défilement ; ▶/■ visibles, ⋯ montre 2 à 9 boutons de plus sans débordement |
| M-07 parcours complet à 390 px | PASS | LLM chargé, génération (24 IDs), 7 inspecteurs et 4 onglets ⓘ ; MiniLM calculé ; index de 3 documents et recherche ; RAG ; appel d'outil ; circuit « rag » exécuté (6 composants), synoptique de 1 296 px qui défile dans un cadre de 360 px ; exercice choisi d'un doigt puis exécuté. Géométrie contrôlée à chaque étape : 0 défaut |
| M-08 téléphone en anglais | PASS | 7 vues + menu en en-GB : 0 défaut de géométrie ; textes de la 1.3 traduits (☰, ▾, ⋯, puce, ⚙ dans le menu) |
| M-09 GPU et CPU distincts | PASS | Avant chargement : `○ GPU`. Sans WebGPU : `▦ CPU · repli`, cadre ambre `rgb(255,179,71)`, titre « ▦ CPU · GPU demandé, repli (voir ⌁ Mesures) ». CPU : `▦ CPU`, cadre cyan `rgb(50,127,151)`. WebGPU (Chrome `--enable-unsafe-webgpu`, adaptateur SwiftShader) : `◆ GPU · logiciel`, cadre magenta `rgb(194,79,168)`, titre « ◆ GPU · ONNX Runtime WebGPU », 12 IDs générés. 3 cadres et 3 puces de couleurs différentes |
| M-10 affichage ordinateur inchangé | PASS | 1.2 et 1.3 côte à côte, 7 vues × 1366, 1700, 900 et 700 px : position et taille de 9 328 éléments identiques ; aucun élément de la 1.3 visible au-dessus de 640 px |
| M-11 fichiers de langue | PASS | Fichiers 1.3 identiques aux langues intégrées ; 2 224 clés dont 15 nouvelles ; fichier 1.2 accepté ; fichier 1.2 incomplet refusé ; fichier 1.3 sans une clé nouvelle refusé |
| OFF-01 / ERR | PASS | 0 requête non locale, 0 erreur console |

Contrôle statique des textes (`check-static.js`) : 3 493 textes français du code, tous traduits sauf les 13 exclusions motivées de la 1.2 ; 0 resté en français.

Captures : `recette-1.3/shots130/` (130-* : les 7 vues à 390 px, écran et page entière ; 131-* : 360 et 430 px ; 132 menu ouvert ; 133 ⚙ plein écran ; 134 cadres repliés ; 135 barre ⋯ ouverte ; 136-137 génération ; 143 circuit ; 144 exercice ; 145 menu en anglais ; 146 repli CPU ; 147 CPU ; 148 GPU ; 149 ordinateur 1366 px).

**Défauts trouvés par cette recette et corrigés avant livraison** : tableau des outils illisible (colonnes d'un caractère), synoptique des circuits réduit à une ligne illisible, cadres ENTRÉE/SORTIE qui ne se repliaient pas (hauteur minimale héritée), sélecteur de langue à 40 px, petits boutons des fenêtres (Événements, Sélection) et ✕ de l'index sous 44 px, numéros de tokens en 9 px, en-tête qui passait sur deux lignes en fin de génération.

## Non-régression (affichage ordinateur, en français, sur le fichier livré)

| Recette | Résultat |
|---|---|
| 0.33 (socle) | 45 / 45 |
| 0.50 | 19 / 19 |
| 0.60 (`recette060-attente`) | 21 / 21 |
| 0.70 (`recette070-v11`, titre selon la version) | 21 / 21 |
| 0.71 | 15 / 16 au passage complet, puis 16 / 16 deux fois de suite (voir ci-dessous) |
| 0.80 | 18 / 18 |
| 0.90 | 18 / 18 |
| 1.0 (adaptée : 13 versions, 14 limites) | 12 / 12 |
| 1.1 (adaptée : 13 versions ; G-01 accepte le titre de repli du correctif 1.1) | 17 PASS / 0 FAIL / 2 NON EXÉCUTÉ (comme en 1.1) |
| 1.2 langues (adaptée : comparée à la 1.2, version et éléments du téléphone retirés de la comparaison texte) | 11 / 11 |

À noter :
- **G-01 (1.1)** vérifiait le titre « CPU · ONNX Runtime WASM » en cas de repli. Le correctif fait dans la 1.1 le 5 décembre l'a remplacé par « CPU · GPU demandé, repli (voir ⌁ Mesures) ». La copie adaptée accepte les deux. Le reste du test est inchangé.
- **Traçabilité de la 1.2** : depuis que `nexus-v1.1.html` a été corrigé sur place, la 1.2 (non modifiée) annonce encore l'ancienne empreinte de la 1.1. Ses propres contrôles G-05/G-07 signaleraient donc « 1.1 diffère ». La 1.3 cite l'empreinte actuelle.
- **GEN-05 (0.71)** a échoué une fois dans la série complète : l'accusé d'arrêt du worker était horodaté une fraction de milliseconde avant le clic (« -0 ms »), et le test exige un délai ≥ 0. C'est une course de mesure : relancée seule deux fois, la recette 0.71 donne 16 / 16. Le code de génération et d'arrêt est le même qu'en 1.2.

## Non exécuté

| Élément | Motif |
|---|---|
| **Vrai téléphone** (Chrome Android, Safari iOS) | Recette faite dans Chrome de bureau en émulation de téléphone. Non vérifiés : barres d'adresse réelles, clavier virtuel, encoches, zoom de Safari, performances et mémoire d'un téléphone |
| Parcours avec SmolLM2-135M réel | Hugging Face inaccessible depuis l'environnement de recette |
| GPU matériel (dont WebGPU d'un téléphone) | Aucun GPU ici ; seul l'adaptateur logiciel SwiftShader a été utilisé |

## À vérifier chez toi

1. Ouvrir `nexus-v1.3.html` sur ton téléphone (en portrait). Charger SmolLM2 avec le choix **GPU** : la puce de l'en-tête doit dire `◆ GPU` (magenta). Si elle dit `▦ CPU · repli` (ambre), toucher ⋯ en bas puis ⌁ Mesures, et m'envoyer la ligne « Backend demandé ».
2. Faire défiler pendant une génération : l'animation ne doit plus s'arrêter.
3. Me dire ce qui gêne (cadres trop longs, boutons mal placés) ; je peux par exemple replier certains cadres par défaut.

## Limites connues

- Entre 641 et 999 px (téléphone en paysage, petite tablette), c'est la mise en page « écran étroit » de la 1.2 qui s'applique, sans les ajouts de la 1.3.
- Les paquets animés suivent l'écran : si on fait défiler pendant leur trajet, ils arrivent décalés.
- Faire tourner un LLM dans un téléphone reste lourd (mémoire, batterie, chaleur). La 1.3 ne change rien au calcul.

## Retour arrière

Rouvrir `nexus-v1.2.html`. La 1.3 n'ajoute aucune clé de stockage ; l'état replié des cadres n'est pas conservé.

## Fichiers

- `nexus-v1.3.html`
- `i18n-1.3/` : `fr.json`, `en-GB.json`, `ajouts-1.3.json`
- `recette-1.3/` :
  - `build/` : `build130.py` (1.2 → 1.3), `src/` (`mobile.css`, `fonts.css`, `mobile.js`), `fontscale.py` (génère `fonts.css`), `add-keys-1.3.js` et `ajouts-1.3.tsv` (fichiers de langue) ;
  - `recette130.js` (téléphone) ; recettes adaptées `recette100-v13.js`, `recette110-v13.js`, `recette120-v13.js` et `nr130.sh` ;
  - `logs/` ; `shots130/`.
