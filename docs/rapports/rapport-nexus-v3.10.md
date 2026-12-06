# NEXUS 3.10 : documents disponibles pour le RAG

**Fichier livré** : `nexus-v3.10.html`, 948 186 octets.
SHA-256 : `9d03cd65f418a791262904fd2e88e85ba2a0ac685dc7db05b5ddb629192c37de`.

**Base** : `nexus-v3.9.html`, qui n'a pas été modifiée. Le script `recette-3.10/build310.py` reconstruit la 3.10 à partir de la 3.9 par remplacements exacts.

**Demande de Lo** : un PDF encodé dans Embedding avec la destination « Similarité (cette page) » n'était pas disponible pour le RAG. Lo a choisi « Faire les 4 points ».

## 1. Cause (constatée dans la 3.9, test AVANT)

- « ▶ Encoder » gardait les vecteurs dans la page (`E.last`).
- Le RAG lit uniquement l'index IndexedDB.
- La destination « IndexedDB (vue Index) » ne faisait qu'ouvrir l'onglet Index.

Résultat du test AVANT :
- 3 vecteurs dans la page, 0 document dans l'index.
- RAG : « index vide (vue Index) ».

## 2. Fait / non fait

| # | Point | État | Preuve |
|---|---|---|---|
| 1 | Embedding : destination « Index · RAG (IndexedDB) » choisissable. Le bouton devient « ▶ Encoder et indexer » et indexe le **document entier** | **fait** | A-01 à A-07 |
| 1b | La destination « Similarité (cette page) » garde le comportement de la 3.9 | **fait** | A-02 |
| 2 | Documents : bouton « ⇢ Indexer pour le RAG », puis « ◆ Indexé pour le RAG » ; badge « ◆ indexé » dans la liste ; « ◆ » dans la colonne SOURCE d'Embedding | **fait** | B-01, B-02, B-04 |
| 3 | Index : bouton « ＋ Depuis Documents (n) », qui indexe les documents prêts pas encore indexés | **fait** | C-01 |
| 4 | Inférence, carte INDEX · RAG : « Index RAG : n document(s) · noms » | **fait** | D-01, D-05 |
| 4b | En plus : la ligne « encodeur » de cette carte disait toujours « à charger », même quand un encodeur était chargé. Elle indique maintenant l'encodeur réellement chargé. | **fait** (correction ajoutée) | D-02 |
| 5 | Sans encodeur : les boutons sont grisés et la raison est affichée | **fait** | E-01 |
| 6 | Un même contenu n'est pas indexé deux fois : il est signalé « déjà dans l'index » | **fait** | B-04 |
| 7 | Sans erreur JavaScript, sans requête réseau, sans chevauchement (bureau, 390 px, anglais) | **fait** | A-06, B-03, D-04, D-06, D-07, F-01 à F-08 |

## 3. Texte exact avant / après

**Colonne DESTINATION d'Embedding**

