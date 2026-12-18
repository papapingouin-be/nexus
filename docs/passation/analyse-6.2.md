# Analyse complète de NEXUS 6.1 et manques pour la suite (6.2)

Demande de Lo (thread « Compléter le parcours cours vers QCM Moodle », 18 déc.) : un professeur doit pouvoir prendre un cours, le vectoriser, le voir en 3D, l'intégrer au RAG, visualiser le RAG à un niveau pédagogique, créer un QCM et l'importer dans Moodle DEV, et gérer des secrets chiffrés sur disque accessibles au RAG. Le travail est terminé quand cette chaîne fonctionne de bout en bout.

Base analysée : branche `claude/project-thread-8298b5`, commit e1625f4, version 6.1 (dépôt lu, aucun test d'exécution réel dans cette analyse).

## 1. Ce qui existe déjà

| Besoin | État | Où | Limite |
|---|---|---|---|
| Prendre un cours (PDF, image, texte) | Fait | `src/js/47-cours.js`, onglet Mes cours | Lecteurs PDF et OCR fournis, à valider sur les vrais fichiers de Lo |
| Vectoriser le cours | Fait | `11-embedding.js`, `14-indexation.js`, `47-cours.js` | Encodeur réel (E5, MiniLM) non exécuté dans la recette : Hugging Face bloqué ici |
| Voir les vecteurs en 3D | Fait | `34-vector-lab.js` (ACP 2D/3D, variance conservée) | Projection réelle non vérifiée sur un vrai corpus |
| Intégrer au RAG | Fait | `18-rag.js`, `13-documents.js` | Pertinence dépend de l'encodeur |
| Historique, génération, activités | Fait | 6.1 | Qualité dépend du LLM choisi |
| Visualiser le RAG (haut niveau, pédagogique) | Partiel | Parcours ENTRÉE → SORTIE (6.0/6.1), cockpit 4.1 | Pas de vue unique « document → passages → vecteurs → contexte → réponse » pensée pour un enseignant |
| Service Moodle (connecteur, création de QCM, import) | Manque | Seulement une maquette « Moodle DEV » (`46-ateliers.js`, `16-cockpit-4-1.js`) | Aucun client, aucun appel réseau, aucune question créée |
| Gestion des secrets (chiffrement, disque, accès RAG) | Manque | Aucun code | Aucun onglet, aucun chiffrement, rien de relié au RAG |

## 2. Manques à combler, par priorité

### A. Service Moodle « Code Mode » (QCM)
Objectif minimal : créer une question QCM et l'importer dans Moodle DEV.

- Format sans compte : générer un fichier **Moodle XML** (`<question type="multichoice">`) importable par Moodle (Banque de questions › Importer). Aucun identifiant nécessaire. C'est le premier livrable recommandé.
- Format avec connexion : appel de l'API REST Moodle (jeton de service web). Moodle n'expose pas de création de question standard par web service ; il faudrait un petit plugin local ou passer par l'import XML. À confirmer avec l'instance DEV.
- « Code Mode » : le service expose les actions (créer, valider, importer) sous forme de fonctions appelables avec des arguments validés, et n'exécute aucun code produit par le modèle.
- Données nécessaires de Lo : URL de l'instance Moodle DEV, et si oui ou non un jeton de service web (voir secrets, point B).

### B. Coffre de secrets chiffré
- Stockage : le navigateur ne peut pas écrire librement sur le disque. Option 1 (recommandée) : dossier choisi par Lo via l'API File System Access (comme « Choix du dossier »), fichier chiffré `secrets.nxvault`. Option 2 : IndexedDB chiffré, sans dossier, effacé avec les données du navigateur.
- Chiffrement : AES-GCM 256 bits, clé dérivée d'une phrase de passe par PBKDF2 (SHA-256, sel aléatoire, plusieurs centaines de milliers d'itérations). Web Crypto, aucune bibliothèque.
- Interface : onglet « Secrets » avec section Sécurité (état du chiffrement, verrouillage automatique, phrase de passe jamais stockée), ajout, affichage masqué, suppression, export chiffré.
- Accès RAG : un secret n'entre jamais dans le contexte du LLM ni dans un passage indexé sans accord explicite. Le RAG ne voit que les entrées marquées « accessibles au RAG », et seulement une fois le coffre déverrouillé. Les valeurs sont masquées dans les journaux.
- Limite à écrire dans la documentation : la phrase de passe perdue rend le coffre illisible ; le navigateur reste une cible (extensions, poste partagé).

### C. Visualisation pédagogique du RAG
Une vue unique en cinq étapes : document importé → passages (avec limites) → vecteurs (lien vers Vecteurs 3D) → passages retenus pour la question → réponse et sources. Chaque étape affiche la donnée réelle, ou « N.D. » si elle n'a pas été calculée. Pas d'animation décorative (règle de Lo).

### D. Parcours bout en bout (critère de fin de Lo)
1. Importer un cours. 2. Le vectoriser. 3. Le voir en 3D. 4. Poser une question au RAG et voir le contexte. 5. Créer un QCM depuis le cours. 6. Importer le QCM dans Moodle DEV (fichier XML, puis API si accès). Une recette Chrome doit couvrir ces six étapes, sur un petit cours de test.

## 3. Points à trancher avec Lo
1. Moodle DEV : l'import par fichier XML suffit-il pour commencer, ou faut-il un accès API (URL et jeton) ?
2. Coffre : dossier sur le disque (recommandé) ou stockage du navigateur ?

## 4. Vérifications restantes (non faites ici)
- Chargement réel d'un encodeur et d'un LLM (huggingface.co inaccessible depuis le conteneur).
- Lecture d'un PDF de cours réel.
- Import XML réel dans une instance Moodle.

## 5. Décisions de Lo (18 déc., 08:42 UTC)
- Moodle : connexion par API, traitée après le reste. Outil à prévoir « sans développeur » : un éditeur de QCM dans NEXUS, qui produit le fichier XML et le contrôle, utilisable sans code.
- Secrets : fichier chiffré sur le disque (dossier choisi, AES-GCM, clé dérivée d'une phrase de passe).
- Fin de cette passe : 9 h 59 (Bruxelles), soit 08:59 UTC. Ce qui reste après cette heure est listé ci-dessus (B, C, D) et n'est pas encore codé.
