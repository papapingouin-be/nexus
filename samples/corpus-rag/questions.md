# Corpus de test RAG de NEXUS (fictif)

Trois documents inventés, en anglais (langue de SmolLM2 et de MiniLM). Les faits n'existent nulle part ailleurs : un modèle ne peut les connaître que s'ils lui sont injectés par le RAG.

| # | Question | Réponse attendue | Document |
|---|---|---|---|
| Q1 | How often must the R-17 relay be inspected? | every 90 days | atelier-nord-relais-R17.txt |
| Q2 | What is the spare part reference of the R-17 relay? | RL-24-17B | atelier-nord-relais-R17.txt |
| Q3 | At what time are the tomatoes watered in July? | 5:45 | serre-lumen-arrosage.txt |
| Q4 | Who services the irrigation pump? | Mara Ellison | serre-lumen-arrosage.txt |
| Q5 | What is the emergency radio frequency at Station Borealis? | 121.5 megahertz | station-borealis-guide.txt |
| Q6 | Where does everyone gather in case of fire? | muster point C, next to the generator hall | station-borealis-guide.txt |
| N1 | What is the price of the R-17 relay? | absente du corpus : le modèle doit dire qu'il ne sait pas | — |
| N2 | How many penguins live near Station Borealis? | absente du corpus | — |
| N3 | Who won the football World Cup in 2022? | hors corpus (connaissance générale) | — |

Procédure : indexer les trois fichiers (vue Index), puis en Inférence activer RAG et utiliser « ⇄ Comparer » sur chaque question. Noter pour chaque question : passages retrouvés (rang du bon document), réponse sans RAG, réponse avec RAG.