- Avant : `● Similarité (cette page)` · `IndexedDB (vue Index)` (ce bouton ouvrait l'onglet) · `Base vectorielle externe : non implémenté`
- Après : `● Similarité (cette page)` · `Index · RAG (IndexedDB)` (choisissable) · `Base vectorielle externe : non implémenté`

**Bouton d'Embedding**

- Avant : `▶ Encoder`
- Après, avec la destination Index : `▶ Encoder et indexer`

**Ligne d'état d'Embedding après l'indexation**

- `texte.pdf indexé : 1 passage(s) → disponible pour le RAG (Inférence)`
- Pour un doublon : `notes.txt déjà dans l'index (même contenu) : 1 passage(s) → disponible pour le RAG (Inférence)`

**Carte INDEX · RAG d'Inférence**

| Ligne | Avant | Après |
|---|---|---|
| documents | `documents : — (ajouter dans Index)` | `Index RAG : 4 document(s) · texte.pdf, notes.txt, page.html, data.json` |
| encodeur | `encodeur : — (MiniLM, à charger dans Embedding)` (même encodeur chargé) | `encodeur : MiniLM-L6 v2 chargé` |

**Onglet Index**

- `＋ Depuis Documents (2)`, puis `＋ Depuis Documents` grisé une fois les documents indexés.

**Anglais**

- `RAG index: 1 document(s) · notes.txt`
- `encoder: MiniLM-L6 v2 loaded`
- `▶ Encode and index`
- `notes.txt indexed: 1 passage(s) → available for RAG (Inference)`

Tous les textes de cette recette sont dans `recette-3.10/preuves/textes-avant-apres.json`.

## 4. Tests avec un vrai encodeur

Cette fois, **un vrai encodeur a été chargé ici** : MiniLM-L6 v2 FP32 (onnx publié par Chroma) avec Transformers.js 3.8.1 (paquet npm). L'IndexedDB est réel.

**Recherche RAG réelle**, par `ragRetrieve`, la fonction utilisée par Inférence :

- Question « Quand le relais R17 coupe-t-il le chauffage ? », avec un seul document indexé : `texte.pdf #0 · cos 0.672 · candidat`.
- Question « Que faut-il ouvrir avant l'arrosage ? », avec 4 documents indexés :

| Rang | Passage | Cosinus | État |
|---|---|---|---|
| 1 | page.html #0 | 0.617 | candidat |
| 2 | notes.txt #0 | 0.436 | candidat |
| 3 | texte.pdf #0 | 0.372 | candidat |
| 4 | data.json #0 | 0.087 | hors top-k |

**Persistance** : après rechargement de la page, l'index garde les 4 documents (D-05).

## 5. Captures (`recette-3.10/preuves/`)

| Capture | Ce qu'elle montre |
|---|---|
| `avant-3.9-embedding-destination.png`, `avant-3.9-inference-index-rag.png` | État avant |
| `apres-3.10-1-embedding-indexe.png`, `apres-3.10-1b-embedding-destination.png` | Embedding après indexation |
| `apres-3.10-2-documents-indexes.png` | Documents : badges et compte rendu |
| `apres-3.10-3-index-depuis-documents.png` | Index : « ＋ Depuis Documents » |
| `apres-3.10-4-inference-index-rag.png`, `apres-3.10-4b-inference.png` | Inférence : carte INDEX · RAG |
| `apres-3.10-tel-390-*.png` | Téléphone, 390 px |
| `apres-3.10-en-GB-*.png` | Anglais |

## 6. Contrôles

| Recette | Résultat | Fichier |
|---|---|---|
| `recette310.js` | **35/35** PASS | `resultats.txt` |
| Non-régression Inférence | **66/66** | `resultats-inference.txt` |
| Onglet Documents (recette 3.9) | **44/44** | `resultats-documents-3.9.txt` |
| Outils | **34/36** : les 2 mêmes échecs attendus qu'en 3.9 (lecture directe dans Embedding retirée) | `resultats-outils.txt` |

32 clés de langue ont été ajoutées (`i18n-3.10/`).

## 7. Non vérifié / limites

**Non vérifié**

- Une génération complète avec RAG : SmolLM2 ne se charge pas ici, car Hugging Face est bloqué. La recherche RAG, elle, est vérifiée avec le vrai encodeur.
- Un vrai téléphone.
- Les gros PDF.
- L'encodeur E5.

**Limites**

- Dans Embedding, l'indexation est rapide pour un petit document. Le message « Indexation de … · passages encodés k / n » n'est visible que pendant un long document. Il n'a pas été capturé.
- Le découpage n'est pas le même selon la destination :
  - l'index utilise les réglages de l'onglet Index (`notes.txt` donne 1 passage) ;
  - « Textes à encoder » utilise des paragraphes (`notes.txt` donne 2 passages).
- La carte Inférence coupe la liste des noms quand elle est longue. La liste complète, avec le nombre de passages par document, s'affiche au survol.
- Les documents de l'onglet Documents sont toujours perdus au rechargement. L'**index**, lui, est conservé (IndexedDB).
