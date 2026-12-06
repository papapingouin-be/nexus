# NEXUS 3.11 : métriques réelles, chemin des flux et mode GPU dans Embedding

**Fichier livré** : `nexus-v3.11.html`, 965 416 octets.
SHA-256 : `4ff38ce818b81bab678a8f3a1e68f6152c5006b56ac64439f03b8dd375817561`.

**Base** : `nexus-v3.10.html`, qui n'a pas été modifiée. Le script `recette-3.11/build311.py` reconstruit la 3.11 à partir de la 3.10 par remplacements exacts.

**Demandes de Lo** :
- « pas de banc, juste montrer des métriques réelles et le chemin des flux » ;
- « et un mode GPU ».

## 1. Fait / non fait

| # | Point | État | Preuve |
|---|---|---|---|
| 1 | Aucun banc d'essai, aucune comparaison CPU/GPU | **fait** (rien n'est ajouté dans ce sens) | – |
| 2 | Chemin des flux dans la carte « Chaîne » : ① SOURCE → ② TEXTE → ③ VECTEURS → ④ DESTINATION. Chaque étape est grisée tant qu'elle n'a pas eu lieu, allumée (ambre) pendant, verte après | **fait** | A-01, B-02, C-01, C-02 |
| 3 | Étape en cours affichée en texte | **fait** | C-01 |
| 4 | Métriques mesurées, jamais inventées : « — » tant que rien n'est mesuré (détail en 1.1) | **fait** | B-01, B-02, C-02, C-03 |
| 5 | Ligne CALCUL : appareil réellement utilisé (CPU ou GPU) et raison d'un repli | **fait** | A-03, E-01 |
| 6 | Mode GPU de l'encodeur : boutons CPU / GPU dans la même carte | **fait** | A-02, E-01 à E-05 |
| 7 | Carte de calcul de l'encodeur en couleur GPU et titre « ◆ GPU · … WebGPU » quand le GPU calcule | **fait** | E-02 |
| 8 | Sans erreur JavaScript, sans requête réseau, sans chevauchement (1366 × 900, 1366 × 768, 390 px, anglais) | **fait** | B-03, C-04, D-02, D-03, E-05, F-01 à F-04 |

### 1.1 Métriques affichées

| Métrique | Origine de la mesure |
|---|---|
| Nombre de caractères de la source | texte lu |
| Nombre de passages | lignes, ou découpage de l'Index |
| Dimension des vecteurs | sortie réelle de l'encodeur |
| Temps d'encodage total et par passage | horloge de la page |
| Temps de découpage | horloge de la page (destination Index) |
| Temps de stockage IndexedDB | horloge de la page (destination Index) |
| Taille de l'index | nombre de documents et de passages après l'opération |

### 1.2 Fonctionnement du mode GPU

- Le choix est mémorisé et s'applique au chargement de l'encodeur.
- Le worker de l'encodeur demande un adaptateur WebGPU, avec trois essais : sans option, haute performance, basse consommation.
- Sans adaptateur, ou si la session WebGPU ne peut pas être créée, l'encodeur **revient au CPU** et la raison exacte est affichée.
- Si on change de mode alors que l'encodeur est chargé, la page affiche « prochain chargement : CPU (Décharger puis Charger) ».

## 2. Texte exact avant / après

**Carte « Chaîne »**

- Avant (3.10), après un encodage : `SOURCE ● Texte saisi … | OUTIL ● MiniLM-L6 v2 · EN RAM … | DESTINATION ● Similarité (cette page) … | Encodeur chargé : MiniLM-L6 v2 · RAG indisponible : index vide (vue Index)`. Pas de chemin, pas de métriques, pas de choix CPU/GPU.
- Après (3.11), avant tout encodage :
  - `① SOURCE — nom, caractères → ② TEXTE — découpage en passages → ③ VECTEURS — encodeur · appareil → ④ DESTINATION Similarité (cette page) en mémoire de la page, non conservé`
  - `Étape : en attente · ▶ Encoder`
  - `CALCUL ● CPU GPU mode choisi : CPU · appareil : — (encodeur non chargé)`

**Encodage vers « Similarité », CPU** (vrai MiniLM)

- Chemin : `① SOURCE Texte saisi 137 caractères → ② TEXTE 3 passage(s), une ligne = un passage (8 au plus) → ③ VECTEURS 3 × 384, encodage 163 ms · 54 ms / passage · CPU · WASM → ④ DESTINATION Similarité (cette page), matrice de similarité calculée, non conservée`
- Étape : `Terminé : 3 passage(s) · 384 dimensions · 163 ms · CPU · WASM OBS`. Le temps vaut la mesure `E.last.ms` (162,9 ms).

**Indexation d'un document long** (`long.txt`, 60 phrases)

