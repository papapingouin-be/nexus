# NEXUS 4.1 : proposition de réorganisation du cockpit d'inférence

**Statut : proposition à valider. Aucun fichier HTML de NEXUS n'a été modifié.** `nexus-v4.0.html` est intact.

Fichiers de cette proposition (`nexus/maquette-4.1/`) :

- `maquette-cockpit-4.1.html` : maquette **statique** (non fonctionnelle, valeurs d'exemple), ouvrable dans Chrome.
- `maquette-1366-repos.png` : la disposition à 1366 × 900.
- `maquette-1366-flux.png` : les 7 trajets dessinés ensemble pour la lecture. Dans NEXUS, ils n'apparaissent qu'un à la fois, pendant un traitement réel.
- `maquette-1366-popup.png` : exemple de fenêtre de détail (collection).

## 0. Les deux captures de référence : non reçues

Le message ne contenait aucune pièce jointe, et aucun fichier n'a été ajouté au projet aujourd'hui.

- **Capture 1 (état actuel)** : remplacée par la capture de la 4.0 prise pendant sa recette (`recette-4.0/parcours/apres-4.0-7b-inference-apres-question.png`).
- **Capture 2 (maquette cible et code couleur)** : **manquante**. Les couleurs du §2 suivent le tableau du cahier, adaptées au thème sombre. Elles seront alignées sur ta maquette dès que tu la renvoies.

## 1. Analyse de l'existant (4.0, vue Inférence)

| Bande | Carte actuelle (id) | Contenu réel |
|---|---|---|
| 1 | `⚙ PRÉFÉRENCES` (`prefsBox`) | Charger/Décharger, Gérer, état du pack (`packLines`), Téléchargement, CPU/GPU (`devSel`), bouton `○ Outils` (`toolToggle`), Pref, Assistant |
| 1 | `▱ STOCKAGE` (`storage`) | Icônes HDD/SSD/USB/RAMDISK (N.D.), IndexedDB (taille OBS par `navigator.storage.estimate`), Dossier des modèles, Dir/Files |
| 1 | `◈ RESSOURCES DU MODÈLE` (`ragSk`) | Colonne `CONNAISSANCES · RAG` (arbre des collections, cases, 5 états, ⓘ, ⚙ réglages RAG), colonne `OUTILS · SIMULATION MCP` (4 fonctions, cases, ⓘ), légende, mini-flux `rfRag` (7 étapes) et `rfTool` |
| 2 | `▦ CPU · ONNX Runtime` (`cpuBox`) | RAM (barre d'échelle, Poids, Cache K/V, Contexte, Activations), VRAM (si GPU), chaîne Entrée du passage → Embedding → Couches (Attention, MLP) → Tête/Logits → Sélection → ID choisi, ligne de boucle `contexte ←` |
| 3 | `⌨ txt in` (`inBox`) | Barre RAG (`ragBar`), barre TOKENIZER (`tokBar`), prompt, ligne de paramètres (`genLine`), ▶ Générer |
| 3 | `▷ txt out` (`outBox`) | DÉCODEUR, texte, sources injectées (`srcLine`), appels d'outils (`toolLine`), métriques (tokens, 1er token, prefill, decode, fin, débit glissant) |
| — | Barre d'actions, overlay `ÉCHANGES EN COURS` | Arrêter, Reprendre, Effacer, Comparer, ⚖ GPU, Événements, Architecture, Mesures |

**Animations.** Deux mécanismes, tous deux pilotés par des événements réels :

- `fly(texte, de, vers, type)` : un paquet entre deux éléments, avec une écriture dans l'overlay des échanges.
- `Anim` : une file qui rejoue dans l'ordre les événements reçus du worker (`submit`, `templated`, `prompt`, `pass`, `select`…), avec un compactage quand le moteur va plus vite que l'œil.

Les flèches statiques sont supprimées depuis la 3.0 (`drawFlows` ne dessine plus rien).

Couleurs actuelles des paquets : données `#39dcff`, contexte `#ffb347`, poids `#b477ff`, K/V `#9af6ff`, ID suivant `#ff6fd8`, sortie `#42eab0`.

**Ce que le moteur envoie réellement au modèle** (lu dans le code) :

| Rôle | Quand | Contenu |
|---|---|---|
| `system` | Seulement si au moins un outil est proposé | Consigne des outils générée par `toolSystem()` (anglais, liste JSON des outils) |
| (aucun) | Sinon | Le gabarit SmolLM2 ajoute de lui-même `You are a helpful AI assistant named SmolLM, trained by Hugging Face` quand le premier message n'est pas `system` |
| `user` | Toujours | La question. Avec RAG : `consigne RAG` + `Sources [1]…` + question, dans **un seul** message `user` (`composeRag`) |
| `assistant` | Historique activé, ou chaîne d'outils | Réponses précédentes |
| `tool` | Après un appel d'outil | Résultat de l'outil (`toolMessage`) |

- L'historique (option « historique » dans Pref) **n'est pas renvoyé** quand le RAG ou les outils sont actifs (choix du code depuis la 0.70).
- Le gabarit SmolLM2 (copié dans `recette-0.30/build_testpack.py`) écrit `<|im_start|>` + le nom du rôle tel quel. Il n'interdit donc aucun rôle, mais **seuls system, user et assistant sont des rôles connus du format**. Le rôle `tool` est une convention de NEXUS depuis la 0.80. Je n'ai pas pu vérifier ici la carte du modèle (Hugging Face est bloqué).

## 2. Maquette (voir `maquette-1366-repos.png`)

```text
┌─PARAMÈTRES──┬─STOCKAGE───┬─MÉMOIRE IA────────────┬─CAPACITÉS EXTERNES───┬─INSTRUCTIONS─────────┐  bande 1
│ jaune 12 %  │ jaune 14 % │ violet 27 %           │ bleu 23 %            │ orange 24 %          │  262 px
├─────────────┴────────────┴───────────────────────┴──────────────────────┴──────────────────────┤
│ ▦ CPU · ONNX Runtime                                                         cyan, pleine largeur│
│ ASSEMBLAGE DU CONTEXTE [gabarit|instructions|passages|outils|historique|user] → TOKENIZER → IDs │  bande 2
│ RAM : Poids · Cache K/V · Contexte (segments par source) · Activations   (+ VRAM si GPU)       │  ≈ 60 %
│ ENTRÉE DU PASSAGE → EMBEDDING INTERNE → COUCHES → TÊTE/LOGITS → SAMPLING → ID CHOISI           │
│ contexte ← ─ ─ ─ ─ ─ ─ ─ boucle autorégressive ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─                      │
├────────────────────────────────────────────────┬───────────────────────────────────────────────┤
│ ENTRÉE (vert) modalités · prompt · ▶          │ SORTIE (vert) modalités · décodeur · métriques│  bande 3
└────────────────────────────────────────────────┴───────────────────────────────────────────────┘
 barre d'actions (inchangée) + légende des états : ● actif  ○ inactif  ◌ non implémenté  N.D.
```

Principes :

- Le moteur garde la plus grande surface.
- La bande 1 est faite d'**arbres repliables**, une ligne par élément. Les détails sont dans des fenêtres ⓘ.
- La bande 3 est réduite (≈ 105 px), parce que le tokenizer monte dans l'assemblage du contexte (point à valider, §8).

## 3. Code couleur (provisoire, en attente de ta maquette)

| Famille | Couleur | Usage |
|---|---|---|
| Paramètres NEXUS, Stockage | jaune `#ffd34d` | bordure 40 %, titre, liseré, paquets « chargement » |
| Mémoire IA | violet `#b98cff` | idem ; **cohérent avec les Poids** (violet aujourd'hui) : les poids sont la forme physique de la mémoire paramétrique |
| Capacités externes | bleu `#4f9dff` | idem ; paquets d'appel et de résultat d'outil |
| Instructions | orange `#ff9a3c` | idem ; paquets d'instructions |
| CPU/GPU/RAM/VRAM | cyan `#39dcff` (K/V `#9af6ff`) | moteur, IDs, Contexte |
| Entrée, Sortie | vert `#42eab0` | demande utilisateur, tokens générés |
| Boucle autorégressive | magenta `#ff6fd8` | **conservé** pour l'ID choisi et sa boucle (repère visuel déjà connu) |

Les fonds restent sombres, avec une teinte de 4 à 6 % au plus. Aucune surface saturée.

Deux conséquences :

- **Contexte** : il passe de l'orange au cyan, sinon il se confondrait avec Instructions. Sa jauge devient **segmentée par source**, avec la couleur de la famille d'origine.
- **Carte GPU** : elle passe du magenta au cyan, comme le CPU. Le libellé « GPU » et la puce d'en-tête suffisent à les distinguer.

## 4. Correspondance : composant actuel → nouvel emplacement

| Actuel | Nouveau |
|---|---|
| PRÉFÉRENCES : Charger/Décharger, Gérer, packLines, Téléchargement, CPU/GPU, Pref, Assistant | **PARAMÈTRES NEXUS** (inchangés) |
| PRÉFÉRENCES : bouton `○ Outils` | **CAPACITÉS EXTERNES** (c'est une capacité, pas un réglage d'application). Il est remplacé par les cases déjà présentes ; le bouton est retiré. |
| STOCKAGE : icônes, IndexedDB, Dossier des modèles, Dir/Files | **STOCKAGE**, avec en plus le détail IndexedDB : bases vectorielles / bibliothèque de textes (EST, calculé depuis les tailles des enregistrements ; seul le total est OBS) |
| RESSOURCES DU MODÈLE · colonne CONNAISSANCES · RAG (arbre, cases, états, ⓘ, ⚙, recherche) | **MÉMOIRE IA › Non paramétrique › Base vectorielle**. Code de rendu réutilisé (`renderRag`, `openColInfo`), 5 états conservés, apparition automatique des collections d'Embedding conservée |
| RESSOURCES · mini-flux `rfRag` | MÉMOIRE IA, sous la base vectorielle, visible seulement pendant une recherche réelle |
| RESSOURCES · colonne OUTILS · SIMULATION MCP | **CAPACITÉS EXTERNES › Fonctions locales** (4 fonctions, cases, politique d'autorisation, ⓘ) |
| RESSOURCES · mini-flux `rfTool` | CAPACITÉS EXTERNES, pendant un appel réel |
| Réglages RAG : champ « consigne » | Le réglage reste dans ⚙ RAG. Sa **représentation** passe dans **INSTRUCTIONS › Règles / Format de sortie** (c'est un texte d'instruction, pas une connaissance) |
| Consigne des outils (`toolSystem`) | Affichée dans **INSTRUCTIONS › System prompt** (lecture seule, générée) |
| Option « historique » (Pref) | Affichée et commutable dans **MÉMOIRE IA › De travail › Historique actif**. Elle disparaît de Pref, pour éviter le doublon. |
| Inspecteur du contexte (clic sur Contexte) | **MÉMOIRE IA › De travail › Contexte actif** ouvre le même inspecteur, enrichi (§6) |
| Infos du modèle (Architecture) | **MÉMOIRE IA › Paramétrique › Modèle préentraîné** ⓘ ouvre la fenêtre Architecture existante (pas de duplication) |
| txt in : barre TOKENIZER | **Bande 2, ligne ASSEMBLAGE DU CONTEXTE** (à valider, §8) |
| txt in : barre RAG (`ragBar`) | Fusionnée dans l'assemblage (segment « passages RAG ») |
| txt in : prompt, genLine, ▶ | **ENTRÉE** |
| txt out : tout | **SORTIE** (inchangé) |
| CPU, RAM, VRAM, chaîne de calcul, boucle | **Bande 2**, inchangés. L'étape `EMBEDDING` devient `EMBEDDING INTERNE` avec « table W_emb du LLM (≠ encodeur RAG) » |

## 5. Réel, inactif, non implémenté

Les **trois états graphiques** :

- ● **actif** : couleur de la famille, indicateur.
- ○ **inactif** : atténué (opacité 60 %) mais cliquable.
- ◌ **non implémenté** : gris, bordure pointillée, aucune commande ni animation ; le ⓘ explique le concept et affiche « Non implémenté ».

Ils s'ajoutent aux 5 états des collections (disponible, sélectionné, chargé, prêt, incompatible) et au contrat OBS / EST / ILL / N.D., qui restent tels quels. « N.D. » reste réservé aux **mesures** indisponibles.

| Carte | Réel (● ou ○) | Non implémenté (◌) |
|---|---|---|
| Mémoire IA | Modèle préentraîné (SmolLM2, avec ⓘ) ; base vectorielle + collections ; contexte actif ; historique actif | Fine-tuning et LoRA **dans NEXUS** ; base relationnelle ; recherche lexicale ; graphe ; les 4 mémoires persistantes |
| Capacités | 4 fonctions JS (exécutées réellement) ; « Simulation pédagogique MCP » (format d'appel JSON, rien d'autre) | Client/serveur MCP réel (Tools, Resources, Prompts) ; API ; exécution de code ; Web ; capteurs ; actionneurs |
| Instructions | System prompt (aujourd'hui : consigne des outils, ou défaut du gabarit) ; Règles › Contraintes et Format de sortie (consigne RAG) | Autorisations (au sens instruction) ; few-shot ; et, selon ton choix au §8, Personnalité, Objectifs, texte libre |
| Entrée | Texte | Documents joints (injection directe), Images, Audio, Vidéo |
| Sortie | Texte ; appel d'outil (sortie structurée JSON, déjà produite et analysée) | Données structurées générales, Audio, Images, Actions externes |

Précision scientifique sur la mémoire paramétrique : SmolLM2-**Instruct** est déjà un modèle préentraîné **puis ajusté** (instruction-tuning, fait par Hugging Face, inclus dans les poids). Le ⓘ le dira. La ligne grisée vise le fine-tuning **réalisé dans NEXUS**, pour ne pas laisser croire que le modèle chargé n'en a jamais eu.

## 6. Assemblage du contexte (nouveau, bande 2)

C'est une ligne en tête de la carte CPU : une **barre segmentée** (une couleur par source, longueur en tokens), puis TOKENIZER (chips actuels), puis le nombre d'IDs.

Elle s'ouvre sur un inspecteur qui reprend les données réelles déjà disponibles :

- les messages réellement envoyés (`R.messages`) et le texte gabarisé (événement `templated`) ;
- le budget RAG et les passages retenus ou écartés (événement `rag` : `inc`, `exc`, `budget`, `used`).

Ce qu'elle affiche, et avec quelle provenance :

| Information | Provenance |
|---|---|
| Rôle et origine de chaque bloc | OBS (messages construits par l'application) |
| Texte réellement injecté | OBS |
| Tokens par source | OBS quand le tokenizer réel le permet (tokenisation séparée de chaque bloc). Le total gabarisé est OBS. L'écart dû aux balises est affiché « gabarit ». |
| Budget de contexte, passages retenus / écartés | OBS (déjà calculé par `composeRag`) |
| Historique écarté parce que le RAG ou les outils sont actifs | Affiché explicitement |

Les **poids** n'y passent pas. Ils vont de Poids vers les couches, comme aujourd'hui.

Le cache K/V reste dans la RAM.

## 7. Flux et animations (voir `maquette-1366-flux.png`)

| # | Trajet | Déclencheur réel (existant) | Changement |
|---|---|---|---|
| 1 | Stockage → Poids | `flowRead()` à la lecture de chaque fichier | Couleur jaune ; départ de la carte Stockage (inchangé) |
| 2 | Mémoire non param. → Assemblage | Événement `rag` du worker | Remplace `rfCtx → tokBar` ; violet |
| 3 | Instructions → Assemblage | Message `system`, ou consigne RAG présente au `submit` | **Nouveau paquet**, orange, seulement si une instruction est réellement injectée |
| 4 | Entrée → Assemblage | `submit` | Remplace `prompt → tokBar` ; vert |
| 5a | Sortie → Capacités : demande → autorisation → outil | Détection d'un appel (déjà `output → toolLine`) | Arrivée sur la ligne de l'outil, passage par l'étape d'autorisation ; bleu |
| 5b | Capacités → Assemblage : résultat | Exécution terminée (déjà `toolLine → tokBar`) | Arrivée sur le segment « résultats d'outils » ; bleu |
| 6 | ID choisi → Sortie | Événement token | Inchangé (vert) |
| 7 | ID choisi → Contexte | Boucle | Inchangé (magenta) |

Les règles restent celles de la 3.0 à la 4.0 : pas de flèche permanente, un paquet seulement sur un événement réel, l'overlay ÉCHANGES alimenté pareil.

Les paquets internes au moteur (`pass`, poids, K/V) ne changent pas. Seules les **couleurs des paquets venant de la bande 1 et de la bande 3** prennent la couleur de leur famille d'origine.

## 8. À valider par toi

1. **La maquette cible** : peux-tu renvoyer la capture 2 ? J'alignerai les couleurs et les proportions dessus avant de coder.
2. **Tokenizer** : je propose de le monter dans la ligne « Assemblage du contexte » (bande 2), comme dans le schéma du §5 de ton cahier. Ton §6 demande de le « conserver » dans ENTRÉE. Le garder en bas crée un aller-retour bas → haut → bas des paquets.
3. **Instructions : périmètre de la 4.1**
   - (A) N'activer que ce qui existe : consigne des outils, consigne RAG, défaut du gabarit. Personnalité, Objectifs, texte libre et few-shot sont grisés.
   - (B) Ajouter aussi un **system prompt éditable**, composé des sections Personnalité (Identité, Rôle, Style), Règles et Objectifs, chargeable depuis un `.md` (Merlin). Il est envoyé dans **un seul message `system`**, fusionné avec la consigne des outils si elles coexistent. Aucun nouveau rôle ; few-shot reste grisé.

   Je recommande **(B)** : c'est peu de code, c'est réel (le rôle `system` est natif du gabarit) et c'est ce qui rend la carte pédagogique.
4. **Rôle `tool`** : je propose de le garder (le changer modifierait le moteur des outils) et de l'afficher dans l'inspecteur comme « convention NEXUS, hors des rôles connus du gabarit SmolLM2 ».
5. **Couleurs** : Contexte de l'orange au cyan, carte GPU du magenta au cyan. Ça te va ?

## 9. Ce qui ne change pas, et la recette prévue après validation

**Inchangés** : les moteurs internes (worker, `composeRag`, outils, Embedding, collections, IndexedDB) et les onglets Documents, Embedding, Outils, Circuits, Exercices, Téléchargement. Le téléphone (≤ 640 px) garde ses cadres repliables, avec les 5 cartes empilées.

**Livraison prévue** : `nexus-v4.1.html` (la 4.0 n'est pas touchée), `i18n-4.1/`, `rapport-nexus-v4.1.md`, `recette-4.1/`.

**Tests prévus** :

- recette40 (collections, RAG, outils, persistance) ;
- recette312-v40 (CPU/GPU) ;
- recette34 (Inférence) ;
- ui40 adaptée (chevauchements à 1366, 1700, 390 px, en fr et en-GB) ;
- un nouveau test de l'assemblage (sources, tokens, retenus/écartés) ;
- un contrôle « aucune animation sans événement réel » ;
- un contrôle « aucun élément ◌ n'a de commande active ».

**Limites qui restent** : le LLM ne peut être testé ici qu'avec le pack de test, pas avec SmolLM2 réel ; il n'y a pas de GPU matériel.
