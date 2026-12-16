# NEXUS en classe

Ouvrir `dist/nexus-v6.1-scenarios.html` dans un navigateur récent. Choisir **Explorer un cours sans modèle** au démarrage ou **02 Connaissances → Mes cours**. Le calcul se fait dans le navigateur. Les lecteurs et les modèles sont des fichiers séparés. Les téléchargements nécessitent une connexion.

## 1. Une démonstration sans modèle

1. Cliquer sur **Exemple**. Le cours de physique et une question sur la fréquence apparaissent.
2. Lire le texte, puis **Passages**. Comparer les bornes des extraits. Dans **Embedding**, changer la taille et le chevauchement pour observer l’effet sur le découpage.
3. Cliquer sur **Rechercher les passages**. Les résultats restent des extraits du cours. Remplacer la question par un mot absent, puis observer le résultat.
4. Revenir à la question sur la fréquence et cliquer sur **Explorer en 3D**. Faire pivoter la carte. Sélectionner un passage, puis comparer les contributions affichées dans l’inspecteur. Activer **Voisins de ce vecteur** pour déplacer le point de comparaison vers ce passage.
5. Passer de 3D à 2D et relever la part de variance conservée. Le classement se calcule dans l’espace complet et reste indépendant de l’orientation de la caméra.

![Passages retrouvés pour une question sur le son](../medias/nexus-cours-6.1.png)

![Question et passages projetés en 3D, avec contributions des termes au cosinus](../medias/nexus-requete-3d-6.1.png)

### Ce que représentent les nombres

| Objet | Ce que NEXUS montre | Ce qui le fait varier |
| --- | --- | --- |
| Poids d’un terme | En mode mots, chaque composante correspond à un terme du document. La fréquence dans le passage est multipliée par un facteur qui favorise les termes rares. | Texte, découpage et vocabulaire retenu |
| Vecteur d’un encodeur | Une liste de composantes calculées pour le passage. Une composante isolée n’a généralement pas de libellé humain. | Texte, préfixes, modèle et troncature |
| Cosinus | Somme des produits des composantes normalisées de la question et du passage. L’inspecteur montre les six principales contributions non nulles au maximum. | Question et passage comparés |
| Point 3D | Projection approximative par analyse en composantes principales (ACP). Le losange représente la question quand elle est projetable. | Base affichée et axes retenus |
| Poids du modèle | Paramètres appris pendant l’entraînement. Les informations disponibles sur le modèle se trouvent dans Modèles et moteurs et Exécution. | Charger un autre modèle change les paramètres utilisés. Indexer le cours les laisse intacts. |

Les points ambre représentent les candidats de la recherche. Un score élevé ne garantit ni la présence de la réponse ni la fiabilité du texte. Avec un seul passage, la carte ne permet pas de comparer des distances. La carte est limitée à 5 000 vecteurs, 2 048 dimensions et 2 millions de composantes au total. Un document très riche en vocabulaire peut dépasser cette limite en mode mots.

## 2. Charger ses propres supports

- **Texte** — glisser un fichier UTF-8 ou cliquer sur **Coller du texte**. Pour un fichier bureautique non pris en charge, exporter au préalable en PDF ou texte.
- **PDF avec texte** — ouvrir **Outils PDF et OCR**, importer les fichiers du dossier `outils/documentaires-3.7` ou choisir le téléchargement. Activer le lecteur PDF.
- **Photo ou image** — activer l’OCR français et anglais. Pour un PDF scanné, activer les deux lecteurs. L’OCR intervient sur les pages sans texte détecté. Un titre déjà encodé peut empêcher la reconnaissance du reste d’une page mixte.
- **Contrôle** — vérifier les pages, les accents, les unités, les tableaux et les formules dans **Texte extrait**. L’OCR récupère des caractères. Il n’explique pas le sens d’un schéma. Utiliser **Corriger le texte** avant indexation. Si le premier import a échoué, relancer la lecture avec ↻ après activation.

La bibliothèque et les collections sont séparées. La bibliothèque conserve les sources et les textes dans IndexedDB si le navigateur l’autorise. L’index garde sa propre version du texte et ses vecteurs. Modifier ou retirer un fichier de la bibliothèque ne retire pas les anciennes versions des collections. Dans **Embedding → Production**, contrôler la collection et retirer les versions obsolètes. Les données dépendent du navigateur, du profil et de l’origine. Exporter le texte et les collections importants avant de vider le stockage ou de changer d’ordinateur.

## 3. Faire travailler l’IA sur une collection

Si le dossier de modèles est déjà prêt, l’importer depuis **01 Inférence → Téléchargement → Importer un dossier existant**. Dans l’organisation standard, le runtime et SmolLM2 135M sont à la racine et E5 se trouve dans `e5small`. Le sélecteur de dossier peut ouvrir tous les fichiers qu’il contient. Utiliser de préférence un dossier réservé aux modèles.

