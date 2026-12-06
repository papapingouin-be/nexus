# NEXUS 0.70 — RAG (génération augmentée par recherche)

**Date : 4 décembre 2026 · Fichier : `nexus-v0.70.html` (264 128 octets) · SHA-256 : `8ca3ba4f71757f98cd1cb65568f0ce4b8c7764e9837845e4c632923e3aefee55`**
**Départ : `nexus-v0.60.html`, non modifié.**

## En bref

Dans la vue Inférence, un bouton **RAG** ajoute une étape avant la génération :
1. la question est encodée par l'encodeur documentaire ;
2. elle est comparée à tous les passages de l'index ;
3. les meilleurs passages sont **recopiés dans le prompt**, tant que le budget de tokens le permet ;
4. le LLM génère comme d'habitude.

Tout est observable : requête et vecteur, classement complet avec la raison de chaque rejet, budget compté par le **tokenizer du LLM**, message final envoyé, et sources sous la réponse. **⇄ Comparer** lance la même question sans puis avec RAG. Les poids du LLM ne changent pas. Le RAG ne garantit pas l'absence d'hallucination, et NEXUS ne le prétend pas.

## Ce qui change

### 1. Chaîne RAG
- **Requête** : encodeur, rôle « query » (préfixe `query: ` pour E5). La durée est mesurée.
- **Recherche** : produit scalaire avec chaque passage, puis **top-k** et **seuil** réglables. Chaque passage classé reçoit un état : candidat, sous le seuil, hors top-k, injecté, ou dépasse le budget.
- **Composition**, dans le worker du LLM : consigne, puis `Sources:` et les passages numérotés `[1] (document §n)`, puis `Question: …`. Les candidats sont ajoutés dans l'ordre du classement tant que le **nombre exact de tokens** qu'ils occupent dans le prompt (gabarit de conversation compris) tient dans le budget. Si un passage ne tient pas, il est écarté et le suivant est essayé. Le budget est **réduit automatiquement** pour respecter la fenêtre de contexte : fenêtre − sortie max − consigne et question. Sans passage retenu, le prompt dit `Sources: none found.`
- La **consigne** par défaut est en anglais, car SmolLM2 est anglophone : répondre seulement à partir des sources, citer [n], dire « je ne sais pas » si la réponse n'y est pas. Elle est modifiable.
- **Réglages** (top-k 3, seuil 0,2, budget 400 tokens, consigne) dans l'inspecteur RAG, conservés localement.
- Avec RAG, l'historique de conversation n'est pas renvoyé.

### 2. Affichage
- **Bande RAG** au-dessus du tokenizer : scores des premiers passages (les injectés marqués [n]), puis « requête → 384 dim · N passages comparés · k injectés, x / budget tokens ». Un clic ouvre l'inspecteur.
- **Inspecteur RAG** :
  1. requête et vecteur ;
  2. classement complet (score, document, position, tokens LLM, état) ;
  3. budget, avec une barre « consigne et question / passages » sur la fenêtre ;
  4. message envoyé au LLM et texte complet après gabarit ;
  5. réglages ;
  6. limites du RAG.
- **Ligne des sources** sous la réponse : `[1] document §n (score)`, ou « aucune » avec la raison.
- **Animations** : paquet « requête » de la saisie vers la bande RAG, puis paquet « k passages · x tok » vers le tokenizer, avant les IDs.
- Le compteur d'entrée précise « dont x de passages RAG ». La RAM affiche séparément la mémoire WASM du worker encodeur. Le registre des mesures a un groupe « RAG n° » : encodage, recherche, passages injectés, tokens / budget.
- **⇄ Comparer** : deux runs enchaînés, même session, même question, en **greedy** (déterministe ; le réglage de tirage est rétabli ensuite). Puis une fenêtre côte à côte : réponses, tokens de prompt (dont passages), IDs générés, motif de fin, délai au premier token, prefill, sources. La fenêtre rappelle que NEXUS ne juge pas l'exactitude des réponses.
- **Arrêt pendant la recherche** : rien n'est envoyé au LLM, la session reste prête.
- **Refus explicites** : RAG sans encodeur, index vide, index produit par un autre encodeur.