- Pendant : `Étape en cours : ③ VECTEURS · encodage 1 / 15`
- Après :
  - `① SOURCE long.txt 5 630 caractères`
  - `② TEXTE 15 passage(s), découpage de l'Index : phrases · 500 · 1,5 ms`
  - `③ VECTEURS 15 × 384, encodage 2 874 ms · 192 ms / passage · CPU · WASM`
  - `④ DESTINATION IndexedDB +1 document · 15 passage(s) · stockage 2,8 ms · index : 1 doc / 15 pass.`

**Ligne CALCUL**

| Situation | Texte affiché |
|---|---|
| Mode GPU, Chrome sans WebGPU | `mode : GPU · appareil utilisé : CPU · WASM · 1 thread · repli : aucun adaptateur WebGPU fourni par le navigateur · essais : sans option → null ; {"powerPreference":"high-performance"} → null ; {"powerPreference":"low-power"} → null` |
| Mode GPU, Chrome avec WebGPU logiciel | `mode : GPU · appareil utilisé : GPU · WebGPU · google swiftshader (adaptateur logiciel, pas un vrai GPU)` |

Avec WebGPU logiciel :
- titre de la carte de calcul : `◆ GPU · ENCODEUR DOCUMENTAIRE · ONNX Runtime WebGPU` ;
- étape : `Terminé : 3 passage(s) · 384 dimensions · 5 129 ms · GPU · WebGPU`.

**Anglais** : `Done: 3 passage(s) · 384 dimensions · 198 ms · CPU · WASM`, et `mode: GPU · device used: CPU · WASM · 1 thread · fallback: no WebGPU adapter provided by the browser · attempts: …`

Tous les textes de cette recette sont dans `recette-3.11/preuves/textes-avant-apres.json`.

## 3. Le GPU testé ici est un GPU logiciel

Ce conteneur n'a **pas de vrai GPU**. Deux cas ont été testés :

1. **Chrome sans option** : aucun adaptateur WebGPU. Le repli sur CPU a bien lieu, avec sa raison (A-03).
2. **Chrome avec `--enable-unsafe-webgpu`** : Chrome fournit un adaptateur **logiciel**, SwiftShader. C'est le CPU qui imite un GPU.
   - La session WebGPU de l'encodeur est bien créée et calcule les vecteurs. Écart maximal avec les vecteurs CPU : 1,4 × 10⁻⁷ (E-03).
   - NEXUS affiche cet adaptateur comme logiciel : « (adaptateur logiciel, pas un vrai GPU) ».
   - Les temps mesurés avec SwiftShader (environ 5 s pour 3 phrases, contre 0,16 s sur CPU) **ne disent rien** de la vitesse d'un vrai GPU.

## 4. Captures (`recette-3.11/preuves/`)

| Capture | Ce qu'elle montre |
|---|---|
| `avant-3.10-carte-chaine.png`, `avant-3.10-embedding.png` | État avant |
| `apres-3.11-1-gpu-repli-cpu.png` | Mode GPU demandé, repli sur CPU avec la raison |
| `apres-3.11-2-encodage-cpu.png`, `apres-3.11-2b-carte-encodage.png` | Encodage vers Similarité, métriques |
| `apres-3.11-3-index-en-cours.png` | Indexation en cours, étape ③ allumée |
| `apres-3.11-4-index-termine.png` | Indexation terminée, chemin complet |
| `apres-3.11-5-gpu-logiciel.png`, `apres-3.11-5b-carte-gpu-logiciel.png` | GPU logiciel (SwiftShader) |
| `apres-3.11-tel-390-carte.png`, `apres-3.11-en-GB-carte.png`, `apres-3.11-bureau-1366x768-carte.png` | Téléphone, anglais, petit écran |

## 5. Contrôles

| Recette | Résultat | Fichier |
|---|---|---|
| `recette311.js` | **29/29** PASS | `resultats.txt` |
| Non-régression Inférence | **66/66** | `resultats-inference.txt` |
| RAG (recette 3.10) | **35/35** | `resultats-rag-3.10.txt` |
| Documents (recette 3.9) | **44/44** | `resultats-documents-3.9.txt` |

40 clés de langue ont été ajoutées (`i18n-3.11/`).

## 6. Non vérifié / limites

**Non vérifié**

- Un vrai GPU (WebGPU matériel) : ni sur ordinateur, ni sur Android, ni sur iOS.
- La vitesse réelle de l'encodeur sur GPU.

**Limites**

- En mode GPU, la carte RAM de l'encodeur montre toujours la mémoire WASM. La mémoire du GPU n'est pas mesurée.
- L'encodeur sur CPU reste sur 1 thread, comme avant.
- Sur téléphone, l'overlay « ÉCHANGES EN COURS » (comportement de la 3.4) recouvre le bas de la carte pendant un échange et 4 s après, puis disparaît.
