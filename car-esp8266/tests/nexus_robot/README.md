# Tests de la logique du robot

Teste les modules purs du firmware (codes d'accès, lecture codebloc et exécution, réseau entraîné). Pas besoin de carte ni de cœur ESP8266.

```
cd car-esp8266
g++ -std=c++11 -Wall -Wextra -O1 -Ifirmware/nexus_robot \
  -o /tmp/test_logique tests/nexus_robot/test_logique.cpp \
  firmware/nexus_robot/codes.cpp firmware/nexus_robot/codebloc.cpp \
  firmware/nexus_robot/reseau.cpp -lm
/tmp/test_logique
```

Résultat attendu : `81/81 vérifications réussies`, code de sortie 0.