## Invariants conservés
- Sans RAG, un run est identique à la 0.60 : même prompt au token près, vérifié par RAG-09.
- Le worker du LLM n'a qu'un ajout : la composition du prompt quand une demande RAG arrive. Sélection, observation des passages, K/V, arrêt et mesures sont inchangés.
- Aucune dépendance ajoutée. Aucune requête réseau : la question, les documents et les prompts restent dans le navigateur.

## Recette

Chrome 158 (Playwright), **file://** :
- **encodeur : all-MiniLM-L6-v2 réel** (FP32) ;
- **LLM : pack de test à poids aléatoires**, 2 couches, fenêtre de 512, tokenizer de test très morcelant. Le texte produit n'a aucun sens.
- Corpus : `corpus-rag/` (3 documents fictifs, 9 questions).

Ce qui est vérifié : la recherche réelle, le classement, le budget, l'égalité entre le prompt injecté et les `input_ids` réels, les sources, la comparaison. **Ce qui ne l'est pas : la qualité des réponses de SmolLM2 avec RAG.**

Résultat : **21 PASS / 0 FAIL**. Non-régression sur la 0.70 : 0.33 **45/45**, 0.50 **19/19**, 0.60 **21/21**.

| ID | Statut | Preuve |
|---|---|---|
| RAG-NAV | PASS | Bande RAG « désactivé » au-dessus du tokenizer ; ⇄ désactivé ; géométrie correcte |
| RAG-00 | PASS | RAG activé sans encodeur : run refusé avant tout envoi au LLM, motif affiché |
| RAG-01 | PASS | Requête de 13 tokens encodeur → classement réel (relais §0 0,587, §1 0,399, station 0,240) → texte des passages injectés présent tel quel dans le prompt gabarisé ; ordre des événements : recherche, composition, gabarit, IDs |
| RAG-02 (budget = tokens réels) | PASS | **input_ids réellement transmis au prefill : 417 = total composé 417 = 236 (consigne, question, gabarit) + 181 (passages)** ; 181 ≤ budget 236, réduit de 400 par la fenêtre (512 − 40 − 236) |
| RAG-03 | PASS | Sources : « [1] atelier-nord-relais-R17.txt §1 (0.40) » |
| RAG-04 | PASS | Paquets requête → RAG → tokenizer observés |
| RAG-05 | PASS | Budget 60 : les 3 candidats écartés (« dépasse le budget » : 349, 181 et 151 tokens) ; budget 0 : « Sources: none found. » ; seuil 0,95 : aucun candidat, sources « aucune » avec la raison |
| RAG-06 | PASS | Sortie max 200 sur une fenêtre de 512 : budget de 2000 ramené à 74 = 512 − 200 − 238 ; aucune demande refusée |
| RAG-07 | PASS | **6/6 : bon document en tête ; 6/6 : la réponse attendue est dans les 3 passages candidats.** Avec la fenêtre de 512 du pack de test, un seul passage tient dans le budget, et il contient la réponse dans **4/6** cas. Voir le constat 1 |
| RAG-08 (sans réponse) | PASS (observation) | Prix du relais : score 0,62, 1 passage injecté ; manchots : 0,39, 1 injecté ; Coupe du monde : 0,08, aucun (« none found »). Le seuil n'écarte que la question hors sujet : le refus de répondre repose sur la consigne et sur le LLM, invérifiable avec le pack de test |
| RAG-09 (comparaison) | PASS | Deux runs greedy enchaînés : sans RAG, prompt de 97 tokens ; avec RAG, 378 tokens dont 152 de passages, source serre §1 (0,64). Tirage rétabli ensuite. Un run ordinaire sans RAG a exactement le même prompt (97) |
| RAG-10 | PASS | ■ juste après ▶ : fin « arrêt », aucun gabarit envoyé au LLM ; le run suivant est normal |
| RAG-11 | PASS | Index d'un autre encodeur : run refusé, motif affiché, ⇄ désactivé |
| RAG-12 | PASS | Registre : encodage de la requête 16,5 ms (OBS), recherche (OBS), passages injectés, tokens / budget 181 / 239 |
| RAG-13 | PASS | Inspecteur : requête, recherche, budget, message envoyé |
| RAG-14 | PASS | Réglages (top-k 4, budget 350, RAG actif) conservés après rechargement |
| RAG-UI (1366×768, 1700×900, 900 px) | PASS | Bande RAG, tokenizer, saisie (≥ 40 px) et sources visibles ; aucun débordement ni chevauchement |
| OFF-01* / ERR | PASS | 0 requête non locale ; 0 erreur JS |

