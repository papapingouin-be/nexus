#!/usr/bin/env python3
"""Fusionne les sources de src/ en un seul fichier HTML livrable.

Usage : python3 build/build.py [SORTIE]   (défaut : dist/nexus-v4.1.html)

Le gabarit src/index.html contient des lignes « @@include chemin » ; chacune est
remplacée par le contenu exact du fichier désigné (relatif à src/). Aucune
transformation : la concaténation des sources reproduit octet pour octet le HTML.
"""
import os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.dirname(HERE), 'src')
DEFAULT_OUT = os.path.join(os.path.dirname(HERE), 'dist', 'nexus-v4.1.html')


def include(path_rel, seen):
    full = os.path.normpath(os.path.join(SRC, path_rel))
    if not full.startswith(SRC + os.sep):
        raise SystemExit(f'Chemin hors de src/ refusé : {path_rel}')
    if not os.path.isfile(full):
        raise SystemExit(f'Source manquante : {path_rel}')
    if full in seen:
        raise SystemExit(f'Inclusion en boucle : {path_rel}')
    with open(full, encoding='utf-8', newline='') as f:
        text = f.read()
    out = []
    for line in text.splitlines(keepends=True):
        if line.startswith('@@include '):
            out.append(include(line[len('@@include '):].strip(), seen | {full}))
        else:
            out.append(line)
    return ''.join(out)


def build(out_path):
    html = include('index.html', frozenset())
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, 'w', encoding='utf-8', newline='') as f:
        f.write(html)
    return html


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_OUT
    html = build(out)
    print(f'OK {out} ({len(html.encode("utf-8"))} octets)')
