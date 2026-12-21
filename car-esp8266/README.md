# Voiture ESP8266 (projet importable dans NEXUS)

Un projet = un dossier. Tout ce qui concerne la voiture reste ici.

```
car-esp8266/
  README.md                      cette page
  conception/
    conception-breadboard.md     schémas, câblage, composants, questions ouvertes
  HANDOFF-ESP.md                 document de reprise
  firmware/
    etape1_csv/
      etape1_csv.ino             lecture des 2 LDR, log CSV, moteurs à l'arrêt
    nexus_robot/                 version 1 : Wi-Fi, page web, codes, profils, codebloc, réseau entraîné (voir son README)
  tests/
    nexus_robot/                 tests de la logique pure (sur ordinateur)
  donnees/                       sorties CSV des essais (une session = un fichier)
```

Conventions :
- Les fichiers de données suivent `donnees/YYYY-MM-DD_essai-NN.csv`, avec la ligne d'en-tête `t_ms,lum_gauche,lum_droite,commande_direction,commande_traction`.
- Pas de fichier binaire dans le dossier, sauf les exports de datasheets si besoin.
