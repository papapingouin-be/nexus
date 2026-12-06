# NEXUS 1.0 — Recette globale

**Date : 4 décembre 2026 · Fichier : `nexus-v1.0.html` (376 703 octets) · SHA-256 : `4609448a9d72e1d480b6818880dd7f324bdc0b3cc3b7378249115ec75db31ad8`**
**Départ : `nexus-v0.90.html`, non modifié. Aucun changement des moteurs.**

## En bref

La 1.0 ne rajoute pas de mécanisme. Elle rend l'ensemble utilisable et vérifiable :

- **Bouton ⓘ (À propos)**, avec quatre onglets :
  - **Guide** : 7 parcours (charger un modèle, génération pas à pas, texte → vecteur, index, RAG, outils, circuits), chacun avec « Aller à la vue ».
  - **Données et mémoire** : moteurs chargés et ⏏ Décharger ; chaque réglage enregistré dans le navigateur avec sa taille (OBS) et un bouton Effacer ; l'index (IndexedDB) avec l'occupation mesurée par le navigateur et « Vider l'index » ; « Tout effacer » avec confirmation. Les fichiers de modèles ne sont jamais touchés.
  - **Traçabilité** : version, tailles et SHA-256 des 10 versions précédentes, session (LLM, encodeur et empreinte de son poids, index et son empreinte, outils autorisés), capacités du navigateur (OBS : cœurs, mémoire, WASM/SIMD, isolation, WebGPU présent mais non utilisé). Export d'une fiche JSON `nexus-traceability`.
  - **Limites connues** : 11 limites, reprises dans `doc/LIMITES-CONNUES.md`.
- **Documentation** (`doc/`) : guide utilisateur, documentation technique (architecture, protocoles, formats, données), limites connues, traçabilité des versions.
- **7 exemples de circuits** (`exemples-circuits/`) : les 5 circuits intégrés exportés, plus « RAG puis résumé » et « Consigne en français ».

## Recette globale

Chrome (Playwright), **file://**, un seul parcours enchaîné dans la même session, hors ligne. Modèles : **LLM = pack de test à poids aléatoires** (placé sous les noms de fichiers de SmolLM2, d'où le nom affiché dans la fiche) ; **encodeur = MiniLM-L6 v2 réel** ; corpus `corpus-rag`.

Résultat : **12 PASS / 0 FAIL** (`recette-1.0/logs/recette100.log`).

| ID | Statut | Preuve |
|---|---|---|
| G-01 démarrage hors ligne | PASS | Titre, en-tête et pied en 1.0 ; les 6 vues s'ouvrent ; 0 requête non locale |
| G-02 guide | PASS | 7 parcours ; chaque « Aller à la vue » ouvre la bonne vue et referme la fenêtre |
| G-03 inférence | PASS | Pack chargé depuis les fichiers ; 85 IDs de prompt, 40 IDs générés |
| G-04 embedding, index, RAG | PASS | Vecteur 384 dimensions ; 3 documents, 6 passages ; passages injectés de `atelier-nord-relais-R17.txt`, 349 tokens ≤ budget 400 |
| G-05 outils | PASS | (12+3)×4 → 60 exécuté ; `alert(1)` → erreur contrôlée |
| G-06 exemples de circuits | PASS | Les 7 fichiers livrés importés, vérifiés et exécutés avec les vrais moteurs, sans arrêt de limite |
| G-07 traçabilité | PASS | Tailles et SHA-256 des 10 versions affichées **recalculés sur les fichiers publiés** : identiques ; fiche exportée avec LLM, encodeur, empreinte de l'index, protocole `file:` |
| G-08 limites connues | PASS | 11 limites affichées |
| G-09 données et mémoire | PASS | Tailles affichées = tailles réelles ; « Effacer » d'un réglage rétablit sa valeur par défaut ; ⏏ décharge le LLM seul ; « Tout effacer » demande confirmation puis efface réglages, circuits et index ; **après rechargement**, tout est bien vide |
| G-UI | PASS | 4 onglets × 3 tailles (1366×768, 1700×900, 900 px) : dans le cadre, sans défilement horizontal |
| OFF-01* / ERR | PASS | 0 requête non locale, 0 erreur JS sur tout le parcours |

**Non-régression complète rejouée sur la 1.0** : 0.33 **45/45**, 0.50 **19/19**, 0.60 **21/21**, 0.70 **21/21**, 0.71 **16/16**, 0.80 **18/18**, 0.90 **18/18** (`recette-1.0/logs/nr-summary.txt`). Total : **170 contrôles automatiques PASS, 0 FAIL** sur le fichier 1.0.

### Non exécuté

| ID | Statut | Motif |
|---|---|---|
| **Parcours complet avec SmolLM2-135M réel** | **NON EXÉCUTÉ** | Hugging Face inaccessible depuis l'environnement de recette |
| **E5-small réel, MiniLM INT8 de Xenova** | **NON EXÉCUTÉ** | Idem (MiniLM FP32 réel testé) |
| Appel d'outil proposé par le modèle lui-même | NON EXÉCUTÉ | Le pack de test n'en propose pas ; la boucle a été testée avec des propositions simulées et marquées (0.80, 0.90) |
| Autres navigateurs que Chrome | NON EXÉCUTÉ | Non disponibles ici |
| Rendu et vitesse sur votre machine | NON EXÉCUTÉ | À confirmer de votre côté |

## Bilan de la feuille de route

| Jalon | Livré | Recette propre |
|---|---|---|
| V0.3x stabiliser | 0.30 à 0.33 | 0.33 : 45/45 |
| 0.34 contrôles de génération | 0.71 | 16/16 |
| V0.4x calcul matériel | **non réalisé** | — |
| V0.5x embedding | 0.50 | 19/19 |
| V0.6x indexation | 0.60 | 21/21 |
| V0.7x RAG | 0.70 | 21/21 |
| V0.8x outils | 0.80 | 18/18 |
| V0.9x orchestration | 0.90 | 18/18 |
| V1.0 recette globale | 1.0 | 12/12 |

Restent hors de la 1.0 : le calcul matériel (WebGPU, threads), le manifeste signé des modèles, la comparaison entre modèles différents. Voir `doc/LIMITES-CONNUES.md`.

## À vérifier chez vous (SmolLM2 réel)

1. Ouvrir `nexus-v1.0.html`, ⓘ → Guide, et suivre les parcours 1 à 7 avec SmolLM2 et un encodeur.
2. ⓘ → Traçabilité → Exporter la fiche : joindre le JSON à votre retour.
3. Vue Circuits, ⇡ Importer `exemples-circuits/rag-puis-resume.json` : la réponse finale résume-t-elle la réponse RAG ?

## Retour arrière

Rouvrir `nexus-v0.90.html`. La 1.0 n'ajoute aucune donnée persistante nouvelle.
