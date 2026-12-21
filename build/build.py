#!/usr/bin/env python3
"""Fusionne les sources de src/ en un seul fichier HTML livrable.

Usage : python3 build/build.py [SORTIE]   (défaut : dist/nexus-v<VERSION>-scenarios.html)

Le gabarit src/index.html contient des lignes « @@include chemin » ; chacune est
remplacée par le contenu du fichier désigné (relatif à src/). Le marqueur
__NEXUS_VERSION__ est remplacé par la valeur lue dans le fichier racine VERSION.
"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, 'src')
VERSION_FILE = os.path.join(ROOT, 'VERSION')
with open(VERSION_FILE, encoding='utf-8') as f:
    DEFAULT_VERSION = f.read().strip()
DEFAULT_OUT = os.path.join(ROOT, 'dist', f'nexus-v{DEFAULT_VERSION}-scenarios.html')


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
    with open(VERSION_FILE, encoding='utf-8') as f:
        version = f.read().strip()
    if not re.fullmatch(r'[0-9]+(?:\.[0-9]+)+(?:[-+][A-Za-z0-9.-]+)?', version):
        raise SystemExit(f'Version invalide dans VERSION : {version!r}')
    html = include('index.html', frozenset())
    marker = '__NEXUS_VERSION__'
    if html.count(marker) != 2:
        raise SystemExit(f'Marqueur de version attendu 2 fois, trouvé {html.count(marker)}')
    html = html.replace(marker, version)
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, 'w', encoding='utf-8', newline='') as f:
        f.write(html)
    return html


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_OUT
    html = build(out)
    print(f'OK {out} ({len(html.encode("utf-8"))} octets)')
