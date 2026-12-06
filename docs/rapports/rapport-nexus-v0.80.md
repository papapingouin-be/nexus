# NEXUS 0.80 — Outils

**Date : 4 décembre 2026 · Fichier : `nexus-v0.80.html` (311 718 octets) · SHA-256 : `cd1c4dcafc6472037f19ad937c2692939edc50114322d58e891767872b893310`**
**Départ : `nexus-v0.71.html`, non modifié.**

## En bref

Une nouvelle vue **Outils** et un bouton **○ Outils** dans la vue Inférence. Quatre fonctions locales et déterministes sont écrites dans NEXUS :

| Outil | Rôle | Arguments (schéma) |
|---|---|---|
| `calculator` | expression arithmétique : + − × / % ^, parenthèses, sqrt, abs, round, floor, ceil, ln, log10, min, max, pi, e | `expression` : texte, 1 à 200 caractères |
| `convert_units` | longueur, masse, volume, température | `value` : nombre ; `from`, `to` : unité dans une liste fermée |
| `days_between` | jours entre deux dates (UTC) | `start`, `end` : texte au format AAAA-MM-JJ |
| `text_stats` | caractères, mots, phrases, lignes | `text` : texte, 5 000 caractères au plus |

Le modèle ne fait que **proposer** un appel, sous forme de texte : `<tool_call>{"name": …, "arguments": {…}}</tool_call>`. NEXUS enchaîne alors six étapes visibles :