1. Dans **Mes cours**, choisir **Collection · sens (encodeur)**. Créer une collection avec **＋**. Donner au cours un nom distinct.
2. Avec **Choisir l’encodeur**, ouvrir **Modèles et moteurs**. Charger par exemple E5 multilingue pour un cours en français. Revenir dans **Mes cours**. Le [modèle E5](https://huggingface.co/intfloat/multilingual-e5-small) distingue les préfixes de question et de passage. NEXUS les applique automatiquement pour ce pack.
3. Cliquer sur **Indexer le texte**. Répéter pour chaque support, ou passer par **Réglages** pour le traitement de plusieurs documents. Les doublons identiques sont ignorés dans une collection. L’index partagé nécessite un encodeur compatible.
4. Rechercher une question ou un thème. Vérifier la collection, les extraits retenus et les scores. La recherche porte sur toute la collection choisie. Le mode **Document actif · mots** se limite au seul texte affiché.
5. Choisir une tâche, par exemple **Quiz et corrigé**. Charger un modèle de texte depuis **Modèles et moteurs** et revenir au cours. Garder le harnais actif. Cliquer sur **Générer avec les sources**.
6. Dans **Exécution**, cliquer sur les sources pour contrôler les extraits effectivement injectés et le message final. Le budget, les instructions, l’historique et la place réservée à la réponse peuvent écarter des passages. Un modèle de petite taille peut produire une réponse médiocre ou citer une mauvaise source. Vérifier le corrigé avant diffusion.

Le bouton de génération du cours utilise la recherche visible pour cette demande, sans activer les outils. Les collections cochées dans Exécution pour les demandes ordinaires restent indépendantes. Pour interroger à nouveau le même cours, revenir à **Mes cours**. Pour une comparaison sans puis avec recherche sémantique, cocher la collection dans Exécution et utiliser **Comparer**. Écarter les autres sources de contexte pour isoler l’effet du cours.

### Exemple à discuter après la génération

Dans une recette locale, E5 multilingue a classé le passage sur le diapason en tête (cosinus arrondi à 0,872). SmolLM2 135M Q4 a reçu deux passages représentant 365 tokens supplémentaires. Sa réponse à « Quelle est la fréquence du diapason en hertz ? » a repris **100 Hz** dans un exercice sur la période. Le texte du cours indique **440 Hz** pour le diapason. Cette sortie tronquée à 60 tokens illustre une confusion entre deux données présentes dans les extraits.

Cliquer sur **Comparer avec les extraits** sous la réponse. Chercher la phrase qui justifie le nombre proposé. Le contrôle automatique repère les numéros de sources entre crochets, y compris les numéros manquants ou inconnus. La vérification du sens reste à faire. Recommencer en limitant la recherche à un extrait puis en reformulant la question.

## 4. Montrer ce que l’IA « retient »

1. Dans **01 Inférence → Historique**, activer l’enregistrement et l’injection. Choisir le mode sans limite. Désélectionner les outils et collections dans Exécution. Désactiver la récupération des épisodes dans Mémoire IA.
2. Avec un modèle de texte chargé, envoyer « Le code de notre maquette est LUNE-27. » puis ouvrir Historique. Observer ce qui est conservé et prévu au prochain envoi.
3. Demander « Quel est le code de notre maquette ? ». Ouvrir **Dernier contexte**. Chercher le code dans les messages effectivement inclus avant la dernière question.
4. Couper l’injection, poser la même question et contrôler à nouveau le contexte. Comparer le texte transmis avant de juger la réponse. Le modèle peut deviner. Le compteur de budget de l’historique est une estimation.
5. Tester une limite de zéro message, une copie mémorisée et une nouvelle conversation. Une copie est conservée localement jusqu’à suppression ou remplacement par les copies plus récentes. La reprise restaure aussi les messages décochés. Une mémoire épisodique importée séparément reste indépendante de cette copie.

## 5. Présenter un futur connecteur Moodle

**03 Agir → Moodle DEV** présente un exemple fictif de quiz et les responsabilités de chaque acteur. La maquette ne comporte aucun client, secret, accès réseau ou outil Moodle. Le format montré est pédagogique. Pour discuter du principe, lire la [description des outils MCP](https://modelcontextprotocol.io/specification/2025-11-25/server/tools). Pour exécuter une fonction locale et examiner ses arguments, utiliser **Outils**.

## Recette reproductible

Depuis la racine, avec Node.js, Playwright et Chrome disponibles, exécuter `node tests/recettes/6.1/parcours-enseignant.cjs`. La recette ouvre le HTML dans un profil temporaire, bloque les requêtes HTTP, produit des supports de test et utilise les lecteurs du dépôt. Les calculs TF-IDF, l’ACP, IndexedDB, le PDF et l’OCR sont réels. L’encodeur et la génération utilisent des doubles déterministes pour tester les raccordements. Cette recette ne valide pas les performances ou la qualité d’un modèle entraîné.

Pour le contrôle avec les modèles locaux, exécuter `node tests/recettes/6.1/cours-onnx.cjs CHEMIN_DU_DOSSIER`. Cette seconde recette prend les fichiers du runtime, de SmolLM2 135M Q4 et d’E5-small quantifié. Elle vérifie deux générations et l’historique transmis. La justesse des réponses reste à contrôler par le professeur.