| ID | Statut | Motif |
|---|---|---|
| **RAG avec SmolLM2-135M-Instruct réel** : réponses avec et sans RAG sur les 9 questions | **NON EXÉCUTÉ** | Hugging Face bloqué ici. C'est le test qui dira si le modèle utilise vraiment les sources. Procédure dans `corpus-rag/questions.md` |
| Comptage des tokens avec le vrai tokenizer de SmolLM2 | NON EXÉCUTÉ | Même motif. Le mécanisme est indépendant du tokenizer (RAG-02) |
| Rendu sur votre machine | NON EXÉCUTÉ | À confirmer de votre côté |

Fichiers : `recette-0.70/` (scripts, journaux, captures 50 à 56, et `build/` pour reconstruire 0.50, 0.60 et 0.70 à partir de la 0.33), `corpus-rag/`.

## Constats utiles
1. **Le meilleur passage ne contient pas toujours la réponse.** Avec MiniLM réel, le bon document est toujours en tête (6/6), mais le passage n°1 contient la réponse dans 4 cas sur 6. Les 3 premiers la contiennent dans 6 cas sur 6. D'où le top-k de 3 par défaut et un budget de 400 tokens. Avec le tokenizer de SmolLM2 (environ 4 caractères par token en anglais), cela devrait suffire pour 3 passages de 500 caractères. C'est à vérifier dans l'inspecteur RAG.
2. **Le score ne détecte pas l'absence de réponse.** « Quel est le prix du relais R-17 ? » obtient 0,62, plus que deux questions qui ont une réponse. Un seuil ne remplace pas la consigne « dites que vous ne savez pas », ni la vérification par ⇄ Comparer.
3. **Le RAG allonge le prefill.** Les passages comptent dans le prompt : 97 → 378 tokens sur la comparaison. L'effet sur le délai au premier token est visible dans ⇄ Comparer et dans ⌁ Mesures.
4. MiniLM est anglophone : une question en français sur un corpus anglais donnera de mauvais scores. Pour un corpus français, E5-small multilingue, avec un LLM qui comprend le français (Qwen2.5, non validé dans NEXUS).

## À vérifier chez vous (SmolLM2 réel)
1. Charger SmolLM2 135M (Inférence), MiniLM (Embedding), puis Index → Corpus d'exemple.
2. Inférence → RAG : activé. Pour chaque question de `corpus-rag/questions.md`, cliquer ⇄ Comparer.
3. Noter :
   - sans RAG : SmolLM2 ne peut pas connaître ces faits inventés ;
   - avec RAG : la réponse est-elle juste et soutenue par la source citée ?
   - pour les 3 questions sans réponse : le modèle dit-il qu'il ne sait pas ?
4. Inspecteur RAG : le passage qui contient la réponse est-il injecté ? Combien de tokens de passages ?

## Limites
- Recherche en force brute et index chargé en mémoire (voir 0.60).
- Pas de reclassement (reranker), pas de recherche hybride par mots-clés, pas de citations vérifiées automatiquement.
- La consigne est un texte. Un petit modèle (135M) peut l'ignorer : c'est précisément ce que ⇄ Comparer permet de voir.
- Outils (V0.8x) et orchestration (V0.9x) ne sont pas commencés, comme demandé.

## Retour arrière
Rouvrir `nexus-v0.60.html` (index conservé) ou une version antérieure.
