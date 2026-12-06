# Exemples de circuits NEXUS

À importer dans la vue **Circuits** avec **⇡ Importer**. Chaque fichier est vérifié à l'import ; tous ont été importés, vérifiés et exécutés par la recette 1.0 (G-06).

| Fichier | Circuit | Moteurs nécessaires | Appels LLM au plus |
|---|---|---|---|
| `llm-seul.json` | question → prompt → LLM → sortie | LLM | 1 |
| `rag.json` | question → encodeur → recherche → prompt avec passages → LLM | LLM, encodeur, index | 1 |
| `llm-outils.json` | LLM ↔ OUTILS (boucle bornée), sortie « finale » | LLM, au moins un outil autorisé | 4 |
| `rag-outils.json` | RAG + boucle d'outils | LLM, encodeur, index, outils | 3 |
| `deux-passes.json` | réponse, puis gabarit « résume », puis 2e LLM | LLM | 2 |
| `rag-puis-resume.json` | RAG, puis résumé de la réponse par un 2e appel | LLM, encodeur, index | 2 |
| `consigne-francais.json` | un gabarit ajoute « Réponds en français… » avant le LLM | LLM | 1 |

Les cinq premiers sont les circuits intégrés à NEXUS, exportés tels quels. Les deux derniers montrent comment composer de nouveaux circuits.

Format (`nexus-circuit` v1) : `nodes` (id, type, params), `links` (`["noeud.sortie", "noeud.entrée"]`), `limits` (maxSteps, maxLLM, maxTokens). Voir `doc/DOC-TECHNIQUE.md` §2.5.
