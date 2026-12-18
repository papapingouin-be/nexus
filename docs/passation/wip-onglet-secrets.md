# WIP : onglet Secrets chiffrés (NEXUS 6.2)

Statut : non fait, non testé. Rien de ce qui suit n'est câblé dans le build ni dans l'interface.

Déjà présent (commit 6e42a0b sur claude/project-thread-8298b5) : noyau du coffre, PBKDF2 + AES-GCM, recette Node.

À faire :
- onglet Secrets dans l'interface (style NEXUS 6.0, français)
- créer ou ouvrir un fichier de coffre chiffré via File System Access (comme « Choix du dossier »)
- ajouter, supprimer, afficher un secret
- verrouiller le coffre
- intégrer au build, puis tester dans le navigateur
