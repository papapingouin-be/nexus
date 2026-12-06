# NEXUS 0.90 — Circuits (orchestration)

**Date : 4 décembre 2026 · Fichier : `nexus-v0.90.html` (359 960 octets) · SHA-256 : `d6b5a5dbed6635543c7fbcd6cbf33ed6503bbe84f51d858a2d0e72baa42a1a47`**
**Départ : `nexus-v0.80.html`, non modifié.**

## En bref

Une nouvelle vue **Circuits**. Un circuit est un petit schéma de composants reliés par des ports typés. Chaque composant appelle le **vrai moteur** déjà présent dans NEXUS : encodeur, index, LLM, outils. Rien n'est simulé dans l'application.

| Composant | Entrées | Sorties | Moteur appelé |
|---|---|---|---|
| ENTRÉE | — | question (Texte) | la question saisie |
| ENCODEUR | texte (Texte) | vecteur (Vecteur) | encodeur chargé (vue Embedding), rôle « query » |
| RECHERCHE | vecteur (Vecteur) | passages (Passages) | index (vue Index), top-k et seuil |
| PROMPT | question (Texte), passages (Passages, facultatif) | prompt (Prompt) | composition exacte du worker (budget compté par le tokenizer) |
| LLM | prompt (Prompt, plusieurs sources) | réponse (Réponse) | LLM chargé (vue Inférence), un run réel par appel |
| OUTILS | réponse (Réponse) | suite (Prompt), finale (Réponse) | outils de la 0.80, avec schémas et politiques |
| GABARIT | texte (Texte) | texte (Texte) | remplace `{texte}` dans un modèle |
| SORTIE | réponse (Réponse) | — | réponse finale |

Cinq circuits d'exemple sont fournis : **LLM seul**, **RAG**, **LLM + outils**, **RAG + outils**, **Deux passes**. On peut en créer d'autres en JSON, les vérifier, les exporter et les réimporter.

## Règles

- **Vérification avant exécution** :
  - types compatibles (seule conversion permise : une Réponse est un Texte) ;
  - entrées obligatoires reliées, une seule source par entrée sauf ports marqués « plusieurs sources » ;
  - une seule ENTRÉE, identifiants uniques, ports existants, limites valides ;
  - toute boucle doit passer par un composant OUTILS, qui la borne.
  Un circuit invalide n'est ni exécuté ni enregistré.
- **Seuls les composants opérationnels s'exécutent** : un composant dont le moteur n'est pas prêt (aucun encodeur, index vide ou incompatible, aucun LLM) est grisé, avec la raison, et ▶ est désactivé.
- **Limites globales par exécution** : nombre d'étapes, nombre d'appels LLM, nombre de tokens générés. Une limite atteinte arrête le circuit **sans réponse finale** et le dit.
- **Pendant un circuit** : ▶ manuel, ⏵ Reprendre et changement de vue sont bloqués ; ■ arrête le run en cours et le circuit.
- **Trace** : chaque début et fin de composant et chaque transfert (avec un résumé de la donnée) est enregistré. **↻ Rejouer la trace** rejoue la trace à l'écran, sans aucun calcul. La trace s'exporte en JSON avec l'environnement (version, fichiers du LLM et tailles, signature de l'encodeur, empreinte de l'index, politique des outils).
- **Configuration** : export et import JSON (`nexus-circuit` v1), éditeur JSON avec vérification avant enregistrement.

## Ce qui change ailleurs

- `startRun` accepte un texte, des paramètres et des passages fournis par un circuit ; il refuse un lancement manuel pendant un circuit.
- Groupe « Circuit » dans ⌁ Mesures ; nouvelle section dans Comprendre.
- Aucun changement quand on n'utilise pas la vue Circuits (non-régression ci-dessous).

## Recette

Chrome (Playwright), **file://**. Modèles : **LLM = pack de test à poids aléatoires** (fenêtre 4 096 ; pack lent de 64 couches pour l'arrêt) ; **encodeur = MiniLM-L6 v2 réel** ; index construit sur `corpus-rag`.

Résultat : **18 PASS / 0 FAIL** (`recette-0.90/recette090.log`).

