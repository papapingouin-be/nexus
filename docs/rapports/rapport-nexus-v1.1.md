# NEXUS 1.1 — Exercices et calcul GPU (WebGPU) : recette

**Fichier : `nexus-v1.1.html` (457305 octets) · SHA-256 : `615f5f1c43ef5100e951b7ccbc4bb58f4e1121f84061bb345fca73a93c5cdf80`**
**Départ : `nexus-v1.0.html`, non modifié. Moteurs CPU inchangés.**

## En bref

Deux ajouts, livrés ensemble comme demandé.

- **Vue Exercices** (onglet « Exercices ») : 17 exercices tirés du cours « Cours d'intelligence artificielle avec NEXUS 1.0 », par module (2, 3, 5, 6, 7, 8, 10, 11).
  - L'apprenant lit l'objectif, écrit sa consigne (ou son texte, ou son appel d'outil), note sa prédiction, puis lance. ▶ fait tourner le vrai moteur avec les réglages imposés, affichés en tête.
  - Chaque critère est comparé à une donnée observée. Trois sortes de résultats attendus : **MÉCANISME** (vrai quel que soit le modèle), **MODÈLE** (dépend des fichiers du modèle, indicatif, non vérifié sur SmolLM2 réel), **MESURE** (dépend de la machine). Un critère sans donnée reste **◐ non évalué**.
  - Questions d'observation avec corrigé.
  - Exercices personnels : « ＋ Depuis le dernier run » transforme un run en exercice dont le résultat attendu est sa sortie exacte (mêmes IDs).
  - Import et export au format `nexus-exercises` v1 (un formateur peut préparer une série). Import validé : un fichier invalide est refusé en entier, avec la liste des erreurs.
  - Progression, prédictions, réponses et derniers résultats conservés dans le navigateur ; export « Mes résultats » (`nexus-exercise-results`).
- **Mode GPU (WebGPU)** : choix CPU ou GPU dans la vue Inférence (STOCKAGE, sélecteur), avant le chargement.
  - Si WebGPU ou son adaptateur manque, NEXUS repasse sur CPU et le dit (avertissement dans la barre, cadre « CPU », registre de mesures « Backend demandé → repli »).
  - Le cache K/V reste sur le GPU : sa taille est affichée comme **EST** (dimensions × type), jamais comme observée.
  - **⚖ GPU** : banc de mesure. Décharge, charge CPU puis GPU, un run de chauffe et trois runs mesurés par backend, même demande. Il compare les IDs et donne le rapport des médianes, uniquement sur des valeurs observées sur cette machine. Un adaptateur logiciel est signalé.
  - L'encodeur reste sur CPU.

## Recette 1.1

Chrome (Playwright), `file://`, hors ligne, vrais workers. LLM = **pack de test à poids aléatoires** (sous les noms de SmolLM2), encodeur = **MiniLM-L6 v2 réel**, corpus `corpus-rag`. Deux navigateurs : **A** sans adaptateur WebGPU ; **B** avec `--enable-unsafe-webgpu`, qui donne l'adaptateur logiciel SwiftShader.

| ID | Statut | Preuve |
|---|---|---|
| X-01 vue et catalogue | PASS | 17 exercices, 0 erreur de format, 0 requête non locale |
| X-02 prérequis | PASS | Lancement refusé avec le motif exact (LLM ou encodeur absent) |
| X-03 consigne de l'apprenant (outil) | PASS | Appel d'origine → échec ; appel écrit `12.5 * 4` → réussi, résultat 50 ; valeur `"5"` → invalide, comme annoncé |
| G-01 GPU indisponible | PASS | Demandé webgpu, utilisé wasm, motif affiché, avertissement, préférence conservée |
| X-04 mécanisme sur CPU (8 exercices) | PASS | Tous réussis : IDs, fin, tokens, graine, top-k=1, cache, sortie courte = préfixe de la longue |
| X-05 modèle et mesure | PASS | Critères obligatoires vérifiés ; aucun « non évalué » sur les exercices exécutés |
| X-06 encodeur et RAG | PASS | Cosinus 0,666 > 0,011 ; passages de `atelier-nord-relais-R17.txt` injectés, 349 ≤ 400 tokens |
| X-07 run → exercice, export, import | PASS | Exercice relancé après changement des réglages globaux : mêmes IDs ; import valide ; fichier invalide refusé, 5 erreurs listées, rien importé |
| X-08 progression et résultats | PASS | Persistance après rechargement ; prédiction et réponse conservées ; export ; « Effacer » efface la progression |
| X-UI vue Exercices, 3 tailles | PASS | 1366×768, 1700×900, 900 px : dans le cadre |
| OFF-01 / ERR (A) | PASS | 0 requête non locale, 0 erreur |
| G-02 calcul WebGPU réel | PASS | Adaptateur `google · swiftshader` (repli logiciel), 24 IDs, cache K/V sur GPU, affiché EST |
| G-03 mécanisme sur GPU | PASS | Mêmes critères qu'en CPU ; formule K/V non évaluée (◐) comme prévu |
| G-04 banc CPU/GPU | PASS | CPU : décode 173,5 tok/s, prefill 3,2 ms ; GPU (SwiftShader) : 40,1 tok/s, prefill 107,8 ms (médianes de 3 runs, OBS). Rapport GPU/CPU du décodage × 0,23. IDs identiques, déterministes par backend |
| G-05 traçabilité, guide, limites | PASS | 11 versions recalculées (dont 1.0), identiques ; 9 parcours ; 12 limites |
| G-UI sélecteur et ⚖ GPU | PASS | 1366×768, 1700×900 |
| OFF-01 / ERR (B) | PASS | 0 requête non locale, 0 erreur, avertissements ONNX filtrés |

**Lecture du banc.** Sur SwiftShader, le « GPU » est un émulateur logiciel sur le processeur : il est plus lent que le CPU natif, et ce résultat ne dit rien d'un vrai GPU. C'est exactement le cas que NEXUS signale.

### Non-régression

| Recette | Résultat |
|---|---|
| 0.33 (socle) | 45 / 45 |
| 0.50 | 19 / 19 |
| 0.60 | 21 / 21 (un échec au 1er passage : IDX-08, course dans le script, voir ci-dessous) |
| 0.70 | 21 / 21 (un échec au 1er passage : RAG-NAV, voir ci-dessous) |
| 0.71 | 16 / 16 |
| 0.80 | 18 / 18 |
| 0.90 | 18 / 18 |
| 1.0 (adaptée à 9 parcours, 11 versions, 12 limites) | 12 / 12 |

Deux corrections du script, pas de l'application :
- **IDX-08** : le script lit le message d'import avant qu'il soit affiché. Au rejeu, 21 / 21.
- **RAG-NAV** : le script exige « 0.70 » dans le titre. Vérification rendue dépendante de la version. 21 / 21.

## Non exécuté

| Élément | Motif |
|---|---|
| Parcours avec SmolLM2-135M réel | Hugging Face inaccessible depuis l'environnement de recette |
| GPU matériel (rendu, vitesse, mémoire) | Aucun GPU ici ; seul SwiftShader a été utilisé. **Aucun gain de vitesse n'est établi.** |
| Résultats MODÈLE sur SmolLM2 réel | Idem SmolLM2 ; le verdict de m03-cout-francais dépend du tokenizer du pack de test |

## À vérifier chez vous

1. Ouvrir `nexus-v1.1.html`, Inférence, STOCKAGE : choisir GPU, charger SmolLM2. Dans ⚖ GPU, lancer le banc et joindre le JSON exporté (`nexus-banc-cpu-gpu.json`).
2. Vue Exercices : lancer les 17 exercices avec SmolLM2 réel et joindre le JSON « Mes résultats ».
3. Sur un GPU réel, comparer le rapport GPU/CPU sur la même demande.

## Retour arrière

Rouvrir `nexus-v1.0.html`. La 1.1 ajoute deux clés de stockage (`nexus.exercises`, `nexus.exprogress`, `nexus.exercise`, `nexus.device`), listées dans ⓘ → Données.

## Fichiers

- `nexus-v1.1.html`
- `recette-1.1/` : `build/` (scripts et sources de l'ajout), `recette110.js`, `recette100-v11.js`, `recette070-v11.js`, `nr110.sh`, `logs/`, `shots110/`
