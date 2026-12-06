# NEXUS 0.50 — embedding documentaire

**Date : 4 décembre 2026 · Fichier : `nexus-v0.50.html` (201 563 octets) · SHA-256 : `b8d68e95979373c77bd20aaa0e8015aa380996df8cd0bb6e762c9cb03128cfae`**
**Départ : `nexus-v0.33.html`, non modifié. `nexus-v0.28.html` reste la base graphique figée.**

## En bref

La 0.50 ajoute une **session encodeur indépendante** du LLM et une vue **Embedding** qui montre, avec les vraies valeurs, comment un texte devient un vecteur : texte → tokenizer de l'encodeur → IDs → encodeur (un passage, attention bidirectionnelle) → sortie par token `[1, T, d]` → pooling (moyenne masquée) → normalisation L2 → vecteur → similarité cosinus.

Le test principal a été fait avec les **poids réels de all-MiniLM-L6-v2** (FP32). Les vecteurs de NEXUS sont identiques à ceux d'une référence Python indépendante, à 2·10⁻⁷ près.

## Ce qui change

### 1. Session encodeur (worker séparé)
- Deuxième worker, créé depuis un Blob comme celui du LLM, avec le même runtime local (Transformers.js 3.8.1, ONNX Runtime WASM, 1 thread) et la même interception des fichiers locaux. Aucun accès réseau.
- Il a sa propre mémoire WASM, son propre tokenizer et ses propres poids. Le LLM et l'encodeur peuvent être chargés en même temps. Décharger l'un ne touche pas l'autre.
- Au chargement, le worker calcule le **SHA-256 du fichier de poids**. Cette empreinte identifie l'encodeur qui a produit un vecteur. La 0.60 s'en sert pour l'index.
- Un pack encodeur accepte `onnx/model_quantized.onnx` (INT8, fichier du catalogue) **ou** `onnx/model.onnx` (FP32) du même dépôt. Le type chargé est affiché (INT8 ou FP32).

### 2. Pooling et normalisation faits par NEXUS, vérifiés contre la bibliothèque
- La moyenne masquée et la normalisation L2 sont calculées dans le worker, en double précision. Elles ne sont pas confiées à une boîte noire.
- Chaque vecteur est aussi recalculé avec `mean_pooling` + `normalize` de Transformers.js. L'écart est affiché : 3·10⁻⁸ observé.
- **Défaut de Transformers.js 3.8.1 trouvé et contourné** : sa troncature (`truncation: true, max_length`) coupe la séquence **après** l'ajout des tokens spéciaux et **perd le token de fin** (`[SEP]`, `</s>`). La référence (tokenizers / sentence-transformers) le conserve. NEXUS tronque donc lui-même en gardant les tokens spéciaux finaux. Écart avec la référence sur un texte de 601 tokens : 6,9·10⁻³ avant la correction, 5,7·10⁻⁸ après.

### 3. Vue Embedding (nouvelle entrée de navigation)
- **Stockage** : les packs encodeurs (sous-dossiers `minilm/`, `e5small/`) avec leur état. **RAM** : capacité WASM du worker encodeur (OBS), poids (taille du fichier, OBS, et paramètres, EST), vecteurs calculés, pooling.
- **Chaîne** :
  - tokenizer : tokens et IDs réels, préfixe inclus ;
  - encodeur : masque d'attention bidirectionnel (ILL) et rappel « pas de cache K/V » ;
  - sortie par token : carte de chaleur des **valeurs réelles** de `last_hidden_state` ;
  - pooling et normalisation : barres des 48 premières dimensions, avec la norme avant et après ;
  - vecteur final.
