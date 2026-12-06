# NEXUS 0.31 — correctif du téléchargement

**Date : 4 décembre 2026 · Fichier : `nexus-v0.31.html` (108 918 octets) · SHA-256 : `f54f1c12cb01b9432945f50cc768ce1468b3254bb0a7a3b034d2c2beda7f513f`**
**Départ : `nexus-v0.30.html`, qui n'a pas été modifié.**

## Anomalie signalée par Lo

Le téléchargement du runtime échoue sur le premier fichier : « Bloqué : taille reçue 888173 ≠ annoncée 182225 ». Les fichiers déjà en place fonctionnent.

**Cause.** jsDelivr envoie `transformers.min.js` compressé (gzip/brotli). L'en-tête `Content-Length` donne la taille **compressée** (182 225 o), alors que `fetch` livre le contenu **décompressé** (888 173 o, la bonne taille). La 0.30 comparait les deux et rejetait donc un fichier correct. L'en-tête `Content-Encoding`, qui signalerait la compression, est souvent masqué par CORS : on ne peut pas s'y fier.

## Correction

- Runtime Transformers.js 3.8.1 : contrôle par la **taille exacte attendue** de chaque fichier (tailles du paquet npm 3.8.1 : 888 173 / 44 484 / 21 596 019 o). Un fichier tronqué ou d'une autre version est refusé.
- Fichiers de modèle (Hugging Face) : refus seulement si on reçoit **moins** que la taille annoncée (transfert incomplet). Recevoir plus signifie un transfert compressé : le fichier est accepté et le journal le note.
- La barre de progression n'affiche plus de pourcentage faux quand la taille annoncée est la taille compressée.

Rien d'autre ne change par rapport à la 0.30.

## Recette

Chromium 158, page servie en local, dossier de destination simulé (stockage privé du navigateur à la place du sélecteur de dossier), runtime servi **compressé en gzip avec un Content-Length compressé**, comme jsDelivr.

| ID | Statut | Preuve |
|---|---|---|
| DISK-03a (anomalie reproduite sur 0.30) | FAIL en 0.30 | « taille reçue 888173 ≠ annoncée 223096 » : même erreur que chez Lo |
| DISK-03a (0.31) | PASS | Les 3 fichiers runtime téléchargés, tailles exactes 888 173 / 44 484 / 21 596 019 o, runtime complet (capture 15) |
| DISK-03b (coupure réseau en cours) | PASS | Erreur explicite, fichier partiel abandonné, rien marqué valide ; le relancement télécharge correctement |
| Non-régression 0.30 (25 scénarios, file://) | PASS | 25/25, identique à la 0.30 |
| Téléchargement réel depuis jsDelivr / Hugging Face | NON EXÉCUTÉ | Ces hôtes sont bloqués dans mon environnement : à confirmer de votre côté |

## Retour arrière

Rouvrir `nexus-v0.30.html` ou `nexus-v0.28.html`. Aucune dépendance ni aucun fichier local modifié.
