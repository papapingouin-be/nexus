// Serveur HTTP : la page et son API. Liste des routes dans README.md.
#pragma once
#include "codes.h"

extern char codeEleve[CODE_LONGUEUR + 1];
extern char codeProf[CODE_LONGUEUR + 1];

void api_identite();   // nom du robot et codes, dérivés de la MAC
void api_preparer();   // routes, puis relecture des cerveaux gardés en mémoire
void api_suivre();
