# NEXUS 0.71 — Contrôles de génération (jalon roadmap « 0.34 »)

**Date : 4 décembre 2026 · Fichier : `nexus-v0.71.html` (275 447 octets) · SHA-256 : `a1d7fd0b069182b184283da4b0fab215362fb875dd4538f4cdff467f1357baf9`**
**Départ : `nexus-v0.70.html`, non modifié.**

> Numérotation : le contenu est celui du jalon « 0.34 et suivants » de la roadmap (contrôles de génération). Le fichier est numéroté **0.71** parce qu'il est construit sur la 0.70 et contient donc le RAG. Un fichier « 0.34 » aurait laissé croire le contraire.

## En bref

1. **Graine de tirage.** NEXUS fait maintenant lui-même le tirage du prochain token. Il utilise un nombre u ∈ [0, 1[ calculé à partir d'une graine et du numéro du pas. Même graine, même prompt et mêmes paramètres donnent les mêmes IDs. Sans graine fixée, une graine nouvelle est tirée à chaque run et affichée, donc tout run est rejouable.
2. **Paramètres visibles et figés.** Les paramètres du prochain run sont affichés sous la saisie (clic = ⚙). Au lancement, ils sont figés et accompagnent le run : zone SÉLECTION, en-tête de la sortie, ⌁ Mesures, tableau des runs. Les modifier pendant un run n'a aucun effet sur ce run.
3. **Arrêt et reprise propres.** ■ arrête après le pas en cours sans décharger le modèle. Le délai entre le clic et l'accusé du worker est mesuré. **⏵ Reprendre** continue une réponse arrêtée ou coupée par la limite. Le worker reçoit les IDs exacts (prompt + réponse déjà produite), refait un prefill sur cette séquence, puis continue. Avec la même graine, la suite est celle qu'aurait donnée un run sans interruption : vérifié au token près.

## Ce qui change

- **Worker, sélection** : pénalité → température → top-k → top-p (inchangé), puis **tirage par NEXUS**. Les candidats gardés sont parcourus par probabilité décroissante. Le premier dont la probabilité cumulée dépasse u est choisi. Les logits sont ensuite réduits à cet ID, et Transformers.js (mode glouton) le recopie. La distribution de tirage est la même qu'en 0.70, seule la source du hasard change (graine au lieu de `Math.random`).
- **Worker, reprise** : nouveau chemin `model.generate({input_ids, attention_mask})` avec les IDs exacts, sans re-tokenisation. Le décodage incrémental repart de la réponse existante, ce qui évite les caractères coupés à la jonction. Le cache K/V n'est pas conservé entre deux appels : il est reconstruit par le prefill de reprise, ce que montrent les mesures.
- **Page** :
  - bouton ⏵ Reprendre, actif seulement si la reprise est possible, sinon une infobulle donne le motif : EOS, rechargement du modèle, fenêtre insuffisante, aucun ID produit ;
  - texte repris affiché en couleur atténuée, puis prolongé ;
  - compteur « tokens 25 / 25 (+15) » ;
  - u affiché sous l'ID choisi et dans la fenêtre Sélection ;
  - champ « Graine » dans ⚙, avec un bouton « Reprendre la graine du run n° » ;
  - réglages conservés localement.
- **⌁ Mesures** : nouvelles lignes « Paramètres et graine » et « Arrêt : demande → accusé du worker ». Le tableau des runs a une colonne paramètres, et les reprises y sont marquées ⏵.
- **Comprendre** : section « Graine, arrêt et reprise ».

## Invariants conservés

- Mêmes dépendances (Transformers.js 3.8.1, ONNX Runtime Web WASM, 1 thread), même format de pack, aucun appel réseau.
- En greedy, le choix est toujours l'argmax après pénalité (GEN-04). Le prompt envoyé est inchangé : RAG-02 et RAG-09 repassent.
- Non-régression complète rejouée sur la 0.71 : socle 0.33 **45/45**, embedding 0.50 **19/19**, index 0.60 **21/21**, RAG 0.70 **21/21**.

## Recette

Chrome 158 (Playwright), **file://**. LLM : **pack de test à poids aléatoires** (même générateur que les recettes précédentes, 64 couches, pour que ■ arrive pendant le calcul). Le texte produit n'a aucun sens. Ce qui est vérifié : le mécanisme (IDs, tirage, reprise). Ce qui ne l'est pas : le comportement de SmolLM2.

Résultat : **16 PASS / 0 FAIL** (`recette-0.71/recette071.log`).

| ID | Statut | Preuve |
|---|---|---|
| GEN-NAV | PASS | Ligne « ⚙ tirage · T 0.2 · top-k 50 · top-p 0.9 · pén. 1.1 · max 128 · graine auto » sous la saisie ; ⏵ désactivé au départ |
| GEN-01 paramètres figés | PASS | Réglages modifiés pendant le run (T 1,7, max 5, graine 1) sans effet : 30 IDs à T 1, graine 1234, affichés dans SÉLECTION, la sortie et ⌁ Mesures |
| GEN-02 reproductibilité | PASS | T = 1 sans filtre : graine 1234 deux fois → IDs identiques ; graine 99 → différents ; graine auto tirée, réutilisée → identiques ; run suivant → autre graine |
| GEN-03 tirage observé | PASS | 30 pas : u exposé, ID choisi par NEXUS = ID reçu, toujours parmi les candidats gardés ; recalcul indépendant du cumul : 25/25 concordants |
| GEN-04 greedy | PASS | Deux runs identiques, chaque ID = 1er après pénalité, ni graine ni u |
| GEN-05 arrêt propre | PASS | ■ à 6 IDs reçus → fin « arrêt » à 8 IDs sur 300, accusé du worker 0,3 ms après le clic, aucun ID ni paquet tardif 1,5 s après, modèle conservé |
| GEN-06 reprise exacte (greedy) | PASS | 40 IDs d'un trait = 15 (« limite ») + ⏵ 25 ; prefill de reprise sur 104 IDs = prompt 89 + 15 |
| GEN-07 reprise exacte (tirage) | PASS | Graine 777, T 1, pénalité 1,1 : 40 d'un trait = 15 + ⏵ 25 ; la graine du run repris est conservée |
| GEN-08 arrêt puis reprises | PASS | ■ après 10 IDs, ⏵ +10, ⏵ +130 : 150 IDs identiques au run de 150 d'un trait |
| GEN-09 refus de reprise | PASS | Motifs affichés : fenêtre (239 + 600 > 512), modèle rechargé ; appel forcé refusé, session prête |
| GEN-10 réglage de la graine | PASS | ⚙ → graine 2026 → conservée après rechargement de la page |
| GEN-UI 1366×768, 1700×900, 900 px | PASS | Aucun débordement, chevauchement ni coupure ; une colonne à 900 px |
| OFF-01* / ERR | PASS | 0 requête non locale ; 0 erreur JS |

| ID | Statut | Motif |
|---|---|---|
| Graine et reprise avec **SmolLM2-135M réel** | **NON EXÉCUTÉ** | Hugging Face bloqué dans l'environnement de test. Le mécanisme ne dépend pas du modèle, mais les arrondis du prefill de reprise peuvent, rarement, changer un tirage proche d'une frontière |
| Rendu sur votre machine | NON EXÉCUTÉ | À confirmer de votre côté |

## Constats

1. **La reprise n'est pas gratuite.** Comme le cache K/V n'est pas conservé entre deux appels à la bibliothèque, chaque reprise refait un prefill sur tout ce qui précède. C'est visible dans ⌁ Mesures (prefill plus long) et c'est pédagogique : c'est exactement le travail que le cache évite pendant une génération continue.
2. **Égalité au token près.** Elle tient sur le pack de test (écart cache / sans cache d'environ 4·10⁻⁶ sur les logits). Avec un vrai modèle quantifié, un tirage dont u tombe très près d'une frontière pourrait basculer. C'est à vérifier sur SmolLM2.
3. **L'arrêt est coopératif.** Le worker termine le passage en cours. Avec un modèle lent, cela peut prendre la durée d'un pas. Au-delà de 5 s, l'arrêt forcé (worker terminé, modèle déchargé) reste en place, comme avant.

## À vérifier chez vous (SmolLM2 réel)

1. ⚙ : graine 42, échantillonnage. ▶ deux fois le même prompt : les deux réponses doivent être identiques.
2. ⚙ : max 20. ▶ → fin « limite » → ⏵ Reprendre (max 40) : la réponse continue sans répétition ni coupure de mot.
3. Comparer avec un run d'un trait de 60 tokens et la même graine : même texte attendu.

## Retour arrière

Rouvrir `nexus-v0.70.html`. Les réglages ajoutés (graine) sont ignorés par la 0.70.