1. **Proposition** : le texte du modèle ou un texte saisi à la main.
2. **Analyse** : balise, puis JSON.
3. **Validation** : arguments contrôlés contre le schéma, sans conversion implicite (`"12"` n'est pas un nombre).
4. **Autorisation** : politique de chaque outil (exécuter sans demander, demander à chaque appel, désactivé).
5. **Exécution** : fonction locale, durée mesurée.
6. **Réinjection** : le résultat, ou l'erreur, est renvoyé au modèle dans un message de rôle `tool`, puis le LLM génère à nouveau.

Le nombre d'appels par question est **limité** (3 par défaut, 1 à 5). **Aucun code produit par le modèle n'est exécuté.** La calculatrice est un analyseur écrit à la main, sans `eval` ni `Function`. Aucun accès réseau, aucun fichier.

## Ce qui change

- **Vue Outils** :
  - catalogue avec le schéma et la politique de chaque outil ;
  - règles et consigne système envoyée au modèle ;
  - synoptique des six étapes, coloré par résultat ;
  - essai à la main, en arguments JSON ou en texte de réponse ;
  - journal des appels, exportable en JSON.
- **Réinjection d'un essai** : « ↪ Réinjecter dans le LLM » relance le vrai LLM avec la question, la proposition saisie et le résultat. La sortie l'indique : « [proposition saisie à la main] ».
- **Vue Inférence** :
  - bouton ○/● Outils ;
  - ligne « Outils » sous la réponse (appels, résultats, fin de chaîne) ;
  - réponses précédentes de la chaîne affichées en couleur atténuée ;
  - paquets « appel » et « résultat » ;
  - groupe « Outils n° » dans ⌁ Mesures.
- **Consigne système** : en anglais, elle liste les outils autorisés (nom, description, schéma). Un outil désactivé en est retiré. Avec RAG, elle est **comptée** dans le budget exact du worker.
- Le bouton RAG devient compact (○/● RAG) pour laisser la place au bouton Outils.

## Invariants conservés

- Outils désactivés : le prompt est identique à celui de la 0.71 (TOOL-11).
- Mêmes dépendances, même format de pack, aucun appel réseau.
- Non-régression rejouée sur la 0.80 : 0.33 **45/45**, 0.50 **19/19**, 0.60 **21/21**, 0.70 **21/21**, 0.71 **16/16**.

## Recette

Chrome 158 (Playwright), **file://**. Modèles utilisés :
- **LLM : pack de test à poids aléatoires**, avec une fenêtre de 4 096 positions, car la consigne des outils dépasse 512 tokens avec le tokenizer de test, très morcelant. Il ne propose jamais d'appel.
- **Encodeur : MiniLM-L6 v2 réel**, pour le scénario RAG + outils.

Résultat : **18 PASS / 0 FAIL** (`recette-0.80/recette080.log`).

| ID | Statut | Preuve |
|---|---|---|
| TOOL-NAV | PASS | Vue Outils seule visible, 4 outils, géométrie correcte |
| TOOL-01 calculatrice | PASS | (12+3)×4 = 60 ; 2^10 = 1024 ; −2^2 = −4 ; 2^3^2 = 512 ; sqrt(16)+abs(−3) = 7 ; 0,1+0,2 = 0,3 ; max(3,7,5) % 4 = 3 ; round(pi×100)/100 = 3,14 ; 1e3/8 = 125 |
| TOOL-02 erreurs contrôlées | PASS | Division par zéro, expression incomplète, `alert(1)`, `process.exit()`, `constructor`, `toString(1)`, `__proto__`, parenthèse manquante, `sqrt(-1)`, texte entre guillemets : tous refusés avec un message ; 301 caractères → refusé par le schéma ; aucun `eval`/`Function`/`import` dans le code des outils |
| TOOL-03 schémas | PASS | Type incorrect, argument manquant, argument inconnu, `"12"` au lieu de 12, unité hors liste, date mal formée, tableau au lieu d'objet : tous « invalide », avec le motif |
| TOOL-04 fonctions locales | PASS | 12 in = 30,48 cm ; 100 °C = 212 °F ; 0 K = −273,15 °C ; 5 kg = 11,023 lb ; kg → m refusé ; sous le zéro absolu refusé ; 337 jours du 1/1 au 4/12/2026 ; 2 jours en février 2024 (bissextile) ; 30 février refusé |
| TOOL-05 analyse | PASS | Pas de balise → « aucun appel » ; objet, tableau, arguments en chaîne JSON → exécutés ; balise non refermée, JSON invalide, outil inconnu (`shell`) → « invalide » |
| TOOL-06 politique | PASS | « Demander » : fenêtre d'autorisation, étape « en attente » ; Refuser → refusé ; Autoriser → exécuté ; « désactivé » → refusé et retiré de la consigne |
| TOOL-07 run réel | PASS | Consigne des outils présente dans le prompt gabarisé ; 1 678 IDs transmis = comptés ; réponse du pack de test analysée → aucun appel, affiché comme tel |
| TOOL-08 réinjection réelle | PASS | Proposition saisie → 84 → nouveau run LLM avec system + user + assistant + tool ; le prompt contient `<|im_start|>tool {"name":"calculator","result":{"value":84}}` |
| TOOL-09 boucle et limite | PASS — **SIMULATION DE RECETTE** | Les réponses du modèle sont remplacées par des propositions écrites par la recette ; le LLM tourne réellement entre chaque étape. Appel 1 exécuté et réinjecté ; appel 2 (84/0) en erreur et réinjecté comme erreur ; appel 3 non exécuté (limite de 2) ; chaîne arrêtée |
| TOOL-10 RAG + outils | PASS | Prompt réel 2 172 IDs = composé 2 172 = base 1 823 (consignes, question, gabarit) + passages 349 ≤ budget 400 |
| TOOL-11 outils désactivés | PASS | Prompt sans consigne d'outils, ligne masquée |
| TOOL-12 journal exporté | PASS | 48 appels, format `nexus-tool-log` v1 |
| TOOL-UI 1366×768, 1700×900, 900 px | PASS | Vue Outils et barre d'inférence sans débordement, chevauchement ni coupure |
| OFF-01* / ERR | PASS | 0 requête non locale, 0 erreur JS |

| ID | Statut | Motif |
|---|---|---|
| **Appel d'outil proposé par SmolLM2-135M réel** | **NON EXÉCUTÉ** | Hugging Face bloqué ici. De plus, SmolLM2-135M n'a pas été validé pour l'appel d'outils. Il est probable qu'il en propose rarement, ou avec un JSON invalide. NEXUS le montrera sans le corriger |
| Boucle automatique sans simulation | NON EXÉCUTÉ | Le pack de test ne produit pas de texte sensé ; la boucle a été vérifiée avec des réponses remplacées (TOOL-09), et la réinjection avec le vrai moteur (TOOL-08) |
| Rendu sur votre machine | NON EXÉCUTÉ | À confirmer de votre côté |

## Constats

1. **Un défaut évité grâce à la recette.** La première version de la calculatrice acceptait `constructor` comme nom de constante, par la chaîne de prototypes JavaScript. Ce n'était pas exploitable (le résultat était refusé), mais c'était faux. La recherche se fait maintenant seulement parmi les noms déclarés (`Object.hasOwn`). Un test le vérifie (TOOL-02).
2. **La consigne des outils coûte cher en tokens.** Elle fait environ 1 600 caractères, soit environ 400 tokens avec SmolLM2 (à mesurer) et beaucoup plus avec le tokenizer de test. Sur la fenêtre de 8 192 tokens de SmolLM2, cela passe. Avec RAG, c'est pris sur le budget de manière exacte.
3. **Les erreurs sont renvoyées au modèle.** Un appel invalide ou en erreur est réinjecté comme `{"name", "error"}`, pour que le modèle puisse corriger. Ces erreurs comptent dans la limite, ce qui empêche une boucle infinie.

## À vérifier chez vous (SmolLM2 réel)

1. Vue Inférence, ● Outils, puis demander « What is 1234 times 5678? ». Observer la ligne Outils : appel proposé ? JSON valide ?
2. Vue Outils, essai à la main : `calculator` `{"expression": "1234*5678"}` → ↪ Réinjecter. Le modèle utilise-t-il le résultat dans sa réponse ?
3. ⌁ Mesures : nombre d'IDs de la consigne des outils.

## Retour arrière

Rouvrir `nexus-v0.71.html`. Les réglages d'outils (`nexus.tools` dans le stockage local) sont ignorés par les versions antérieures.