| ID | Statut | Preuve |
|---|---|---|
| CIR-NAV | PASS | Vue seule visible, 5 circuits d'exemple, tous bloqués sans modèle, avec la raison ; ▶ désactivé |
| CIR-01 vérification | PASS | 10 circuits invalides refusés avec un message exact : type incompatible, type inconnu (`shell`), entrée non reliée, boucle sans OUTILS, entrée reliée 2 fois, identifiant en double, port inexistant, limite à 0, deux entrées, JSON illisible ; aucun enregistré |
| CIR-02 opérationnel | PASS | LLM seul chargé : « LLM seul » exécutable, « RAG » bloqué (encodeur, index grisés) ; exécution forcée refusée, aucun run lancé |
| CIR-03 LLM seul | PASS | Trace complète ; 89 IDs de prompt, 128 IDs générés, **identiques** à un run direct |
| CIR-04 RAG réel | PASS | Vecteur 384 dimensions, 3 passages candidats, prompt de 585 IDs (dont 349 de passages) = RAG direct 585 ; sorties identiques ; source `atelier-nord-relais-R17.txt §0` |
| CIR-05 boucle outils | PASS — **SIMULATION DE RECETTE** | Les propositions du modèle sont remplacées par la recette ; le LLM et la calculatrice tournent réellement. 12×7 → 84, 84+1 → 85, 1/0 → erreur réinjectée, 2+2 → 4, puis 5e appel LLM refusé : « limite de 4 appel(s) LLM » ; le dernier prompt contient 84 et 85 |
| CIR-05b limite du composant OUTILS | PASS — **SIMULATION DE RECETTE** | max 1 : 2e proposition « non exécuté », la réponse passe par la sortie « finale » |
| CIR-06 deux passes | PASS | Le prompt du 2e LLM commence par la consigne du gabarit suivie de la réponse du 1er |
| CIR-07 limites | PASS | maxTokens 30 et maxSteps 3 arrêtent le circuit avec le motif, sans réponse finale |
| CIR-08 arrêt | PASS | ■ pendant le LLM : run « arrêt », composant en erreur, session prête, navigation rétablie |
| CIR-09 reproductibilité | PASS | Graine 42, T = 1 : deux exécutions identiques ; trace exportée (20 événements + environnement) ; configuration exportée, supprimée, réimportée : même réponse |
| CIR-10 relecture | PASS | 6 paquets rejoués = 6 transferts enregistrés ; aucun run ni encodage pendant la relecture |
| CIR-11 verrouillage | PASS | ▶ manuel refusé, navigation désactivée, reprise refusée pendant le circuit |
| CIR-UI 1366×768, 1700×900, 900 px | PASS | Listes, vérification, synoptique, trace et commandes visibles, sans débordement |
| OFF-01* / ERR | PASS | 0 requête non locale, 0 erreur JS |

Non-régression rejouée sur la 0.90 : 0.33 **45/45**, 0.50 **19/19**, 0.60 **21/21**, 0.70 **21/21**, 0.71 **16/16**, 0.80 **18/18** (`recette-0.90/logs/nr-summary.txt`).

| ID | Statut | Motif |
|---|---|---|
| **Circuits avec SmolLM2-135M réel** | **NON EXÉCUTÉ** | Hugging Face bloqué ici |
| **Circuits RAG avec E5 réel** | **NON EXÉCUTÉ** | Idem ; MiniLM réel testé |
| Boucle d'outils sans simulation | NON EXÉCUTÉ | Le pack de test ne propose pas d'appel ; SmolLM2-135M n'est pas validé pour l'appel d'outils |
| Rendu sur votre machine | NON EXÉCUTÉ | À confirmer de votre côté |

## Constats

1. **Deux limites se croisent dans une boucle d'outils** : celle du composant OUTILS (nombre d'appels exécutés) et celle du circuit (nombre d'appels LLM). La première atteinte gagne. La recette contrôle chacune séparément (CIR-05 et CIR-05b). La première écriture de CIR-05 supposait le contraire ; c'est le test qui a été corrigé, le comportement était le bon.
2. **Un circuit RAG donne exactement le même prompt qu'un RAG direct** (585 IDs dans les deux cas), car il passe par la même composition du worker.
3. **La relecture n'invente rien** : elle n'affiche que les transferts enregistrés, avec leur résumé.

## À vérifier chez vous (SmolLM2 réel)

1. Vue Circuits, « LLM seul » : même réponse qu'en vue Inférence avec les mêmes paramètres ?
2. « RAG » avec votre encodeur et votre index : les sources affichées sont-elles celles de la vue RAG ?
3. « LLM + outils », « What is 1234 times 5678? » : le modèle propose-t-il un appel ?

## Retour arrière

Rouvrir `nexus-v0.80.html`. Les circuits enregistrés (`nexus.circuits` dans le stockage local) sont ignorés par les versions antérieures.
