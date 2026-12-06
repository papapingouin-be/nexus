# NEXUS 0.60 — indexation locale

**Date : 4 décembre 2026 · Fichier : `nexus-v0.60.html` (244 498 octets) · SHA-256 : `3eb60978e382bf5f7fe25ae512a3393249e81d7e1728b8ee0b73e776826be2ef`**
**Départ : `nexus-v0.50.html`, non modifié.**

## En bref

Nouvelle vue **Index**. On importe des documents texte ; NEXUS les découpe en passages, encode chaque passage avec l'encodeur documentaire de la 0.50, et enregistre textes, positions, vecteurs et empreinte de l'encodeur dans **IndexedDB**, la base locale du navigateur. L'index survit à la fermeture de la page. Il peut être exporté en fichier, puis réimporté à l'identique (vérifié au bit près). Aucun document ne sort du navigateur.

## Ce qui change

### 1. Chaîne d'indexation (visible, étape par étape)
1. **Extraction** : `.txt .md .csv .tsv .json .log .xml`, et `.html` (texte seul, scripts et styles retirés). Texte normalisé (NFC, fins de ligne). L'**identifiant** du document est le **SHA-256 de son texte**. Les PDF, DOCX et autres formats sont **refusés avec le motif** : il faudrait une bibliothèque non incluse. Un fichier qui n'est pas en UTF-8 est signalé.
2. **Découpage**, réglable :
   - « phrases » : phrases entières jusqu'à la taille cible, chevauchement par phrases entières ;
   - « fenêtre fixe » : coupure sur une espace.
   
   Chaque passage garde sa position exacte `[début, fin[` dans le texte du document. Son identifiant est stable : document + positions.
3. **Encodage** : rôle « passage » (préfixe `passage: ` pour E5), par lots de 8, avec progression. Le nombre de tokens de chaque passage est relevé. Une troncature par l'encodeur est signalée.
4. **Stockage** : une transaction IndexedDB par document. Durée d'écriture mesurée.

### 2. Index et métadonnées
- L'index retient la **signature de l'encodeur** : pack, fichier, SHA-256 des poids, dimension, pooling, préfixes, limite de tokens. Il retient aussi la stratégie de découpage.
- Les vecteurs de deux encodeurs différents ne sont pas comparables. Si l'encodeur chargé n'est pas celui de l'index, l'import et la recherche sont **bloqués**, avec l'explication. « ↻ Réindexer » reprend les textes stockés avec l'encodeur et le découpage courants.
- **Doublons** : un contenu identique, même sous un autre nom de fichier, est ignoré et signalé.
- **Suppression** d'un document : ses passages partent avec lui. « Vider l'index » efface tout.
- **Export** : fichier JSON avec les textes, positions, vecteurs en base64 (float32), signature de l'encodeur, découpage et une somme de contrôle des vecteurs. **Import** : fusion (même encodeur exigé) ou remplacement. Chaque texte est revérifié par son SHA-256 : un document altéré est rejeté. La somme de contrôle des vecteurs est revérifiée.
- **Recherche d'essai** dans la vue : requête → encodeur (rôle « query ») → produit scalaire avec chaque passage (vecteurs normalisés, donc cosinus) → 5 meilleurs passages, avec score, document et position. C'est la recherche que la 0.70 utilise pour le RAG.
- L'inspecteur « Détails » affiche usage et quota de l'origine (`navigator.storage.estimate`), indique si le stockage est persistant, et donne le journal de l'index. Il rappelle qu'IndexedDB est le stockage **du navigateur**, pas le dossier des modèles, et qu'effacer les données du site efface l'index.
- Le registre des mesures (⌁) a un groupe « Index ».