- **Textes** (jusqu'à 8, un par ligne) et **matrice de similarité cosinus**. Un clic sur une ligne suit ce texte dans la chaîne. Le bouton « Exemples » donne des phrases reproductibles : deux définitions proches, une phrase sans rapport, une traduction française, un fait.
- **Préfixes E5** : sélecteur `query` / `passage` / aucun. Il est actif seulement pour un encodeur qui en exige un. Le texte réellement envoyé, préfixe compris, est affiché.
- Inspecteurs **Vecteurs** (vecteur complet, durées, contrôles numériques : norme, cos(a,a), symétrie, produit scalaire = cosinus, accord avec la bibliothèque), **Architecture** (graphe ONNX observé, config, paramètres, différences avec le LLM) et **Catalogue encodeurs** (licences, modèles de base, réglages, état des tests).
- « Comprendre » explique la différence entre l'embedding interne du LLM (une table) et l'embedding documentaire (un autre modèle).
- Le registre des mesures (⌁) a un groupe « Encodeur ».

### 4. Catalogue des encodeurs (vérifié en ligne le 4 décembre 2026)

| Pack | Dépôt (fichiers téléchargés) | Licence | Modèle de base | Réglages appliqués (carte du modèle de base) |
|---|---|---|---|---|
| MiniLM-L6 v2 | [Xenova/all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) : `config.json`, `tokenizer.json`, `tokenizer_config.json`, `onnx/model_quantized.onnx` (23 Mo) | Apache-2.0 | [sentence-transformers/all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) | 384 dim, moyenne masquée, L2, 256 word pieces au plus, sans préfixe |
| E5-small multilingue | [Xenova/multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small) : mêmes noms, `onnx/model_quantized.onnx` (118 Mo), `tokenizer.json` (17,1 Mo) | MIT pour le modèle de base. **Aucune licence n'est affichée sur le dépôt Xenova** | [intfloat/multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small) | 384 dim, 12 couches, moyenne masquée, L2, 512 tokens, préfixes `query: ` / `passage: `. La carte prévient que les scores cosinus se concentrent entre 0,7 et 1 |

Les deux dépôts Xenova n'ont pas de dossier `1_Pooling`. Le pooling est donc fixé par NEXUS d'après la carte du modèle de base, et l'interface l'indique.

## Invariants conservés
- Moteur LLM inchangé : même worker, mêmes messages, mêmes dépendances (Transformers.js 3.8.1, fichiers runtime à la racine). Aucune nouvelle dépendance. L'encodeur réutilise les trois fichiers runtime existants.
- Vues Inférence et Téléchargement identiques à la 0.33, sauf deux points : les vues désactivent leurs boutons pendant un chargement d'encodeur, et l'en-tête passe sur deux lignes sous 1000 px de large, car il y a un bouton de plus.
- Aucune requête réseau hors téléchargement explicite (0 pendant toute la recette).

## Recette

**Environnement** : Chrome for Testing 158 piloté par Playwright, page en **file://**, runtime 3.8.1 issu du paquet npm.

**Encodeurs utilisés** :
- **all-MiniLM-L6-v2 RÉEL, FP32** : export ONNX publié par le projet Chroma (`chroma-onnx-models.s3.amazonaws.com/all-MiniLM-L6-v2/onnx.tar.gz`), `model.onnx` de 90 387 606 octets, SHA-256 `4f148ba8…`. Hugging Face est bloqué chez moi : ce n'est **pas** le fichier du dépôt Xenova. Ce sont les poids de sentence-transformers (`_name_or_path` dans config.json, nombre de paramètres identique).
- **Sa quantification INT8**, faite localement avec onnxruntime (`quantize_dynamic`). Ce n'est pas le fichier INT8 de Xenova.
- **Un pack de test encodeur à poids aléatoires**, avec un tokenizer de la famille XLM-R (comme E5), pour le chemin des préfixes.

**Référence indépendante** : `tokenizers` (Rust) + `onnxruntime` (Python) + numpy, sur les mêmes fichiers (`ref_embed.py`).

Résultat : **19 PASS / 0 FAIL**. Non-régression de la 0.33 rejouée sur la 0.50 : **45/45 PASS**.

| ID | Statut | Preuve |
|---|---|---|
| EMB-NAV | PASS | Vue Embedding seule visible ; ▶ désactivé sans encodeur ; consigne d'étape ; géométrie 1366×768 correcte |
| EMB-DISK | PASS | Sans poids : Charger désactivé, « manquant : model_quantized.onnx » ; `model.onnx` (FP32) accepté à la place |
| EMB-LOAD-01 | PASS | MiniLM réel prêt en 1,3 s ; 6 couches, d = 384 ; SHA-256 calculé par le worker = `sha256sum` ; graphe : `input_ids, attention_mask, token_type_ids → last_hidden_state` ; WASM de l'encodeur : 253 Mo |
| EMB-PARAM | PASS | Paramètres estimés depuis config.json : 22 565 376 = somme des initialiseurs du graphe ONNX (22 565 376) |
| EMB-01 (vecteurs réels) | PASS | 5 textes : IDs identiques à la référence ; écart maximal des vecteurs **1,7·10⁻⁷** |
| EMB-02 (cosinus) | PASS | Matrice 5×5 = référence à 1,3·10⁻⁷ près ; \|v\| − 1 ≤ 3,4·10⁻⁹ ; symétrie exacte. Observé : « relay » ~ « electromagnet » **0,541**, « relay » ~ « cat » **−0,060**, relais EN ~ FR **0,154** (MiniLM est anglophone) |
| EMB-03 | PASS | Écart avec mean_pooling + normalize de la bibliothèque : 3,0·10⁻⁸ |
| EMB-04 | PASS | Second encodage : vecteurs identiques bit à bit |
| EMB-05 (troncature) | PASS | 601 tokens → 256, signalé à l'écran ; `[SEP]` conservé ; vecteur = référence tronquée (5,7·10⁻⁸). **FAIL au premier passage** (6,9·10⁻³), corrigé (voir § 2) |
| EMB-06 (coexistence) | PASS | LLM (pack de test) et encodeur chargés ensemble : 20 IDs générés puis 5 vecteurs ; RAM : encodeur 253 Mo, LLM 16,8 Mo, affichés séparément ; décharger l'encodeur laisse le LLM prêt |
| EMB-07 (INT8) | PASS | Quantification locale chargée en dtype q8 ; cosinus entre vecteurs INT8 et FP32 : 0,980 à 0,987 ; classement conservé |
| EMB-08 (préfixes E5, pack de test) | PASS | Tokenizer XLMRobertaTokenizer ; texte envoyé « query: … », « passage: … » ou sans préfixe ; IDs et vecteurs = référence avec le même préfixe. Poids aléatoires : **ne valide pas les vecteurs E5** |
| EMB-09 (encodeur corrompu) | PASS | ONNX tronqué : erreur claire, pas de fausse session, ▶ désactivé, Charger réactivé |
| EMB-UI (1366×768, 1700×900, 900 px) | PASS | Aucun débordement, chevauchement ni contenu coupé ; une colonne sous 1000 px. **FAIL au premier passage à 900 px** : l'en-tête débordait à cause du bouton supplémentaire, il passe maintenant sur deux lignes |
| EMB-INSPECT | PASS | Trois inspecteurs ouverts et fermés sans erreur |
| OFF-01* / ERR | PASS | 0 requête non locale ; 0 erreur JS |

**Non exécuté ici :**

| ID | Statut | Motif |
|---|---|---|
| Téléchargement des packs encodeurs depuis le catalogue | NON EXÉCUTÉ | huggingface.co bloqué dans mon environnement |
| Fichier `model_quantized.onnx` **de Xenova** (MiniLM) | NON EXÉCUTÉ | Fichier inaccessible ici. Testé avec une quantification locale du même modèle |
| E5-small multilingue, poids réels | NON EXÉCUTÉ | Fichiers inaccessibles. Seuls le chemin des préfixes et le tokenizer XLM-R sont testés, sur un pack de test |
| Rendu sur votre navigateur et votre machine | NON EXÉCUTÉ | À confirmer de votre côté |

Fichiers : `recette-0.50/` (scripts, journaux, captures 30 à 38).

## À vérifier chez vous
1. Téléchargement → MiniLM-L6 v2 → Télécharger les manquants (environ 24 Mo, dans le sous-dossier `minilm/`). Ou importer ces fichiers dans le sous-dossier.
2. Embedding → Charger → Exemples → ▶ Encoder. Valeurs attendues, à 0,02 près, puisque votre fichier est INT8 : relais ~ électroaimant ≈ 0,54 ; relais ~ chat ≈ −0,06.
3. Inspecteur Vecteurs : écart avec la bibliothèque inférieur à 10⁻⁶ ; norme = 1.
4. Si vous testez E5 (environ 135 Mo) : choisir le préfixe `query` et vérifier qu'une phrase et sa traduction ont un score nettement plus haut qu'avec MiniLM.

## Limites
- Un texte à la fois (batch = 1) : pas de remplissage à masquer, mais l'encodage de nombreux passages est plus lent qu'en lots.
- La carte de chaleur montre 48 tokens × 32 dimensions au plus ; l'inspecteur Vecteurs montre le vecteur complet.
- L'estimation des paramètres suppose une architecture BERT. Elle est exacte sur MiniLM (vérifiée), fausse sur le pack de test.
- Le heap du worker encodeur n'est pas exposé (comme pour le LLM).

## Retour arrière
Rouvrir `nexus-v0.33.html`. Aucun fichier du dossier des modèles n'est modifié. Les packs encodeurs vivent dans leurs propres sous-dossiers.