### 3. Corpus d'exemple
Trois documents **fictifs**, en anglais (langue de SmolLM2 et de MiniLM), avec des faits inventés : un relais R-17, une serre, une station polaire. Ils sont intégrés au HTML (bouton « Corpus d'exemple ») et livrés à part dans `corpus-rag/` avec 6 questions qui ont une réponse et 3 qui n'en ont pas.

## Invariants conservés
- Inférence, Embedding et Téléchargement inchangés. Aucune dépendance ajoutée. Pas de serveur, pas d'appel réseau.
- Le dossier des modèles n'est jamais écrit par l'index.

## Recette

Même environnement qu'en 0.50 : Chrome 158 (Playwright), **file://**, encodeur **all-MiniLM-L6-v2 réel** (FP32), IndexedDB réel.

Résultat : **21 PASS / 0 FAIL**. Non-régression : 0.33 sur 0.60 **45/45**, 0.50 sur 0.60 **19/19**.

| ID | Statut | Preuve |
|---|---|---|
| IDX-NAV | PASS | Vue Index, géométrie correcte |
| IDX-00 | PASS | **IndexedDB fonctionne en file://** dans Chromium ; `navigator.storage.estimate` disponible (quota observé : 10,7 Go) |
| IDX-REFUS | PASS | Sans encodeur : import désactivé, consigne claire |
| IDX-01 | PASS | 3 documents → 6 passages (phrases, 500/100) ; tailles ≤ 500 ; positions exactes ; nombre de tokens = référence ; vecteurs = référence Python à **1,7·10⁻⁷** près ; identifiants = SHA-256 |
| IDX-02 | PASS | Chevauchements observés [0, 79, 49] car., tous ≤ 100 ; aucune phrase coupée |
| IDX-03 | PASS | Même fichier et copie renommée ignorés (doublons) ; PDF refusé avec motif |
| IDX-04 (recherche réelle) | PASS | **6/6 questions : le bon document arrive en tête** (scores 0,36 à 0,73). Questions sans réponse : meilleurs scores 0,62, 0,39 et 0,08. **Un score élevé ne prouve pas que la réponse existe** (0,62 pour le prix du relais, absent du corpus) |
| IDX-05 (persistance) | PASS | Après rechargement de la page : 3 documents et 6 passages relus en 35 ms ; somme de contrôle des vecteurs identique |
| IDX-06 | PASS | Encodeur rechargé reconnu par son SHA-256 |
| IDX-07 (export, réimport) | PASS | Export de 16,1 Ko → index vidé → réimport : somme de contrôle identique, aussi après rechargement ; même recherche → mêmes passages, mêmes scores au bit près |
| IDX-08 | PASS | Texte modifié dans le fichier → ce document rejeté, les 2 autres importés ; JSON quelconque refusé ; autre encodeur refusé avec explication |
| IDX-09 | PASS | Pack de test E5 chargé : recherche et import bloqués ; Réindexer → signature e5small, préfixe « passage: » ; retour à MiniLM + Réindexer → somme identique à l'origine (déterministe) |
| IDX-10 | PASS | Fenêtre fixe 200/50 : 13 passages, taille maximale 198, chevauchements de 37 à 49 car. |
| IDX-11 | PASS | Suppression persistée après rechargement ; 0 passage orphelin |
| IDX-12 | PASS | ■ pendant l'encodage d'un long document : rien n'est enregistré pour ce document |
| IDX-13 | PASS | Texte collé indexé, provenance « texte collé » |
| IDX-UI (1366×768, 1700×900, 900 px) | PASS | Aucun débordement, chevauchement ni contenu coupé |
| OFF-01* / ERR | PASS | 0 requête non locale (documents compris) ; 0 erreur JS |

Correction faite pendant la recette : « Vider », « Supprimer » et « Réindexer » ne bloquaient pas l'interface pendant l'écriture dans IndexedDB. Un import lancé juste après pouvait se mélanger à l'effacement (FAIL IDX-07 et IDX-08 au premier passage). Ces opérations marquent maintenant l'index occupé.

| ID | Statut | Motif |
|---|---|---|
| Persistance dans Firefox et Safari en file:// | NON EXÉCUTÉ | Seul Chromium est disponible ici. Ces navigateurs traitent l'origine file:// différemment. Si IndexedDB y est refusé, NEXUS le dit et propose l'export/import par fichier |
| Index avec MiniLM INT8 de Xenova, ou E5 réel | NON EXÉCUTÉ | Fichiers inaccessibles ici |
| Gros corpus (centaines de documents), quota | NON EXÉCUTÉ | Non testé ; la recherche est en force brute (voir limites) |

Fichiers : `recette-0.60/` (scripts, journaux, captures 40 à 47), `corpus-rag/`.

## À vérifier chez vous
1. Charger MiniLM (vue Embedding), puis Index → Corpus d'exemple. Attendu : 3 documents, 6 passages.
2. Recherche d'essai « Who services the irrigation pump? » : serre-lumen-arrosage.txt doit arriver en tête.
3. Fermer, puis rouvrir le HTML : l'index doit être toujours là. L'encodeur doit être rechargé pour chercher.
4. Exporter, Vider, Importer : même nombre de passages et même somme de contrôle (inspecteur Détails).

## Limites
- Recherche en **force brute** : produit scalaire avec chaque passage, en mémoire de la page. Mesuré à 0,2 ms pour 6 passages. Ce sera linéaire avec le nombre de passages : quelques milliers restent raisonnables. Il n'y a pas d'index approximatif (HNSW…).
- Tout l'index est rechargé en mémoire au démarrage.
- En file://, Chromium donne une seule origine à toutes les pages locales : un autre HTML local pourrait lire la base « nexus-index ».
- Extraction limitée au texte brut et au HTML. PDF et DOCX ne sont pas pris en charge.

## Retour arrière
Rouvrir `nexus-v0.50.html`. La base IndexedDB « nexus-index » reste dans le navigateur. Elle est ignorée par les versions antérieures ; on peut l'effacer avec « Vider l'index » ou par les réglages du site.
